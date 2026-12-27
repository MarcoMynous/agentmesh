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
  receipts,
  tasks,
  verificationRuns,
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
  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.sessionId, auth.sessionId), eq(tasks.id, id)))
    .limit(1);

  if (!task) {
    return NextResponse.json({ error: "Task not found in this sandbox session." }, { status: 404 });
  }

  const [runs, taskWorkspaces, taskAttempts, sessionAgents] = await Promise.all([
    db
      .select()
      .from(discoveryRuns)
      .where(and(eq(discoveryRuns.sessionId, auth.sessionId), eq(discoveryRuns.taskId, id)))
      .orderBy(desc(discoveryRuns.createdAt)),
    db
      .select()
      .from(workspaces)
      .where(and(eq(workspaces.sessionId, auth.sessionId), eq(workspaces.taskId, id)))
      .orderBy(desc(workspaces.createdAt)),
    db
      .select()
      .from(executionAttempts)
      .where(
        and(
          eq(executionAttempts.sessionId, auth.sessionId),
          eq(executionAttempts.kind, `mission:${id}`)
        )
      )
      .orderBy(desc(executionAttempts.createdAt)),
    db.select().from(agents).where(eq(agents.sessionId, auth.sessionId)),
  ]);

  const latestWs = taskWorkspaces[0] ?? null;
  const [wsArtifacts, wsVerifications, wsReceipts] = latestWs
    ? await Promise.all([
        db
          .select()
          .from(artifacts)
          .where(and(eq(artifacts.sessionId, auth.sessionId), eq(artifacts.workspaceId, latestWs.id))),
        db
          .select()
          .from(verificationRuns)
          .where(
            and(
              eq(verificationRuns.sessionId, auth.sessionId),
              eq(verificationRuns.workspaceId, latestWs.id)
            )
          ),
        db
          .select()
          .from(receipts)
          .where(and(eq(receipts.sessionId, auth.sessionId), eq(receipts.workspaceId, latestWs.id))),
      ])
    : [[], [], []];

  return NextResponse.json({
    task,
    discoveryRuns: runs,
    workspaces: taskWorkspaces,
    executionAttempts: taskAttempts,
    artifacts: wsArtifacts,
    verificationRuns: wsVerifications,
    receipts: wsReceipts,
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
