import { NextRequest, NextResponse } from "next/server";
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

  const payload = body.data as { status?: "suspended" | "stopped" | "active"; reason?: string };
  const nextStatus = payload.status ?? "suspended";
  if (!["suspended", "stopped", "active"].includes(nextStatus)) {
    return NextResponse.json({ error: "Invalid execution status." }, { status: 400 });
  }

  const { id } = await context.params;
  const result = await auth.service.setAgentExecutionState(
    auth.sessionId,
    id,
    nextStatus,
    "operator:op-014",
    payload.reason ?? `Operator transitioned agent to ${nextStatus}.`
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.statusCode });
  }
  return NextResponse.json({ agentId: id, status: result.status });
}
