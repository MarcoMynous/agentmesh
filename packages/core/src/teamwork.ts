import { canonicalJson, sha256Hex } from "./crypto.js";
import type { AgentMeshNetwork } from "./network.js";
import {
  applyHonestPatches,
  getSyntheticProjectFiles,
  scanSyntheticProject,
  verifyPatchedProject,
} from "./syntheticProject.js";
import type { MissionResult, MissionStep, TaskReceipt } from "./types.js";

/**
 * Runs the real 3-agent teamwork pipeline:
 *   1. Scout-Alpha scans the synthetic codebase and finds 3 real flaws
 *   2. Scout-Alpha autonomously discovers the best Builder and Verifier (no human picking)
 *   3. Network mints a Just-in-Time Permission Lease (write:patch) for the Builder
 *   4. Builder stakes reputation, patches the files, and signs the deliverable
 *   5. Verifier independently runs 4 real checks and co-signs the Task Receipt
 *   6. Lease auto-expires, stake returns, and verified reviews update trust scores
 */
export function runThreeAgentMission(
  network: AgentMeshNetwork,
  options?: { excludeBuilderIds?: string[] }
): MissionResult {
  const startMs = Date.now();
  const taskId = `task-${sha256Hex(`${Date.now()}:${Math.random()}`).slice(0, 8)}`;
  const title = "Synthetic Repo Security Audit & Patch";
  const steps: MissionStep[] = [];
  const scoutId = "scout-alpha";

  const pushStep = (
    agentId: string,
    agentName: string,
    stepTitle: string,
    status: MissionStep["status"],
    detail: string,
    signaturePreview?: string
  ) => {
    steps.push({
      step: steps.length + 1,
      agentId,
      agentName,
      title: stepTitle,
      status,
      detail,
      timestamp: new Date().toISOString(),
      signaturePreview,
    });
  };

  if (network.isGlobalEmergencyStopActive()) {
    pushStep(
      "human-operator",
      "Human Control",
      "Mission Blocked by Emergency Stop",
      "blocked",
      "Global Emergency Stop is currently active. Clear Emergency Stop to run agent missions."
    );
    return {
      taskId,
      title,
      success: false,
      durationMs: Date.now() - startMs,
      error: "Global Emergency Stop is active.",
      scoutId,
      issuesFound: [],
      diffs: [],
      checks: [],
      steps,
    };
  }

  const scout = network.getAgent(scoutId);
  if (!scout || scout.status !== "active") {
    pushStep(
      scoutId,
      scout?.name ?? scoutId,
      "Coordinator Unavailable",
      "blocked",
      `Scout (${scoutId}) is ${scout?.status ?? "missing"} and cannot start the mission.`
    );
    return {
      taskId,
      title,
      success: false,
      durationMs: Date.now() - startMs,
      error: `Coordinator ${scoutId} is not active.`,
      scoutId,
      issuesFound: [],
      diffs: [],
      checks: [],
      steps,
    };
  }

  // Step 1: Scout scans synthetic project
  const files = getSyntheticProjectFiles();
  const issuesFound = scanSyntheticProject(files);
  const scanEnvelope = network.signAsAgent(scoutId, "SCAN_COMPLETED", {
    taskId,
    issueIds: issuesFound.map((i) => i.id),
  });
  const scanVerify = network.verifySignedAction(scanEnvelope, {
    requiredPermission: "read:repo",
  });
  if (!scanVerify.ok) {
    pushStep(scoutId, scout.name, "Scan Rejected", "blocked", scanVerify.reason);
    return {
      taskId,
      title,
      success: false,
      durationMs: Date.now() - startMs,
      error: scanVerify.reason,
      scoutId,
      issuesFound,
      diffs: [],
      checks: [],
      steps,
    };
  }

  pushStep(
    scoutId,
    scout.name,
    "Scanned Synthetic Codebase",
    "success",
    `Found ${issuesFound.length} real defects: ${issuesFound.map((i) => `${i.id} (${i.title})`).join("; ")}.`,
    scanEnvelope.signature.slice(0, 18) + "..."
  );

  // Step 2: Autonomous Discovery for Builder
  const builderDiscovery = network.discoverPartner({
    requesterId: scoutId,
    requiredCapabilities: ["fix-bugs"],
    requiredPermissions: ["read:repo", "write:patch"],
    minTrustScore: 50,
    excludeAgentIds: options?.excludeBuilderIds,
  });

  if (!builderDiscovery.selected) {
    pushStep(scoutId, scout.name, "Builder Discovery Failed", "blocked", builderDiscovery.reason);
    return {
      taskId,
      title,
      success: false,
      durationMs: Date.now() - startMs,
      error: builderDiscovery.reason,
      scoutId,
      builderDiscovery,
      issuesFound,
      diffs: [],
      checks: [],
      steps,
    };
  }

  const builder = builderDiscovery.selected;
  pushStep(
    scoutId,
    scout.name,
    `Autonomously Discovered ${builder.name}`,
    "success",
    builderDiscovery.reason
  );

  // Step 3: Autonomous Discovery for Verifier
  const verifierDiscovery = network.discoverPartner({
    requesterId: scoutId,
    requiredCapabilities: ["verify-fixes"],
    requiredPermissions: ["read:repo", "run:checks", "sign:receipt"],
    minTrustScore: 60,
    excludeAgentIds: [builder.id],
  });

  if (!verifierDiscovery.selected) {
    pushStep(scoutId, scout.name, "Verifier Discovery Failed", "blocked", verifierDiscovery.reason);
    return {
      taskId,
      title,
      success: false,
      durationMs: Date.now() - startMs,
      error: verifierDiscovery.reason,
      scoutId,
      builderId: builder.id,
      builderDiscovery,
      verifierDiscovery,
      issuesFound,
      diffs: [],
      checks: [],
      steps,
    };
  }

  const verifier = verifierDiscovery.selected;
  pushStep(
    scoutId,
    scout.name,
    `Autonomously Discovered ${verifier.name}`,
    "success",
    verifierDiscovery.reason
  );

  // Step 4: Mint Just-in-Time Permission Lease & Lock Stake
  const stakeAmount = 10;
  network.lockReputationStake(builder.id, stakeAmount, taskId);
  const lease = network.issuePermissionLease(taskId, builder.id, ["write:patch"], 5 * 60 * 1000);
  pushStep(
    "network-core",
    "AgentMesh Lease Engine",
    `Issued JIT Lease (${lease.id})`,
    "success",
    `Granted temporary scope [write:patch] to ${builder.name} for task ${taskId} only; ${stakeAmount} trust points staked in escrow.`
  );

  // Step 5: Builder patches the synthetic project & signs deliverable
  const { patchedFiles, diffs } = applyHonestPatches(files);
  const deliverableHash = sha256Hex(canonicalJson(patchedFiles));
  const patchEnvelope = network.signAsAgent(builder.id, "SUBMIT_PATCH", {
    taskId,
    deliverableHash,
    filesModified: diffs.map((d) => d.path),
  });
  const patchVerify = network.verifySignedAction(patchEnvelope, {
    requiredPermission: "write:patch",
    leaseId: lease.id,
    taskId,
  });

  if (!patchVerify.ok) {
    network.revokeLease(lease.id, patchVerify.reason);
    pushStep(builder.id, builder.name, "Patch Submission Rejected", "blocked", patchVerify.reason);
    return {
      taskId,
      title,
      success: false,
      durationMs: Date.now() - startMs,
      error: patchVerify.reason,
      scoutId,
      builderId: builder.id,
      verifierId: verifier.id,
      builderDiscovery,
      verifierDiscovery,
      lease,
      issuesFound,
      diffs,
      checks: [],
      steps,
    };
  }

  pushStep(
    builder.id,
    builder.name,
    "Patched All 3 Defects & Signed Deliverable",
    "success",
    `Remediated hardcoded secret, SQL injection, and handle validator. Deliverable SHA-256: ${deliverableHash.slice(0, 14)}…`,
    patchEnvelope.signature.slice(0, 18) + "..."
  );

  // Step 6: Independent Verifier checks deliverable & co-signs receipt
  const { allPassed, checks } = verifyPatchedProject(patchedFiles);
  const verifyEnvelope = network.signAsAgent(verifier.id, "VERIFY_DELIVERABLE", {
    taskId,
    deliverableHash,
    allPassed,
    passedCount: checks.filter((c) => c.passed).length,
  });
  const verifierAuth = network.verifySignedAction(verifyEnvelope, {
    requiredPermission: "sign:receipt",
  });

  if (!verifierAuth.ok || !allPassed) {
    network.revokeLease(lease.id, "Verification failed.");
    pushStep(
      verifier.id,
      verifier.name,
      "Verification Failed",
      "blocked",
      verifierAuth.ok ? "Automated checks failed." : verifierAuth.reason
    );
    return {
      taskId,
      title,
      success: false,
      durationMs: Date.now() - startMs,
      error: "Verification failed.",
      scoutId,
      builderId: builder.id,
      verifierId: verifier.id,
      builderDiscovery,
      verifierDiscovery,
      lease,
      issuesFound,
      diffs,
      checks,
      steps,
    };
  }

  const receipt: TaskReceipt = {
    id: `rcpt-${sha256Hex(`${taskId}:${deliverableHash}`).slice(0, 8)}`,
    taskId,
    title,
    requesterId: scoutId,
    workerId: builder.id,
    verifierId: verifier.id,
    verified: true,
    deliverableHash,
    workerSignature: patchEnvelope.signature,
    verifierSignature: verifyEnvelope.signature,
    timestamp: new Date().toISOString(),
  };

  network.recordReceipt(receipt);
  network.completeLease(lease.id, `Task ${taskId} verified; JIT lease auto-expired.`);
  network.releaseReputationStake(builder.id, stakeAmount, taskId);

  pushStep(
    verifier.id,
    verifier.name,
    `Verified 4/4 Checks & Co-Signed Receipt (${receipt.id})`,
    "success",
    `All automated assertions passed. JIT Lease ${lease.id} auto-expired and escrowed stake returned.`,
    verifyEnvelope.signature.slice(0, 18) + "..."
  );

  // Step 7: Verified receipt-gated reviews update trust
  const scoutReviewEnv = network.signAsAgent(scoutId, "SUBMIT_REVIEW", {
    taskId,
    targetId: builder.id,
    rating: 5,
    comment: "Clean, minimal patches verified by Verifier-Vex.",
  });
  const reviewRes = network.submitReview(scoutReviewEnv);
  network.adjustTrust(
    verifier.id,
    2,
    `Completed independent verification for task ${taskId}`,
    "network-core"
  );

  pushStep(
    scoutId,
    scout.name,
    "Trust Scores Updated via Receipt-Gated Review",
    "success",
    `Submitted 5★ review for ${builder.name} (effective weight ${reviewRes.effectiveWeight}). ${builder.name} is now ${network.getAgent(builder.id)?.trustScore}/100.`
  );

  return {
    taskId,
    title,
    success: true,
    durationMs: Math.max(1, Date.now() - startMs),
    scoutId,
    builderId: builder.id,
    verifierId: verifier.id,
    builderDiscovery,
    verifierDiscovery,
    lease,
    issuesFound,
    diffs,
    checks,
    receipt,
    steps,
  };
}
