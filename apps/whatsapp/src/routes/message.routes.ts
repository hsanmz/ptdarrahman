/**
 * src/routes/message.routes.ts
 *
 * Message sending routes:
 *   POST /api/messages/send        — Send single message (direct)
 *   POST /api/messages/send-template — Send via template (rendered)
 *   POST /api/messages/bulk        — Bulk enqueue
 *   GET  /api/messages/queue       — Queue stats
 *   GET  /api/messages/logs        — Delivery logs
 *   GET  /api/messages/logs/:id    — Single log entry
 */

import { Router, Request, Response } from "express";
import type { Router as ExpressRouter } from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import {
  enqueueMessage,
  enqueueBulkMessages,
  getQueueStats,
  getFailedJobs,
  retryFailedJob,
  retryAllFailedJobs,
} from "../queues/messageQueue";
import { templateService } from "../services/TemplateService";
import { auditLogService } from "../services/AuditLogService";
import { sessionManager } from "../services/SessionManager";
import { webhookService } from "../services/WebhookService";
import { sendRateLimiter } from "../middlewares/rateLimiter";
import { maskPhone, normalizePhoneNumber, toWhatsAppId } from "../lib/phoneUtils";
import { logger } from "../lib/logger";
import type { SendMessageJobData, NotificationLogStatus } from "../types";

const router: ExpressRouter = Router();

// ── Validation schemas ──────────────────────────────────────────────────────

const SendDirectSchema = z.object({
  to: z.string().min(8, "Phone number too short"),
  message: z.string().min(1, "Message cannot be empty").max(4096),
  eventKey: z.string().default("custom"),
  recipientUserId: z.string().optional(),
  templateId: z.string().optional(),
  logId: z.string().optional(),
  priority: z.enum(["high", "normal", "low"]).default("normal"),
});

const SendTemplateSchema = z.object({
  to: z.string().min(8),
  eventKey: z.string().min(1, "eventKey is required"),
  recipientUserId: z.string().optional(),
  context: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  priority: z.enum(["high", "normal", "low"]).default("normal"),
});

const BulkSendSchema = z.object({
  recipients: z
    .array(
      z.object({
        to: z.string().min(8),
        message: z.string().min(1).max(4096),
        recipientUserId: z.string().optional(),
      })
    )
    .min(1)
    .max(100, "Max 100 recipients per bulk request"),
  eventKey: z.string().default("bulk"),
  templateId: z.string().optional(),
  priority: z.enum(["high", "normal", "low"]).default("normal"),
});

const LogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
  status: z
    .enum(["queued", "sent", "failed", "invalid_number"])
    .optional(),
  eventKey: z.string().optional(),
  recipientUserId: z.string().optional(),
});

// ── Delivery helpers ─────────────────────────────────────────────────────────

/** True kalau error datang dari Redis/BullMQ (antrean tidak bisa dipakai). */
function isQueueUnavailable(err: unknown): boolean {
  const msg = (err as Error)?.message ?? String(err);
  const code = (err as { code?: string })?.code ?? "";
  return (
    msg.includes("ECONNREFUSED") ||
    msg.includes("Connection is closed") ||
    msg.includes("Stream isn't writeable") ||
    msg.includes("maxRetriesPerRequest") ||
    msg.includes("Redis is already connecting/connected") ||
    code === "ECONNREFUSED" ||
    code === "ECONNRESET"
  );
}

/**
 * Kirim langsung lewat WA client, melewati antrean BullMQ.
 *
 * Dipakai sebagai fallback ketika Redis tidak tersedia: tanpa ini, pesan dari
 * Superadmin tertahan selamanya di antrean dan tidak pernah terkirim. Mode
 * langsung tidak punya retry/backoff, jadi pemanggil harus melaporkan status
 * ke user dengan jujur.
 */
