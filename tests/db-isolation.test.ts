import { describe, expect, it } from "vitest";
import {
  agentKeys,
  agents,
  createDatabaseClient,
  eq,
  isDatabaseConfigured,
  receipts,
  sandboxSessions,
  tasks,
  workspaces,
} from "../packages/database/src/index.js";

const dbEnabled = isDatabaseConfigured(process.env);

describe.skipIf(!dbEnabled)("Phase 0.1 — Live Neon PostgreSQL connectivity & session isolation", () => {
  it("enforces cross-session foreign key isolation and duplicate receipt uniqueness in PostgreSQL", async () => {
    const db = createDatabaseClient(process.env.DATABASE_URL);
    const expiresAt = new Date(Date.now() + 3600_000);

    const [sessionA] = await db
      .insert(sandboxSessions)
      .values({ status: "active", emergencyStop: false, expiresAt })
      .returning();
    const [sessionB] = await db
      .insert(sandboxSessions)
      .values({ status: "active", emergencyStop: false, expiresAt })
      .returning();

    try {
      // 1. Create an agent inside Session A
      const [agentA] = await db
        .insert(agents)
        .values({
          sessionId: sessionA.id,
          handle: "@iso-scout-a",
          displayName: "Iso-Scout-A",
          ownerOrg: "Test Org",
          role: "Scanner",
          capabilities: ["scan-code"],
          declaredScopes: ["read:repo"],
        })
        .returning();

      expect(agentA.sessionId).toBe(sessionA.id);

      // 2. Same-session key insert succeeds
      await db.insert(agentKeys).values({
        sessionId: sessionA.id,
        agentId: agentA.id,
        keyId: `key-${sessionA.id.slice(0, 8)}`,
        publicKeyPem: "-----BEGIN PUBLIC KEY-----\nTEST\n-----END PUBLIC KEY-----",
        keyFingerprint: `fp-${sessionA.id.slice(0, 8)}`,
      });

      // 3. Cross-session key insert (Session B referencing Agent A) MUST fail at DB layer
      await expect(
        db.insert(agentKeys).values({
          sessionId: sessionB.id,
          agentId: agentA.id,
          keyId: `key-cross-${sessionB.id.slice(0, 8)}`,
          publicKeyPem: "-----BEGIN PUBLIC KEY-----\nCROSS\n-----END PUBLIC KEY-----",
          keyFingerprint: `fp-cross-${sessionB.id.slice(0, 8)}`,
        })
      ).rejects.toThrow();

      // 4. Duplicate receipt credit prevention MUST fail at DB layer
      const [taskA] = await db
        .insert(tasks)
        .values({
          sessionId: sessionA.id,
          title: "Isolation verification task",
          description: "Verify unique receipt constraint.",
          createdBy: "operator",
          requiredCapabilities: ["scan-code"],
        })
        .returning();

      const [wsA] = await db
        .insert(workspaces)
        .values({
          sessionId: sessionA.id,
          taskId: taskA.id,
          status: "verifying",
        })
        .returning();

      const receiptPayload = {
        sessionId: sessionA.id,
        taskId: taskA.id,
        workspaceId: wsA.id,
        workerAgentId: agentA.id,
        verifierAgentId: agentA.id,
        deliverableHash: "sha256:0123456789abcdef0123456789abcdef",
        passed: true,
        verifierSignature: "ed25519:sig-test",
        evidence: { checks: 3 },
      };

      await db.insert(receipts).values(receiptPayload);
      await expect(db.insert(receipts).values(receiptPayload)).rejects.toThrow();
    } finally {
      // Clean up temporary test sessions (cascades all child rows)
      await db.delete(sandboxSessions).where(eq(sandboxSessions.id, sessionA.id));
      await db.delete(sandboxSessions).where(eq(sandboxSessions.id, sessionB.id));
    }
  }, 30_000);
});
