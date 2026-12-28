import {
  agentKeys,
  agents,
  and,
  desc,
  eq,
  executionAttempts,
  inArray,
  interventions,
  permissionLeases,
  permissionRequests,
  sandboxSessions,
  tasks,
  workspaceMembers,
  workspaces,
  type AgentMeshDb,
} from "@agentmesh/database";
import { IdentityService } from "@agentmesh/identity";

export const POLICY_ENGINE_VERSION = "policy-v1" as const;

export type ActionPolicyCategory = "allowed_auto" | "requires_approval" | "restricted";

const AUTO_ALLOWED_ACTIONS = new Set([
  "read:repo",
  "discover:agents",
  "scan:code",
  "run:checks",
]);

const APPROVAL_REQUIRED_ACTIONS = new Set([
  "write:patch",
  "modify:fixture",
  "sign:receipt",
]);

const RESTRICTED_ACTIONS = new Set([
  "exec:shell",
  "net:egress",
  "write:protected",
  "modify:reputation",
  "admin:override",
]);

/**
 * Classifies an action into allowed_auto, requires_approval, or restricted.
 * Denies unknown actions by default (fail-closed).
 */
export function classifyActionPolicy(action: string): ActionPolicyCategory {
  if (RESTRICTED_ACTIONS.has(action)) return "restricted";
  if (AUTO_ALLOWED_ACTIONS.has(action)) return "allowed_auto";
  if (APPROVAL_REQUIRED_ACTIONS.has(action)) return "requires_approval";
  return "restricted";
}

export interface AuthorizeActionInput {
  sessionId: string;
  agentId: string;
  workspaceId: string;
  action: string;
  resourceScope: string;
  executionGeneration?: number;
}

export interface AuthorizeActionResult {
  allowed: boolean;
  category: ActionPolicyCategory;
  reasonCode:
    | "ALLOWED_AUTO"
    | "ALLOWED_BY_LEASE"
    | "DENIED_SESSION_INVALID"
    | "DENIED_EMERGENCY_STOP"
    | "DENIED_STALE_GENERATION"
    | "DENIED_AGENT_INACTIVE"
    | "DENIED_UNVERIFIED_KEY"
    | "DENIED_WORKSPACE_STOPPED"
    | "DENIED_NOT_WORKSPACE_MEMBER"
    | "DENIED_RESTRICTED_ACTION"
    | "DENIED_MISSING_LEASE"
    | "DENIED_LEASE_EXPIRED"
    | "DENIED_OUT_OF_SCOPE";
  reason: string;
  leaseId?: string;
}

export interface PermissionRequestInput {
  sessionId: string;
  taskId: string;
  workspaceId: string;
  agentId: string;
  action: string;
  resourceScope: string;
  scopes: string[];
  reason: string;
  ttlSeconds?: number;
  approvalWindowSeconds?: number;
}

export interface PermissionDecisionInput {
  sessionId: string;
  requestId: string;
  decision: "approve" | "deny";
  operatorId: string;
  reason?: string;
}

/**
 * Authoritative Authorization, JIT Permission Lease & Human Governance Service (Phase 3).
 *
 * Security invariants:
 * - Deny unauthorized actions by default at the execution boundary.
 * - Validate lease scope, expiration (server clock), revocation, and stop_generation before action.
 * - Session-scoped emergency stop never affects other visitor sessions.
 * - Stop increments monotonic `stop_generation` so stale executions cannot submit late results.
 */
export class PolicyService {
  private readonly identity: IdentityService;

  constructor(private readonly db: AgentMeshDb) {
    this.identity = new IdentityService(db);
  }

  /**
   * Authorizes a protected agent action at the execution boundary.
   */
  async authorizeAction(input: AuthorizeActionInput): Promise<AuthorizeActionResult> {
    const category = classifyActionPolicy(input.action);

    // 1. Validate active sandbox session & emergency stop state
    const [session] = await this.db
      .select()
      .from(sandboxSessions)
      .where(eq(sandboxSessions.id, input.sessionId))
      .limit(1);

    if (!session || session.status !== "active" || new Date(session.expiresAt) < new Date()) {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_SESSION_INVALID",
        reason: "Sandbox session is missing, inactive, or expired.",
      };
    }

