import { NextRequest, NextResponse } from "next/server";
import { and, createDatabaseClient, desc, discoveryRuns, eq, tasks } from "@agentmesh/database";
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

  const runs = await db
    .select()
    .from(discoveryRuns)
    .where(and(eq(discoveryRuns.sessionId, auth.sessionId), eq(discoveryRuns.taskId, id)))
    .orderBy(desc(discoveryRuns.createdAt));

  return NextResponse.json({ task, discoveryRuns: runs });
}
