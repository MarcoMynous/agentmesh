import { NextRequest, NextResponse } from "next/server";
import {
  agentKeys,
  agents,
  attackRuns,
  auditEvents,
  createDatabaseClient,
  desc,
  eq,
  interventions,
  permissionLeases,
  permissionRequests,
  sandboxSessions,
} from "@agentmesh/database";
import { DEFAULT_REPUTATION_POLICY, PENALTY_SCHEDULE } from "@agentmesh/trust";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const db = createDatabaseClient();

  const [
    [session],
    sessionAgents,
    sessionKeys,
    requests,
    leases,
    sessionInterventions,
    recentAudit,
    recentAttackRuns,
  ] = await Promise.all([
    db.select().from(sandboxSessions).where(eq(sandboxSessions.id, auth.sessionId)).limit(1),
    db.select().from(agents).where(eq(agents.sessionId, auth.sessionId)),
    db.select().from(agentKeys).where(eq(agentKeys.sessionId, auth.sessionId)),
    db
      .select()
      .from(permissionRequests)
      .where(eq(permissionRequests.sessionId, auth.sessionId))
      .orderBy(desc(permissionRequests.createdAt))
      .limit(50),
    db
      .select()
      .from(permissionLeases)
      .where(eq(permissionLeases.sessionId, auth.sessionId))
      .orderBy(desc(permissionLeases.issuedAt))
      .limit(50),
    db
      .select()
      .from(interventions)
      .where(eq(interventions.sessionId, auth.sessionId))
      .orderBy(desc(interventions.createdAt))
      .limit(30),
    db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.sessionId, auth.sessionId))
      .orderBy(desc(auditEvents.blockIndex))
      .limit(40),
    db
      .select()
      .from(attackRuns)
      .where(eq(attackRuns.sessionId, auth.sessionId))
      .orderBy(desc(attackRuns.createdAt))
      .limit(20),
  ]);

  const verifiedKeyCount = sessionKeys.filter(
    (k) => k.status === "active" && k.verificationState === "verified"
  ).length;
  const restrictedAgents = sessionAgents.filter((a) => a.status === "restricted");
  const pendingRequests = requests.filter((r) => r.status === "pending");
  const activeLeases = leases.filter(
    (l) => l.status === "active" && new Date(l.expiresAt) > new Date()
  );

  const tierDistribution = {
    verified: sessionAgents.filter((a) => a.reputationTier === "verified").length,
    established: sessionAgents.filter((a) => a.reputationTier === "established").length,
    new: sessionAgents.filter((a) => a.reputationTier === "new").length,
    restricted: restrictedAgents.length,
  };

  return NextResponse.json({
    session: session
      ? {
          id: session.id,
          status: session.status,
          emergencyStop: session.emergencyStop,
          stopGeneration: session.stopGeneration,
          expiresAt: session.expiresAt,
        }
      : null,
    summary: {
      totalAgents: sessionAgents.length,
      verifiedIdentities: verifiedKeyCount,
      restrictedAgents: restrictedAgents.length,
      pendingApprovals: pendingRequests.length,
      activeLeases: activeLeases.length,
      tierDistribution,
    },
    agents: sessionAgents.map((a) => ({
      id: a.id,
      handle: a.handle,
      displayName: a.displayName,
      ownerOrg: a.ownerOrg,
      role: a.role,
      status: a.status,
      reputationTier: a.reputationTier,
      reputationScore: a.reputationScore,
    })),
    permissionRequests: requests,
    permissionLeases: leases,
    interventions: sessionInterventions,
    auditEvents: recentAudit,
    attackRuns: recentAttackRuns,
    policy: {
      reputationThresholds: DEFAULT_REPUTATION_POLICY,
      penaltySchedule: PENALTY_SCHEDULE,
    },
  });
}
