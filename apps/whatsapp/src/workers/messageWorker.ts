/**
 * src/workers/messageWorker.ts
 *
 * BullMQ worker yang mengonsumsi queue `wa:send-message` dan mengirim
 * pesan via whatsapp-web.js.
 *
 * Handles:
 * - Phone number normalization & validation
 * - Invalid number → tidak di-retry, langsung mark failed
 * - WA not ready → delayed retry
 * - Rate limit detection
 * - Delivery audit log
 * - Webhook dispatch on success/failure
 * - Concurrency: 1 (serial) untuk menghindari WA ban
 */

import { Worker, Job, UnrecoverableError, RateLimitError } from "bullmq";
import { createRedisConnection } from "../lib/redis";
import { logger } from "../lib/logger";
import {
  normalizePhoneNumber,
  toWhatsAppId,
  maskPhone,
} from "../lib/phoneUtils";
import {
  getRetryDelay,
  NON_RETRYABLE_ERRORS,
  MAX_RETRY_ATTEMPTS,
  bullMQBackoffStrategy,
} from "../lib/retry";
import { sessionManager } from "../services/SessionManager";
import { auditLogService } from "../services/AuditLogService";
import { webhookService } from "../services/WebhookService";
import { QUEUE_NAME, messageQueue } from "../queues/messageQueue";
import type { SendMessageJobData, MessageJobResult } from "../types";
import { env } from "../config/env";

// Consecutive sent counter for batch cool-down anti-ban
let _consecutiveSent = 0;

function makeUnrecoverable(message: string, code: string): UnrecoverableError {
  const err = new UnrecoverableError(message);
  Object.assign(err, { code });
  return err;
}

async function processMessage(
  job: Job<SendMessageJobData>
): Promise<MessageJobResult> {
  const { jobId, to, message, eventKey, recipientUserId, templateId } = job.data;
  const logId = job.data.logId;

  const log = logger.child({
    jobId,
    eventKey,
    recipientUserId: recipientUserId ? `${recipientUserId.slice(0, 8)}...` : "none",
  });

  log.info("[Worker] Processing job", {
    to: maskPhone(to),
    attempt: job.attemptsMade + 1,
  });

  // 1. Normalize & validate phone number
  const normalized = normalizePhoneNumber(to);
  if (!normalized) {
    log.warn("[Worker] Invalid phone number — skipping retry", { to: maskPhone(to) });

    if (logId) {
      await auditLogService.markFailed(
        logId,
        `Invalid phone number: ${to}`,
        job.attemptsMade,
        "invalid_number"
      );
    }

    webhookService.dispatch("message.failed", {
      jobId,
      to: maskPhone(to),
      errorCode: "invalid_number",
      eventKey,
      recipientUserId,
    });

    throw makeUnrecoverable(`Invalid phone number: ${to}`, "invalid_number");
  }

  const waId = toWhatsAppId(normalized);

  // 2. Check session readiness — pakai RateLimitError agar tidak membakar jatah retry
  // saat admin belum scan QR atau sesi sedang reconnect.
  if (!sessionManager.isReady()) {
    log.warn("[Worker] Session not ready — delaying queue 30s without burning retries", {
      status: sessionManager.getStatus().status,
    });
    await messageQueue.rateLimit(30_000);
    throw new RateLimitError();
  }

  // 3. Send message (getNumberId + typing simulation dijalankan di SessionManager)
  let waMessageId: string;
  try {
    waMessageId = await sessionManager.sendMessage(waId, message);
    _consecutiveSent++;

    // 3.1 Anti-Ban Human Jitter Delay (3.5s - 7.5s)
    // Hindari burst pengiriman serentak agar nomor WA microservice tidak terdeteksi bot/banned Meta
    const antiBanJitterMs = Math.floor(Math.random() * 4000) + 3500;
    log.info(`[Worker] Applying anti-ban pause (${antiBanJitterMs}ms) before next dispatch`);
    await new Promise((resolve) => setTimeout(resolve, antiBanJitterMs));
  } catch (err: unknown) {
    const e = err as Error & { code?: string };
    const errorCode = e.code ?? "unknown";
    const errorMessage = e.message;

    log.error("[Worker] Failed to send message", {
      to: maskPhone(normalized),
      errorCode,
      errorMessage,
      attempt: job.attemptsMade + 1,
    });

    // Tidak retry jika nomor tidak terdaftar di WA atau error non-retryable
    if (
      errorMessage.includes("not registered") ||
      errorMessage.includes("tidak terdaftar") ||
      errorMessage.includes("not a valid WA") ||
      NON_RETRYABLE_ERRORS.includes(errorCode)
    ) {
      if (logId) {
        await auditLogService.markFailed(
          logId,
          errorMessage,
          job.attemptsMade,
          errorCode === "invalid_number" ? "invalid_number" : "failed"
        );
      }

      webhookService.dispatch("message.failed", {
        jobId,
        to: maskPhone(normalized),
        errorCode: errorCode === "invalid_number" ? "invalid_number" : "not_on_whatsapp",
        errorMessage,
        eventKey,
        recipientUserId,
        ...(logId ? { logId } : {}),
      });

      throw makeUnrecoverable(
        errorMessage,
        errorCode === "invalid_number" ? "invalid_number" : "not_on_whatsapp"
      );
    }

    throw err; // Retryable
  }

  // 4. Batch cool-down: setiap N pesan berturut-turut, istirahatkan queue sejenak
  // Menggunakan messageQueue.rateLimit() agar job lock tidak stall (> 30s).
  if (
    env.WA_BATCH_COOLDOWN_EVERY > 0 &&
    env.WA_BATCH_COOLDOWN_MS > 0 &&
    _consecutiveSent >= env.WA_BATCH_COOLDOWN_EVERY
  ) {
    _consecutiveSent = 0;
    const coolDownMs = env.WA_BATCH_COOLDOWN_MS + Math.floor(Math.random() * 30_000);
    log.info(`[Worker] Batch cool-down triggered — pausing queue for ${coolDownMs}ms`);
    await messageQueue.rateLimit(coolDownMs).catch((rlErr) => {
      log.warn("[Worker] Failed to apply batch cool-down rateLimit", {
        error: (rlErr as Error).message,
      });
    });
  }

  // 5. Update audit log
  // Penting: jangan throw setelah pesan terkirim ke WhatsApp — itu akan
  // memicu retry BullMQ dan mengirim pesan duplikat. Status delivery
  // tetap di-update best-effort; webhook di bawah jadi fallback.
  if (logId) {
    try {
      await auditLogService.markSent(logId, waMessageId);
    } catch (logErr) {
      log.warn("[Worker] Gagal update audit log markSent (pesan sudah terkirim)", {
        logId,
        error: (logErr as Error).message,
      });
    }
  }

  // 6. Webhook callback
  webhookService.dispatch("message.sent", {
    jobId,
    waMessageId,
    to: maskPhone(normalized),
    eventKey,
    recipientUserId,
    templateId,
    ...(logId ? { logId } : {}),
  });

  log.info("[Worker] Message sent successfully", {
    to: maskPhone(normalized),
    waMessageId,
  });

  const result: MessageJobResult = {
    jobId,
    status: "sent",
    messageId: waMessageId,
    attempts: job.attemptsMade + 1,
    sentAt: new Date().toISOString(),
  };

  return result;
}

