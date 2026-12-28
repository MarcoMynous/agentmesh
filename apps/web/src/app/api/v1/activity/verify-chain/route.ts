import { NextRequest, NextResponse } from "next/server";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const result = await auth.service.verifyAuditChain(auth.sessionId, {
    simulateTamperOnCopy: false,
  });
  return NextResponse.json({ sessionId: auth.sessionId, ...result });
}

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const input = body.data as { simulateTamperOnCopy?: boolean };

  const result = await auth.service.verifyAuditChain(auth.sessionId, {
    simulateTamperOnCopy: Boolean(input.simulateTamperOnCopy),
  });
  return NextResponse.json({ sessionId: auth.sessionId, ...result });
}
