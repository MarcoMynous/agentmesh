import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { resolveAIProviderConfig } from "@agentmesh/ai";
import { createDatabaseClient, eq, executionAttempts, isDatabaseConfigured } from "@agentmesh/database";
import { CollaborationOrchestrator } from "@agentmesh/verification";
import { loadWorkerConfig, logJson, type WorkerConfig } from "./config.js";
import { ExecutionAttemptManager } from "./execution.js";

const StartAttemptBodySchema = z.object({
  sessionId: z.string().uuid(),
  taskId: z.string().uuid(),
  attemptId: z.string().uuid().optional(),
  requestedMode: z.enum(["auto", "live_ai", "deterministic_fixture"]).optional(),
  requireHumanApproval: z.boolean().optional(),
  injectBadPatch: z.boolean().optional(),
  simulateInterruption: z.boolean().optional(),
});

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function readBoundedJsonBody(req: IncomingMessage, maxBytes = 65_536): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Request body exceeds maximum size."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });
    req.on("error", reject);
  });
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
    void (async () => {
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

      // Public health endpoint (exposes zero secrets or execution capability)
      if (req.method === "GET" && url.pathname === "/health") {
        const aiStatus = resolveAIProviderConfig();
        return sendJson(res, 200, {
          status: "ok",
          service: "agentmesh-worker",
          phase: "2.1-collaboration-worker",
          databaseConfigured: isDatabaseConfigured(),
          internalAuthConfigured: Boolean(config.WORKER_INTERNAL_SECRET),
          aiProviderConfigured: aiStatus.available,
          aiProvider: aiStatus.provider,
          aiModel: aiStatus.model,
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
          if (isDatabaseConfigured()) {
            try {
              const db = createDatabaseClient();
              await db
                .update(executionAttempts)
                .set({
                  status: "cancelled",
                  finishedAt: new Date(),
                  errorMessage: "Cancelled via internal worker API",
                })
                .where(eq(executionAttempts.id, attemptId));
            } catch (err) {
              logJson("warn", "Failed to persist cancellation state", {
                attemptId,
                error: err instanceof Error ? err.message : String(err),
              });
            }
          }
          return sendJson(res, cancelled ? 200 : 404, {
            attemptId,
            cancelled,
          });
        }

        const statusMatch = url.pathname.match(/^\/internal\/attempts\/([^/]+)$/);
        if (req.method === "GET" && statusMatch) {
          const record = attempts.get(statusMatch[1]);
          if (!record) {
            return sendJson(res, 404, { error: "Attempt not found in worker memory." });
          }
          return sendJson(res, 200, { attempt: record });
        }

        if (req.method === "POST" && url.pathname === "/internal/attempts") {
          if (!isDatabaseConfigured()) {
            return sendJson(res, 503, { error: "Worker database is not configured." });
          }

          let rawBody: unknown;
          try {
            rawBody = await readBoundedJsonBody(req);
          } catch (err) {
            return sendJson(res, 400, {
              error: err instanceof Error ? err.message : "Invalid request body.",
            });
          }

          const parsed = StartAttemptBodySchema.safeParse(rawBody);
          if (!parsed.success) {
            return sendJson(res, 400, {
              error: "Invalid attempt request payload.",
              issues: parsed.error.issues,
            });
          }

          const {
            sessionId,
            taskId,
            requestedMode,
            requireHumanApproval,
            injectBadPatch,
            simulateInterruption,
          } = parsed.data;

          // In-memory duplicate start protection
          const existingActive = attempts.hasActiveForTask(sessionId, taskId);
          if (existingActive) {
            return sendJson(res, 409, {
              error: "An execution attempt is already running for this task.",
              attemptId: existingActive.id,
              status: "duplicate_in_progress",
            });
          }

          const db = createDatabaseClient();
          const orchestrator = new CollaborationOrchestrator(db);

          // Sweep stale running attempts before checking DB lock
          await orchestrator.sweepStaleAttempts(sessionId, taskId);

          const [dbAttempt] = await db
            .insert(executionAttempts)
            .values({
              id: parsed.data.attemptId ?? randomUUID(),
              sessionId,
              kind: `mission:${taskId}`,
              status: "running",
              startedAt: new Date(),
              metadata: {
                dispatchedTo: "dedicated_worker",
                requestedMode: requestedMode ?? "auto",
                injectBadPatch: Boolean(injectBadPatch),
              },
            })
            .returning();

          const controller = attempts.register({
            id: dbAttempt.id,
            sessionId,
            taskId,
            kind: `mission:${taskId}`,
            status: "running",
            createdAt: new Date().toISOString(),
            startedAt: new Date().toISOString(),
          });

          // Launch asynchronously inside dedicated worker process (never blocks HTTP caller)
          void orchestrator
            .runThreeAgentMission({
              sessionId,
              taskId,
              attemptId: dbAttempt.id,
              requestedMode,
              requireHumanApproval,
              injectBadPatch,
              simulateInterruption,
              signal: controller.signal,
            })
            .then((result) => {
              attempts.complete(
                dbAttempt.id,
                result.ok ? "completed" : result.status === "stopped" ? "cancelled" : "failed",
                result as unknown as Record<string, unknown>,
                result.error
              );
              logJson("info", "Worker mission attempt finished", {
                attemptId: dbAttempt.id,
                taskId,
                status: result.status,
                executionMode: result.executionMode,
              });
            })
            .catch((err) => {
              const msg = err instanceof Error ? err.message : "Unexpected worker error";
              attempts.complete(dbAttempt.id, "failed", undefined, msg);
              logJson("error", "Worker mission attempt crashed", {
                attemptId: dbAttempt.id,
                taskId,
                error: msg,
              });
            });

          return sendJson(res, 202, {
            accepted: true,
            dispatchedTo: "dedicated_worker",
            attemptId: dbAttempt.id,
            sessionId,
            taskId,
            status: "running",
          });
        }

        return sendJson(res, 404, { error: "Internal route not found." });
      }

      return sendJson(res, 404, { error: "Not found." });
    })();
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
