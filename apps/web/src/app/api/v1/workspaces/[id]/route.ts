import { NextRequest, NextResponse } from "next/server";
import {
  agents,
  and,
  artifacts,
  createDatabaseClient,
  desc,
  discoveryRuns,
  eq,
  executionAttempts,
  messages,
  permissionLeases,
  permissionRequests,
  protocolMessages,
  receipts,
  tasks,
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

  const [
    [taskRow],
    members,
    wsMessages,
    wsProtocolMessages,
    wsArtifacts,
    wsVerifications,
    wsReceipts,
    wsDiscoveryRuns,
    wsAttempts,
    wsPermissionRequests,
    wsPermissionLeases,
    sessionAgents,
  ] = await Promise.all([
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.sessionId, auth.sessionId), eq(tasks.id, ws.taskId)))
      .limit(1),
    db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.sessionId, auth.sessionId), eq(workspaceMembers.workspaceId, id))),
    db
      .select()
      .from(messages)
      .where(and(eq(messages.sessionId, auth.sessionId), eq(messages.workspaceId, id)))
      .orderBy(messages.createdAt),
    db
      .select()
      .from(protocolMessages)
      .where(
        and(eq(protocolMessages.sessionId, auth.sessionId), eq(protocolMessages.workspaceId, id))
      )
      .orderBy(protocolMessages.acceptedAt),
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
    db
      .select()
      .from(discoveryRuns)
      .where(and(eq(discoveryRuns.sessionId, auth.sessionId), eq(discoveryRuns.taskId, ws.taskId)))
      .orderBy(desc(discoveryRuns.createdAt)),
    db
      .select()
      .from(executionAttempts)
      .where(
        and(eq(executionAttempts.sessionId, auth.sessionId), eq(executionAttempts.workspaceId, id))
      )
      .orderBy(desc(executionAttempts.createdAt)),
    db
      .select()
      .from(permissionRequests)
      .where(
        and(eq(permissionRequests.sessionId, auth.sessionId), eq(permissionRequests.workspaceId, id))
      )
      .orderBy(desc(permissionRequests.createdAt)),
    db
      .select()
      .from(permissionLeases)
      .where(
        and(eq(permissionLeases.sessionId, auth.sessionId), eq(permissionLeases.workspaceId, id))
      )
      .orderBy(desc(permissionLeases.issuedAt)),
    db.select().from(agents).where(eq(agents.sessionId, auth.sessionId)),
  ]);

  return NextResponse.json({
    workspace: ws,
    task: taskRow ?? null,
    members,
    messages: wsMessages,
    protocolMessages: wsProtocolMessages,
    artifacts: wsArtifacts,
    verificationRuns: wsVerifications,
    receipts: wsReceipts,
    discoveryRuns: wsDiscoveryRuns,
    executionAttempts: wsAttempts,
    permissionRequests: wsPermissionRequests,
    permissionLeases: wsPermissionLeases,
    agents: sessionAgents.map((a) => ({
      id: a.id,
      handle: a.handle,
      displayName: a.displayName,
      role: a.role,
      reputationTier: a.reputationTier,
      reputationScore: a.reputationScore,
      status: a.status,
    })),
  });
}
