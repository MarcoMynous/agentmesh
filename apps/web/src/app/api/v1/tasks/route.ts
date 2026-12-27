import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient, desc, eq, tasks } from "@agentmesh/database";
import { REPOSITORY_AUDIT_MANIFEST } from "@agentmesh/verification";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const db = createDatabaseClient();
  const rows = await db
    .select()
    .from(tasks)
    .where(eq(tasks.sessionId, auth.sessionId))
    .orderBy(desc(tasks.createdAt));

  return NextResponse.json({ sessionId: auth.sessionId, tasks: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const input = body.data as {
    title?: string;
    description?: string;
    requiredCapabilities?: string[];
  };

  const db = createDatabaseClient();
  const [created] = await db
    .insert(tasks)
    .values({
      sessionId: auth.sessionId,
      title: input.title?.trim() || REPOSITORY_AUDIT_MANIFEST.title,
      description: input.description?.trim() || REPOSITORY_AUDIT_MANIFEST.description,
      createdBy: "operator:op-014",
      requiredCapabilities: input.requiredCapabilities?.length
        ? input.requiredCapabilities
        : ["fix-bugs", "audit-security"],
      minReputationTier: "established",
      status: "open",
    })
    .returning();

  return NextResponse.json({ task: created }, { status: 201 });
}
