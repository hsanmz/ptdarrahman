import { describe, it, expect, vi, beforeEach } from "vitest";
import http from "http";

const { executeMock, queryMock, enqueueMock, sessionReadyMock, sendMessageMock } =
  vi.hoisted(() => ({
    executeMock: vi.fn(async () => ({ affectedRows: 1 })),
    queryMock: vi.fn(async () => []),
    enqueueMock: vi.fn(async () => "job-1"),
    sessionReadyMock: vi.fn(() => true),
    sendMessageMock: vi.fn(async () => "wa-msg-1"),
  }));

vi.mock("../src/lib/database", () => ({
  execute: executeMock,
  query: queryMock,
  closePool: vi.fn(async () => {}),
}));

vi.mock("../src/queues/messageQueue", () => ({
  QUEUE_NAME: "wa-send-message",
  enqueueMessage: enqueueMock,
  enqueueBulkMessages: vi.fn(async () => []),
  getQueueStats: vi.fn(async () => ({
    waiting: 0,
    active: 0,
    completed: 0,
    failed: 0,
    delayed: 0,
  })),
  getFailedJobs: vi.fn(async () => []),
  retryFailedJob: vi.fn(async () => false),
  retryAllFailedJobs: vi.fn(async () => 0),
}));

vi.mock("../src/services/SessionManager", () => ({
  sessionManager: {
    isReady: sessionReadyMock,
    sendMessage: sendMessageMock,
    getStatus: vi.fn(() => ({ status: "ready", lifecycleState: "READY" })),
    getQrCode: vi.fn(() => null),
    onQrUpdate: vi.fn(() => () => {}),
    onStatusUpdate: vi.fn(() => () => {}),
  },
}));

import { AuditLogService } from "../src/services/AuditLogService";
import { createApp } from "../src/app";
import { env } from "../src/config/env";

describe("AuditLogService & Message Send Resilience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    enqueueMock.mockResolvedValue("job-1");
    sessionReadyMock.mockReturnValue(true);
    sendMessageMock.mockResolvedValue("wa-msg-1");
  });

  it("uses 36-char UUID id and NULL recipient_user_id for unlinked/test sends", async () => {
    const svc = new AuditLogService();
    const id = await svc.createLog({
      jobId: "msg-1",
      to: "6281234567890",
      message: "Test message",
      eventKey: "test",
      priority: "normal",
      enqueuedAt: new Date().toISOString(),
    });

    expect(id.length).toBeLessThanOrEqual(36);
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
    expect(executeMock).toHaveBeenCalledTimes(1);
    const params = executeMock.mock.calls[0]?.[1] as unknown[];
    expect(params[0]).toBe(id);
    expect(params[1]).toBeNull(); // template_id
    expect(params[3]).toBeNull(); // recipient_user_id must not be "unknown"
    expect(params[6]).toBe("6281234567890"); // recipient_phone populated
  });

  it("normalizes 'unknown' recipientUserId to NULL", async () => {
    const svc = new AuditLogService();
    await svc.createLog({
      jobId: "msg-2",
      to: "6281234567890",
      message: "Test",
      eventKey: "test",
      recipientUserId: "unknown",
      priority: "normal",
      enqueuedAt: new Date().toISOString(),
    });

    const params = executeMock.mock.calls[0]?.[1] as unknown[];
    expect(params[3]).toBeNull();
  });

  it("POST /api/messages/send does not return 500 when audit log DB insert fails", async () => {
    executeMock.mockRejectedValueOnce(new Error("DB timeout"));

    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };

    try {
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/messages/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": env.API_KEY,
        },
        body: JSON.stringify({
          to: "081234567890",
          message: "Pesan test",
          eventKey: "test",
        }),
      });
      const body = (await res.json()) as Record<string, unknown>;
      expect(res.status).toBe(202);
      expect(body.success).toBe(true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("POST /api/messages/send returns 503 with clear error when queue offline and WA not ready", async () => {
    enqueueMock.mockRejectedValueOnce(
      Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:6379"), {
        code: "ECONNREFUSED",
      })
    );
    sessionReadyMock.mockReturnValue(false);
    sendMessageMock.mockRejectedValueOnce(new Error("WhatsApp session is not ready"));

    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };

    try {
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/messages/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": env.API_KEY,
        },
        body: JSON.stringify({
          to: "081234567890",
          message: "Pesan test",
          eventKey: "test",
        }),
      });
      const body = (await res.json()) as Record<string, unknown>;
      expect(res.status).toBe(503);
      expect(body.success).toBe(false);
      expect(String(body.error)).not.toBe("Internal server error");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
