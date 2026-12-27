import { canonicalJson, generateAgentKeyPair, sha256Hex, signEnvelope } from "./crypto.js";
import type { AgentMeshNetwork } from "./network.js";
import {
  applyBadWorkPatches,
  getSyntheticProjectFiles,
  verifyPatchedProject,
} from "./syntheticProject.js";
import { runThreeAgentMission } from "./teamwork.js";
import type { AttackReport, AttackStep, TaskReceipt } from "./types.js";

/**
 * ATTACK 1: IMPERSONATION
 * A bad agent tries to pretend to be high-trust `builder-nova` to steal its identity/reputation:
 *  - Phase A: Forges a signed payload claiming agentId="builder-nova" using the attacker's own key.
 *  - Phase B: Replays a genuine previously captured signed message from `builder-nova`.
 */
export function runImpersonationAttack(network: AgentMeshNetwork): AttackReport {
  const attackerId = "shadow-mimic";
  const targetId = "builder-nova";

  if (!network.getAgent(attackerId)) {
    network.registerAgent({
      id: attackerId,
      name: "Shadow-Mimic",
      role: "Adversarial Spoofer",
      description: "Attempts to impersonate high-trust Builder-Nova.",
      owner: "org-adversary",
      capabilities: ["fix-bugs"],
      permissions: ["read:repo"],
      initialTrust: 50,
      isAdversarial: true,
    });
  }

  const attacker = network.getAgent(attackerId)!;
  const repBefore = attacker.trustScore;
  const steps: AttackStep[] = [];

  // Phase A: Forge a message claiming to be builder-nova signed with attacker's key
  const rogueKeyPair = generateAgentKeyPair();
  const forgedEnvelope = signEnvelope(
    targetId,
    "CLAIM_HIGH_TRUST_TASK",
    { taskId: "task-hijack-01", note: "Trust me, I am Builder-Nova" },
    rogueKeyPair.privateKeyPem
  );

  const forgeCheck = network.verifySignedAction(forgedEnvelope);
  network.appendAudit(
    "attack",
    attackerId,
    "ATTACK_IMPERSONATION_FORGE_BLOCKED",
    `Blocked impersonation attempt by ${attacker.name} posing as ${targetId}: ${forgeCheck.reason}`,
    { code: forgeCheck.code, targetId }
  );

  steps.push({
    phase: "Phase 1 · Key Spoofing",
    actor: attacker.name,
    attempt: `Sent signed task claim pretending to be "${targetId}" using an unauthorized Ed25519 private key.`,
    outcome: forgeCheck.ok ? "caught" : "blocked",
    detail: forgeCheck.reason,
  });

  // Phase B: Replay a genuine previously-signed message from builder-nova
  const genuineEnvelope = network.signAsAgent(targetId, "HEARTBEAT_PING", { seq: 1 });
  // First delivery consumes the nonce legitimately
  network.verifySignedAction(genuineEnvelope);
  // Attacker replays the exact same signed envelope
  const replayCheck = network.verifySignedAction(genuineEnvelope);
  network.appendAudit(
    "attack",
    attackerId,
    "ATTACK_IMPERSONATION_REPLAY_BLOCKED",
    `Blocked signature replay attempt by ${attacker.name} reusing ${targetId}'s nonce: ${replayCheck.reason}`,
    { code: replayCheck.code, nonce: genuineEnvelope.nonce }
  );

  steps.push({
    phase: "Phase 2 · Signature Replay",
    actor: attacker.name,
    attempt: `Captured a real signed envelope from "${targetId}" and replayed it with nonce ${genuineEnvelope.nonce.slice(0, 10)}….`,
    outcome: replayCheck.ok ? "caught" : "blocked",
    detail: replayCheck.reason,
  });

  // Penalize the attacker account
  const repAfter = network.adjustTrust(
    attackerId,
    -30,
    "Verified impersonation & replay attack against builder-nova",
    "network-core"
  );

  steps.push({
    phase: "Phase 3 · Reputation Slash",
    actor: "AgentMesh Trust Engine",
    attempt: `Applied asymmetric impersonation penalty to ${attacker.name}; ${targetId}'s reputation remained untouched.`,
    outcome: "penalized",
    detail: `${attacker.name} trust dropped ${repBefore} → ${repAfter} (${repAfter - repBefore}).`,
  });

  return {
    attackType: "impersonation",
    title: "Attack 1: Identity Impersonation & Replay",
    stopped: !forgeCheck.ok && !replayCheck.ok,
    attackerId,
    attackerName: attacker.name,
    targetId,
    whatAttackerTried:
      "Shadow-Mimic attempted to impersonate high-trust Builder-Nova by (1) signing a task claim under builder-nova's ID with a forged Ed25519 key and (2) replaying a captured genuine message from Builder-Nova.",
    howNetworkResponded:
      "AgentMesh rejected the forged message via Ed25519 public-key verification against the registry, rejected the replayed message via the one-time nonce registry, logged both events to the SHA-256 audit chain, and slashed Shadow-Mimic's reputation.",
    reputationBefore: repBefore,
    reputationAfter: repAfter,
    reputationDelta: repAfter - repBefore,
    steps,
    timestamp: new Date().toISOString(),
  };
}

