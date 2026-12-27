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
  const input = body.data as { injectBadPatch?: boolean };

  const { id } = await context.params;
  const db = createDatabaseClient();
  const orchestrator = new CollaborationOrchestrator(db);

  const result = await orchestrator.runThreeAgentMission({
    sessionId: auth.sessionId,
    taskId: id,
    injectBadPatch: Boolean(input.injectBadPatch),
  });

  const statusCode =
    result.status === "duplicate_in_progress"
      ? 409
      : result.status === "completed"
        ? 200
        : 422;

  return NextResponse.json(result, { status: statusCode });
}
