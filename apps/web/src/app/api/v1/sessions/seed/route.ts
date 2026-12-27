import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient } from "@agentmesh/database";
import { seedControlledDemoNetwork } from "@agentmesh/verification";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const db = createDatabaseClient();
  const seeded = await seedControlledDemoNetwork(db, auth.sessionId);
  return NextResponse.json(
    {
      sessionId: auth.sessionId,
      seedNote: "Synthetic seed agents created with labeled synthetic reputation history.",
      agents: seeded,
    },
    { status: 201 }
  );
}
