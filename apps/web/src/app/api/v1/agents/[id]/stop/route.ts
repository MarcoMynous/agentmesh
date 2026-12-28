import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient } from "@agentmesh/database";
import { PolicyService } from "@agentmesh/policy";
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
  const input = body.data as { reason?: string };

  const { id } = await context.params;
  const db = createDatabaseClient();
  const policy = new PolicyService(db);
  const result = await policy.stopAgent(
    auth.sessionId,
    id,
    "operator:op-014",
    input.reason?.trim() || "Emergency stop triggered for agent by operator."
  );

  return NextResponse.json(result, { status: result.ok ? 200 : 404 });
}