    if (session.emergencyStop) {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_EMERGENCY_STOP",
        reason: "Session-wide emergency stop is active; all protected agent actions are blocked.",
      };
    }

    if (
      typeof input.executionGeneration === "number" &&
      input.executionGeneration < session.stopGeneration
    ) {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_STALE_GENERATION",
        reason: `Execution generation ${input.executionGeneration} is stale (current stopGeneration=${session.stopGeneration}).`,
      };
    }

    // 2. Validate agent exists in session and is active (rejects stopped/suspended/restricted/revoked)
    const [agent] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, input.agentId)))
      .limit(1);

    if (!agent || agent.status !== "active") {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_AGENT_INACTIVE",
        reason: `Agent is "${agent?.status ?? "missing"}" and cannot execute protected actions.`,
      };
    }

    // 3. Validate agent has a verified active cryptographic key
    const activeKeys = await this.db
      .select()
      .from(agentKeys)
      .where(
        and(
          eq(agentKeys.sessionId, input.sessionId),
          eq(agentKeys.agentId, input.agentId),
          eq(agentKeys.status, "active"),
          eq(agentKeys.verificationState, "verified")
        )
      )
      .limit(1);

    if (activeKeys.length === 0) {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_UNVERIFIED_KEY",
        reason: "Agent lacks an active, cryptographically verified Ed25519 key.",
      };
    }

    // 4. Validate workspace belongs to session and is not halted/failed/completed
    const [ws] = await this.db
      .select()
      .from(workspaces)
      .where(and(eq(workspaces.sessionId, input.sessionId), eq(workspaces.id, input.workspaceId)))
      .limit(1);

    if (!ws || ws.status === "halted" || ws.status === "failed" || ws.status === "completed") {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_WORKSPACE_STOPPED",
        reason: `Workspace is "${ws?.status ?? "missing"}" and does not allow active execution.`,
      };
    }

    // 5. Validate workspace membership
    const membership = await this.db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.sessionId, input.sessionId),
          eq(workspaceMembers.workspaceId, input.workspaceId),
          eq(workspaceMembers.agentId, input.agentId)
        )
      )
      .limit(1);

    if (membership.length === 0) {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_NOT_WORKSPACE_MEMBER",
        reason: "Agent is not an assigned member of this workspace.",
      };
    }

    // 6. Action policy classification
    if (category === "restricted") {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_RESTRICTED_ACTION",
        reason: `Action "${input.action}" is restricted by governance policy.`,
      };
    }

    if (category === "allowed_auto") {
      return {
        allowed: true,
        category,
        reasonCode: "ALLOWED_AUTO",
        reason: `Action "${input.action}" is automatically allowed within active workspace scope.`,
      };
    }

    // 7. requires_approval -> must hold a valid, active, scoped, non-expired JIT permission lease
    const candidateLeases = await this.db
      .select()
      .from(permissionLeases)
      .where(
        and(
          eq(permissionLeases.sessionId, input.sessionId),
          eq(permissionLeases.workspaceId, input.workspaceId),
          eq(permissionLeases.agentId, input.agentId),
          eq(permissionLeases.status, "active")
        )
      )
      .orderBy(desc(permissionLeases.issuedAt));

    const now = new Date();
    let sawExpired = false;
    let sawScopeMismatch = false;

    for (const lease of candidateLeases) {
      // Enforce server-side expiration immediately
      if (new Date(lease.expiresAt) <= now) {
        sawExpired = true;
        await this.db
          .update(permissionLeases)
          .set({ status: "expired", revocationReason: "Server-side TTL expiration." })
          .where(eq(permissionLeases.id, lease.id));
        await this.identity.appendAudit(
          input.sessionId,
          "policy",
          "system",
          "LEASE_EXPIRED",
          `Permission lease ${lease.id.slice(0, 8)} expired on server clock.`,
          { leaseId: lease.id, agentId: input.agentId, workspaceId: input.workspaceId }
        );
        continue;
      }

      // Enforce stop generation fencing
      if (lease.executionGeneration < session.stopGeneration) {
        await this.db
          .update(permissionLeases)
          .set({
            status: "revoked",
            revokedAt: now,
            revocationReason: "Invalidated by newer session stop generation.",
          })
          .where(eq(permissionLeases.id, lease.id));
        continue;
      }

      // Enforce exact action & resource scope match
      const actionMatch = lease.action === input.action || lease.scopes.includes(input.action);
      const scopeMatch =
        lease.resourceScope === input.resourceScope ||
        input.resourceScope.startsWith(`${lease.resourceScope}/`);

      if (!actionMatch || !scopeMatch) {
        sawScopeMismatch = true;
        continue;
      }

      return {
        allowed: true,
        category,
        reasonCode: "ALLOWED_BY_LEASE",
        reason: `Authorized by active JIT lease ${lease.id.slice(0, 8)} scoped to "${lease.resourceScope}".`,
        leaseId: lease.id,
      };
    }

    if (sawScopeMismatch) {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_OUT_OF_SCOPE",
        reason: `Active lease does not cover action "${input.action}" on resource scope "${input.resourceScope}".`,
      };
    }

    if (sawExpired) {
      return {
        allowed: false,
        category,
        reasonCode: "DENIED_LEASE_EXPIRED",
        reason: "Permission lease has expired on the server clock.",
      };
    }

    return {
      allowed: false,
      category,
      reasonCode: "DENIED_MISSING_LEASE",
      reason: `Action "${input.action}" requires an approved JIT permission lease for "${input.resourceScope}".`,
    };
  }

  /**
   * Creates a persistent permission request. Restricted actions are immediately denied.
   */
  async requestPermissionLease(input: PermissionRequestInput) {
    const category = classifyActionPolicy(input.action);
    const ttlSeconds = Math.min(Math.max(input.ttlSeconds ?? 900, 30), 7200);
    const approvalWindowSeconds = Math.min(Math.max(input.approvalWindowSeconds ?? 900, 30), 7200);
    const expiresAt = new Date(Date.now() + approvalWindowSeconds * 1000);

    if (category === "restricted") {
      const [deniedReq] = await this.db
        .insert(permissionRequests)
        .values({
          sessionId: input.sessionId,
          taskId: input.taskId,
          workspaceId: input.workspaceId,
          agentId: input.agentId,
          action: input.action,
          resourceScope: input.resourceScope,
          scopes: input.scopes,
          reason: input.reason,
          ttlSeconds,
          status: "denied",
          expiresAt,
          decidedBy: "policy:auto",
          decidedAt: new Date(),
          decisionReason: `Restricted action "${input.action}" is forbidden by governance policy.`,
        })
        .returning();

      await this.identity.appendAudit(
        input.sessionId,
        "policy",
        input.agentId,
        "PERMISSION_REQUEST_AUTO_DENIED",
        `Restricted action "${input.action}" on "${input.resourceScope}" denied automatically.`,
        { requestId: deniedReq.id, workspaceId: input.workspaceId }
      );

      return { request: deniedReq, category, autoDenied: true };
    }

    const [reqRow] = await this.db
      .insert(permissionRequests)
      .values({
        sessionId: input.sessionId,
        taskId: input.taskId,
        workspaceId: input.workspaceId,
        agentId: input.agentId,
        action: input.action,
        resourceScope: input.resourceScope,
        scopes: input.scopes,
        reason: input.reason,
        ttlSeconds,
        status: "pending",
        expiresAt,
      })
      .returning();

    await this.identity.appendAudit(
      input.sessionId,
      "policy",
      input.agentId,
      "PERMISSION_REQUESTED",
      `Requested temporary "${input.action}" lease on "${input.resourceScope}" (${ttlSeconds}s): ${input.reason}`,
      { requestId: reqRow.id, taskId: input.taskId, workspaceId: input.workspaceId }
    );

    return { request: reqRow, category, autoDenied: false };
  }

  /**
   * Processes an authorized operator's Approve or Deny decision on a pending permission request.
   * Enforces session isolation, expiration, and single-decision idempotency.
   */
  async decidePermissionRequest(input: PermissionDecisionInput): Promise<{
    ok: boolean;
    status: "granted" | "denied" | "expired" | "already_decided" | "not_found";
    request?: typeof permissionRequests.$inferSelect;
    lease?: typeof permissionLeases.$inferSelect;
    error?: string;
  }> {
    const [reqRow] = await this.db
      .select()
      .from(permissionRequests)
      .where(
        and(
          eq(permissionRequests.sessionId, input.sessionId),
          eq(permissionRequests.id, input.requestId)
        )
      )
      .limit(1);

    if (!reqRow) {
      return {
        ok: false,
        status: "not_found",
        error: "Permission request not found in this sandbox session.",
      };
    }

    if (reqRow.status !== "pending") {
      return {
        ok: false,
        status: "already_decided",
        request: reqRow,
        error: `Permission request was already resolved with status "${reqRow.status}".`,
      };
    }

    const now = new Date();
    if (reqRow.expiresAt && new Date(reqRow.expiresAt) <= now) {
      const [expiredReq] = await this.db
        .update(permissionRequests)
        .set({
          status: "expired",
          decidedBy: "system:expiry",
          decidedAt: now,
          decisionReason: "Approval request expired before operator decision.",
        })
        .where(eq(permissionRequests.id, reqRow.id))
        .returning();

      await this.identity.appendAudit(
        input.sessionId,
        "policy",
        input.operatorId,
        "PERMISSION_REQUEST_EXPIRED",
        `Approval request ${reqRow.id.slice(0, 8)} expired before decision.`,
        { requestId: reqRow.id }
      );

      return {
        ok: false,
        status: "expired",
        request: expiredReq,
        error: "Permission approval request has expired.",
      };
    }

    const [session] = await this.db
      .select()
      .from(sandboxSessions)
      .where(eq(sandboxSessions.id, input.sessionId))
      .limit(1);

    if (input.decision === "deny") {
      const decisionReason = input.reason?.trim() || "Denied by sandbox operator.";
      const [deniedReq] = await this.db
        .update(permissionRequests)
        .set({
          status: "denied",
          decidedBy: input.operatorId,
          decidedAt: now,
          decisionReason,
        })
        .where(eq(permissionRequests.id, reqRow.id))
        .returning();

      await this.db.insert(interventions).values({
        sessionId: input.sessionId,
        operatorId: input.operatorId,
        action: "DENY_PERMISSION_REQUEST",
        targetId: reqRow.id,
        justification: decisionReason,
      });

      await this.identity.appendAudit(
        input.sessionId,
        "governance",
        input.operatorId,
        "PERMISSION_DENIED",
        `Operator denied "${reqRow.action}" on "${reqRow.resourceScope}": ${decisionReason}`,
        { requestId: reqRow.id, agentId: reqRow.agentId, workspaceId: reqRow.workspaceId }
      );

      return { ok: true, status: "denied", request: deniedReq };
    }

    // Approve -> mark request granted & issue scoped JIT lease stamped with stopGeneration
    const decisionReason = input.reason?.trim() || "Approved by sandbox operator.";
    const [grantedReq] = await this.db
      .update(permissionRequests)
      .set({
        status: "granted",
        decidedBy: input.operatorId,
        decidedAt: now,
        decisionReason,
      })
      .where(eq(permissionRequests.id, reqRow.id))
      .returning();

    const leaseExpiresAt = new Date(now.getTime() + reqRow.ttlSeconds * 1000);
    const [lease] = await this.db
      .insert(permissionLeases)
      .values({
        sessionId: input.sessionId,
        taskId: reqRow.taskId,
        requestId: reqRow.id,
        workspaceId: reqRow.workspaceId,
        agentId: reqRow.agentId,
        action: reqRow.action,
        resourceScope: reqRow.resourceScope,
        scopes: reqRow.scopes,
        reason: reqRow.reason,
        grantedBy: input.operatorId,
        executionGeneration: session?.stopGeneration ?? 0,
        status: "active",
        issuedAt: now,
        expiresAt: leaseExpiresAt,
      })
      .returning();

    await this.db.insert(interventions).values({
      sessionId: input.sessionId,
      operatorId: input.operatorId,
      action: "APPROVE_PERMISSION_REQUEST",
      targetId: lease.id,
      justification: decisionReason,
    });

    await this.identity.appendAudit(
      input.sessionId,
      "governance",
      input.operatorId,
      "PERMISSION_APPROVED_LEASE_ISSUED",
      `Issued JIT lease ${lease.id.slice(0, 8)} for "${reqRow.action}" on "${reqRow.resourceScope}" (TTL ${reqRow.ttlSeconds}s).`,
      {
        requestId: reqRow.id,
        leaseId: lease.id,
        agentId: reqRow.agentId,
        workspaceId: reqRow.workspaceId,
        expiresAt: leaseExpiresAt.toISOString(),
      }
    );

    return { ok: true, status: "granted", request: grantedReq, lease };
  }

  /**
   * Revokes a single active lease.
   */
  async revokeLease(sessionId: string, leaseId: string, actorId: string, reason: string) {
    const now = new Date();
    const updated = await this.db
      .update(permissionLeases)
      .set({ status: "revoked", revokedAt: now, revocationReason: reason })
      .where(
        and(
          eq(permissionLeases.sessionId, sessionId),
          eq(permissionLeases.id, leaseId),
          eq(permissionLeases.status, "active")
        )
      )
      .returning();

    if (updated.length === 0) return { revoked: false };

    await this.identity.appendAudit(
      sessionId,
      "policy",
      actorId,
      "LEASE_REVOKED",
      `Revoked lease ${leaseId.slice(0, 8)}: ${reason}`,
      { leaseId, agentId: updated[0].agentId, workspaceId: updated[0].workspaceId }
    );

    return { revoked: true, lease: updated[0] };
  }

  /**
   * Automatically revokes all active leases bound to a workspace (on completion, failure, or stop).
   */
  async revokeWorkspaceLeases(
    sessionId: string,
    workspaceId: string,
    reason: string,
    actorId: string = "system"
  ): Promise<number> {
    const now = new Date();
    const revoked = await this.db
      .update(permissionLeases)
      .set({ status: "revoked", revokedAt: now, revocationReason: reason })
      .where(
        and(
          eq(permissionLeases.sessionId, sessionId),
          eq(permissionLeases.workspaceId, workspaceId),
          eq(permissionLeases.status, "active")
        )
      )
      .returning();

    if (revoked.length > 0) {
      await this.identity.appendAudit(
        sessionId,
        "policy",
        actorId,
        "WORKSPACE_LEASES_REVOKED",
        `Automatically revoked ${revoked.length} active lease(s) for workspace ${workspaceId.slice(0, 8)}: ${reason}`,
        { workspaceId, leaseIds: revoked.map((l) => l.id) }
      );
    }

    return revoked.length;
  }

  /**
   * Scope 1 Emergency Control: Stop an individual agent within the current sandbox session.
   */
  async stopAgent(sessionId: string, agentId: string, operatorId: string, reason: string) {
    const [agent] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, sessionId), eq(agents.id, agentId)))
      .limit(1);

    if (!agent) {
      return { ok: false, error: "Agent not found in this sandbox session." };
    }

    const now = new Date();
    await this.db
      .update(agents)
      .set({ status: "stopped" })
      .where(and(eq(agents.sessionId, sessionId), eq(agents.id, agentId)));

    const revokedLeases = await this.db
      .update(permissionLeases)
      .set({
        status: "revoked",
        revokedAt: now,
        revocationReason: `Agent stopped by ${operatorId}: ${reason}`,
      })
      .where(
        and(
          eq(permissionLeases.sessionId, sessionId),
          eq(permissionLeases.agentId, agentId),
          eq(permissionLeases.status, "active")
        )
      )
      .returning();

    await this.db.insert(interventions).values({
      sessionId,
      operatorId,
      action: "STOP_AGENT",
      targetId: agentId,
      justification: reason,
    });

    await this.identity.appendAudit(
      sessionId,
      "governance",
      operatorId,
      "AGENT_STOPPED",
      `Stopped agent ${agent.handle} and revoked ${revokedLeases.length} active lease(s): ${reason}`,
      { agentId, revokedLeaseCount: revokedLeases.length }
    );

    return { ok: true, agentId, status: "stopped", revokedLeases: revokedLeases.length };
  }

  /**
   * Scope 2 Emergency Control: Stop a single collaboration workspace & cancel active attempts.
   */
  async stopWorkspace(sessionId: string, workspaceId: string, operatorId: string, reason: string) {
    const [ws] = await this.db
      .select()
      .from(workspaces)
      .where(and(eq(workspaces.sessionId, sessionId), eq(workspaces.id, workspaceId)))
      .limit(1);

    if (!ws) {
      return { ok: false, error: "Workspace not found in this sandbox session." };
    }

    const now = new Date();
    await this.db
      .update(workspaces)
      .set({ status: "halted" })
      .where(and(eq(workspaces.sessionId, sessionId), eq(workspaces.id, workspaceId)));

    await this.db
      .update(tasks)
      .set({ status: "stopped" })
      .where(and(eq(tasks.sessionId, sessionId), eq(tasks.id, ws.taskId)));

    const revokedLeases = await this.revokeWorkspaceLeases(
      sessionId,
      workspaceId,
      `Workspace emergency stop: ${reason}`,
      operatorId
    );

    const cancelledAttempts = await this.db
      .update(executionAttempts)
      .set({
        status: "cancelled",
        finishedAt: now,
        errorMessage: `Workspace stopped by ${operatorId}: ${reason}`,
      })
      .where(
        and(
          eq(executionAttempts.sessionId, sessionId),
          eq(executionAttempts.workspaceId, workspaceId),
          eq(executionAttempts.status, "running")
        )
      )
      .returning();

    await this.db.insert(interventions).values({
      sessionId,
      operatorId,
      action: "STOP_WORKSPACE",
      targetId: workspaceId,
      justification: reason,
    });

    await this.identity.appendAudit(
      sessionId,
      "governance",
      operatorId,
      "WORKSPACE_STOPPED",
      `Halted workspace ${workspaceId.slice(0, 8)}, revoked ${revokedLeases} lease(s), cancelled ${cancelledAttempts.length} running attempt(s): ${reason}`,
      { workspaceId, taskId: ws.taskId, revokedLeases, cancelledAttempts: cancelledAttempts.length }
    );

    return {
      ok: true,
      workspaceId,
      taskId: ws.taskId,
      revokedLeases,
      cancelledAttemptIds: cancelledAttempts.map((a) => a.id),
    };
  }

  /**
   * Scope 3 Emergency Control: Session-wide emergency stop (strictly isolated to `sessionId`).
   * Increments `stop_generation` so stale executions and late receipts are fenced out.
   */
  async emergencyStopSession(sessionId: string, operatorId: string, reason: string) {
    const [session] = await this.db
      .select()
      .from(sandboxSessions)
      .where(eq(sandboxSessions.id, sessionId))
      .limit(1);

    if (!session) {
      return { ok: false, error: "Sandbox session not found." };
    }

    const nextGeneration = session.stopGeneration + 1;
    const now = new Date();

    await this.db
      .update(sandboxSessions)
      .set({ emergencyStop: true, stopGeneration: nextGeneration })
      .where(eq(sandboxSessions.id, sessionId));

    const haltedWorkspaces = await this.db
      .update(workspaces)
      .set({ status: "halted" })
      .where(
        and(
          eq(workspaces.sessionId, sessionId),
          inArray(workspaces.status, ["initializing", "executing", "verifying", "needs_approval"])
        )
      )
      .returning();

    await this.db
      .update(tasks)
      .set({ status: "stopped" })
      .where(
        and(
          eq(tasks.sessionId, sessionId),
          inArray(tasks.status, ["discovering", "awaiting_approval", "assigned", "executing", "verifying"])
        )
      );

    const revokedLeases = await this.db
      .update(permissionLeases)
      .set({
        status: "revoked",
        revokedAt: now,
        revocationReason: `Session emergency stop (gen ${nextGeneration}): ${reason}`,
      })
      .where(
        and(eq(permissionLeases.sessionId, sessionId), eq(permissionLeases.status, "active"))
      )
      .returning();

    const cancelledAttempts = await this.db
      .update(executionAttempts)
      .set({
        status: "cancelled",
        finishedAt: now,
        errorMessage: `Session emergency stop (gen ${nextGeneration}): ${reason}`,
      })
      .where(
        and(eq(executionAttempts.sessionId, sessionId), eq(executionAttempts.status, "running"))
      )
      .returning();

    await this.db.insert(interventions).values({
      sessionId,
      operatorId,
      action: "EMERGENCY_STOP_SESSION",
      targetId: sessionId,
      justification: reason,
    });

    await this.identity.appendAudit(
      sessionId,
      "governance",
      operatorId,
      "SESSION_EMERGENCY_STOP",
      `Session-wide emergency stop activated (stopGeneration=${nextGeneration}): halted ${haltedWorkspaces.length} workspace(s), revoked ${revokedLeases.length} lease(s), cancelled ${cancelledAttempts.length} attempt(s). Reason: ${reason}`,
      {
        stopGeneration: nextGeneration,
        haltedWorkspaces: haltedWorkspaces.length,
        revokedLeases: revokedLeases.length,
        cancelledAttempts: cancelledAttempts.length,
      }
    );

    return {
      ok: true,
      sessionId,
      emergencyStop: true,
      stopGeneration: nextGeneration,
      haltedWorkspaces: haltedWorkspaces.length,
      revokedLeases: revokedLeases.length,
      cancelledAttemptIds: cancelledAttempts.map((a) => a.id),
    };
  }

  /**
   * Explicit authorized resumption after a session-wide emergency stop.
   * Preserves the incremented `stop_generation` so stale executions remain fenced out.
   */
  async resumeSession(sessionId: string, operatorId: string, reason: string) {
    const [session] = await this.db
      .select()
      .from(sandboxSessions)
      .where(eq(sandboxSessions.id, sessionId))
      .limit(1);

    if (!session) {
      return { ok: false, error: "Sandbox session not found." };
    }

    await this.db
      .update(sandboxSessions)
      .set({ emergencyStop: false })
      .where(eq(sandboxSessions.id, sessionId));

    await this.db.insert(interventions).values({
      sessionId,
      operatorId,
      action: "RESUME_SESSION",
      targetId: sessionId,
      justification: reason,
    });

    await this.identity.appendAudit(
      sessionId,
      "governance",
      operatorId,
      "SESSION_RESUMED",
      `Authorized operator resumed sandbox session (stopGeneration remains ${session.stopGeneration}; stale runs stay fenced): ${reason}`,
      { stopGeneration: session.stopGeneration }
    );

    return {
      ok: true,
      sessionId,
      emergencyStop: false,
      stopGeneration: session.stopGeneration,
    };
  }
}
