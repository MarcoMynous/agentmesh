import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { isDatabaseConfigured } from "@agentmesh/database";
import { loadWorkerConfig, logJson, type WorkerConfig } from "./config.js";
import { ExecutionAttemptManager } from "./execution.js";

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

/**
 * Constant-time internal bearer secret verification.
 * Rejects all internal requests if WORKER_INTERNAL_SECRET is unconfigured.
 */
export function isAuthorizedInternalRequest(
  req: IncomingMessage,
  configuredSecret: string | undefined
): { authorized: boolean; statusCode: number; reason?: string } {
  if (!configuredSecret) {
    return {
      authorized: false,
      statusCode: 503,
      reason: "Worker internal authentication secret is not configured.",
    };
  }
  const authHeader = req.headers.authorization ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return { authorized: false, statusCode: 401, reason: "Missing Bearer token." };
  }
  const provided = authHeader.slice("Bearer ".length);
  const a = Buffer.from(provided);
  const b = Buffer.from(configuredSecret);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { authorized: false, statusCode: 401, reason: "Invalid internal secret." };
  }
  return { authorized: true, statusCode: 200 };
}

export function createWorkerRequestHandler(
  config: WorkerConfig = loadWorkerConfig(),
  attempts: ExecutionAttemptManager = new ExecutionAttemptManager()
): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

    // Public health endpoint (exposes zero secrets or execution capability)
    if (req.method === "GET" && url.pathname === "/health") {
      return sendJson(res, 200, {
        status: "ok",
        service: "agentmesh-worker",
        phase: "0-foundation",
        databaseConfigured: isDatabaseConfigured(),
        internalAuthConfigured: Boolean(config.WORKER_INTERNAL_SECRET),
        activeAttempts: attempts.activeCount(),
        timestamp: new Date().toISOString(),
      });
    }

    // Internal authenticated API boundary
    if (url.pathname.startsWith("/internal/")) {
      const auth = isAuthorizedInternalRequest(req, config.WORKER_INTERNAL_SECRET);
      if (!auth.authorized) {
        return sendJson(res, auth.statusCode, { error: auth.reason });
      }

      const cancelMatch = url.pathname.match(/^\/internal\/attempts\/([^/]+)\/cancel$/);
      if (req.method === "POST" && cancelMatch) {
        const attemptId = cancelMatch[1];
        const cancelled = attempts.cancel(attemptId, "Cancelled via internal API");
        return sendJson(res, cancelled ? 200 : 404, {
          attemptId,
          cancelled,
        });
      }

      if (req.method === "POST" && url.pathname === "/internal/attempts") {
        return sendJson(res, 501, {
          error:
            "Phase 0 foundation boundary: isolated task execution is scheduled for Phase 1+. Arbitrary code execution is disabled.",
        });
      }

      return sendJson(res, 404, { error: "Internal route not found." });
    }

    return sendJson(res, 404, { error: "Not found." });
  };
}

export function createWorkerServer(config: WorkerConfig = loadWorkerConfig()): {
  server: Server;
  attempts: ExecutionAttemptManager;
} {
  const attempts = new ExecutionAttemptManager();
  const server = createServer(createWorkerRequestHandler(config, attempts));
  return { server, attempts };
}

export function startWorker(): Server {
  const config = loadWorkerConfig();
  const { server, attempts } = createWorkerServer(config);

  server.listen(config.WORKER_PORT, () => {
    logJson("info", "Worker listening", {
      port: config.WORKER_PORT,
      databaseConfigured: isDatabaseConfigured(),
      internalAuthConfigured: Boolean(config.WORKER_INTERNAL_SECRET),
    });
  });

  const shutdown = (signal: string) => {
    logJson("info", "Graceful shutdown initiated", { signal });
    const cancelled = attempts.cancelAll(`Worker received ${signal}`);
    logJson("info", "Cancelled active attempts", { cancelled });
    server.close(() => {
      logJson("info", "Worker server closed cleanly");
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  return server;
}

// Start only when invoked directly as the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  startWorker();
}
