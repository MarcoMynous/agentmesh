import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createDatabaseClient, desc, eq, permissionRequests } from "@agentmesh/database";
import { PolicyService } from "@agentmesh/policy";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

const CreatePermissionRequestSchema = z.object({
  taskId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  agentId: z.string().uuid(),
  action: z.string().min(2).max(64),
  resourceScope: z.string().min(2).max(200),
  scopes: z.array(z.string()).min(1).max(10),
  reason: z.string().min(3).max(500),
  ttlSeconds: z.number().int().min(30).max(7200).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const db = createDatabaseClient();
  const rows = await db
    .select()
    .from(permissionRequests)
    .where(eq(permissionRequests.sessionId, auth.sessionId))
    .orderBy(desc(permissionRequests.createdAt));

  return NextResponse.json({ sessionId: auth.sessionId, requests: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const parsed = CreatePermissionRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid permission request payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const db = createDatabaseClient();
  const policy = new PolicyService(db);
  const res = await policy.requestPermissionLease({
    sessionId: auth.sessionId,
    ...parsed.data,
  });

  return NextResponse.json(res, { status: res.autoDenied ? 403 : 201 });
}
