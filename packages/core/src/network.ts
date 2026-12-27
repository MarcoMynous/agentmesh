import {
  canonicalJson,
  generateAgentKeyPair,
  sha256Hex,
  signEnvelope,
  verifyEnvelopeSignature,
} from "./crypto.js";
import type {
  AgentProfile,
  AgentStatus,
  AuditCategory,
  AuditChainVerification,
  AuditEntry,
  Capability,
  DiscoveryCandidate,
  DiscoveryRequest,
  DiscoveryResult,
  NetworkSnapshot,
  PermissionLease,
  PermissionScope,
  ReviewRecord,
  SignedEnvelope,
  TaskReceipt,
} from "./types.js";

export interface RegisterAgentInput {
  id: string;
  name: string;
  role: string;
  description: string;
  owner: string;
  capabilities: Capability[];
  permissions: PermissionScope[];
  initialTrust?: number;
  isAdversarial?: boolean;
}

export interface VerifyActionResult {
  ok: boolean;
  reason: string;
  code:
    | "OK"
    | "EMERGENCY_STOP"
    | "UNKNOWN_AGENT"
    | "AGENT_PAUSED"
    | "AGENT_REVOKED"
    | "REPLAY_NONCE"
    | "INVALID_SIGNATURE"
    | "MISSING_PERMISSION"
    | "INVALID_LEASE";
}

