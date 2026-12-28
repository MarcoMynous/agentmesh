import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient } from "@agentmesh/database";
import { PolicyService } from "@agentmesh/policy";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const input = body.data as { reason?: string };

  const db = createDatabaseClient();
  const policy = new PolicyService(db);
  const res = await policy.resumeSession(
    auth.sessionId,
    "operator:op-014",
    input.reason?.trim() || "Explicit authorized resumption by operator."
  );

  return NextResponse.json(res, { status: res.ok ? 200 : 404 });
}
