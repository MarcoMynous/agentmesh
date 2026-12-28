import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient } from "@agentmesh/database";
import { TrustService } from "@agentmesh/trust";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const db = createDatabaseClient();
  const trust = new TrustService(db);
  const details = await trust.getAgentReputationDetails(auth.sessionId, id);

  if (!details) {
    return NextResponse.json(
      { error: "Agent not found in this sandbox session." },
      { status: 404 }
    );
  }

  return NextResponse.json(details);
}
