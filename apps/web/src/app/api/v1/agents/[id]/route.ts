import { NextRequest, NextResponse } from "next/server";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const agent = await auth.service.getAgentProfile(auth.sessionId, id);
  if (!agent) {
    return NextResponse.json({ error: "Agent not found in this sandbox session." }, { status: 404 });
  }
  return NextResponse.json({ agent });
}
