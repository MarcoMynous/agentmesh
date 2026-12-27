import { NextRequest, NextResponse } from "next/server";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";
import type { RegisterAgentRequest } from "@agentmesh/protocol";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;
  const agents = await auth.service.listAgents(auth.sessionId);
  return NextResponse.json({ sessionId: auth.sessionId, agents });
}

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;

  const result = await auth.service.registerAgent(
    auth.sessionId,
    body.data as RegisterAgentRequest
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.statusCode });
  }
  return NextResponse.json(
    { agent: result.agent, challengeRequired: result.challengeRequired },
    { status: 201 }
  );
}
