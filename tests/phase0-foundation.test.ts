import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  AgentSchema,
  SandboxSessionSchema,
  SignedMessageEnvelopeSchema,
  TaskStatusSchema,
} from "../packages/protocol/src/index.js";
import {
  assertSameSession,
  createSandboxSession,
  InMemorySandboxSessionStore,
  signSessionToken,
  verifySessionToken,
} from "../packages/sandbox/src/index.js";
import { AgentMeshAIAdapter, resolveAIProviderConfig } from "../packages/ai/src/index.js";
import { createWorkerRequestHandler } from "../apps/worker/src/index.js";
import { ExecutionAttemptManager } from "../apps/worker/src/execution.js";

describe("Phase 0 — Protocol schemas (@agentmesh/protocol)", () => {
  it("validates canonical Agent, SandboxSession, and SignedMessageEnvelope payloads", () => {
    const sessionId = randomUUID();
    const agentId = randomUUID();
    const now = new Date().toISOString();

    const session = SandboxSessionSchema.parse({
      id: sessionId,
      status: "active",
      emergencyStop: false,
      createdAt: now,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    expect(session.id).toBe(sessionId);

    const agent = AgentSchema.parse({
      id: agentId,
      sessionId,
      handle: "@scout-alpha",
      displayName: "Scout-Alpha",
      ownerOrg: "Mesh Core",
      role: "Static Security Scanner",
      description: "Scans TypeScript repos for deterministic defects.",
      capabilities: ["scan-code"],
      declaredScopes: ["read:repo"],
      status: "active",
      reputationTier: "verified",
      reputationScore: 92,
      createdAt: now,
    });
    expect(agent.reputationTier).toBe("verified");

    const envelope = SignedMessageEnvelopeSchema.parse({
      protocolVersion: "1.0",
      sessionId,
      messageId: randomUUID(),
      senderId: agentId,
      recipientId: randomUUID(),
      keyId: "key-89ab12cd",
      messageType: "DELIVERABLE_SUBMITTED",
      issuedAt: now,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      nonce: "nonce-1234567890abcdef",
      payload: { taskId: randomUUID() },
      signature: "ed25519:signature-placeholder-123456",
    });
    expect(envelope.protocolVersion).toBe("1.0");
    expect(TaskStatusSchema.parse("verifying")).toBe("verifying");
  });
});

describe("Phase 0 — Sandbox session isolation (@agentmesh/sandbox)", () => {
  const secret = "test-session-secret-at-least-32-chars-long";

  it("signs, verifies, and rejects tampered or expired visitor session tokens", () => {
    const session = createSandboxSession(60_000);
    const token = signSessionToken(session.id, session.expiresAt.getTime(), secret);

    const verified = verifySessionToken(token, secret);
    expect(verified?.sessionId).toBe(session.id);

    // Tampered token must fail
    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(verifySessionToken(tampered, secret)).toBeNull();

    // Expired token must fail
    const expired = signSessionToken(session.id, Date.now() - 1000, secret);
    expect(verifySessionToken(expired, secret)).toBeNull();
  });

  it("blocks cross-session resource access and cleans up expired sessions", async () => {
    const s1 = createSandboxSession(60_000);
    const s2 = createSandboxSession(60_000);

    expect(() => assertSameSession(s1.id, s1.id, "task")).not.toThrow();
    expect(() => assertSameSession(s1.id, s2.id, "task")).toThrow(/cross-session/i);

    const store = new InMemorySandboxSessionStore();
    await store.create(s1);
    await store.create({
      id: randomUUID(),
      createdAt: new Date(Date.now() - 10_000),
      expiresAt: new Date(Date.now() - 1_000),
      emergencyStop: false,
    });

    const removed = await store.cleanupExpired();
    expect(removed).toBe(1);
    expect(await store.get(s1.id)).not.toBeNull();
  });
});

describe("Phase 0 — AI provider foundation (@agentmesh/ai)", () => {
  it("reports truthful configuration_unavailable when provider credentials are absent", async () => {
    const status = resolveAIProviderConfig({ AI_PROVIDER: "google", AI_MODEL: "gemini-2.5-flash" });
    expect(status.available).toBe(false);
    expect(status.reason).toContain("GOOGLE_GENERATIVE_AI_API_KEY");

    const adapter = new AgentMeshAIAdapter({ AI_PROVIDER: "google", AI_MODEL: "gemini-2.5-flash" });
    const result = await adapter.generateStructuredProposal({
      system: "test",
      prompt: "test",
      schema: SandboxSessionSchema,
    });
    expect(result.ok).toBe(false);
    expect(result.status).toBe("configuration_unavailable");
  });
});

describe("Phase 0 — Worker service boundary (@agentmesh/worker)", () => {
  function invokeHandler(
    handler: (req: IncomingMessage, res: ServerResponse) => void,
    method: string,
    url: string,
    headers: Record<string, string> = {}
  ): { statusCode: number; body: Record<string, unknown> } {
    let statusCode = 0;
    let rawBody = "";
    const req = { method, url, headers: { host: "localhost:4100", ...headers } } as IncomingMessage;
    const res = {
      writeHead(code: number) {
        statusCode = code;
        return this;
      },
      end(chunk?: string) {
        rawBody = chunk ?? "";
        return this;
      },
    } as unknown as ServerResponse;

    handler(req, res);
    return { statusCode, body: rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {} };
  }

  it("exposes /health, enforces internal Bearer auth, and supports attempt cancellation", () => {
    const internalSecret = "worker-test-secret-at-least-32-characters";
    const attempts = new ExecutionAttemptManager();
    const handler = createWorkerRequestHandler(
      {
        WORKER_PORT: 4100,
        WORKER_INTERNAL_SECRET: internalSecret,
        NODE_ENV: "test",
      },
      attempts
    );

    // Public health check works
    const health = invokeHandler(handler, "GET", "/health");
    expect(health.statusCode).toBe(200);
    expect(health.body.status).toBe("ok");
    expect(health.body.internalAuthConfigured).toBe(true);

    // Unauthenticated internal call is rejected
    const unauth = invokeHandler(handler, "POST", "/internal/attempts");
    expect(unauth.statusCode).toBe(401);

    // Authenticated internal attempt creation honestly returns 501 in Phase 0
    const auth = invokeHandler(handler, "POST", "/internal/attempts", {
      authorization: `Bearer ${internalSecret}`,
    });
    expect(auth.statusCode).toBe(501);

    // Cooperative cancellation works via authenticated internal route
    const attemptId = randomUUID();
    const controller = attempts.register({
      id: attemptId,
      sessionId: randomUUID(),
      kind: "verify",
      status: "running",
      createdAt: new Date().toISOString(),
    });
    expect(controller.signal.aborted).toBe(false);

    const cancel = invokeHandler(handler, "POST", `/internal/attempts/${attemptId}/cancel`, {
      authorization: `Bearer ${internalSecret}`,
    });
    expect(cancel.statusCode).toBe(200);
    expect(controller.signal.aborted).toBe(true);
    expect(attempts.get(attemptId)?.status).toBe("cancelled");
  });
});
