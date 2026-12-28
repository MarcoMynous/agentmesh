import { NextRequest, NextResponse } from "next/server";
import { and, attackRuns, createDatabaseClient, eq } from "@agentmesh/database";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ runId: string }> }
) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const { runId } = await context.params;
  const db = createDatabaseClient();
  const [row] = await db
    .select()
    .from(attackRuns)
    .where(and(eq(attackRuns.sessionId, auth.sessionId), eq(attackRuns.id, runId)))
    .limit(1);

  if (!row) {
    return NextResponse.json(
      { error: "Attack run not found in this sandbox session." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    run: row,
    report: (row.evidence as { report?: unknown } | null)?.report ?? null,
  });
}
