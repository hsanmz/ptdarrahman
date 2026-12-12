import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import http from "http";

const { MockClient, clientInstances, clientOptsList, setNextInitImpl } = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { EventEmitter } = require("events") as typeof import("events");

  const instances: Array<MockClientClass> = [];
  const clientOptsList: Array<Record<string, unknown>> = [];
  let nextInitImpl: (() => Promise<void>) | null = null;

  class MockBrowser extends EventEmitter {
    connected = true;
    process() {
      return { pid: 999999, kill: vi.fn(() => true) };
    }
  }

  class MockClientClass extends EventEmitter {
    pupBrowser = new MockBrowser();
    pupPage = {
      evaluate: vi.fn(async () => ({
        url: "https://web.whatsapp.com/",
        socketState: "OPENING",
      })),
    };
    info = { wid: { user: "6281234567890" }, pushname: "Test WA" };
    initializeImpl: () => Promise<void> = async () => {};
    destroy = vi.fn(async () => {
      this.pupBrowser.connected = false;
    });
    logout = vi.fn(async () => {});
    getState = vi.fn(async () => "CONNECTED");
    getNumberId = vi.fn(async (digits: string) => ({
      _serialized: `${digits}@c.us`,
    }));
    getChatById = vi.fn(async () => ({
      sendStateTyping: vi.fn(async () => {}),
      clearState: vi.fn(async () => {}),
    }));
    sendMessage = vi.fn(async () => ({ id: { _serialized: "mock-msg-id" } }));

    constructor(_opts?: unknown) {
      super();
      if (_opts && typeof _opts === "object") {
        clientOptsList.push(_opts as Record<string, unknown>);
      }
      if (nextInitImpl) {
        this.initializeImpl = nextInitImpl;
        nextInitImpl = null;
      }
      instances.push(this);
    }

    async initialize(): Promise<void> {
      return this.initializeImpl();
    }
  }

  return {
    MockClient: MockClientClass,
    clientInstances: instances,
    clientOptsList,
    setNextInitImpl: (fn: (() => Promise<void>) | null) => {
      nextInitImpl = fn;
    },
  };
});

vi.mock("whatsapp-web.js", () => ({
  Client: MockClient,
  LocalAuth: class MockLocalAuth {
    constructor(_opts?: unknown) {}
  },
}));

import { env } from "../src/config/env";
import { SessionManager } from "../src/services/SessionManager";
import { createApp } from "../src/app";

