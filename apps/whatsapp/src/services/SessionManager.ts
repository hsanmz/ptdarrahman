/**
 * src/services/SessionManager.ts
 *
 * WhatsApp Single Session Manager menggunakan whatsapp-web.js.
 *
 * State Machine:
 *   STOPPED -> INITIALIZING -> QR_REQUIRED -> AUTHENTICATED -> READY
 *                                      \-> RECOVERING -> INITIALIZING
 *                                      \-> FAILED
 *
 * Guarantees:
 * - Single active Client instance with serialized lifecycle mutex (no concurrent browser launches)
 * - Controlled reconnect with exponential backoff + jitter (max attempts enforced)
 * - Browser crash / process termination detection via pupBrowser.on("disconnected")
 * - Periodic stale-client watchdog while READY
 * - Safe client destruction with timeout + SIGKILL fallback for hung Chromium
 * - Never deletes LocalAuth authentication data on transient errors, timeouts, or crashes
 */

import fs from "fs";
import os from "os";
import path from "path";
import { EventEmitter } from "events";
import { Client, LocalAuth, Message } from "whatsapp-web.js";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import type {
  WASessionInfo,
  WASessionLifecycleState,
  WASessionStatus,
} from "../types";

export type SessionEvent =
  | { type: "status"; data: WASessionInfo }
  | { type: "qr"; data: { raw: string } }
  | { type: "code"; data: { code: string; phone?: string } }
  | { type: "ready"; data: WASessionInfo }
  | { type: "disconnected"; data: { reason: string } }
  | { type: "message_create"; data: Message };

interface PuppeteerBrowserLike {
  connected?: boolean;
  on?: (event: string, cb: () => void) => void;
  off?: (event: string, cb: () => void) => void;
  process?: () => { pid?: number; kill?: (sig?: NodeJS.Signals) => boolean } | null;
}

export class SessionManager extends EventEmitter {
  private client: Client | null = null;
  private sessionInfo: WASessionInfo = {
    status: "disconnected",
    lifecycleState: "STOPPED",
    reconnectAttempts: 0,
    browserRunning: false,
    authenticated: false,
  };
  private reconnectTimer: NodeJS.Timeout | null = null;
  private watchdogTimer: NodeJS.Timeout | null = null;
  private authSyncTimer: NodeJS.Timeout | null = null;
  private authStartedAt = 0;
  private watchdogFailCount = 0;
  private reconnectAttempts = 0;
  private readonly MAX_RECONNECT_ATTEMPTS = 10;
  private readonly WATCHDOG_INTERVAL_MS = 30_000;
  private readonly AUTH_SYNC_CHECK_INTERVAL_MS = 10_000;
  private readonly AUTH_SYNC_TIMEOUT_MS = 90_000;
  private isShuttingDown = false;
  private initializePromise: Promise<void> | null = null;
  private lifecycleMutex: Promise<void> = Promise.resolve();
  private pairingActive = false;
  private initEpoch = 0;
  private initStartedAt = 0;
  private browserListenerClient: Client | null = null;

  private static readonly CLIENT_ID = "ptdarrahman-wa";

  // SSE subscribers
  private sseClients: Set<{
    id: string;
    write: (data: string) => void;
  }> = new Set();

