import {
  createDefaultNetwork,
  runAllAttacks,
  runBadWorkAttack,
  runFakeReviewsAttack,
  runImpersonationAttack,
  runThreeAgentMission,
  type AttackReport,
} from "@agentmesh/core";

const mode = process.argv[2] ?? "all";

function printDivider(title: string) {
  console.log("\n" + "=".repeat(72));
  console.log(`  ${title}`);
  console.log("=".repeat(72));
}

function printAttackReport(report: AttackReport) {
  printDivider(`${report.title}  [${report.stopped ? "STOPPED" : "BREACHED"}]`);
  console.log(`Attacker:         ${report.attackerName} (${report.attackerId})`);
  if (report.targetId) {
    console.log(`Target:           ${report.targetId}`);
  }
  console.log(`What they tried:  ${report.whatAttackerTried}`);
  console.log(`Network response: ${report.howNetworkResponded}`);
  console.log(
    `Reputation:       ${report.reputationBefore} -> ${report.reputationAfter} (${report.reputationDelta >= 0 ? "+" : ""}${report.reputationDelta})`
  );
  if (report.recoverySummary) {
    console.log(`Auto-Recovery:    ${report.recoverySummary}`);
  }
  console.log("\nSteps:");
  for (const step of report.steps) {
    console.log(`  [${step.outcome.toUpperCase()}] ${step.phase} (${step.actor})`);
    console.log(`    Attempt: ${step.attempt}`);
    console.log(`    Result:  ${step.detail}`);
  }
}

const network = createDefaultNetwork();

if (mode === "teamwork") {
  printDivider("AgentMesh · 3-Agent Teamwork Mission");
  const result = runThreeAgentMission(network);
  console.log(`Task:     ${result.title} (${result.taskId})`);
  console.log(`Status:   ${result.success ? "VERIFIED COMPLETE" : "FAILED"} (${result.durationMs}ms)`);
  console.log(`Team:     Scout=${result.scoutId} | Builder=${result.builderId} | Verifier=${result.verifierId}`);
  if (result.lease) {
    console.log(`JIT Lease: ${result.lease.id} [${result.lease.scopes.join(", ")}] -> ${result.lease.status}`);
  }
  console.log("\nExecution Steps:");
  for (const s of result.steps) {
    console.log(`  ${s.step}. [${s.status.toUpperCase()}] ${s.agentName}: ${s.title}`);
    console.log(`     ${s.detail}`);
  }
  console.log("\nVerification Checks:");
  for (const c of result.checks) {
    console.log(`  ${c.passed ? "PASS" : "FAIL"} ${c.id} · ${c.name} — ${c.detail}`);
  }
  const chain = network.verifyAuditChain();
  console.log(`\nAudit Ledger: ${chain.message}`);
} else if (mode === "impersonation") {
  printAttackReport(runImpersonationAttack(network));
} else if (mode === "fake-reviews") {
  printAttackReport(runFakeReviewsAttack(network));
} else if (mode === "bad-work") {
  printAttackReport(runBadWorkAttack(network));
} else if (mode === "all") {
  const reports = runAllAttacks(network);
  for (const r of reports) {
    printAttackReport(r);
  }
  const chain = network.verifyAuditChain();
  printDivider(`Audit Ledger Integrity: ${chain.valid ? "INTACT" : "BROKEN"}`);
  console.log(chain.message);
} else {
  console.error(`Unknown mode "${mode}". Use: teamwork | impersonation | fake-reviews | bad-work | all`);
  process.exit(1);
}