async function deliverDirect(
  jobData: SendMessageJobData
): Promise<{ messageId: string }> {
  const waId = toWhatsAppId(jobData.to);

  try {
    const messageId = await sessionManager.sendMessage(waId, jobData.message);
    if (jobData.logId) {
      await auditLogService.markSent(jobData.logId, messageId).catch((logErr) => {
        logger.warn("[Send] Gagal update audit log markSent", {
          logId: jobData.logId,
          error: (logErr as Error).message,
        });
      });
    }
    webhookService.dispatch("message.sent", {
      jobId: jobData.jobId,
      waMessageId: messageId,
      to: maskPhone(jobData.to),
      eventKey: jobData.eventKey,
      recipientUserId: jobData.recipientUserId,
      ...(jobData.logId ? { logId: jobData.logId } : {}),
    });
    logger.info("[Send] Delivered directly (queue unavailable)", {
      jobId: jobData.jobId,
      to: maskPhone(jobData.to),
    });
    return { messageId };
  } catch (err) {
    const e = err as Error & { code?: string };
    const message = e.message;
    const isInvalidRecipient =
      e.code === "invalid_number" || e.code === "not_on_whatsapp";
    const isNotReady =
      !sessionManager.isReady() ||
      message === "WhatsApp session is not ready";
    if (jobData.logId) {
      await auditLogService
        .markFailed(
          jobData.logId,
          message,
          1,
          isInvalidRecipient ? "invalid_number" : "failed"
        )
        .catch((logErr) => {
          logger.warn("[Send] Gagal update audit log markFailed", {
            logId: jobData.logId,
            error: (logErr as Error).message,
          });
        });
    }
    webhookService.dispatch("message.failed", {
      jobId: jobData.jobId,
      to: maskPhone(jobData.to),
      errorCode: e.code ?? (isNotReady ? "session_not_ready" : "send_failed"),
      errorMessage: message,
      eventKey: jobData.eventKey,
      recipientUserId: jobData.recipientUserId,
      ...(jobData.logId ? { logId: jobData.logId } : {}),
    });
    if (isInvalidRecipient) {
      throw Object.assign(new Error(message), { status: 422 });
    }
    if (isNotReady) {
      throw Object.assign(new Error("Sesi WhatsApp belum siap mengirim pesan."), {
        status: 503,
        expose: true,
      });
    }
    throw err;
  }
}

/**
 * Enqueue ke antrean; kalau Redis tidak bisa dihubungi, kirim langsung.
 * Mengembalikan flag ``queued`` supaya pemanggil bisa melaporkan ke user
 * apakah pesan sudah terkirim atau masih menunggu antrean.
 */
async function enqueueWithDirectFallback(
  jobData: SendMessageJobData
): Promise<{ jobId: string; queued: boolean; messageId?: string }> {
  try {
    const jobId = await enqueueMessage(jobData);
    return { jobId, queued: true };
  } catch (err) {
    if (!isQueueUnavailable(err)) throw err;

    logger.warn(
      "[Send] Antrean tidak tersedia — mengirim langsung",
      { jobId: jobData.jobId, error: (err as Error).message }
    );
    const { messageId } = await deliverDirect(jobData);
    return { jobId: jobData.jobId, queued: false, messageId };
  }
}

// ── Routes ──────────────────────────────────────────────────────────────────

// POST /api/messages/send
router.post("/send", sendRateLimiter, async (req: Request, res: Response) => {
  const body = SendDirectSchema.parse(req.body);

  const normalized = normalizePhoneNumber(body.to);
  if (!normalized) {
    res.status(422).json({
      success: false,
      error: `Invalid Indonesian phone number: ${body.to}`,
    });
    return;
  }

  const jobData: SendMessageJobData = {
    jobId: `msg-${uuidv4()}`,
    to: normalized,
    message: body.message,
    eventKey: body.eventKey,
    recipientUserId: body.recipientUserId,
    templateId: body.templateId,
    ...(body.logId ? { logId: body.logId } : {}),
    priority: body.priority,
    enqueuedAt: new Date().toISOString(),
  };

  let logId = jobData.logId;
  if (!logId) {
    try {
      logId = await auditLogService.createLog(jobData);
    } catch (logErr) {
      logger.warn("[Send] Audit log gagal dicatat — pengiriman tetap dilanjutkan", {
        jobId: jobData.jobId,
        error: (logErr as Error).message,
      });
    }
  }
  if (logId) {
    jobData.logId = logId;
  }

  const result = await enqueueWithDirectFallback(jobData);

  res.status(202).json({
    success: true,
    message: result.queued
      ? "Message queued for delivery"
      : "Message sent directly (queue unavailable)",
    data: { jobId: result.jobId, logId, queued: result.queued, messageId: result.messageId },
  });
});