  constructor() {
    super();
    this.setMaxListeners(50);
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  getStatus(): WASessionInfo {
    return {
      ...this.sessionInfo,
      browserRunning: this.isBrowserRunning(),
      reconnectAttempts: this.reconnectAttempts,
    };
  }

  isBrowserRunning(): boolean {
    const browser = this.getBrowser();
    return Boolean(browser && browser.connected !== false);
  }

  isReady(): boolean {
    return (
      this.sessionInfo.status === "ready" &&
      this.sessionInfo.lifecycleState === "READY" &&
      this.isBrowserRunning()
    );
  }

  /**
   * Initialize WhatsApp client.
   * Serialized by lifecycleMutex + initializePromise so concurrent calls never spawn
   * duplicate Chromium processes or corrupt LocalAuth.
   */
  async initialize(force = false): Promise<void> {
    if (this.isShuttingDown) {
      logger.warn("[Session] Ignoring initialize() during shutdown");
      return;
    }

    // If an initialization is already in flight, always await it rather than
    // spawning a second concurrent Chromium browser.
    if (this.initializePromise) {
      logger.info("[Session] Initialization already in progress, awaiting active lock...");
      return this.initializePromise;
    }

    if (!force && this.isReady()) {
      logger.info("[Session] Session already READY, skipping initialize");
      return;
    }

    if (
      !force &&
      this.client &&
      (this.sessionInfo.lifecycleState === "QR_REQUIRED" ||
        this.sessionInfo.lifecycleState === "AUTHENTICATED") &&
      this.isBrowserRunning()
    ) {
      const stuckInAuth =
        this.sessionInfo.lifecycleState === "AUTHENTICATED" &&
        this.authStartedAt > 0 &&
        Date.now() - this.authStartedAt > this.AUTH_SYNC_TIMEOUT_MS;
      if (!stuckInAuth) {
        logger.info("[Session] Active session waiting for auth/sync, skipping initialize", {
          lifecycleState: this.sessionInfo.lifecycleState,
        });
        return;
      }
      logger.warn("[Session] AUTHENTICATED state exceeded sync timeout — forcing re-init");
    }

    return this.runExclusive(async () => {
      if (this.isShuttingDown) return;

      if (force) {
        this.reconnectAttempts = 0;
      }

      if (!force && this.isReady()) {
        return;
      }

      const stuckInAuth =
        this.sessionInfo.lifecycleState === "AUTHENTICATED" &&
        this.authStartedAt > 0 &&
        Date.now() - this.authStartedAt > this.AUTH_SYNC_TIMEOUT_MS;

      if (
        !force &&
        !stuckInAuth &&
        this.client &&
        (this.sessionInfo.lifecycleState === "QR_REQUIRED" ||
          this.sessionInfo.lifecycleState === "AUTHENTICATED") &&
        this.isBrowserRunning()
      ) {
        return;
      }

      const myEpoch = ++this.initEpoch;
      this.clearReconnectTimer();
      this.stopWatchdog();
      this.stopAuthSyncWatchdog();

      if (this.client) {
        logger.info("[Session] Cleaning up previous client before re-initialization...");
        await this.safeDestroyClient(this.client);
        this.client = null;
      }

      this.initStartedAt = Date.now();
      logger.info("[Session] Initializing WhatsApp client...", {
        epoch: myEpoch,
        hasExistingAuth: this.hasExistingAuthData(),
      });
      this.updateStatus("initializing", "INITIALIZING", {
        authenticated: false,
        loadingPercent: undefined,
        waState: undefined,
      });

      this.clearStaleChromiumProfileLock();

      const puppeteerArgs = [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--disable-gpu",
        "--window-size=1024,768",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-crash-reporter",
        "--disk-cache-size=52428800",
        "--media-cache-size=52428800",
        "--disable-extensions",
        "--disable-default-apps",
        "--disable-sync",
        "--mute-audio",
        "--js-flags=--max-old-space-size=512",
        "--disable-features=AudioServiceOutOfProcess,TranslateUI",
      ];

      const userAgent =
        process.platform === "win32"
          ? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
          : process.platform === "darwin"
          ? "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
          : "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

      const executablePath = this.resolveChromiumExecutablePath();

      this.client = new Client({
        authStrategy: new LocalAuth({
          dataPath: path.resolve(env.WA_SESSION_PATH),
          clientId: SessionManager.CLIENT_ID,
        }),
        webVersionCache: {
          type: "none",
        },
        authTimeoutMs: 90_000,
        takeoverOnConflict: true,
        takeoverTimeoutMs: 10_000,
        userAgent,
        puppeteer: {
          headless: true,
          executablePath,
          protocolTimeout: 120_000,
          args: puppeteerArgs,
        },
      });

      this.attachEventHandlers(this.client, myEpoch);

      const initPromise = (async () => {
        try {
          await Promise.race([
            this.client!.initialize(),
            new Promise<never>((_, reject) =>
              setTimeout(
                () =>
                  reject(
                    new Error(
                      "Inisialisasi timeout (120s) — cek koneksi web.whatsapp.com / Chromium"
                    )
                  ),
                120_000
              )
            ),
          ]);
          // Attach browser crash handler once browser is launched
          if (this.client && myEpoch === this.initEpoch) {
            this.attachBrowserCrashHandler(this.client, myEpoch);
          }
        } catch (err) {
          if (myEpoch !== this.initEpoch || this.isShuttingDown) {
            logger.debug("[Session] Ignoring error from superseded initialization", {
              myEpoch,
              currentEpoch: this.initEpoch,
            });
            return;
          }

          const rawMsg = (err as Error).message || String(err);
          const diagSummary = await this.capturePageDiagnostic(this.client);

          const msg = rawMsg.includes("Waiting failed")
            ? `${rawMsg}${diagSummary} — WhatsApp Web lambat/macet. Coba Recover/Mulai Sesi ulang, atau cek akses ke web.whatsapp.com.`
            : `${rawMsg}${diagSummary}`;

          logger.error("[Session] Failed to initialize client", {
            error: msg,
            durationMs: Date.now() - this.initStartedAt,
            hasExistingAuth: this.hasExistingAuthData(),
          });

          if (this.client) {
            await this.safeDestroyClient(this.client);
            this.client = null;
          }

          // Only clean Chromium lockfiles — NEVER delete LocalAuth session data!
          this.clearStaleChromiumProfileLock();

          const reachedMax = this.reconnectAttempts >= this.MAX_RECONNECT_ATTEMPTS;
          this.updateStatus(
            "disconnected",
            reachedMax ? "FAILED" : "RECOVERING",
            {
              lastError: msg,
              lastDisconnectReason: rawMsg,
              lastDisconnectAt: new Date(),
              authenticated: false,
            }
          );

          if (!this.isShuttingDown) {
            this.scheduleReconnect();
          }
        }
      })();

      this.initializePromise = initPromise;
      try {
        await initPromise;
      } finally {
        if (this.initializePromise === initPromise) {
          this.initializePromise = null;
        }
      }
    });
  }

  /**
   * Controlled non-destructive recovery:
   * Destroys stale browser, clears only Chromium lockfiles, preserves LocalAuth, and re-initializes.
   */
  async recover(reason = "manual_recovery"): Promise<void> {
    if (this.isShuttingDown) return;
    logger.warn("[Session] Triggering non-destructive session recovery", { reason });
    this.updateStatus("disconnected", "RECOVERING", {
      lastDisconnectReason: reason,
      lastDisconnectAt: new Date(),
    });
    await this.initialize(true);
  }

  /**
   * Send a WhatsApp message with anti-ban guards:
   * 1. Verify recipient is registered via getNumberId() before sending.
   * 2. Simulate human typing state (sendStateTyping) briefly before dispatch.
   * Throws if session not ready or number not registered on WhatsApp.
   */
  async sendMessage(to: string, message: string): Promise<string> {
    if (!this.client || !this.isReady()) {
      throw new Error("WhatsApp session is not ready");
    }

    const digits = to.replace(/@.*$/, "").replace(/\D/g, "");
    if (!digits) {
      throw Object.assign(new Error("Invalid phone number"), {
        code: "invalid_number",
      });
    }

    const numberId = await this.client.getNumberId(digits);
    if (!numberId) {
      throw Object.assign(
        new Error("Recipient phone number is not registered on WhatsApp"),
        { code: "not_on_whatsapp" }
      );
    }

    const targetId = numberId._serialized;

    // Simulasi mengetik manusiawi agar tidak terlihat instan/mekanis
    try {
      const chat = await this.client.getChatById(targetId);
      await chat.sendStateTyping();
      const typingMs = Math.min(Math.max(message.length * 25, 1000), 2500);
      await new Promise((r) => setTimeout(r, typingMs));
      await chat.clearState().catch(() => {});
    } catch {
      // Chat baru atau metadata belum ter-cache — lanjutkan pengiriman normal
    }

    const msg = await this.client.sendMessage(targetId, message);
    this.sessionInfo.lastActivity = new Date();
    return msg.id._serialized;
  }

  /**
   * Graceful shutdown (does NOT delete LocalAuth session data).
   */
  async destroy(): Promise<void> {
    this.isShuttingDown = true;
    this.initEpoch++;
    this.clearReconnectTimer();
    this.stopWatchdog();
    this.stopAuthSyncWatchdog();

    await this.runExclusive(async () => {
      if (this.client) {
        logger.info("[Session] Destroying client gracefully (preserving session data)...");
        await this.safeDestroyClient(this.client);
        this.client = null;
      }

      this.clearStaleChromiumProfileLock();
      this.updateStatus("destroyed", "STOPPED", {
        authenticated: false,
      });
      logger.info("[Session] Session stopped gracefully");
    });
  }

  /**
   * Explicit admin logout (clears LocalAuth session data intentionally).
   * Never invoked automatically on errors or timeouts.
   */
  async logout(): Promise<void> {
    this.initEpoch++;
    this.clearReconnectTimer();
    this.stopWatchdog();
    this.stopAuthSyncWatchdog();
    this.reconnectAttempts = 0;
    this.pairingActive = false;

    await this.runExclusive(async () => {
      if (this.client) {
        logger.info("[Session] Explicit logout requested — logging out client...");
        try {
          await Promise.race([
            this.client.logout(),
            new Promise<void>((resolve) => setTimeout(resolve, 5_000)),
          ]);
        } catch (err) {
          logger.warn("[Session] Error during client.logout(), proceeding with cleanup", {
            error: (err as Error).message,
          });
        }
        await this.safeDestroyClient(this.client);
        this.client = null;
      }

      const sessionDir = path.join(
        path.resolve(env.WA_SESSION_PATH),
        `session-${SessionManager.CLIENT_ID}`
      );
      const webCacheDir = path.resolve(".wwebjs_cache");
      for (const dir of [sessionDir, webCacheDir]) {
        try {
          if (fs.existsSync(dir)) {
            fs.rmSync(dir, { recursive: true, force: true });
            logger.info("[Session] Cleaned directory on explicit logout", { dir });
          }
        } catch (err) {
          logger.warn("[Session] Failed to clean directory", {
            dir,
            error: (err as Error).message,
          });
        }
      }

      delete this.sessionInfo.lastError;
      delete this.sessionInfo.phone;
      delete this.sessionInfo.pushName;
      delete this.sessionInfo.connectedAt;
      this.updateStatus("disconnected", "STOPPED", {
        authenticated: false,
        waState: undefined,
        loadingPercent: undefined,
      });
      logger.info("[Session] Session logged out cleanly");
    });
  }

  /**
   * Generate pairing code via "Link with phone number instead".
   */
  async requestPairingCode(
    phone: string,
    showNotification = true
  ): Promise<{ code: string; phone: string }> {
    if (this.isReady()) {
      throw new Error("WhatsApp sudah terhubung — tidak perlu pairing.");
    }

    const normalized = phone.replace(/[^0-9]/g, "").replace(/^0/, "62");
    if (normalized.length < 10) {
      throw new Error(
        "Nomor HP tidak valid. Gunakan format internasional, mis. 628123456789"
      );
    }

    if (
      !this.client ||
      this.sessionInfo.status === "destroyed" ||
      this.sessionInfo.status === "disconnected"
    ) {
      void this.initialize();
    }

    const maxWaitMs = 45_000;
    const start = Date.now();
    while (
      !this.client ||
      !(this.client as unknown as { pupPage?: unknown }).pupPage ||
      this.sessionInfo.status === "initializing"
    ) {
      if (this.isReady()) {
        throw new Error("WhatsApp sudah terhubung — tidak perlu pairing.");
      }
      if (Date.now() - start > maxWaitMs) {
        throw new Error(
          "Timeout menunggu WhatsApp Web siap untuk pairing code. Silakan coba lagi."
        );
      }
      await new Promise((r) => setTimeout(r, 400));
    }

    if (!this.client) {
      throw new Error("WhatsApp client tidak tersedia.");
    }

    this.pairingActive = true;
    this.updateStatus("qr", "QR_REQUIRED", { pairingPhone: normalized });

    let code: string;
    try {
      code = await this.client.requestPairingCode(normalized, showNotification);
    } catch (err) {
      this.pairingActive = false;
      throw new Error(
        `Gagal membuat pairing code: ${(err as Error).message}. ` +
          "Pastikan sesi dalam kondisi menunggu taut (bukan sudah terhubung).",
        { cause: err }
      );
    }

    this.updateStatus("qr", "QR_REQUIRED", {
      pairingPhone: normalized,
      pairingCode: code,
    });
    this.broadcastSse("code", { code, phone: normalized });
    logger.info("[Session] Pairing code generated", {
      phone: `***${normalized.slice(-4)}`,
    });

    return { code, phone: normalized };
  }

  /**
   * Batalkan pairing code dan kembali ke mode QR.
   */
  async cancelPairingCode(): Promise<void> {
    this.pairingActive = false;
    if (this.client) {
      try {
        await this.client.cancelPairingCode();
      } catch (err) {
        logger.warn("[Session] cancelPairingCode error", {
          error: (err as Error).message,
        });
      }
    }
    delete this.sessionInfo.pairingCode;
    delete this.sessionInfo.pairingPhone;
    this.updateStatus("qr", "QR_REQUIRED");
    logger.info("[Session] Pairing code dibatalkan, kembali ke mode QR");
  }

  // ── SSE (Server-Sent Events) ───────────────────────────────────────────────

  addSseClient(
    id: string,
    write: (data: string) => void
  ): () => void {
    const client = { id, write };
    this.sseClients.add(client);
    logger.debug("[Session] SSE client connected", {
      id,
      total: this.sseClients.size,
    });

    this.sendSseEvent(client, "status", this.getStatus());

    return () => {
      this.sseClients.delete(client);
      logger.debug("[Session] SSE client disconnected", {
        id,
        total: this.sseClients.size,
      });
    };
  }

  // ── Private Helpers ────────────────────────────────────────────────────────

  private runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.lifecycleMutex.then(fn, fn);
    this.lifecycleMutex = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private getBrowser(): PuppeteerBrowserLike | undefined {
    return (this.client as unknown as { pupBrowser?: PuppeteerBrowserLike } | null)
      ?.pupBrowser;
  }

  private hasExistingAuthData(): boolean {
    const sessionDir = path.join(
      path.resolve(env.WA_SESSION_PATH),
      `session-${SessionManager.CLIENT_ID}`
    );
    return fs.existsSync(path.join(sessionDir, "Default"));
  }

  private async safeDestroyClient(client: Client): Promise<void> {
    const browser = (
      client as unknown as { pupBrowser?: PuppeteerBrowserLike }
    )?.pupBrowser;
    const pid = browser?.process?.()?.pid;

    try {
      client.removeAllListeners();
    } catch {
      // ignore
    }

    try {
      await Promise.race([
        client.destroy(),
        new Promise<void>((resolve) =>
          setTimeout(() => {
            logger.warn("[Session] client.destroy() timed out after 8s, forcing kill", {
              pid,
            });
            resolve();
          }, 8_000)
        ),
      ]);
    } catch (err) {
      logger.debug("[Session] Error destroying client", {
        error: (err as Error).message,
      });
    }

    // Ensure hung Chromium process is terminated if still alive
    if (pid && this.isPidAlive(pid)) {
      try {
        process.kill(pid, "SIGKILL");
        logger.warn("[Session] Force-killed lingering Chromium process", { pid });
      } catch {
        // ignore
      }
    }
  }

  private async capturePageDiagnostic(client: Client | null): Promise<string> {
    if (!client) return "";
    try {
      const pupPage = (
        client as unknown as {
          pupPage?: { evaluate: (fn: () => unknown) => Promise<unknown> };
        }
      )?.pupPage;
      if (!pupPage) return "";

      const diag = (await Promise.race([
        pupPage.evaluate(() => {
          const g = globalThis as unknown as {
            location?: { href?: string };
            document?: { title?: string; body?: { innerText?: string } };
            Debug?: { VERSION?: string };
            require?: (m: string) => { Socket?: { state?: string } };
          };
          return {
            url: g.location?.href ?? null,
            title: g.document?.title ?? null,
            debugVersion: g.Debug?.VERSION ?? null,
            hasRequire: typeof g.require === "function",
            socketState: g.require?.("WAWebSocketModel")?.Socket?.state ?? null,
            bodySnippet:
              g.document?.body?.innerText?.replace(/\s+/g, " ").trim().slice(0, 180) ??
              "",
          };
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3_000)),
      ])) as {
        url?: string;
        title?: string;
        debugVersion?: string | null;
        hasRequire?: boolean;
        socketState?: string | null;
        bodySnippet?: string;
      } | null;

      if (diag) {
        logger.error("[Session] Page diagnostic at failure", { diag });
        return ` [url=${diag.url ?? "?"}, socketState=${diag.socketState ?? "null"}, debug=${diag.debugVersion ?? "null"}]`;
      }
    } catch {
      // ignore diagnostic errors
    }
    return "";
  }

  private resolveChromiumExecutablePath(): string | undefined {
    const configured = env.CHROMIUM_EXECUTABLE_PATH?.trim();

    if (configured) {
      if (fs.existsSync(configured)) {
        logger.info("[Session] Using configured Chromium executable", {
          path: configured,
        });
        return configured;
      }
      logger.warn(
        `[Session] Configured CHROMIUM_EXECUTABLE_PATH "${configured}" was not found on this system (${process.platform}). Falling back to auto-detection...`
      );
    }

    const candidates: string[] = [];

    if (process.platform === "win32") {
      const localAppData = process.env.LOCALAPPDATA || "";
      const programFiles = process.env["ProgramFiles"] || "C:\\Program Files";
      const programFilesX86 =
        process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";

      candidates.push(
        path.join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
        path.join(programFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
        localAppData
          ? path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe")
          : "",
        path.join(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
        path.join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
        path.join(programFiles, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
        path.join(programFilesX86, "BraveSoftware", "Brave-Browser", "Application", "brave.exe")
      );
    } else if (process.platform === "darwin") {
      candidates.push(
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
      );
    } else {
      candidates.push(
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/snap/bin/chromium"
      );
    }

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        logger.info("[Session] Auto-detected browser executable", {
          path: candidate,
        });
        return candidate;
      }
    }

    logger.warn(
      "[Session] No system browser found in standard locations. Leaving executablePath undefined for Puppeteer."
    );
    return undefined;
  }

  /**
   * Bersihkan HANYA file lock Chromium (SingletonLock/Socket/Cookie/DevToolsActivePort).
   * TIDAK PERNAH menghapus folder autentikasi / IndexedDB LocalAuth!
   */
  private clearStaleChromiumProfileLock(): void {
    const dataPath = path.resolve(env.WA_SESSION_PATH);
    const profileDirs: string[] = [];

    const preferred = path.join(dataPath, `session-${SessionManager.CLIENT_ID}`);
    if (fs.existsSync(preferred)) profileDirs.push(preferred);

    try {
      if (fs.existsSync(dataPath)) {
        for (const entry of fs.readdirSync(dataPath, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          const dir = path.join(dataPath, entry.name);
          if (dir !== preferred) profileDirs.push(dir);
        }
      }
    } catch (err) {
      logger.debug("[Session] Unable to scan WA session directory", {
        error: (err as Error).message,
      });
    }

    for (const dir of profileDirs) {
      this.removeStaleLockIn(dir);
    }

    try {
      if (fs.existsSync("/tmp")) {
        const tmpFiles = fs.readdirSync("/tmp");
        for (const file of tmpFiles) {
          if (
            file.startsWith("org.chromium.Chromium.") ||
            file.startsWith(".org.chromium.Chromium.")
          ) {
            try {
              fs.rmSync(path.join("/tmp", file), { recursive: true, force: true });
            } catch {
              // ignore
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  private removeStaleLockIn(profileDir: string): void {
    const lockPath = path.join(profileDir, "SingletonLock");
    let lockTarget = "";
    try {
      lockTarget = fs.readlinkSync(lockPath);
    } catch {
      // not a symlink or doesn't exist
    }

    if (lockTarget) {
      const separator = lockTarget.lastIndexOf("-");
      const host = separator === -1 ? lockTarget : lockTarget.slice(0, separator);
      const pid = Number(separator === -1 ? "" : lockTarget.slice(separator + 1));
      const sameHost = host === os.hostname();
      const alive =
        sameHost && Number.isInteger(pid) && pid > 0 ? this.isPidAlive(pid) : false;

      if (sameHost && alive && pid !== process.pid) {
        logger.warn("[Session] Killing orphaned Chromium process", {
          pid,
          lock: lockTarget,
        });
        try {
          process.kill(pid, "SIGKILL");
        } catch {
          // ignore
        }
      }
    }

    const lockFiles = [
      "SingletonLock",
      "SingletonSocket",
      "SingletonCookie",
      "DevToolsActivePort",
      "lockfile",
    ];

    for (const name of lockFiles) {
      const target = path.join(profileDir, name);
      try {
        fs.rmSync(target, { force: true, recursive: true });
      } catch {
        try {
          fs.unlinkSync(target);
        } catch {
          // ignore
        }
      }
    }

    logger.debug("[Session] Chromium profile locks cleaned", { profile: profileDir });
  }

  private isPidAlive(pid: number): boolean {
    try {
      process.kill(pid, 0);
      return true;
    } catch (err) {
      return (err as NodeJS.ErrnoException).code === "EPERM";
    }
  }

  private attachBrowserCrashHandler(client: Client, epoch: number): void {
    if (this.browserListenerClient === client) return;
    const browser = (
      client as unknown as { pupBrowser?: PuppeteerBrowserLike }
    )?.pupBrowser;
    if (!browser || typeof browser.on !== "function") return;

    this.browserListenerClient = client;

    browser.on("disconnected", () => {
      if (epoch !== this.initEpoch || this.isShuttingDown) return;
      // Ignore expected disconnect when session is already being cleaned up
      if (this.client !== client) return;

      logger.error("[Session] Chromium browser process disconnected unexpectedly (crash/termination)");
      this.stopWatchdog();
      this.stopAuthSyncWatchdog();
      this.pairingActive = false;
      this.client = null;
      this.clearStaleChromiumProfileLock();

      this.updateStatus("disconnected", "RECOVERING", {
        authenticated: false,
        lastDisconnectReason: "browser_disconnected",
        lastDisconnectAt: new Date(),
        lastError: "Browser Chromium terhenti mendadak — memulihkan sesi...",
      });

      this.scheduleReconnect();
    });
  }

  private attachEventHandlers(client: Client, epoch: number): void {
    const isStaleEpoch = () => epoch !== this.initEpoch || this.client !== client;

    client.on("loading_screen", (percent: number, message: string) => {
      if (isStaleEpoch()) return;
      this.attachBrowserCrashHandler(client, epoch);
      this.sessionInfo.loadingPercent = percent;
      this.sessionInfo.lastActivity = new Date();
      logger.info("[Session] WhatsApp Web loading", { percent, message });
      this.broadcastSse("status", this.getStatus());
    });

    client.on("qr", async (qr) => {
      if (isStaleEpoch()) return;
      this.attachBrowserCrashHandler(client, epoch);

      if (this.pairingActive) {
        logger.debug("[Session] Pairing code active, ignoring QR event");
        return;
      }

      logger.info("[Session] QR code received — waiting for scan");
      this.reconnectAttempts = 0;

      this.updateStatus("qr", "QR_REQUIRED", {
        qrCode: qr,
        authenticated: false,
      });
      this.broadcastSse("qr", { raw: qr });
    });

    client.on("code", (code: string) => {
      if (isStaleEpoch()) return;
      this.attachBrowserCrashHandler(client, epoch);
      logger.info("[Session] Pairing code received from client");
      this.updateStatus("qr", "QR_REQUIRED", {
        pairingPhone: this.sessionInfo.pairingPhone,
        pairingCode: code,
      });
      this.broadcastSse("code", { code, phone: this.sessionInfo.pairingPhone });
    });

    client.on("authenticated", () => {
      if (isStaleEpoch()) return;
      this.attachBrowserCrashHandler(client, epoch);
      this.pairingActive = false;
      logger.info("[Session] Authenticated successfully — syncing store");
      this.updateStatus("authenticated", "AUTHENTICATED", {
        authenticated: true,
      });
      this.startAuthSyncWatchdog(client, epoch);
    });

    client.on("auth_failure", (msg) => {
      if (isStaleEpoch()) return;
      this.stopWatchdog();
      this.stopAuthSyncWatchdog();
      logger.error("[Session] Authentication failed (LocalAuth preserved)", {
        reason: msg,
      });
      this.updateStatus("disconnected", "FAILED", {
        authenticated: false,
        lastError: `Autentikasi gagal: ${msg}`,
        lastDisconnectReason: `auth_failure: ${msg}`,
        lastDisconnectAt: new Date(),
      });
      // Do NOT hammer WA with aggressive retries on auth_failure and NEVER delete LocalAuth automatically.
    });

    client.on("change_state", (state: string) => {
      if (isStaleEpoch()) return;
      this.sessionInfo.waState = state;
      this.sessionInfo.lastActivity = new Date();
      logger.info("[Session] WA state changed", { state });
      this.broadcastSse("status", this.getStatus());

      if (state === "CONFLICT") {
        logger.warn("[Session] Conflict detected — takeoverOnConflict is enabled");
      }
    });

    client.on("ready", async () => {
      if (isStaleEpoch()) return;
      this.attachBrowserCrashHandler(client, epoch);
      this.stopAuthSyncWatchdog();
      this.pairingActive = false;
      this.reconnectAttempts = 0;
      this.clearReconnectTimer();

      const initDurationMs = this.initStartedAt
        ? Date.now() - this.initStartedAt
        : undefined;

      let phone: string | undefined;
      let pushName: string | undefined;

      try {
        const info = client.info;
        phone = info?.wid?.user;
        pushName = info?.pushname;
      } catch {
        // info might not be available immediately
      }

      const now = new Date();
      this.updateStatus("ready", "READY", {
        phone,
        pushName,
        connectedAt: now,
        lastReadyAt: now,
        lastActivity: now,
        initDurationMs,
        authenticated: true,
        waState: "CONNECTED",
      });
      this.broadcastSse("ready", this.getStatus());

      logger.info("[Session] WhatsApp session READY", {
        phone: phone ? `***${phone.slice(-4)}` : "unknown",
        pushName,
        initDurationMs,
      });

      this.startWatchdog(client, epoch);
    });

    client.on("disconnected", (reason) => {
      if (isStaleEpoch()) return;
      this.stopWatchdog();
      this.stopAuthSyncWatchdog();
      const reasonStr = String(reason || "unknown");
      logger.warn("[Session] Disconnected", { reason: reasonStr });
      this.pairingActive = false;

      const isLogout = reasonStr.toUpperCase() === "LOGOUT";
      this.updateStatus(
        "disconnected",
        isLogout ? "FAILED" : "RECOVERING",
        {
          authenticated: false,
          lastDisconnectReason: reasonStr,
          lastDisconnectAt: new Date(),
          lastError: isLogout
            ? "Perangkat dikeluarkan (LOGOUT) dari WhatsApp HP — tautkan ulang."
            : `Terputus (${reasonStr}) — memulihkan koneksi...`,
        }
      );
      this.broadcastSse("disconnected", { reason: reasonStr });

      // Never delete LocalAuth automatically; only reconnect on non-LOGOUT disconnects
      if (!this.isShuttingDown && !isLogout) {
        this.scheduleReconnect();
      }
    });

    client.on("message_create", (msg) => {
      if (isStaleEpoch()) return;
      this.sessionInfo.lastActivity = new Date();
      this.emit("message_create", msg);
    });
  }

  private startWatchdog(client: Client, epoch: number): void {
    this.stopWatchdog();
    this.watchdogFailCount = 0;

    this.watchdogTimer = setInterval(async () => {
      if (
        this.isShuttingDown ||
        epoch !== this.initEpoch ||
        this.client !== client ||
        this.sessionInfo.lifecycleState !== "READY"
      ) {
        this.stopWatchdog();
        return;
      }

      if (!this.isBrowserRunning()) {
        logger.warn("[Watchdog] Browser no longer connected while READY — triggering recovery");
        this.stopWatchdog();
        void this.recover("watchdog_browser_disconnected");
        return;
      }

      try {
        const state = await Promise.race([
          client.getState(),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 5_000)),
        ]);

        if (state === "CONNECTED") {
          this.watchdogFailCount = 0;
          this.sessionInfo.waState = state;
          return;
        }

        this.watchdogFailCount++;
        logger.warn("[Watchdog] Stale/non-connected client state", {
          state,
          failCount: this.watchdogFailCount,
        });

        if (this.watchdogFailCount >= 2) {
          this.stopWatchdog();
          void this.recover(`watchdog_stale_state:${state ?? "timeout"}`);
        }
      } catch (err) {
        this.watchdogFailCount++;
        logger.warn("[Watchdog] getState() error", {
          error: (err as Error).message,
          failCount: this.watchdogFailCount,
        });
        if (this.watchdogFailCount >= 2) {
          this.stopWatchdog();
          void this.recover("watchdog_error");
        }
      }
    }, this.WATCHDOG_INTERVAL_MS);

    // Don't keep event loop alive unnecessarily during shutdown/tests
    this.watchdogTimer.unref?.();
  }

  private stopWatchdog(): void {
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    this.watchdogFailCount = 0;
  }

  /**
   * Watchdog untuk fase AUTHENTICATED -> READY.
   * Mencegah sesi terjebak selamanya di "Menghubungkan" bila injeksi WWebJS
   * atau sinkronisasi store WhatsApp Web gagal/hang setelah perangkat tertaut.
   */
  private startAuthSyncWatchdog(client: Client, epoch: number): void {
    this.stopAuthSyncWatchdog();
    this.authStartedAt = Date.now();

    this.authSyncTimer = setInterval(async () => {
      if (
        this.isShuttingDown ||
        epoch !== this.initEpoch ||
        this.client !== client ||
        this.sessionInfo.lifecycleState !== "AUTHENTICATED"
      ) {
        this.stopAuthSyncWatchdog();
        return;
      }

      if (!this.isBrowserRunning()) {
        logger.warn("[AuthSync] Browser terputus saat fase AUTHENTICATED — memulihkan sesi");
        this.stopAuthSyncWatchdog();
        void this.recover("auth_sync_browser_disconnected");
        return;
      }

      const elapsedMs = Date.now() - this.authStartedAt;
      if (elapsedMs >= this.AUTH_SYNC_TIMEOUT_MS) {
        const diag = await this.capturePageDiagnostic(client);
        logger.error("[AuthSync] Sesi tertahan di AUTHENTICATED terlalu lama — memulihkan sesi", {
          elapsedMs,
          diag,
        });
        this.stopAuthSyncWatchdog();
        this.sessionInfo.lastError =
          "Sinkronisasi WhatsApp Web tertahan setelah tautan — mencoba menyambungkan ulang...";
        void this.recover("auth_sync_timeout");
      }
    }, this.AUTH_SYNC_CHECK_INTERVAL_MS);

    this.authSyncTimer.unref?.();
  }

  private stopAuthSyncWatchdog(): void {
    if (this.authSyncTimer) {
      clearInterval(this.authSyncTimer);
      this.authSyncTimer = null;
    }
    this.authStartedAt = 0;
  }

  private updateStatus(
    status: WASessionStatus,
    lifecycleState: WASessionLifecycleState,
    extra: Partial<WASessionInfo> = {}
  ): void {
    this.sessionInfo = {
      ...this.sessionInfo,
      status,
      lifecycleState,
      reconnectAttempts: this.reconnectAttempts,
      browserRunning: this.isBrowserRunning(),
      ...extra,
    };

    if (status !== "qr") {
      delete this.sessionInfo.qrCode;
      delete this.sessionInfo.pairingCode;
      delete this.sessionInfo.pairingPhone;
    }

    if (status === "ready" || status === "qr" || status === "authenticated") {
      delete this.sessionInfo.lastError;
    }

    const snapshot = this.getStatus();
    this.broadcastSse("status", snapshot);
    this.emit("status", snapshot);
  }

  private broadcastSse(event: string, data: unknown): void {
    if (this.sseClients.size === 0) return;

    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    const dead: Array<{ id: string; write: (d: string) => void }> = [];

    for (const client of this.sseClients) {
      try {
        client.write(payload);
      } catch {
        dead.push(client);
      }
    }

    for (const d of dead) {
      this.sseClients.delete(d);
    }
  }

  private sendSseEvent(
    client: { id: string; write: (d: string) => void },
    event: string,
    data: unknown
  ): void {
    try {
      client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      this.sseClients.delete(client);
    }
  }

  private scheduleReconnect(): void {
    if (this.isShuttingDown) return;
    if (this.reconnectAttempts >= this.MAX_RECONNECT_ATTEMPTS) {
      logger.error(
        "[Session] Max reconnect attempts reached. Manual intervention required."
      );
      this.updateStatus("disconnected", "FAILED", {
        lastError:
          this.sessionInfo.lastError ||
          "Batas maksimal percobaan reconnect tercapai. Klik Mulai Sesi / Recover secara manual.",
      });
      return;
    }

    this.clearReconnectTimer();

    // Exponential backoff: 5s, 10s, 20s, ... capped at 5m, with ±20% jitter
    const baseDelay = Math.min(
      5_000 * Math.pow(2, this.reconnectAttempts),
      300_000
    );
    const jitter = baseDelay * 0.2 * (Math.random() * 2 - 1);
    const delay = Math.max(2_000, Math.round(baseDelay + jitter));
    this.reconnectAttempts++;

    logger.info("[Session] Scheduling controlled reconnect", {
      attempt: this.reconnectAttempts,
      maxAttempts: this.MAX_RECONNECT_ATTEMPTS,
      delayMs: delay,
    });

    this.reconnectTimer = setTimeout(async () => {
      if (this.isShuttingDown) return;
      logger.info("[Session] Attempting controlled reconnect...", {
        attempt: this.reconnectAttempts,
      });

      await this.initialize(false);
    }, delay);
    this.reconnectTimer.unref?.();
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

// Singleton instance
export const sessionManager = new SessionManager();
