import { NextRequest, NextResponse } from "next/server";
import {
  and,
  artifacts,
  createDatabaseClient,
  desc,
  eq,
  messages,
  receipts,
  verificationRuns,
  workspaceMembers,
  workspaces,
} from "@agentmesh/database";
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
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.sessionId, auth.sessionId), eq(workspaces.id, id)))
    .limit(1);

  if (!ws) {
    return NextResponse.json(
      { error: "Workspace not found in this sandbox session." },
      { status: 404 }
    );
  }

  const [members, wsMessages, wsArtifacts, wsVerifications, wsReceipts] = await Promise.all([
    db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.sessionId, auth.sessionId), eq(workspaceMembers.workspaceId, id))),
    db
      .select()
      .from(messages)
      .where(and(eq(messages.sessionId, auth.sessionId), eq(messages.workspaceId, id)))
      .orderBy(desc(messages.createdAt)),
    db
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.sessionId, auth.sessionId), eq(artifacts.workspaceId, id))),
    db
      .select()
      .from(verificationRuns)
      .where(and(eq(verificationRuns.sessionId, auth.sessionId), eq(verificationRuns.workspaceId, id))),
    db
      .select()
      .from(receipts)
      .where(and(eq(receipts.sessionId, auth.sessionId), eq(receipts.workspaceId, id))),
  ]);

  return NextResponse.json({
    workspace: ws,
    members,
    messages: wsMessages,
    artifacts: wsArtifacts,
    verificationRuns: wsVerifications,
    receipts: wsReceipts,
  });
}
