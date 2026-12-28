import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createDatabaseClient } from "@agentmesh/database";
import { TrustService } from "@agentmesh/trust";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

const EndorsementBodySchema = z.object({
  receiptId: z.string().uuid().nullable().optional(),
  reviewerAgentId: z.string().uuid(),
  targetAgentId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const parsed = EndorsementBodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid endorsement payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const db = createDatabaseClient();
  const trust = new TrustService(db);
  try {
    const result = await trust.submitEndorsement({
      sessionId: auth.sessionId,
      ...parsed.data,
    });
    return NextResponse.json(result, { status: result.accepted ? 201 : 422 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Endorsement submission failed." },
      { status: 404 }
    );
  }
}
