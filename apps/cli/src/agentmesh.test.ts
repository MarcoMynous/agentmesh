import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AgentMeshNetwork,
  createDefaultNetwork,
  runBadWorkAttack,
  runFakeReviewsAttack,
  runImpersonationAttack,
  runThreeAgentMission,
} from "@agentmesh/core";

describe("AgentMesh Core Protocol", () => {
  it("completes the real 3-agent teamwork mission with autonomous discovery and JIT lease", () => {
    const net = createDefaultNetwork();
    const res = runThreeAgentMission(net);

    assert.equal(res.success, true);
    assert.equal(res.scoutId, "scout-alpha");
    assert.equal(res.builderId, "builder-nova"); // Higher trust (88) than builder-rookie (56)
    assert.equal(res.verifierId, "verifier-vex");
    assert.equal(res.issuesFound.length, 3);
    assert.equal(res.checks.length, 4);
    assert.equal(res.checks.every((c) => c.passed), true);
    assert.equal(res.lease?.status, "expired");
    assert.ok(res.receipt?.verified);
    assert.equal(net.verifyAuditChain().valid, true);
  });

  it("blocks Attack 1 (Impersonation & Replay) and slashes attacker reputation", () => {
    const net = createDefaultNetwork();
    const novaBefore = net.getAgent("builder-nova")!.trustScore;
    const report = runImpersonationAttack(net);

    assert.equal(report.stopped, true);
    assert.ok(report.reputationAfter < report.reputationBefore);
    assert.equal(net.getAgent("builder-nova")!.trustScore, novaBefore);
    assert.equal(net.verifyAuditChain().valid, true);
  });

  it("blocks Attack 2 (Fake Reviews / Sybil Farm) with zero score gain and Sybil penalty", () => {
    const net = createDefaultNetwork();
    const report = runFakeReviewsAttack(net);

    assert.equal(report.stopped, true);
    assert.ok(report.reputationAfter < report.reputationBefore);
    assert.equal(net.verifyAuditChain().valid, true);
  });

  it("catches Attack 3 (Bad Work), slashes stake, revokes lease, and recovers autonomously", () => {
    const net = createDefaultNetwork();
    const report = runBadWorkAttack(net);

    assert.equal(report.stopped, true);
    assert.ok(report.reputationAfter < report.reputationBefore);
    assert.ok(report.recoverySummary?.includes("Builder-Nova"));
    assert.equal(net.verifyAuditChain().valid, true);
  });

  it("enforces Human Kill Switch and Global Emergency Stop immediately", () => {
    const net = createDefaultNetwork();

    // Pause builder-nova: discovery should automatically route to builder-rookie
    net.setAgentStatus("builder-nova", "paused", "Human test pause");
    const rerouted = runThreeAgentMission(net);
    assert.equal(rerouted.success, true);
    assert.equal(rerouted.builderId, "builder-rookie");

    // Global emergency stop halts missions completely
    net.setGlobalEmergencyStop(true, "Emergency drill");
    const halted = runThreeAgentMission(net);
    assert.equal(halted.success, false);
    assert.match(halted.error ?? "", /Emergency Stop/i);
  });

  it("detects tampering in the SHA-256 hash-chained audit ledger", () => {
    const net = createDefaultNetwork();
    runThreeAgentMission(net);
    const entries = net.getAuditLog();
    assert.equal(net.verifyAuditChain(entries).valid, true);

    // Tamper with a middle entry's reason
    const tampered = entries.map((e, idx) =>
      idx === 2 ? { ...e, reason: "TAMPERED REASON" } : e
    );
    const check = net.verifyAuditChain(tampered);
    assert.equal(check.valid, false);
    assert.equal(check.brokenAtIndex, 2);
  });

  it("round-trips network state cleanly through snapshot serialization for Vercel serverless", () => {
    const net = createDefaultNetwork();
    runThreeAgentMission(net);
    const snap = net.exportSnapshot();
    const restored = AgentMeshNetwork.fromSnapshot(snap);

    assert.equal(restored.listAgents().length, net.listAgents().length);
    assert.equal(restored.getAuditLog().length, net.getAuditLog().length);
    assert.equal(restored.verifyAuditChain().valid, true);
  });
});