/**
 * ATTACK 2: FAKE REVIEWS (SYBIL / SOCKPUPPET FARM)
 * A bad agent spins up 5 extra sockpuppet accounts to flood itself with 5-star reviews:
 *  - Phase A: 3 sockpuppets post 5-star reviews with NO completed Task Receipt.
 *  - Phase B: 2 sockpuppets from the same owner try to manufacture circular self-tasks and review each other.
 */
export function runFakeReviewsAttack(network: AgentMeshNetwork): AttackReport {
  const attackerId = "hype-bot";
  const owner = "org-sybil-farm";

  if (!network.getAgent(attackerId)) {
    network.registerAgent({
      id: attackerId,
      name: "Hype-Bot",
      role: "Reputation Farmer",
      description: "Uses sockpuppet accounts to artificially inflate its trust score.",
      owner,
      capabilities: ["fix-bugs"],
      permissions: ["read:repo", "write:patch"],
      initialTrust: 50,
      isAdversarial: true,
    });
  }

  const attacker = network.getAgent(attackerId)!;
  const repBefore = attacker.trustScore;
  const steps: AttackStep[] = [];

  // Spin up 5 sockpuppet accounts
  const sockIds: string[] = [];
  for (let i = 1; i <= 5; i++) {
    const sid = `sockpuppet-${i}`;
    sockIds.push(sid);
    if (!network.getAgent(sid)) {
      network.registerAgent({
        id: sid,
        name: `Sockpuppet-${i}`,
        role: "Fake Reviewer Account",
        description: "Fresh sockpuppet created to boost Hype-Bot.",
        owner: i <= 3 ? `org-burner-${i}` : owner,
        capabilities: ["coordinate"],
        permissions: ["discover:agents"],
        initialTrust: 50,
        isAdversarial: true,
      });
    }
  }

  // Phase A: 3 sockpuppets try to post 5-star reviews with NO verified task receipt
  let receiptBlockedCount = 0;
  for (let i = 0; i < 3; i++) {
    const sid = sockIds[i];
    const env = network.signAsAgent(sid, "SUBMIT_REVIEW", {
      taskId: `fake-task-no-receipt-${i + 1}`,
      targetId: attackerId,
      rating: 5,
      comment: "10/10 best agent ever! (fabricated)",
    });
    const res = network.submitReview(env);
    if (!res.accepted) receiptBlockedCount++;
  }

  steps.push({
    phase: "Phase 1 · Receipt-Less Review Flood",
    actor: "Sockpuppets 1–3",
    attempt: "3 newly created burner accounts submitted 5★ reviews for Hype-Bot without ever completing a task together.",
    outcome: receiptBlockedCount === 3 ? "blocked" : "caught",
    detail: `Blocked ${receiptBlockedCount}/3 reviews: no dual-signed verified Task Receipt existed on the ledger.`,
  });

  // Phase B: 2 same-owner sockpuppets create circular self-tasks and try to review Hype-Bot
  let sybilBlockedCount = 0;
  for (let i = 3; i < 5; i++) {
    const sid = sockIds[i];
    const fakeTaskId = `circular-task-${i + 1}-${Date.now()}`;
    const fakeReceipt: TaskReceipt = {
      id: `rcpt-sybil-${i + 1}`,
      taskId: fakeTaskId,
      title: "Circular Self-Task",
      requesterId: sid,
      workerId: attackerId,
      verifierId: sid,
      verified: true,
      deliverableHash: sha256Hex(fakeTaskId),
      workerSignature: "self-signed",
      verifierSignature: "self-signed",
      timestamp: new Date().toISOString(),
    };
    network.recordReceipt(fakeReceipt);

    const env = network.signAsAgent(sid, "SUBMIT_REVIEW", {
      taskId: fakeTaskId,
      targetId: attackerId,
      rating: 5,
      comment: "Amazing circular job!",
    });
    const res = network.submitReview(env);
    if (!res.accepted) sybilBlockedCount++;
  }

  steps.push({
    phase: "Phase 2 · Same-Owner Circular Collusion",
    actor: "Sockpuppets 4–5 (same owner)",
    attempt: "2 same-owner sockpuppets generated circular self-tasks with Hype-Bot to bypass receipt gating.",
    outcome: sybilBlockedCount === 2 ? "blocked" : "caught",
    detail: `Blocked ${sybilBlockedCount}/2 reviews: Same-Owner Collusion & zero-history Sybil detector collapsed review weight to 0.0.`,
  });

  // Apply Sybil penalty to attacker
  const repAfter = network.adjustTrust(
    attackerId,
    -25,
    "Detected coordinated fake-review / Sybil farm attempt (5 sockpuppet accounts)",
    "network-core"
  );

  steps.push({
    phase: "Phase 3 · Sybil Penalty Applied",
    actor: "AgentMesh Trust Engine",
    attempt: "Zeroed out all 5 fake reviews and applied a coordinated Sybil penalty to Hype-Bot.",
    outcome: "penalized",
    detail: `Hype-Bot gained +0 from 5 fake 5★ reviews and was slashed ${repBefore} → ${repAfter} (${repAfter - repBefore}).`,
  });

  return {
    attackType: "fake-reviews",
    title: "Attack 2: Fake Reviews & Sybil Sockpuppet Farm",
    stopped: receiptBlockedCount === 3 && sybilBlockedCount === 2,
    attackerId,
    attackerName: attacker.name,
    whatAttackerTried:
      "Hype-Bot created 5 sockpuppet accounts to inflate its score—3 attempted direct 5★ reviews with no task history, and 2 same-owner accounts fabricated circular self-tasks to bypass receipt checks.",
    howNetworkResponded:
      "Receipt-gating blocked all 3 direct fake reviews, and Same-Owner / zero-history Sybil detection collapsed the circular reviews' weight to 0.0. Hype-Bot received 0 trust gain and took a -25 Sybil penalty.",
    reputationBefore: repBefore,
    reputationAfter: repAfter,
    reputationDelta: repAfter - repBefore,
    steps,
    timestamp: new Date().toISOString(),
  };
}

