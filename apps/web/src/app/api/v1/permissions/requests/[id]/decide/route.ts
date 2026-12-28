import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createDatabaseClient } from "@agentmesh/database";
import { PolicyService } from "@agentmesh/policy";
import { CollaborationOrchestrator } from "@agentmesh/verification";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

const DecisionBodySchema = z.object({
  decision: z.enum(["approve", "deny"]),
  reason: z.string().max(500).optional(),
  autoContinue: z.boolean().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const parsed = DecisionBodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid decision payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const db = createDatabaseClient();
  const policy = new PolicyService(db);

  const decisionResult = await policy.decidePermissionRequest({
    sessionId: auth.sessionId,
    requestId: id,
    decision: parsed.data.decision,
    operatorId: "operator:op-014",
    reason: parsed.data.reason,
  });

  if (!decisionResult.ok) {
    const code =
      decisionResult.status === "not_found"
        ? 404
        : decisionResult.status === "already_decided"
          ? 409
          : 410;
    return NextResponse.json(decisionResult, { status: code });
  }

  // If approved and autoContinue is requested (default true), resume the paused workspace
  let continuation = null;
  if (
    decisionResult.status === "granted" &&
    decisionResult.request &&
    parsed.data.autoContinue !== false
  ) {
    const orchestrator = new CollaborationOrchestrator(db);
    continuation = await orchestrator.continueAfterApproval({
      sessionId: auth.sessionId,
      workspaceId: decisionResult.request.workspaceId,
      executionGeneration: decisionResult.lease?.executionGeneration,
      signal: req.signal,
    });
  }

  return NextResponse.json({
    ...decisionResult,
    continuation,
  });
}
