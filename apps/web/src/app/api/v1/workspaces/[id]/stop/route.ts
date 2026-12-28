import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient } from "@agentmesh/database";
import { PolicyService } from "@agentmesh/policy";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const input = body.data as { reason?: string };

  const { id } = await context.params;
  const db = createDatabaseClient();
  const policy = new PolicyService(db);
  const res = await policy.stopWorkspace(
    auth.sessionId,
    id,
    "operator:op-014",
    input.reason?.trim() || "Workspace halted by sandbox operator."
  );

  // Forward cooperative cancellation to dedicated worker if configured
  const workerUrl = process.env.WORKER_URL?.trim();
  const workerSecret = process.env.WORKER_INTERNAL_SECRET?.trim();
  if (res.ok && workerUrl && workerSecret && res.cancelledAttemptIds?.length) {
    await Promise.allSettled(
      res.cancelledAttemptIds.map((attemptId) =>
        fetch(`${workerUrl.replace(/\/$/, "")}/internal/attempts/${attemptId}/cancel`, {
          method: "POST",
          headers: { Authorization: `Bearer ${workerSecret}` },
          signal: AbortSignal.timeout(4_000),
        })
      )
    );
  }

  return NextResponse.json(res, { status: res.ok ? 200 : 404 });
}