// POST /api/messages/send-template
router.post(
  "/send-template",
  sendRateLimiter,
  async (req: Request, res: Response) => {
    const body = SendTemplateSchema.parse(req.body);

    const template = await templateService.getTemplate(body.eventKey);
    if (!template) {
      res.status(404).json({
        success: false,
        error: `Template with eventKey '${body.eventKey}' not found or inactive`,
      });
      return;
    }

    if (template.channel !== "whatsapp" && template.channel !== "both") {
      res.status(422).json({
        success: false,
        error: `Template '${body.eventKey}' does not have whatsapp channel (channel: ${template.channel})`,
      });
      return;
    }

    const normalized = normalizePhoneNumber(body.to);
    if (!normalized) {
      res.status(422).json({
        success: false,
        error: `Invalid phone number: ${body.to}`,
      });
      return;
    }

    const { body: renderedBody } = templateService.render(template, body.context);

    const jobData: SendMessageJobData = {
      jobId: `msg-${uuidv4()}`,
      to: normalized,
      message: renderedBody,
      eventKey: body.eventKey,
      recipientUserId: body.recipientUserId,
      templateId: template.id,
      priority: body.priority,
      enqueuedAt: new Date().toISOString(),
    };

    let logId: string | undefined;
    try {
      logId = await auditLogService.createLog(jobData);
      jobData.logId = logId;
    } catch (logErr) {
      logger.warn("[SendTemplate] Audit log gagal dicatat — pengiriman tetap dilanjutkan", {
        jobId: jobData.jobId,
        error: (logErr as Error).message,
      });
    }

    let jobId: string;
    try {
      jobId = await enqueueMessage(jobData);
    } catch (err) {
      if (isQueueUnavailable(err)) {
        res.status(503).json({
          success: false,
          error: "Message queue (Redis) is temporarily unavailable. Please retry shortly.",
        });
        return;
      }
      throw err;
    }

    res.status(202).json({
      success: true,
      message: "Template message queued for delivery",
      data: { jobId, logId, renderedBody },
    });
  }
);

// POST /api/messages/bulk
router.post("/bulk", sendRateLimiter, async (req: Request, res: Response) => {
  const body = BulkSendSchema.parse(req.body);

  const jobs: SendMessageJobData[] = [];
  const invalid: string[] = [];

  for (const recipient of body.recipients) {
    const normalized = normalizePhoneNumber(recipient.to);
    if (!normalized) {
      invalid.push(recipient.to);
      continue;
    }

    jobs.push({
      jobId: `msg-${uuidv4()}`,
      to: normalized,
      message: recipient.message,
      eventKey: body.eventKey,
      recipientUserId: recipient.recipientUserId,
      templateId: body.templateId,
      priority: body.priority,
      enqueuedAt: new Date().toISOString(),
    });
  }

  if (jobs.length === 0) {
    res.status(422).json({
      success: false,
      error: "No valid recipients",
      invalidNumbers: invalid,
    });
    return;
  }

  let jobIds: string[];
  try {
    jobIds = await enqueueBulkMessages(jobs);
  } catch (err) {
    if (isQueueUnavailable(err)) {
      res.status(503).json({
        success: false,
        error: "Message queue (Redis) is temporarily unavailable. Bulk enqueue aborted safely.",
      });
      return;
    }
    throw err;
  }

  res.status(202).json({
    success: true,
    message: `${jobs.length} messages queued`,
    data: {
      queued: jobs.length,
      skipped: invalid.length,
      invalidNumbers: invalid,
      jobIds,
    },
  });
});

// GET /api/messages/queue
router.get("/queue", async (_req: Request, res: Response) => {
  try {
    const stats = await getQueueStats();
    res.json({ success: true, data: stats });
  } catch (err) {
    logger.warn("[Queue] Redis offline / tidak dapat diakses untuk queue stats", {
      error: (err as Error).message,
    });
    res.json({
      success: true,
      data: { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 },
    });
  }
});

