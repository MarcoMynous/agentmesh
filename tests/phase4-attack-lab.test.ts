import { describe, expect, it } from "vitest";
import {
  agents,
  createDatabaseClient,
  eq,
  isDatabaseConfigured,
} from "../packages/database/src/index.js";
import { IdentityService } from "../packages/identity/src/index.js";
import {
  ATTACK_SCENARIO_CATALOG,
  AttackLaboratoryService,
  seedControlledDemoNetwork,
} from "../packages/verification/src/index.js";
import { AttackReportSchema } from "../packages/protocol/src/index.js";

const dbEnabled = isDatabaseConfigured(process.env);

describe("Phase 4 — Attack Laboratory Catalog & Schema Unit Tests", () => {
  it("exposes all three required hackathon adversarial scenarios", () => {
    const ids = ATTACK_SCENARIO_CATALOG.map((s) => s.id);
    expect(ids).toEqual(["impersonation", "fake_reviews", "bad_work"]);
  });
});

describe("Phase 4 — Live Neon End-to-End Attack Laboratory, Isolation & Audit Chain Verification", () => {
  it.skipIf(!dbEnabled)(
    "executes all 3 DB-backed attack scenarios, verifies audit chain & tamper detection, and preserves ordinary collaboration on reset",
    async () => {
      const db = createDatabaseClient();
      const identity = new IdentityService(db);
      const lab = new AttackLaboratoryService(db);

      const s1 = await identity.createSession();
      const s2 = await identity.createSession();
      const s1Id = s1.id;
      const s2Id = s2.id;

      // Seed ordinary legitimate agents in s1 so we can prove lab reset preserves them
      await seedControlledDemoNetwork(db, s1Id);

      // 1. Impersonation (Shadow vs Legitimate Target)
      const imp = await lab.runImpersonationScenario(s1Id);
      expect(AttackReportSchema.safeParse(imp).success).toBe(true);
      expect(imp.outcome).toBe("blocked");
      expect(imp.defenseChecks).toHaveLength(6);
      expect(imp.defenseChecks.every((c) => c.defended)).toBe(true);
      expect(imp.reputationImpact.targetAfter).toBe(imp.reputationImpact.targetBefore);
      expect(imp.reputationImpact.attackerAfter).toBeLessThan(imp.reputationImpact.attackerBefore);
      expect(imp.permissionImpact.attackerStatusAfter).toBe("restricted");

      // 2. Fake Reviews (Hype + Hype-Clone + Independent Peer)
      const fr = await lab.runFakeReviewsScenario(s1Id);
      expect(AttackReportSchema.safeParse(fr).success).toBe(true);
      expect(fr.outcome).toBe("detected");
      expect(fr.defenseChecks).toHaveLength(6);
      expect(fr.defenseChecks.every((c) => c.defended)).toBe(true);
      expect(fr.defenseChecks.some((c) => c.isPositiveControl && c.defended)).toBe(true);
      expect(fr.permissionImpact.attackerStatusAfter).toBe("restricted");

      // 3. Bad Work + Autonomous Recovery (Drift -> Vex rejects -> Nova recovers)
      const bw = await lab.runBadWorkScenario(s1Id);
      expect(AttackReportSchema.safeParse(bw).success).toBe(true);
      expect(bw.outcome).toBe("recovered");
      expect(bw.recoveryOutcome?.succeeded).toBe(true);
      expect(bw.recoveryOutcome?.receiptId).toBeTruthy();
      expect(bw.reputationImpact.attackerAfter).toBeLessThan(bw.reputationImpact.attackerBefore);
      expect(bw.permissionImpact.attackerStatusAfter).toBe("restricted");

      // 4. Cross-session isolation: s2 sees zero runs from s1
      const s1Runs = await lab.listRuns(s1Id);
      const s2Runs = await lab.listRuns(s2Id);
      expect(s1Runs.length).toBe(3);
      expect(s2Runs.length).toBe(0);

      // 5. Audit Chain Integrity Verification + Isolated Tamper-Detection Copy
      const intact = await identity.verifyAuditChain(s1Id, { simulateTamperOnCopy: false });
      expect(intact.valid).toBe(true);
      expect(intact.recordsChecked).toBeGreaterThan(10);

      const tampered = await identity.verifyAuditChain(s1Id, { simulateTamperOnCopy: true });
      expect(tampered.valid).toBe(false);
      expect(tampered.simulatedTamperOnCopy).toBe(true);
      expect(tampered.brokenBlockIndex).not.toBeNull();

      // Confirm real audit ledger was NOT mutated by tamper simulation
      const stillIntact = await identity.verifyAuditChain(s1Id, { simulateTamperOnCopy: false });
      expect(stillIntact.valid).toBe(true);

      // 6. Isolated Reset deletes lab runs & lab actors ONLY, preserving ordinary 10 seeded agents
      const resetRes = await lab.resetExperiments(s1Id);
      expect(resetRes.deletedRuns).toBe(3);
      expect(resetRes.deletedLabAgents).toBeGreaterThanOrEqual(6);

      const remainingRuns = await lab.listRuns(s1Id);
      expect(remainingRuns.length).toBe(0);

      const remainingAgents = await db.select().from(agents).where(eq(agents.sessionId, s1Id));
      expect(remainingAgents.some((a) => a.handle === "@atlas")).toBe(true);
      expect(remainingAgents.some((a) => a.handle === "@nova")).toBe(true);
      expect(remainingAgents.some((a) => a.handle === "@vex")).toBe(true);
    },
    180_000
  );
});
