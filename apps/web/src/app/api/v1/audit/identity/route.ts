import { NextRequest, NextResponse } from "next/server";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const limit = Number(req.nextUrl.searchParams.get("limit") ?? "50");
  const events = await auth.service.listIdentityAuditEvents(auth.sessionId, limit);
  return NextResponse.json({
    sessionId: auth.sessionId,
    events: events.map((e) => ({
      id: e.id,
      blockIndex: e.blockIndex,
      category: e.category,
      actorId: e.actorId,
      action: e.action,
      reason: e.reason,
      prevHash: e.prevHash,
      currHash: e.currHash,
      metadata: e.metadata,
      createdAt: e.createdAt.toISOString(),
    })),
  });
}
