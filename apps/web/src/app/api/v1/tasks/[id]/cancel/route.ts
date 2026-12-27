import { NextRequest, NextResponse } from "next/server";
import { and, createDatabaseClient, desc, eq, executionAttempts, tasks, workspaces } from "@agentmesh/database";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const db = createDatabaseClient();

  const [running] = await db
    .select()
    .from(executionAttempts)
    .where(
      and(
        eq(executionAttempts.sessionId, auth.sessionId),
        eq(executionAttempts.kind, `mission:${id}`),
        eq(executionAttempts.status, "running")
      )
    )
    .orderBy(desc(executionAttempts.createdAt))
    .limit(1);

  if (!running) {
    return NextResponse.json(
      { cancelled: false, error: "No active running execution attempt found for this task." },
      { status: 404 }
    );
  }

  let workerCancelled = false;
  const workerUrl = process.env.WORKER_URL?.trim();
  const workerSecret = process.env.WORKER_INTERNAL_SECRET?.trim();
  if (workerUrl && workerSecret) {
    try {
      const res = await fetch(
        `${workerUrl.replace(/\/$/, "")}/internal/attempts/${running.id}/cancel`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${workerSecret}` },
          signal: AbortSignal.timeout(5_000),
        }
      );
      workerCancelled = res.ok;
    } catch {
      workerCancelled = false;
    }
  }

  await db
    .update(executionAttempts)
    .set({
      status: "cancelled",
      finishedAt: new Date(),
      errorMessage: "Cancelled by operator.",
    })
    .where(and(eq(executionAttempts.sessionId, auth.sessionId), eq(executionAttempts.id, running.id)));

  await db
    .update(tasks)
    .set({ status: "stopped" })
    .where(and(eq(tasks.sessionId, auth.sessionId), eq(tasks.id, id)));

  if (running.workspaceId) {
    await db
      .update(workspaces)
      .set({ status: "halted" })
      .where(and(eq(workspaces.sessionId, auth.sessionId), eq(workspaces.id, running.workspaceId)));
  }

  return NextResponse.json({
    cancelled: true,
    attemptId: running.id,
    workerCancelled,
  });
}
