/**
 * src/routes/health.routes.ts
 *
 * Health & readiness endpoints.
 * GET /health          — Public liveness probe (container alive; does NOT imply WA READY)
 * GET /health/ready    — Public readiness probe (200 ONLY when WA READY & Redis healthy, else 503)
 * GET /health/detailed — Internal full diagnostics (requires API key)
 */

import { Router, Request, Response } from "express";
import type { Router as ExpressRouter } from "express";
import { getRedis } from "../lib/redis";
import { getPool } from "../lib/database";
import { sessionManager } from "../services/SessionManager";
import { getQueueStats } from "../queues/messageQueue";
import { apiKeyAuth } from "../middlewares/apiKeyAuth";
import { env } from "../config/env";
import type { WASessionStatus } from "../types";

const router: ExpressRouter = Router();

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timeout after ${ms}ms`)), ms)
    ),
  ]);
}

// GET /health — Container liveness probe (distinct from WhatsApp READY)
router.get("/", (_req: Request, res: Response) => {
  const session = sessionManager.getStatus();
  res.json({
    status: "ok",
    service: "whatsapp-service",
    whatsappReady: sessionManager.isReady(),
    lifecycleState: session.lifecycleState ?? "STOPPED",
    browserRunning: session.browserRunning ?? false,
    ts: new Date().toISOString(),
  });
});

// GET /health/ready — Strict readiness probe (503 unless WA READY + Redis operational)
router.get("/ready", async (_req: Request, res: Response) => {
  const session = sessionManager.getStatus();
  const waReady = sessionManager.isReady();

  let redisOk = false;
  try {
    await withTimeout(getRedis().ping(), 2_000, "Redis ping");
    redisOk = true;
  } catch {
    // Redis unreachable
  }

  const ready = waReady && redisOk;
  res.status(ready ? 200 : 503).json({
    ready,
    containerHealthy: true,
    browserRunning: session.browserRunning ?? false,
    authenticated: session.authenticated ?? false,
    whatsappReady: waReady,
    queueOperational: redisOk,
    lifecycleState: session.lifecycleState ?? "STOPPED",
    status: session.status,
    ts: new Date().toISOString(),
  });
});

// GET /health/detailed — Full diagnostics (protected by API Key)
router.get("/detailed", apiKeyAuth, async (_req: Request, res: Response) => {
  const checks: Record<string, { status: "ok" | "error" | "pending"; detail?: string }> = {};
  let overallOk = true;

  // Redis check
  let queueOperational = false;
  try {
    const redis = getRedis();
    await withTimeout(redis.ping(), 2_000, "Redis ping");
    checks.redis = { status: "ok" };
    queueOperational = true;
  } catch (err) {
    checks.redis = { status: "error", detail: (err as Error).message };
    overallOk = false;
  }

  // MySQL check
  try {
    const pool = getPool();
    const [rows] = (await withTimeout(
      pool.execute("SELECT 1 as ok"),
      2_000,
      "MySQL ping"
    )) as [Array<{ ok: number }>, unknown];
    checks.mysql = { status: rows[0]?.ok === 1 ? "ok" : "error" };
  } catch (err) {
    checks.mysql = { status: "error", detail: (err as Error).message };
    overallOk = false;
  }

  // WhatsApp session check
  const sessionInfo = sessionManager.getStatus();
  const pendingStates: WASessionStatus[] = ["initializing", "qr", "authenticated"];
  const waReady = sessionManager.isReady();
  checks.whatsapp = {
    status: waReady
      ? "ok"
      : pendingStates.includes(sessionInfo.status)
      ? "pending"
      : "error",
    detail: `${sessionInfo.lifecycleState ?? sessionInfo.status}`,
  };

  // Queue stats
  let queueStats = {};
  try {
    queueStats = await withTimeout(getQueueStats(), 2_000, "Queue stats");
    checks.queue = { status: "ok" };
  } catch (err) {
    checks.queue = { status: "error", detail: (err as Error).message };
    queueOperational = false;
  }

  res.status(overallOk ? 200 : 503).json({
    status: overallOk ? "ok" : "degraded",
    service: "whatsapp-service",
    ts: new Date().toISOString(),
    containerHealthy: true,
    browserRunning: sessionInfo.browserRunning ?? false,
    authenticated: sessionInfo.authenticated ?? false,
    whatsappReady: waReady,
    queueOperational,
    checks,
    queue: queueStats,
    webhookUrl: env.WEBHOOK_URL || null,
    session: {
      status: sessionInfo.status,
      lifecycleState: sessionInfo.lifecycleState,
      phone: sessionInfo.phone
        ? `***${sessionInfo.phone.slice(-4)}`
        : undefined,
      connectedAt: sessionInfo.connectedAt,
      lastReadyAt: sessionInfo.lastReadyAt,
      lastDisconnectReason: sessionInfo.lastDisconnectReason,
      lastDisconnectAt: sessionInfo.lastDisconnectAt,
      initDurationMs: sessionInfo.initDurationMs,
      reconnectAttempts: sessionInfo.reconnectAttempts ?? 0,
      waState: sessionInfo.waState,
      loadingPercent: sessionInfo.loadingPercent,
      lastError: sessionInfo.lastError,
    },
  });
});

export default router;
