import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient } from "@agentmesh/database";
import { CollaborationOrchestrator } from "@agentmesh/verification";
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
  const input = body.data as {
    requestedMode?: "auto" | "live_ai" | "deterministic_fixture";
    requireHumanApproval?: boolean;
    injectBadPatch?: boolean;
    simulateInterruption?: boolean;
  };

  const { id } = await context.params;
  const workerUrl = process.env.WORKER_URL?.trim();
  const workerSecret = process.env.WORKER_INTERNAL_SECRET?.trim();

  // Primary architecture: dispatch asynchronously to dedicated worker process
  if (workerUrl && workerSecret) {
    try {
      const dispatchRes = await fetch(`${workerUrl.replace(/\/$/, "")}/internal/attempts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${workerSecret}`,
        },
        body: JSON.stringify({
          sessionId: auth.sessionId,
          taskId: id,
          requestedMode: input.requestedMode ?? "auto",
          requireHumanApproval: Boolean(input.requireHumanApproval),
          injectBadPatch: Boolean(input.injectBadPatch),
          simulateInterruption: Boolean(input.simulateInterruption),
        }),
        signal: AbortSignal.timeout(8_000),
      });

      const workerPayload = (await dispatchRes.json()) as Record<string, unknown>;
      if (dispatchRes.status === 202 || dispatchRes.status === 409) {
        return NextResponse.json(
          {
            ...workerPayload,
            dispatchedTo: "dedicated_worker",
          },
          { status: dispatchRes.status }
        );
      }
      if (dispatchRes.status >= 400 && dispatchRes.status < 500) {
        return NextResponse.json(workerPayload, { status: dispatchRes.status });
      }
    } catch {
      // Worker unreachable (e.g. serverless deployment without remote worker host yet):
      // fall through to bounded serverless fallback and explicitly label execution venue.
    }
  }

  // Bounded serverless fallback (strict 25s timeout; never runs indefinitely)
  const db = createDatabaseClient();
  const orchestrator = new CollaborationOrchestrator(db);

  const result = await orchestrator.runThreeAgentMission({
    sessionId: auth.sessionId,
    taskId: id,
    requestedMode: input.requestedMode ?? "auto",
    requireHumanApproval: Boolean(input.requireHumanApproval),
    injectBadPatch: Boolean(input.injectBadPatch),
    simulateInterruption: Boolean(input.simulateInterruption),
    signal: AbortSignal.timeout(25_000),
  });

  const statusCode =
    result.status === "duplicate_in_progress"
      ? 409
      : result.status === "completed" || result.status === "awaiting_approval"
        ? 200
        : 422;

  return NextResponse.json(
    {
      ...result,
      dispatchedTo: "serverless_bounded_fallback",
    },
    { status: statusCode }
  );
}
