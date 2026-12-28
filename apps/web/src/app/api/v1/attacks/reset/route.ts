import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient } from "@agentmesh/database";
import { AttackLaboratoryService } from "@agentmesh/verification";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const db = createDatabaseClient();
  const lab = new AttackLaboratoryService(db);
  const res = await lab.resetExperiments(auth.sessionId);

  return NextResponse.json({
    ok: true,
    sessionId: auth.sessionId,
    ...res,
  });
}