// GET /api/messages/dlq — Inspect failed jobs in Dead-Letter Queue
router.get("/dlq", async (req: Request, res: Response) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  try {
    const jobs = await getFailedJobs(limit);
    res.json({ success: true, data: jobs, total: jobs.length });
  } catch (err) {
    logger.warn("[DLQ] Redis offline / tidak dapat diakses", {
      error: (err as Error).message,
    });
    res.status(503).json({
      success: false,
      error: "Queue/Redis is currently unavailable",
    });
  }
});

// POST /api/messages/dlq/retry — Retry a specific failed job or all failed jobs
router.post("/dlq/retry", async (req: Request, res: Response) => {
  const jobId = typeof req.body?.jobId === "string" ? req.body.jobId.trim() : "";
  try {
    if (jobId) {
      const ok = await retryFailedJob(jobId);
      if (!ok) {
        res.status(404).json({ success: false, error: `Job '${jobId}' not found in DLQ` });
        return;
      }
      res.json({ success: true, message: `Job '${jobId}' re-queued for delivery`, data: { retried: 1 } });
      return;
    }

    const retried = await retryAllFailedJobs(100);
    res.json({
      success: true,
      message: `${retried} failed job(s) re-queued for delivery`,
      data: { retried },
    });
  } catch (err) {
    logger.warn("[DLQ] Failed to retry DLQ jobs", {
      error: (err as Error).message,
    });
    res.status(503).json({
      success: false,
      error: "Queue/Redis is currently unavailable",
    });
  }
});

// GET /api/messages/logs
router.get("/logs", async (req: Request, res: Response) => {
  const queryParams = LogsQuerySchema.parse(req.query);

  const result = await auditLogService.getLogs(queryParams.page, queryParams.perPage, {
    status: queryParams.status as NotificationLogStatus | undefined,
    eventKey: queryParams.eventKey,
    recipientUserId: queryParams.recipientUserId,
  });

  res.json({
    success: true,
    data: result.data,
    total: result.total,
    page: queryParams.page,
    perPage: queryParams.perPage,
    totalPages: Math.ceil(result.total / queryParams.perPage),
  });
});

// GET /api/messages/dlq — Inspect failed jobs in Dead-Letter Queue
router.get("/dlq", async (req: Request, res: Response) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  try {
    const jobs = await getFailedJobs(limit);
    res.json({ success: true, data: jobs, total: jobs.length });
  } catch (err) {
    logger.warn("[DLQ] Redis offline / tidak dapat diakses", {
      error: (err as Error).message,
    });
    res.status(503).json({
      success: false,
      error: "Queue/Redis is currently unavailable",
    });
  }
});

// POST /api/messages/dlq/retry — Retry a specific failed job or all failed jobs
router.post("/dlq/retry", async (req: Request, res: Response) => {
  const jobId = typeof req.body?.jobId === "string" ? req.body.jobId.trim() : "";
  try {
    if (jobId) {
      const ok = await retryFailedJob(jobId);
      if (!ok) {
        res.status(404).json({ success: false, error: `Job '${jobId}' not found in DLQ` });
        return;
      }
      res.json({ success: true, message: `Job '${jobId}' re-queued for delivery`, data: { retried: 1 } });
      return;
    }

    const retried = await retryAllFailedJobs(100);
    res.json({
      success: true,
      message: `${retried} failed job(s) re-queued for delivery`,
      data: { retried },
    });
  } catch (err) {
    logger.warn("[DLQ] Failed to retry DLQ jobs", {
      error: (err as Error).message,
    });
    res.status(503).json({
      success: false,
      error: "Queue/Redis is currently unavailable",
    });
  }
});

// GET /api/messages/logs/:id
router.get("/logs/:id", async (req: Request, res: Response) => {
  const id = req.params["id"] as string;
  const log = await auditLogService.getLog(id);
  if (!log) {
    res.status(404).json({ success: false, error: "Log entry not found" });
    return;
  }
  res.json({ success: true, data: log });
});

export default router;