describe("SessionManager Lifecycle, Concurrency & Recovery", () => {
  let tempDir: string;
  let sessionAuthDir: string;

  beforeEach(() => {
    clientInstances.length = 0;
    clientOptsList.length = 0;
    setNextInitImpl(null);
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-session-test-"));
    sessionAuthDir = path.join(tempDir, "session-ptdarrahman-wa", "Default");
    fs.mkdirSync(sessionAuthDir, { recursive: true });
    fs.writeFileSync(path.join(sessionAuthDir, "Cookies"), "valid-auth-cookie");
    env.WA_SESSION_PATH = tempDir;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it(
    "enforces single client & deduplicates concurrent initialize() calls",
    async () => {
      const manager = new SessionManager();

      let resolveInit!: () => void;
      const initGate = new Promise<void>((res) => {
        resolveInit = res;
      });
      setNextInitImpl(() => initGate);

      try {
        const p1 = manager.initialize();
        await new Promise((r) => setTimeout(r, 30));
        expect(clientInstances.length).toBe(1);

        const p2 = manager.initialize();
        const p3 = manager.initialize();
        const p4 = manager.initialize();
        const p5 = manager.initialize();

        resolveInit();
        await Promise.all([p1, p2, p3, p4, p5]);

        expect(clientInstances.length).toBe(1);
      } finally {
        resolveInit();
        await manager.destroy();
      }
    },
    15_000
  );

  it(
    "transitions cleanly through STOPPED -> INITIALIZING -> QR_REQUIRED -> AUTHENTICATED -> READY",
    async () => {
      const manager = new SessionManager();

      expect(manager.getStatus().lifecycleState).toBe("STOPPED");
      expect(manager.isReady()).toBe(false);

      await manager.initialize();
      const client = clientInstances[0]!;

      client.emit("loading_screen", 45, "Loading chats");
      expect(manager.getStatus().loadingPercent).toBe(45);

      client.emit("qr", "mock-qr-payload");
      expect(manager.getStatus().lifecycleState).toBe("QR_REQUIRED");
      expect(manager.getStatus().status).toBe("qr");
      expect(manager.isReady()).toBe(false);

      client.emit("authenticated");
      expect(manager.getStatus().lifecycleState).toBe("AUTHENTICATED");
      expect(manager.getStatus().authenticated).toBe(true);
      expect(manager.isReady()).toBe(false);

      client.emit("change_state", "CONNECTED");
      expect(manager.getStatus().waState).toBe("CONNECTED");

      client.emit("ready");
      await new Promise((r) => setTimeout(r, 10));

      const status = manager.getStatus();
      expect(status.lifecycleState).toBe("READY");
      expect(status.status).toBe("ready");
      expect(status.lastReadyAt).toBeInstanceOf(Date);
      expect(status.browserRunning).toBe(true);
      expect(manager.isReady()).toBe(true);

      await manager.destroy();
      expect(manager.getStatus().lifecycleState).toBe("STOPPED");
      expect(fs.existsSync(path.join(sessionAuthDir, "Cookies"))).toBe(true);
    },
    15_000
  );

  it(
    "detects browser crash and recovers without deleting LocalAuth data",
    async () => {
      const manager = new SessionManager();

      await manager.initialize();
      const client = clientInstances[0]!;
      client.emit("ready");
      await new Promise((r) => setTimeout(r, 10));
      expect(manager.isReady()).toBe(true);

      // Simulate abrupt Chromium crash
      client.pupBrowser.connected = false;
      client.pupBrowser.emit("disconnected");

      const status = manager.getStatus();
      expect(status.lifecycleState).toBe("RECOVERING");
      expect(status.lastDisconnectReason).toBe("browser_disconnected");
      expect(manager.isReady()).toBe(false);
      expect(fs.existsSync(path.join(sessionAuthDir, "Cookies"))).toBe(true);

      await manager.destroy();
    },
    15_000
  );

  it(
    "handles initialization error and auth_failure without deleting LocalAuth data",
    async () => {
      const manager = new SessionManager();

      await manager.initialize();
      const client = clientInstances[0]!;
      client.emit("auth_failure", "Session rejected temporarily");

      expect(manager.getStatus().lifecycleState).toBe("FAILED");
      expect(manager.isReady()).toBe(false);
      expect(fs.existsSync(path.join(sessionAuthDir, "Cookies"))).toBe(true);

      await manager.destroy();
    },
    15_000
  );

  it(
    "handles initialization timeout cleanly and preserves LocalAuth data",
    async () => {
      const manager = new SessionManager();
      setNextInitImpl(() => Promise.reject(new Error("Waiting failed: 90000ms exceeded")));

      await manager.initialize();
      const status = manager.getStatus();
      expect(status.lifecycleState).toBe("RECOVERING");
      expect(status.lastError).toContain("Waiting failed: 90000ms exceeded");
      expect(fs.existsSync(path.join(sessionAuthDir, "Cookies"))).toBe(true);

      await manager.destroy();
    },
    15_000
  );

  it(
    "disables LocalWebCache (type=none) and recovers automatically when AUTHENTICATED stalls",
    async () => {
      const manager = new SessionManager();
      // Speed up auth sync watchdog for test without touching real timers globally
      (manager as unknown as { AUTH_SYNC_CHECK_INTERVAL_MS: number }).AUTH_SYNC_CHECK_INTERVAL_MS = 30;
      (manager as unknown as { AUTH_SYNC_TIMEOUT_MS: number }).AUTH_SYNC_TIMEOUT_MS = 80;

      await manager.initialize();
      expect(clientOptsList[0]?.webVersionCache).toEqual({ type: "none" });

      const firstClient = clientInstances[0]!;
      firstClient.emit("authenticated");
      expect(manager.getStatus().lifecycleState).toBe("AUTHENTICATED");

      // Wait for auth sync watchdog to detect hang and trigger non-destructive recovery
      await new Promise((r) => setTimeout(r, 250));
      expect(clientInstances.length).toBeGreaterThanOrEqual(2);
      expect(fs.existsSync(path.join(sessionAuthDir, "Cookies"))).toBe(true);

      await manager.destroy();
    },
    15_000
  );
});

describe("Health & Security Endpoints", () => {
  it(
    "distinguishes /health (200 liveness), /health/ready (503 when not READY), and protects /health/detailed & /api/session",
    async () => {
      const app = createApp();
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      try {
        const healthRes = await fetch(`${baseUrl}/health`);
        expect(healthRes.status).toBe(200);
        const healthJson = (await healthRes.json()) as {
          status: string;
          whatsappReady: boolean;
        };
        expect(healthJson.status).toBe("ok");
        expect(healthJson.whatsappReady).toBe(false);

        const readyRes = await fetch(`${baseUrl}/health/ready`);
        expect(readyRes.status).toBe(503);
        const readyJson = (await readyRes.json()) as {
          ready: boolean;
          whatsappReady: boolean;
        };
        expect(readyJson.ready).toBe(false);
        expect(readyJson.whatsappReady).toBe(false);

        const unauthDetailed = await fetch(`${baseUrl}/health/detailed`);
        expect(unauthDetailed.status).toBe(401);

        const unauthInit = await fetch(`${baseUrl}/api/session/init`, {
          method: "POST",
        });
        expect(unauthInit.status).toBe(401);

        const unauthRecover = await fetch(`${baseUrl}/api/session/recover`, {
          method: "POST",
        });
        expect(unauthRecover.status).toBe(401);

        const authSession = await fetch(`${baseUrl}/api/session`, {
          headers: { Authorization: `Bearer ${env.API_KEY}` },
        });
        expect(authSession.status).toBe(200);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    },
    15_000
  );
});
