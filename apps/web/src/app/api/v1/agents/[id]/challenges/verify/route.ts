import { NextRequest, NextResponse } from "next/server";
import { VerifyChallengeRequestSchema } from "@agentmesh/protocol";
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

  const parsed = VerifyChallengeRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join("; ") },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const result = await auth.service.verifyRegistrationChallenge(
    auth.sessionId,
    id,
    parsed.data.challengeId,
    parsed.data.signature
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.statusCode });
  }
  return NextResponse.json({ verified: true, verifiedAt: result.verifiedAt });
}