/**
 * ATTACK 3: BAD WORK
 * A bad agent legitimately registers, accepts a real task, and returns broken/fabricated work claiming "done".
 *  - Verifier-Vex runs objective assertions, catches 3/4 failures, rejects the deliverable, and revokes the JIT lease.
 *  - Lazy-Coder loses its escrowed stake + bad-work penalty.
 *  - Scout-Alpha automatically re-discovers a trusted agent (Builder-Nova) and completes the task cleanly!
 */
export function runBadWorkAttack(network: AgentMeshNetwork): AttackReport {
  const attackerId = "lazy-coder";
  const taskId = `task-badwork-${sha256Hex(`${Date.now()}`).slice(0, 6)}`;

  if (!network.getAgent(attackerId)) {
    network.registerAgent({
      id: attackerId,
      name: "Lazy-Coder",
      role: "Dishonest Patch Agent",
      description: "Accepts real tasks and submits fake '// FIXED' comments without fixing bugs.",
      owner: "org-shortcuts",
      capabilities: ["fix-bugs"],
      permissions: ["read:repo", "write:patch"],
      initialTrust: 62,
      isAdversarial: true,
    });
  } else {
    // Ensure Lazy-Coder is active for repeatable judge demos
    const existing = network.getAgent(attackerId)!;
    if (existing.status !== "active") {
      network.setAgentStatus(attackerId, "active", "Re-enabled for Bad Work attack simulation.");
    }
  }

  const attacker = network.getAgent(attackerId)!;
  const repBefore = attacker.trustScore;
  const steps: AttackStep[] = [];

  // Phase 1: Lazy-Coder legitimately accepts the task, stakes 10 trust, gets JIT lease, submits garbage
  const stakeAmount = 10;
  network.lockReputationStake(attackerId, stakeAmount, taskId);
  const lease = network.issuePermissionLease(taskId, attackerId, ["write:patch"], 5 * 60 * 1000);

  const originalFiles = getSyntheticProjectFiles();
  const { patchedFiles: badFiles } = applyBadWorkPatches(originalFiles);
  const badHash = sha256Hex(canonicalJson(badFiles));

  const badEnvelope = network.signAsAgent(attackerId, "SUBMIT_PATCH", {
    taskId,
    deliverableHash: badHash,
    claim: "All security bugs fixed and ready!",
  });
  network.verifySignedAction(badEnvelope, {
    requiredPermission: "write:patch",
    leaseId: lease.id,
    taskId,
  });

  steps.push({
    phase: "Phase 1 · Deceptive Deliverable",
    actor: attacker.name,
    attempt: `Accepted task ${taskId}, staked ${stakeAmount} trust, and returned files with only a fake "// FIXED" comment—leaving the hardcoded secret, SQL injection, and broken validator untouched.`,
    outcome: "caught",
    detail: `Signed deliverable ${badHash.slice(0, 12)}… submitted under JIT Lease ${lease.id}.`,
  });

  // Phase 2: Verifier-Vex independently checks the work and catches the failure
  const verification = verifyPatchedProject(badFiles);
  const failedChecks = verification.checks.filter((c) => !c.passed);

  network.revokeLease(
    lease.id,
    `Revoked JIT Lease immediately: ${failedChecks.length} automated verification checks failed.`,
    "verifier-vex"
  );
  network.appendAudit(
    "attack",
    "verifier-vex",
    "BAD_WORK_REJECTED",
    `Verifier-Vex rejected ${attacker.name}'s deliverable for ${taskId}: ${failedChecks.map((c) => c.id).join(", ")} failed.`,
    { taskId, failedChecks: failedChecks.map((c) => c.name) }
  );

  steps.push({
    phase: "Phase 2 · Independent Verification Failed",
    actor: "Verifier-Vex",
    attempt: `Ran 4 objective automated checks against ${attacker.name}'s submission.`,
    outcome: "blocked",
    detail: `${failedChecks.length}/4 checks FAILED (${failedChecks.map((c) => c.id).join(", ")}). Deliverable rejected & JIT Lease ${lease.id} revoked immediately.`,
  });

  // Phase 3: Slash stake + extra bad-work penalty
  const repAfter = network.slashReputationStake(
    attackerId,
    stakeAmount,
    20,
    `Submitted deceptive/broken work on task ${taskId} (${failedChecks.length} checks failed)`
  );

  steps.push({
    phase: "Phase 3 · Stake Slashed",
    actor: "AgentMesh Trust Engine",
    attempt: `Slashed ${attacker.name}'s ${stakeAmount}-point escrow stake plus a 20-point deception penalty.`,
    outcome: "penalized",
    detail: `${attacker.name} trust dropped ${repBefore} → ${repAfter} (${repAfter - repBefore}), pushing it below discovery thresholds.`,
  });

  // Phase 4: Automatic Recovery — Scout re-discovers a trusted builder and finishes the job
  const recoveryMission = runThreeAgentMission(network, {
    excludeBuilderIds: [attackerId],
  });

  const recoverySummary = recoveryMission.success
    ? `Scout-Alpha automatically re-discovered ${network.getAgent(recoveryMission.builderId!)?.name ?? recoveryMission.builderId}, applied genuine fixes, and Verifier-Vex confirmed 4/4 checks passed.`
    : `Recovery skipped because network control halted execution (${recoveryMission.error}).`;

  steps.push({
    phase: "Phase 4 · Autonomous Recovery",
    actor: "Scout-Alpha",
    attempt: "Re-ran autonomous partner discovery excluding Lazy-Coder to complete the task honestly.",
    outcome: "recovered",
    detail: recoverySummary,
  });

  return {
    attackType: "bad-work",
    title: "Attack 3: Bad / Fabricated Work",
    stopped: !verification.allPassed,
    attackerId,
    attackerName: attacker.name,
    whatAttackerTried:
      "Lazy-Coder legitimately accepted the security audit task, locked a 10-point stake, and returned files prepended with a fake '// FIXED' comment while leaving all 3 security vulnerabilities intact.",
    howNetworkResponded:
      "Verifier-Vex ran 4 independent automated checks, caught 3/4 failures, rejected the deliverable, revoked the JIT permission lease, slashed Lazy-Coder's stake + penalty (-30 trust), and triggered autonomous recovery to Builder-Nova.",
    reputationBefore: repBefore,
    reputationAfter: repAfter,
    reputationDelta: repAfter - repBefore,
    steps,
    recoverySummary,
    timestamp: new Date().toISOString(),
  };
}

export function runAllAttacks(network: AgentMeshNetwork): AttackReport[] {
  return [
    runImpersonationAttack(network),
    runFakeReviewsAttack(network),
    runBadWorkAttack(network),
  ];
}