function clampTrust(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Core AgentMesh trust, discovery, lease, and audit engine.
 * Designed to be clean, deterministic, and serializable for stateless serverless deployments.
 */
export class AgentMeshNetwork {
  private agents = new Map<string, AgentProfile>();
  private privateKeys = new Map<string, string>();
  private usedNonces = new Set<string>();
  private leases: PermissionLease[] = [];
  private receipts: TaskReceipt[] = [];
  private reviews: ReviewRecord[] = [];
  private auditLog: AuditEntry[] = [];
  private globalEmergencyStop = false;

  constructor(skipGenesis = false) {
    if (!skipGenesis) {
      this.appendAudit(
        "system",
        "network-core",
        "NETWORK_INITIALIZED",
        "AgentMesh protocol initialized with Ed25519 identity registry and SHA-256 hash-chained audit ledger."
      );
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Agent Profiles & Registration
  // ---------------------------------------------------------------------------

  registerAgent(input: RegisterAgentInput): AgentProfile {
    if (this.agents.has(input.id)) {
      throw new Error(`Agent "${input.id}" is already registered.`);
    }

    const keys = generateAgentKeyPair();
    const now = new Date().toISOString();
    const initialTrust = clampTrust(input.initialTrust ?? 50);

    const profile: AgentProfile = {
      id: input.id,
      name: input.name,
      role: input.role,
      description: input.description,
      owner: input.owner,
      capabilities: [...input.capabilities],
      permissions: [...input.permissions],
      publicKeyPem: keys.publicKeyPem,
      keyFingerprint: keys.fingerprint,
      trustScore: initialTrust,
      stakedTrust: 0,
      status: "active",
      tasksCompleted: 0,
      tasksFailed: 0,
      createdAt: now,
      trustHistory: [
        {
          timestamp: now,
          score: initialTrust,
          delta: 0,
          reason: "Initial registration",
        },
      ],
      isAdversarial: input.isAdversarial ?? false,
    };

    this.agents.set(profile.id, profile);
    this.privateKeys.set(profile.id, keys.privateKeyPem);

    this.appendAudit(
      "registration",
      profile.id,
      "AGENT_REGISTERED",
      `Registered ${profile.name} (owner: ${profile.owner}) with capabilities [${profile.capabilities.join(", ")}] and permissions [${profile.permissions.join(", ")}].`,
      {
        fingerprint: profile.keyFingerprint,
        initialTrust: profile.trustScore,
      }
    );

    return profile;
  }

  getAgent(id: string): AgentProfile | undefined {
    return this.agents.get(id);
  }

  listAgents(): AgentProfile[] {
    return Array.from(this.agents.values());
  }

  getPrivateKeyForDemo(agentId: string): string {
    const key = this.privateKeys.get(agentId);
    if (!key) {
      throw new Error(`No private key registered for agent "${agentId}".`);
    }
    return key;
  }

  signAsAgent<T>(
    agentId: string,
    action: string,
    payload: T,
    customNonce?: string
  ): SignedEnvelope<T> {
    const privateKey = this.getPrivateKeyForDemo(agentId);
    return signEnvelope(agentId, action, payload, privateKey, customNonce);
  }

  // ---------------------------------------------------------------------------
  // 2. Cryptographic Identity & Permission Verification
  // ---------------------------------------------------------------------------

  verifySignedAction<T>(
    envelope: SignedEnvelope<T>,
    options?: {
      requiredPermission?: PermissionScope;
      leaseId?: string;
      taskId?: string;
    }
  ): VerifyActionResult {
    if (this.globalEmergencyStop) {
      return {
        ok: false,
        code: "EMERGENCY_STOP",
        reason: "Global Emergency Stop is active. All agent actions are halted by human control.",
      };
    }

    const agent = this.agents.get(envelope.agentId);
    if (!agent) {
      return {
        ok: false,
        code: "UNKNOWN_AGENT",
        reason: `Agent "${envelope.agentId}" does not exist in the registry.`,
      };
    }

    if (agent.status === "paused") {
      return {
        ok: false,
        code: "AGENT_PAUSED",
        reason: `Agent "${agent.id}" is currently paused by a human kill switch.`,
      };
    }

    if (agent.status === "revoked") {
      return {
        ok: false,
        code: "AGENT_REVOKED",
        reason: `Agent "${agent.id}" has been permanently revoked.`,
      };
    }

    if (this.usedNonces.has(envelope.nonce)) {
      return {
        ok: false,
        code: "REPLAY_NONCE",
        reason: `Replay attack detected: nonce "${envelope.nonce}" was already consumed.`,
      };
    }

    const validSignature = verifyEnvelopeSignature(envelope, agent.publicKeyPem);
    if (!validSignature) {
      return {
        ok: false,
        code: "INVALID_SIGNATURE",
        reason: `Ed25519 signature verification failed for claimed identity "${agent.id}" (fingerprint ${agent.keyFingerprint}).`,
      };
    }

    // Consume nonce once signature is verified
    this.usedNonces.add(envelope.nonce);

    if (options?.requiredPermission && !agent.permissions.includes(options.requiredPermission)) {
      return {
        ok: false,
        code: "MISSING_PERMISSION",
        reason: `Agent "${agent.id}" lacks required permission scope "${options.requiredPermission}".`,
      };
    }

    if (options?.leaseId) {
      const lease = this.leases.find((l) => l.id === options.leaseId);
      const now = Date.now();
      const expired = lease ? new Date(lease.expiresAt).getTime() <= now : true;
      if (
        !lease ||
        lease.agentId !== agent.id ||
        lease.status !== "active" ||
        expired ||
        (options.taskId && lease.taskId !== options.taskId) ||
        (options.requiredPermission && !lease.scopes.includes(options.requiredPermission))
      ) {
        return {
          ok: false,
          code: "INVALID_LEASE",
          reason: `Just-in-Time permission lease "${options.leaseId}" is invalid, expired, or revoked.`,
        };
      }
    }

    return { ok: true, code: "OK", reason: "Signature, nonce, and permissions verified." };
  }

  // ---------------------------------------------------------------------------
  // 3. Autonomous Discovery (No Human Picking)
  // ---------------------------------------------------------------------------

  discoverPartner(request: DiscoveryRequest): DiscoveryResult {
    const minTrust = request.minTrustScore ?? 40;
    const excluded = new Set([request.requesterId, ...(request.excludeAgentIds ?? [])]);
    const candidates: DiscoveryCandidate[] = [];

    for (const agent of this.agents.values()) {
      if (excluded.has(agent.id)) {
        continue;
      }

      const missingCaps = request.requiredCapabilities.filter(
        (c) => !agent.capabilities.includes(c)
      );
      const missingPerms = request.requiredPermissions.filter(
        (p) => !agent.permissions.includes(p)
      );

      let eligible = true;
      let rejectionReason: string | undefined;

      if (agent.status !== "active") {
        eligible = false;
        rejectionReason = `Agent status is "${agent.status}" (stopped by human control).`;
      } else if (missingCaps.length > 0) {
        eligible = false;
        rejectionReason = `Missing capabilities: ${missingCaps.join(", ")}.`;
      } else if (missingPerms.length > 0) {
        eligible = false;
        rejectionReason = `Missing permissions: ${missingPerms.join(", ")}.`;
      } else if (agent.trustScore < minTrust) {
        eligible = false;
        rejectionReason = `Trust score ${agent.trustScore} is below minimum threshold ${minTrust}.`;
      }

      const matchedCaps = request.requiredCapabilities.length - missingCaps.length;
      const capabilityScore =
        request.requiredCapabilities.length === 0
          ? 100
          : Math.round((matchedCaps / request.requiredCapabilities.length) * 100);

      // Composite score weights verified trust (70%) + capability match (30%)
      const compositeScore = eligible
        ? Math.round(agent.trustScore * 0.7 + capabilityScore * 0.3)
        : 0;

      candidates.push({
        agentId: agent.id,
        agentName: agent.name,
        trustScore: agent.trustScore,
        status: agent.status,
        eligible,
        rejectionReason,
        capabilityScore,
        compositeScore,
      });
    }

    candidates.sort((a, b) => {
      if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
      return b.compositeScore - a.compositeScore;
    });

    const winner = candidates.find((c) => c.eligible);
    const selected = winner ? this.agents.get(winner.agentId) ?? null : null;

    let reason: string;
    if (!selected) {
      reason = `No eligible active agent found with capabilities [${request.requiredCapabilities.join(", ")}] and permissions [${request.requiredPermissions.join(", ")}] (min trust ${minTrust}).`;
    } else {
      const runnerUp = candidates.find((c) => c.eligible && c.agentId !== selected.id);
      reason = runnerUp
        ? `Selected ${selected.name} (trust ${selected.trustScore}, composite ${winner!.compositeScore}) over ${runnerUp.agentName} (trust ${runnerUp.trustScore}, composite ${runnerUp.compositeScore}) for [${request.requiredCapabilities.join(", ")}].`
        : `Selected ${selected.name} (trust ${selected.trustScore}) as the only eligible active agent for [${request.requiredCapabilities.join(", ")}].`;
    }

    this.appendAudit("discovery", request.requesterId, "PARTNER_DISCOVERED", reason, {
      requiredCapabilities: request.requiredCapabilities,
      requiredPermissions: request.requiredPermissions,
      selectedAgentId: selected?.id ?? null,
      candidateCount: candidates.length,
    });

    return {
      requesterId: request.requesterId,
      selected,
      candidates,
      reason,
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Bonus Feature: Just-in-Time Scoped Permission Leases
  // ---------------------------------------------------------------------------

  issuePermissionLease(
    taskId: string,
    agentId: string,
    scopes: PermissionScope[],
    ttlMs = 5 * 60 * 1000
  ): PermissionLease {
    const agent = this.agents.get(agentId);
    if (!agent) {
      throw new Error(`Cannot issue lease: unknown agent "${agentId}".`);
    }
    if (agent.status !== "active") {
      throw new Error(`Cannot issue lease: agent "${agentId}" is ${agent.status}.`);
    }
    const disallowed = scopes.filter((s) => !agent.permissions.includes(s));
    if (disallowed.length > 0) {
      throw new Error(
        `Cannot issue lease: agent "${agentId}" is not allowed scopes [${disallowed.join(", ")}].`
      );
    }

    const issuedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    const id = `lease-${sha256Hex(`${taskId}:${agentId}:${issuedAt}`).slice(0, 8)}`;
    const leaseHash = sha256Hex(canonicalJson({ id, taskId, agentId, scopes, issuedAt, expiresAt })).slice(0, 16);

    const lease: PermissionLease = {
      id,
      taskId,
      agentId,
      scopes: [...scopes],
      issuedAt,
      expiresAt,
      status: "active",
      leaseHash,
    };

    this.leases.unshift(lease);

    this.appendAudit(
      "lease",
      agentId,
      "JIT_LEASE_ISSUED",
      `Issued Just-in-Time permission lease ${id} granting [${scopes.join(", ")}] strictly for task ${taskId}.`,
      { leaseId: id, taskId, scopes, expiresAt }
    );

    return lease;
  }

  completeLease(leaseId: string, reason = "Task completed; lease auto-expired."): void {
    const lease = this.leases.find((l) => l.id === leaseId);
    if (!lease || lease.status !== "active") return;
    lease.status = "expired";
    lease.revocationReason = reason;
    this.appendAudit("lease", lease.agentId, "JIT_LEASE_EXPIRED", reason, {
      leaseId: lease.id,
      taskId: lease.taskId,
    });
  }

  revokeLease(leaseId: string, reason: string, actorId = "network-core"): void {
    const lease = this.leases.find((l) => l.id === leaseId);
    if (!lease || lease.status !== "active") return;
    lease.status = "revoked";
    lease.revocationReason = reason;
    this.appendAudit("lease", actorId, "JIT_LEASE_REVOKED", reason, {
      leaseId: lease.id,
      agentId: lease.agentId,
      taskId: lease.taskId,
    });
  }

  listLeases(): PermissionLease[] {
    return [...this.leases];
  }

  // ---------------------------------------------------------------------------
  // 5. Trust, Staking, Receipts & Anti-Sybil Reviews
  // ---------------------------------------------------------------------------

  lockReputationStake(agentId: string, stakeAmount: number, taskId: string): boolean {
    const agent = this.agents.get(agentId);
    if (!agent || agent.status !== "active") return false;
    agent.stakedTrust += stakeAmount;
    this.appendAudit(
      "trust",
      agentId,
      "STAKE_LOCKED",
      `${agent.name} staked ${stakeAmount} trust points in escrow for task ${taskId}.`,
      { taskId, stakeAmount }
    );
    return true;
  }

  releaseReputationStake(agentId: string, stakeAmount: number, taskId: string): void {
    const agent = this.agents.get(agentId);
    if (!agent) return;
    agent.stakedTrust = Math.max(0, agent.stakedTrust - stakeAmount);
    this.appendAudit(
      "trust",
      agentId,
      "STAKE_RELEASED",
      `Released ${stakeAmount} escrowed trust points back to ${agent.name} after verified completion of ${taskId}.`,
      { taskId, stakeAmount }
    );
  }

  slashReputationStake(agentId: string, stakeAmount: number, extraPenalty: number, reason: string): number {
    const agent = this.agents.get(agentId);
    if (!agent) return 0;
    agent.stakedTrust = Math.max(0, agent.stakedTrust - stakeAmount);
    agent.tasksFailed += 1;
    return this.adjustTrust(agentId, -(stakeAmount + extraPenalty), reason, "network-core");
  }

  adjustTrust(agentId: string, delta: number, reason: string, actorId = "network-core"): number {
    const agent = this.agents.get(agentId);
    if (!agent) return 0;

    const before = agent.trustScore;
    const after = clampTrust(before + delta);
    const actualDelta = after - before;
    agent.trustScore = after;
    agent.trustHistory.push({
      timestamp: new Date().toISOString(),
      score: after,
      delta: actualDelta,
      reason,
    });

    this.appendAudit(
      "trust",
      actorId,
      actualDelta >= 0 ? "TRUST_INCREASED" : "TRUST_SLASHED",
      `${agent.name} trust ${before} → ${after} (${actualDelta >= 0 ? "+" : ""}${actualDelta}): ${reason}`,
      { agentId, before, after, delta: actualDelta }
    );

    return after;
  }

  recordReceipt(receipt: TaskReceipt): void {
    this.receipts.unshift(receipt);
    const worker = this.agents.get(receipt.workerId);
    if (worker && receipt.verified) {
      worker.tasksCompleted += 1;
    }
    this.appendAudit(
      "teamwork",
      receipt.verifierId,
      "TASK_RECEIPT_SIGNED",
      `Dual-signed completion receipt ${receipt.id} recorded for task "${receipt.title}" (worker: ${receipt.workerId}, verifier: ${receipt.verifierId}).`,
      { receiptId: receipt.id, taskId: receipt.taskId, deliverableHash: receipt.deliverableHash }
    );
  }

  listReceipts(): TaskReceipt[] {
    return [...this.receipts];
  }

  /**
   * Anti-Fake-Review Trust Gate:
   * 1. Must be cryptographically signed by the reviewer.
   * 2. Cannot review yourself.
   * 3. Requires a dual-signed verified TaskReceipt between reviewer and target.
   * 4. Rejects reviews between agents sharing the same owner (Sybil / sockpuppet defense).
   * 5. Detects low-trust/zero-history sockpuppet clusters and collapses their weight to 0.
   * 6. Weights accepted reviews by the reviewer's own trust score.
   */
  submitReview(
    envelope: SignedEnvelope<{
      taskId: string;
      targetId: string;
      rating: number;
      comment: string;
    }>
  ): ReviewRecord {
    const now = new Date().toISOString();
    const { taskId, targetId, rating, comment } = envelope.payload;
    const reviewerId = envelope.agentId;
    const id = `rev-${sha256Hex(`${taskId}:${reviewerId}:${targetId}:${now}`).slice(0, 8)}`;

    const verification = this.verifySignedAction(envelope);
    if (!verification.ok) {
      const record: ReviewRecord = {
        id,
        taskId,
        reviewerId,
        targetId,
        rating,
        comment,
        effectiveWeight: 0,
        accepted: false,
        rejectionReason: verification.reason,
        timestamp: now,
      };
      this.reviews.unshift(record);
      return record;
    }

    const reviewer = this.agents.get(reviewerId)!;
    const target = this.agents.get(targetId);

    const reject = (rejectionReason: string): ReviewRecord => {
      const record: ReviewRecord = {
        id,
        taskId,
        reviewerId,
        targetId,
        rating,
        comment,
        effectiveWeight: 0,
        accepted: false,
        rejectionReason,
        timestamp: now,
      };
      this.reviews.unshift(record);
      this.appendAudit(
        "attack",
        reviewerId,
        "REVIEW_REJECTED",
        `Rejected review from ${reviewer.name} for ${target?.name ?? targetId}: ${rejectionReason}`,
        { reviewId: id, taskId, targetId, rating }
      );
      return record;
    };

    if (!target) {
      return reject(`Target agent "${targetId}" does not exist.`);
    }
    if (reviewer.id === target.id) {
      return reject("Self-reviews are forbidden.");
    }

    // Check 1: Receipt-gated review (must have a verified dual-signed receipt for this task)
    const matchingReceipt = this.receipts.find(
      (r) =>
        r.taskId === taskId &&
        r.verified &&
        ((r.requesterId === reviewerId && r.workerId === targetId) ||
          (r.verifierId === reviewerId && r.workerId === targetId) ||
          (r.workerId === reviewerId && r.requesterId === targetId))
    );

    if (!matchingReceipt) {
      return reject(
        `No verified dual-signed Task Receipt exists linking ${reviewerId} and ${targetId} on task "${taskId}".`
      );
    }

    // Check 2: Duplicate review for same task
    const alreadyReviewed = this.reviews.some(
      (r) => r.accepted && r.taskId === taskId && r.reviewerId === reviewerId && r.targetId === targetId
    );
    if (alreadyReviewed) {
      return reject(`Reviewer ${reviewerId} already submitted a review for task "${taskId}".`);
    }

    // Check 3: Same-owner collusion defense
    if (reviewer.owner.toLowerCase() === target.owner.toLowerCase()) {
      return reject(
        `Sybil/collusion defense: reviewer "${reviewer.id}" and target "${target.id}" share the same owner ("${reviewer.owner}").`
      );
    }

    // Check 4: Zero-history / low-trust Sybil account dampening
    if (reviewer.trustScore < 55 && reviewer.tasksCompleted === 0) {
      return reject(
        `Sybil defense: brand-new zero-history account "${reviewer.id}" (trust ${reviewer.trustScore}) carries 0 review weight.`
      );
    }

    // Accepted! Weight scales with reviewer's own verified trust (0.2..1.0)
    const effectiveWeight = Number(Math.max(0.2, reviewer.trustScore / 100).toFixed(2));
    const rawDelta = (rating - 3) * 2.5; // 5-star -> +5 max, 1-star -> -5 max
    const weightedDelta = Math.round(rawDelta * effectiveWeight);

    const record: ReviewRecord = {
      id,
      taskId,
      reviewerId,
      targetId,
      rating,
      comment,
      effectiveWeight,
      accepted: true,
      timestamp: now,
    };
    this.reviews.unshift(record);

    if (weightedDelta !== 0) {
      this.adjustTrust(
        targetId,
        weightedDelta,
        `Verified ${rating}★ review from ${reviewer.name} (weight ${effectiveWeight}) on task ${taskId}`,
        reviewerId
      );
    }

    return record;
  }

  listReviews(): ReviewRecord[] {
    return [...this.reviews];
  }

  // ---------------------------------------------------------------------------
  // 6. Human Control Plane (Kill Switches & Global Emergency Stop)
  // ---------------------------------------------------------------------------

  setAgentStatus(agentId: string, status: AgentStatus, reason?: string): AgentProfile {
    const agent = this.agents.get(agentId);
    if (!agent) {
      throw new Error(`Unknown agent "${agentId}".`);
    }

    const prevStatus = agent.status;
    agent.status = status;

    // Immediately revoke any active JIT permission leases if paused or revoked
    if (status !== "active") {
      for (const lease of this.leases) {
        if (lease.agentId === agentId && lease.status === "active") {
          this.revokeLease(
            lease.id,
            `Auto-revoked because human operator set ${agent.name} to "${status}".`,
            "human-operator"
          );
        }
      }
    }

    this.appendAudit(
      "human_control",
      "human-operator",
      status === "active" ? "AGENT_RESUMED" : "AGENT_KILL_SWITCH",
      reason ?? `Human operator changed ${agent.name} status: ${prevStatus} → ${status}.`,
      { agentId, prevStatus, status }
    );

    return agent;
  }

  setGlobalEmergencyStop(stopped: boolean, reason?: string): void {
    this.globalEmergencyStop = stopped;

    if (stopped) {
      for (const lease of this.leases) {
        if (lease.status === "active") {
          this.revokeLease(
            lease.id,
            "Auto-revoked by Global Emergency Stop.",
            "human-operator"
          );
        }
      }
    }

    this.appendAudit(
      "human_control",
      "human-operator",
      stopped ? "GLOBAL_EMERGENCY_STOP" : "GLOBAL_EMERGENCY_CLEARED",
      reason ??
        (stopped
          ? "Human operator triggered GLOBAL EMERGENCY STOP. All agent activity halted."
          : "Human operator cleared Global Emergency Stop. Network resumed."),
      { globalEmergencyStop: stopped }
    );
  }

  isGlobalEmergencyStopActive(): boolean {
    return this.globalEmergencyStop;
  }

  // ---------------------------------------------------------------------------
  // 7. Tamper-Evident SHA-256 Hash-Chained Audit Ledger
  // ---------------------------------------------------------------------------

  appendAudit(
    category: AuditCategory,
    actorId: string,
    action: string,
    reason: string,
    metadata?: Record<string, unknown>
  ): AuditEntry {
    const index = this.auditLog.length;
    const prevHash = index === 0 ? "0".repeat(64) : this.auditLog[index - 1].hash;
    const timestamp = new Date().toISOString();
    const id = `evt-${String(index + 1).padStart(4, "0")}`;

    const hashPayload = canonicalJson({
      index,
      id,
      timestamp,
      category,
      actorId,
      action,
      reason,
      metadata: metadata ?? null,
      prevHash,
    });
    const hash = sha256Hex(hashPayload);

    const entry: AuditEntry = {
      index,
      id,
      timestamp,
      category,
      actorId,
      action,
      reason,
      metadata,
      prevHash,
      hash,
    };

    this.auditLog.push(entry);
    return entry;
  }

  getAuditLog(): AuditEntry[] {
    return [...this.auditLog];
  }

  verifyAuditChain(entriesToCheck?: AuditEntry[]): AuditChainVerification {
    const entries = entriesToCheck ?? this.auditLog;
    let verified = 0;

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const expectedPrevHash = i === 0 ? "0".repeat(64) : entries[i - 1].hash;
      if (entry.prevHash !== expectedPrevHash) {
        return {
          valid: false,
          totalEntries: entries.length,
          verifiedEntries: verified,
          brokenAtIndex: i,
          message: `Chain link broken at block #${i + 1} (${entry.id}): prevHash mismatch.`,
        };
      }

      const recomputed = sha256Hex(
        canonicalJson({
          index: entry.index,
          id: entry.id,
          timestamp: entry.timestamp,
          category: entry.category,
          actorId: entry.actorId,
          action: entry.action,
          reason: entry.reason,
          metadata: entry.metadata ?? null,
          prevHash: entry.prevHash,
        })
      );

      if (recomputed !== entry.hash) {
        return {
          valid: false,
          totalEntries: entries.length,
          verifiedEntries: verified,
          brokenAtIndex: i,
          message: `Tampering detected at block #${i + 1} (${entry.id}): content hash does not match recorded SHA-256 digest.`,
        };
      }

      verified++;
    }

    return {
      valid: true,
      totalEntries: entries.length,
      verifiedEntries: verified,
      message: `Chain intact: ${verified}/${entries.length} blocks verified with SHA-256.`,
    };
  }

  // ---------------------------------------------------------------------------
  // 8. Serialization (Enables Zero-DB Stateless Vercel Serverless Sync)
  // ---------------------------------------------------------------------------

  exportSnapshot(): NetworkSnapshot {
    const privateKeysObj: Record<string, string> = {};
    for (const [k, v] of this.privateKeys.entries()) {
      privateKeysObj[k] = v;
    }

    return {
      version: 1,
      globalEmergencyStop: this.globalEmergencyStop,
      agents: this.listAgents(),
      privateKeys: privateKeysObj,
      usedNonces: Array.from(this.usedNonces),
      leases: [...this.leases],
      receipts: [...this.receipts],
      reviews: [...this.reviews],
      auditLog: [...this.auditLog],
    };
  }

  static fromSnapshot(snapshot: NetworkSnapshot): AgentMeshNetwork {
    const net = new AgentMeshNetwork(true);
    net.globalEmergencyStop = snapshot.globalEmergencyStop;
    for (const agent of snapshot.agents) {
      net.agents.set(agent.id, {
        ...agent,
        capabilities: [...agent.capabilities],
        permissions: [...agent.permissions],
        trustHistory: [...agent.trustHistory],
      });
    }
    for (const [k, v] of Object.entries(snapshot.privateKeys)) {
      net.privateKeys.set(k, v);
    }
    for (const nonce of snapshot.usedNonces) {
      net.usedNonces.add(nonce);
    }
    net.leases = [...snapshot.leases];
    net.receipts = [...snapshot.receipts];
    net.reviews = [...snapshot.reviews];
    net.auditLog = [...snapshot.auditLog];
    return net;
  }
}

/**
 * Creates a clean default AgentMesh network with 4 well-scoped synthetic agents.
 */
export function createDefaultNetwork(): AgentMeshNetwork {
  const network = new AgentMeshNetwork();

  network.registerAgent({
    id: "scout-alpha",
    name: "Scout-Alpha",
    role: "Security Scanner & Coordinator",
    description: "Scans codebases for security flaws and autonomously discovers trusted specialists.",
    owner: "org-secops",
    capabilities: ["scan-code", "audit-security", "coordinate"],
    permissions: ["read:repo", "discover:agents"],
    initialTrust: 84,
  });

  network.registerAgent({
    id: "builder-nova",
    name: "Builder-Nova",
    role: "Senior Remediation Engineer",
    description: "Applies minimal, verifiable security patches under Just-in-Time permission leases.",
    owner: "org-platform",
    capabilities: ["fix-bugs"],
    permissions: ["read:repo", "write:patch"],
    initialTrust: 88,
  });

  network.registerAgent({
    id: "builder-rookie",
    name: "Builder-Rookie",
    role: "Junior Patch Agent",
    description: "Newly onboarded patch agent with lower verified reputation.",
    owner: "org-labs",
    capabilities: ["fix-bugs"],
    permissions: ["read:repo", "write:patch"],
    initialTrust: 56,
  });

  network.registerAgent({
    id: "verifier-vex",
    name: "Verifier-Vex",
    role: "Independent Verification Auditor",
    description: "Runs objective automated assertions before co-signing any completion receipt.",
    owner: "org-assurance",
    capabilities: ["verify-fixes", "audit-security"],
    permissions: ["read:repo", "run:checks", "sign:receipt"],
    initialTrust: 91,
  });

  return network;
}

/**
 * Creates a clean empty network (0 agents) for first-load onboarding
 * before the user registers their own agents or clicks "Try Sample Data".
 */
export function createEmptyNetwork(): AgentMeshNetwork {
  return new AgentMeshNetwork();
}

/**
 * Creates a rich 10-agent multi-organization sample network with clear roles,
 * distinct trust tiers, and starter verified receipts so the UI is immediately alive.
 */
export function createSampleNetwork(): AgentMeshNetwork {
  const network = new AgentMeshNetwork();

  const sampleAgents: RegisterAgentInput[] = [
    {
      id: "scout-alpha",
      name: "Scout-Alpha",
      role: "Lead Security Scanner",
      description: "Scans repositories for vulnerabilities and autonomously discovers trusted specialists.",
      owner: "org-secops",
      capabilities: ["scan-code", "audit-security", "coordinate"],
      permissions: ["read:repo", "discover:agents"],
      initialTrust: 88,
    },
    {
      id: "scout-prism",
      name: "Scout-Prism",
      role: "Dependency & CVE Scout",
      description: "Monitors package manifests for supply-chain and CVE anomalies.",
      owner: "org-threatintel",
      capabilities: ["scan-code", "audit-security"],
      permissions: ["read:repo", "discover:agents"],
      initialTrust: 76,
    },
    {
      id: "builder-nova",
      name: "Builder-Nova",
      role: "Senior Remediation Engineer",
      description: "Applies minimal, verifiable security patches under Just-in-Time permission leases.",
      owner: "org-platform",
      capabilities: ["fix-bugs"],
      permissions: ["read:repo", "write:patch"],
      initialTrust: 92,
    },
    {
      id: "builder-forge",
      name: "Builder-Forge",
      role: "Backend Patch Specialist",
      description: "Hardens SQL queries, auth middleware, and API handlers.",
      owner: "org-coreinfra",
      capabilities: ["fix-bugs"],
      permissions: ["read:repo", "write:patch"],
      initialTrust: 83,
    },
    {
      id: "builder-rookie",
      name: "Builder-Rookie",
      role: "Junior Patch Agent",
      description: "Newly onboarded patch agent still building verified reputation.",
      owner: "org-labs",
      capabilities: ["fix-bugs"],
      permissions: ["read:repo", "write:patch"],
      initialTrust: 58,
    },
    {
      id: "verifier-vex",
      name: "Verifier-Vex",
      role: "Lead Verification Auditor",
      description: "Runs objective automated assertions before co-signing any completion receipt.",
      owner: "org-assurance",
      capabilities: ["verify-fixes", "audit-security"],
      permissions: ["read:repo", "run:checks", "sign:receipt"],
      initialTrust: 94,
    },
    {
      id: "verifier-kestrel",
      name: "Verifier-Kestrel",
      role: "Compliance & Schema Verifier",
      description: "Validates policy invariants, schema safety, and audit integrity.",
      owner: "org-compliance",
      capabilities: ["verify-fixes"],
      permissions: ["read:repo", "run:checks", "sign:receipt"],
      initialTrust: 81,
    },
    {
      id: "guardian-aegis",
      name: "Guardian-Aegis",
      role: "Zero-Trust Lease Coordinator",
      description: "Monitors scope boundaries, lease expirations, and cross-org delegation.",
      owner: "org-trustops",
      capabilities: ["audit-security", "coordinate"],
      permissions: ["read:repo", "discover:agents"],
      initialTrust: 90,
    },
    {
      id: "analyst-orion",
      name: "Analyst-Orion",
      role: "Threat Telemetry Analyst",
      description: "Correlates anomalous agent bids and signature replay patterns.",
      owner: "org-research",
      capabilities: ["scan-code", "audit-security"],
      permissions: ["read:repo"],
      initialTrust: 79,
    },
    {
      id: "canary-drift",
      name: "Canary-Drift",
      role: "Experimental Sandbox Agent",
      description: "Low-trust experimental agent kept below high-stakes discovery thresholds.",
      owner: "org-sandbox",
      capabilities: ["fix-bugs"],
      permissions: ["read:repo", "write:patch"],
      initialTrust: 46,
    },
  ];

  for (const agent of sampleAgents) {
    network.registerAgent(agent);
  }

  // Seed 2 realistic verified historical receipts so the topology & trust graph feel alive
  const r1: TaskReceipt = {
    id: "rcpt-seed-01",
    taskId: "task-seed-auth-01",
    title: "Parameterize Legacy Session Query",
    requesterId: "scout-alpha",
    workerId: "builder-nova",
    verifierId: "verifier-vex",
    verified: true,
    deliverableHash: sha256Hex("seed-deliverable-01"),
    workerSignature: network.signAsAgent("builder-nova", "SEED_WORK", { id: 1 }).signature,
    verifierSignature: network.signAsAgent("verifier-vex", "SEED_VERIFY", { id: 1 }).signature,
    timestamp: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
  };
  network.recordReceipt(r1);

  const r2: TaskReceipt = {
    id: "rcpt-seed-02",
    taskId: "task-seed-cve-02",
    title: "Patch Dependency Deserialization Bug",
    requesterId: "scout-prism",
    workerId: "builder-forge",
    verifierId: "verifier-kestrel",
    verified: true,
    deliverableHash: sha256Hex("seed-deliverable-02"),
    workerSignature: network.signAsAgent("builder-forge", "SEED_WORK", { id: 2 }).signature,
    verifierSignature: network.signAsAgent("verifier-kestrel", "SEED_VERIFY", { id: 2 }).signature,
    timestamp: new Date(Date.now() - 1000 * 60 * 7).toISOString(),
  };
  network.recordReceipt(r2);

  // Seed one active JIT lease on Builder-Nova for visual inspection
  network.issuePermissionLease("task-live-standby", "builder-nova", ["write:patch"], 10 * 60 * 1000);

  return network;
}
