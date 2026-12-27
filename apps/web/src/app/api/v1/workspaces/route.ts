import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient, desc, eq, workspaces } from "@agentmesh/database";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const db = createDatabaseClient();
  const rows = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.sessionId, auth.sessionId))
    .orderBy(desc(workspaces.createdAt));

  return NextResponse.json({ sessionId: auth.sessionId, workspaces: rows });
}
