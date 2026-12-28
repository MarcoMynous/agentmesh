import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient } from "@agentmesh/database";
import { TrustService } from "@agentmesh/trust";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const input = body.data as { restricted?: boolean; reason?: string };

  const { id } = await context.params;
  const db = createDatabaseClient();
  const trust = new TrustService(db);

  try {
    const res = await trust.setAgentRestriction({
      sessionId: auth.sessionId,
      agentId: id,
      restricted: input.restricted !== false,
      operatorId: "operator:op-014",
      reason: input.reason?.trim() || "Governance restriction updated by operator.",
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update restriction." },
      { status: 404 }
    );
  }
}