export function createMessageWorker(): Worker<SendMessageJobData, MessageJobResult> {
  const worker = new Worker<SendMessageJobData, MessageJobResult>(
    QUEUE_NAME,
    processMessage,
    {
      connection: createRedisConnection(),
      concurrency: 1, // Serial — penting untuk menghindari WA ban
      limiter: {
        max: env.WA_THROTTLE_PER_MINUTE,
        duration: 60_000,
      },
      settings: {
        backoffStrategy: bullMQBackoffStrategy,
      },
    }
  );

  worker.on("completed", (job, result) => {
    logger.info("[Worker] Job completed", {
      jobId: job.id,
      waMessageId: result.messageId,
    });
  });

  worker.on("failed", (job, err) => {
    const e = err as Error & { code?: string };
    const isNonRetryable = e.code && NON_RETRYABLE_ERRORS.includes(e.code);
    const maxAttempts = job?.opts?.attempts ?? MAX_RETRY_ATTEMPTS;
    const isAttemptsExhausted = job ? job.attemptsMade >= maxAttempts : false;

    if (isNonRetryable) {
      logger.info("[Worker] Job permanently failed (non-retryable)", {
        jobId: job?.id,
        code: e.code,
      });
    } else if (isAttemptsExhausted && job) {
      logger.error("[Worker] Job permanently failed — max retries exhausted", {
        jobId: job.id,
        attempts: job.attemptsMade,
        error: e.message,
      });
      const { jobId, to, eventKey, recipientUserId, logId } = job.data;
      if (logId) {
        auditLogService
          .markFailed(
            logId,
            `Exceeded max retries (${job.attemptsMade}): ${e.message}`,
            job.attemptsMade,
            "failed"
          )
          .catch(() => {});
      }
      webhookService.dispatch("message.failed", {
        jobId,
        to: maskPhone(to),
        errorCode: "max_retries_exceeded",
        errorMessage: e.message,
        eventKey,
        recipientUserId,
        ...(logId ? { logId } : {}),
      });
    } else {
      logger.warn("[Worker] Job failed — will retry", {
        jobId: job?.id,
        attempt: job?.attemptsMade,
        error: e.message,
        nextDelay: job ? getRetryDelay(job.attemptsMade + 1) : null,
      });
    }
  });

  // BullMQ meneruskan error koneksi Redis ke event ini. Error yang sama juga
  // sudah dicatat oleh handler ioredis di lib/redis.ts, jadi cukup `warn`
  // supaya satu outage tidak terlog dua kali. Job tetap aman: BullMQ hanya
  // abandon job bila Redis tidak bisa ditulis, dan job itu kembali ke queue.
  worker.on("error", (err) => {
    logger.warn("[Worker] Worker error", { error: err.message });
  });

  worker.on("stalled", (jobId) => {
    logger.warn("[Worker] Job stalled", { jobId });
  });

  logger.info("[Worker] Message worker started", { queue: QUEUE_NAME, concurrency: 1 });

  return worker;
}
