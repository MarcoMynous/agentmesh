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

  const payload = body.data as { keyId?: string; reason?: string };
  const { id } = await context.params;

  const result = await auth.service.revokeAgentKey(
    auth.sessionId,
    id,
    payload.keyId,
    "operator:op-014",
    payload.reason ?? "Authorized operator key revocation."
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.statusCode });
  }
  return NextResponse.json({ revoked: true, agentId: id });
}
