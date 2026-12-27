import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  BASELINE_FIXTURE_FILES,
  CollaborationOrchestrator,
  DELIBERATELY_BAD_PATCH_FILES,
  evaluateRepositoryAuditFixture,
  HONEST_PATCHED_FILES,
  KEYWORD_SPOOF_PATCH_FILES,
  renderRepositoryAuditFiles,
  seedControlledDemoNetwork,
  HONEST_POLICY_SPEC,
} from "../packages/verification/src/index.js";
import {
  createDatabaseClient,
  eq,
  executionAttempts,
  isDatabaseConfigured,
  tasks,
} from "../packages/database/src/index.js";
import { IdentityService } from "../packages/identity/src/index.js";
import { createWorkerServer } from "../apps/worker/src/index.js";

const dbEnabled = isDatabaseConfigured(process.env);

describe("Phase 2.1 — Genuine Behavioral Verification & Anti-Spoofing", () => {
  it("fails all 4 behavioral suites on baseline fixture (26 vectors)", () => {
    const res = evaluateRepositoryAuditFixture(BASELINE_FIXTURE_FILES);
    expect(res.passed).toBe(false);
    expect(res.checks).toHaveLength(4);
    expect(res.checks.every((c) => !c.passed)).toBe(true);
  });

  it("passes all 4 behavioral suites (26/26 vectors) on genuinely fixed policy", () => {
    const res = evaluateRepositoryAuditFixture(HONEST_PATCHED_FILES);
    expect(res.passed).toBe(true);
    expect(res.checks.every((c) => c.passed)).toBe(true);
    expect(res.checks[0].detail).toContain("8/8");
    expect(res.checks[1].detail).toContain("7/7");
    expect(res.checks[2].detail).toContain("6/6");
    expect(res.checks[3].detail).toContain("5/5");
  });

  it("rejects malicious keyword-spoofing and misleading comments when behavior is defective", () => {
    const spoofRes = evaluateRepositoryAuditFixture(KEYWORD_SPOOF_PATCH_FILES);
    expect(spoofRes.passed).toBe(false);
    expect(spoofRes.checks.every((c) => !c.passed)).toBe(true);

    const badRes = evaluateRepositoryAuditFixture(DELIBERATELY_BAD_PATCH_FILES);
    expect(badRes.passed).toBe(false);
  });

  it("catches subtle single-boundary regressions (e.g. allowAtLimit=true or minSecretLength=31)", () => {
    const subtleRegression = renderRepositoryAuditFiles({
      ...HONEST_POLICY_SPEC,
      rateLimiter: { ...HONEST_POLICY_SPEC.rateLimiter, allowAtLimit: true },
      configValidator: { ...HONEST_POLICY_SPEC.configValidator, minSecretLength: 31 },
    });
    const res = evaluateRepositoryAuditFixture(subtleRegression);
    expect(res.passed).toBe(false);
    expect(res.checks.find((c) => c.id === "chk-auth-isolation")?.passed).toBe(true);
    expect(res.checks.find((c) => c.id === "chk-rate-boundary")?.passed).toBe(false);
    expect(res.checks.find((c) => c.id === "chk-config-port")?.passed).toBe(true);
    expect(res.checks.find((c) => c.id === "chk-config-secret-tls")?.passed).toBe(false);
  });

  it("rejects arbitrary unvalidated code missing canonical POLICY_SPEC", () => {
    const res = evaluateRepositoryAuditFixture({
      "src/authPolicy.ts": "export function canModifyResource() { return true; }",
      "src/rateLimiter.ts": "export function isWithinRateLimit() { return true; }",
      "src/configValidator.ts": "export function validateServiceConfig() { return { valid: true, errors: [] }; }",
    });
    expect(res.passed).toBe(false);
    expect(res.checks.every((c) => !c.passed)).toBe(true);
  });
});

describe("Phase 2.1 — Dedicated Worker Boundary, Stale Sweeping & Live AI Honesty", () => {
  it("enforces worker internal auth (401), exposes phase 2.1 health (200), and handles cancellation", async () => {
    const secret = "test-worker-secret-0123456789abcdef";
    const { server } = createWorkerServer({
      WORKER_PORT: 0,
      WORKER_INTERNAL_SECRET: secret,
      NODE_ENV: "test",
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const health = await fetch(`${base}/health`);
      expect(health.status).toBe(200);
      const hBody = (await health.json()) as { status: string; phase: string };
      expect(hBody.status).toBe("ok");
      expect(hBody.phase).toBe("2.1-collaboration-worker");

      const unauth = await fetch(`${base}/internal/attempts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: randomUUID(), taskId: randomUUID() }),
      });
      expect(unauth.status).toBe(401);

      const badPayload = await fetch(`${base}/internal/attempts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({ sessionId: "not-a-uuid" }),
      });
      expect(badPayload.status).toBe(dbEnabled ? 400 : 503);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it.skipIf(!dbEnabled)(
    "sweeps stale running attempts, refuses unconfigured live_ai honestly, and isolates sessions on live Neon",
    async () => {
      const db = createDatabaseClient();
      const identity = new IdentityService(db);
      const orchestrator = new CollaborationOrchestrator(db);

      const s1 = await identity.createSession();
      const s2 = await identity.createSession();
      const s1Id = s1.id;
      const s2Id = s2.id;

      await seedControlledDemoNetwork(db, s1Id);

      const [t1] = await db
        .insert(tasks)
        .values({
          sessionId: s1Id,
          title: "Phase 2.1 Stale & Isolation Verification",
          description: "Verify stale sweeping, live_ai honesty, and cross-session isolation.",
          createdBy: "operator:test",
          requiredCapabilities: ["fix-bugs", "audit-security"],
          minReputationTier: "established",
          status: "open",
        })
        .returning();

      // 1. Cross-session isolation: s2 cannot execute s1's task
      const crossRes = await orchestrator.runThreeAgentMission({
        sessionId: s2Id,
        taskId: t1.id,
        requestedMode: "deterministic_fixture",
      });
      expect(crossRes.ok).toBe(false);
      expect(crossRes.error).toContain("not found");

      // 2. Requesting live_ai when unconfigured fails honestly (never silently falls back)
      if (!process.env.AI_PROVIDER) {
        const liveReq = await orchestrator.runThreeAgentMission({
          sessionId: s1Id,
          taskId: t1.id,
          requestedMode: "live_ai",
        });
        expect(liveReq.ok).toBe(false);
        expect(liveReq.status).toBe("blocked");
      }

      // 3. Stale attempt sweeping: insert an artificially stale running attempt (10 min old)
      const [staleRow] = await db
        .insert(executionAttempts)
        .values({
          sessionId: s1Id,
          kind: `mission:${t1.id}`,
          status: "running",
          startedAt: new Date(Date.now() - 600_000),
        })
        .returning();

      const sweptCount = await orchestrator.sweepStaleAttempts(s1Id, t1.id, 60_000);
      expect(sweptCount).toBe(1);

      const [updatedStale] = await db
        .select()
        .from(executionAttempts)
        .where(eq(executionAttempts.id, staleRow.id))
        .limit(1);
      expect(updatedStale.status).toBe("timed_out");
    },
    60_000
  );
});
