import { NextResponse } from "next/server";
import {
  AgentMeshNetwork,
  createEmptyNetwork,
  createSampleNetwork,
  runAllAttacks,
  runBadWorkAttack,
  runFakeReviewsAttack,
  runImpersonationAttack,
  runThreeAgentMission,
  type AgentStatus,
  type Capability,
  type NetworkSnapshot,
  type PermissionScope,
} from "@agentmesh/core";

export const dynamic = "force-dynamic";

function hydrateNetwork(snapshot?: NetworkSnapshot): AgentMeshNetwork {
  if (snapshot && snapshot.version === 1 && Array.isArray(snapshot.agents)) {
    return AgentMeshNetwork.fromSnapshot(snapshot);
  }
  return createEmptyNetwork();
}

export async function GET() {
  const network = createEmptyNetwork();
  return NextResponse.json({
    snapshot: network.exportSnapshot(),
    chainVerification: network.verifyAuditChain(),
  });
}

type ActionRequest = {
  snapshot?: NetworkSnapshot;
  action:
    | "reset"
    | "load-sample"
    | "run-mission"
    | "run-attack"
    | "run-all-attacks"
    | "set-agent-status"
    | "set-emergency-stop"
    | "register-agent"
    | "verify-chain"
    | "simulate-tamper";
  payload?: Record<string, unknown>;
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ActionRequest;

    if (body.action === "reset") {
      const fresh = createEmptyNetwork();
      return NextResponse.json({
        snapshot: fresh.exportSnapshot(),
        chainVerification: fresh.verifyAuditChain(),
      });
    }

    if (body.action === "load-sample") {
      const sample = createSampleNetwork();
      return NextResponse.json({
        snapshot: sample.exportSnapshot(),
        chainVerification: sample.verifyAuditChain(),
      });
    }

    const network = hydrateNetwork(body.snapshot);

    switch (body.action) {
      case "run-mission": {
        const mission = runThreeAgentMission(network);
        return NextResponse.json({
          snapshot: network.exportSnapshot(),
          mission,
          chainVerification: network.verifyAuditChain(),
        });
      }

      case "run-attack": {
        const attackType = String(body.payload?.attackType ?? "");
        let report;
        if (attackType === "impersonation") {
          report = runImpersonationAttack(network);
        } else if (attackType === "fake-reviews") {
          report = runFakeReviewsAttack(network);
        } else if (attackType === "bad-work") {
          report = runBadWorkAttack(network);
        } else {
          return NextResponse.json({ error: `Unknown attackType: ${attackType}` }, { status: 400 });
        }
        return NextResponse.json({
          snapshot: network.exportSnapshot(),
          attackReport: report,
          chainVerification: network.verifyAuditChain(),
        });
      }

      case "run-all-attacks": {
        const reports = runAllAttacks(network);
        return NextResponse.json({
          snapshot: network.exportSnapshot(),
          attackReports: reports,
          chainVerification: network.verifyAuditChain(),
        });
      }

      case "set-agent-status": {
        const agentId = String(body.payload?.agentId ?? "");
        const status = String(body.payload?.status ?? "paused") as AgentStatus;
        const reason = body.payload?.reason ? String(body.payload.reason) : undefined;
        network.setAgentStatus(agentId, status, reason);
        return NextResponse.json({
          snapshot: network.exportSnapshot(),
          chainVerification: network.verifyAuditChain(),
        });
      }

      case "set-emergency-stop": {
        const stopped = Boolean(body.payload?.stopped);
        network.setGlobalEmergencyStop(stopped);
        return NextResponse.json({
          snapshot: network.exportSnapshot(),
          chainVerification: network.verifyAuditChain(),
        });
      }

      case "register-agent": {
        const name = String(body.payload?.name ?? "").trim();
        const rawId = String(body.payload?.id ?? name)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "");
        if (!rawId || !name) {
          return NextResponse.json({ error: "Agent name is required." }, { status: 400 });
        }
        const profile = network.registerAgent({
          id: rawId,
          name,
          role: String(body.payload?.role ?? "Custom Specialist Agent"),
          description: String(
            body.payload?.description ?? "User-registered synthetic agent in AgentMesh."
          ),
          owner: String(body.payload?.owner ?? "org-custom"),
          capabilities: (body.payload?.capabilities as Capability[]) ?? ["fix-bugs"],
          permissions: (body.payload?.permissions as PermissionScope[]) ?? ["read:repo", "write:patch"],
          initialTrust: Number(body.payload?.initialTrust ?? 65),
        });
        return NextResponse.json({
          snapshot: network.exportSnapshot(),
          agent: profile,
          chainVerification: network.verifyAuditChain(),
        });
      }

      case "verify-chain": {
        return NextResponse.json({
          snapshot: network.exportSnapshot(),
          chainVerification: network.verifyAuditChain(),
        });
      }

      case "simulate-tamper": {
        const entries = network.getAuditLog();
        const targetIndex = Math.max(0, Math.min(entries.length - 1, Math.floor(entries.length / 2)));
        const tampered = entries.map((e, idx) =>
          idx === targetIndex
            ? { ...e, reason: `${e.reason} [MALICIOUS EDIT: trust score faked to 100]` }
            : e
        );
        return NextResponse.json({
          snapshot: network.exportSnapshot(),
          tamperTestResult: network.verifyAuditChain(tampered),
        });
      }

      default:
        return NextResponse.json({ error: `Unsupported action: ${body.action}` }, { status: 400 });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
