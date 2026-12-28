import {
  agentKeys,
  agents,
  and,
  auditEvents,
  desc,
  eq,
  isNull,
  lt,
  protocolMessageDispositions,
  protocolMessages,
  registrationChallenges,
  sandboxSessions,
  type AgentMeshDb,
} from "@agentmesh/database";
import {
  RegisterAgentRequestSchema,
  SignedMessageEnvelopeSchema,
  type RegisterAgentRequest,
} from "@agentmesh/protocol";
import {
  canonicalJson,
  generateCryptographicNonce,
  generateEd25519KeyPair,
  sha256Hex,
  validateEd25519PublicKey,
  verifyProtocolMessageSignature,
  verifyRegistrationChallengeSignature,
} from "./crypto.js";

const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const DEFAULT_CHALLENGE_TTL_MS = 1000 * 60 * 5; // 5 minutes
const MAX_CLOCK_SKEW_MS = 1000 * 60 * 5; // 5 minutes

/**
 * Trusted server-side ephemeral keyring for controlled demo agents only.
 * Private keys are NEVER persisted to the DB, audit log, or returned in any public response.
 */
const controlledDemoPrivateKeys = new Map<string, string>();

export interface PublicAgentRecord {
  id: string;
  sessionId: string;
  handle: string;
  displayName: string;
  ownerOrg: string;
  role: string;
  description: string;
  capabilities: string[];
  declaredScopes: string[];
  status: string;
  reputationTier: string;
  reputationScore: number;
  createdAt: string;
  identity: {
    keyId: string;
    algorithm: string;
    publicKeyPem: string;
    keyFingerprint: string;
    verificationState: string;
    keyStatus: string;
    registeredAt: string;
    verifiedAt: string | null;
  } | null;
}

export interface ChallengeRecord {
  challengeId: string;
  sessionId: string;
  agentId: string;
  keyId: string;
  publicKeyPem: string;
  nonce: string;
  expiresAt: string;
}

export interface MessageSubmissionResult {
  accepted: boolean;
  reasonCode: string;
  message: string;
  messageId?: string;
}

function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

function getPgConstraintName(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { constraint?: string; cause?: { constraint?: string } };
  return e.constraint ?? e.cause?.constraint;
}

export class IdentityService {
  constructor(private readonly db: AgentMeshDb) {}

  // ---------------------------------------------------------------------------
  // 1. Sandbox Session Lifecycle (PostgreSQL-backed)
  // ---------------------------------------------------------------------------

  async createSession(ttlMs: number = DEFAULT_SESSION_TTL_MS) {
    const expiresAt = new Date(Date.now() + ttlMs);
    const [session] = await this.db
      .insert(sandboxSessions)
      .values({ status: "active", emergencyStop: false, expiresAt })
      .returning();

    await this.appendAudit(
      session.id,
      "identity",
      "system",
      "SANDBOX_SESSION_CREATED",
      "Isolated visitor sandbox session initialized."
    );
    return session;
  }

  async getActiveSession(sessionId: string) {
    const [session] = await this.db
      .select()
      .from(sandboxSessions)
      .where(eq(sandboxSessions.id, sessionId))
      .limit(1);

    if (!session) return null;
    if (session.status !== "active" || session.expiresAt.getTime() <= Date.now()) {
      return null;
    }
    return session;
  }

  async resetSession(sessionId: string): Promise<void> {
    await this.db.delete(sandboxSessions).where(eq(sandboxSessions.id, sessionId));
  }

  /**
   * Cleanup expired registration challenges and expired protocol message nonce records
   * past their retention grace window.
   */
  async cleanupExpiredRecords(retentionGraceMs: number = 1000 * 60 * 60 * 24): Promise<{
    expiredChallengesRemoved: number;
    expiredMessagesRemoved: number;
  }> {
    const cutoff = new Date(Date.now() - retentionGraceMs);
    const removedChallenges = await this.db
      .delete(registrationChallenges)
      .where(lt(registrationChallenges.expiresAt, cutoff))
      .returning({ id: registrationChallenges.id });

    const removedMessages = await this.db
      .delete(protocolMessages)
      .where(lt(protocolMessages.expiresAt, cutoff))
      .returning({ id: protocolMessages.id });

    return {
      expiredChallengesRemoved: removedChallenges.length,
      expiredMessagesRemoved: removedMessages.length,
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Agent Registration & Proof of Possession
  // ---------------------------------------------------------------------------

  async registerAgent(
    sessionId: string,
    rawInput: RegisterAgentRequest
  ): Promise<{
    ok: boolean;
    statusCode: number;
    error?: string;
    agent?: PublicAgentRecord;
    challengeRequired?: boolean;
  }> {
    const session = await this.getActiveSession(sessionId);
    if (!session) {
      return { ok: false, statusCode: 401, error: "Sandbox session is invalid or expired." };
    }

    const parsed = RegisterAgentRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        statusCode: 400,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      };
    }

    const input = parsed.data;
    const normalizedHandle = input.handle.startsWith("@")
      ? input.handle.toLowerCase()
      : `@${input.handle.toLowerCase()}`;

    let publicKeyPem: string;
    let fingerprint: string;
    let keyId: string;
    let verificationState: "challenge_pending" | "verified";

    if (input.publicKeyPem) {
      const check = validateEd25519PublicKey(input.publicKeyPem);
      if (!check.valid || !check.normalizedPem || !check.fingerprint) {
        return { ok: false, statusCode: 400, error: check.error ?? "Invalid public key." };
      }
      publicKeyPem = check.normalizedPem;
      fingerprint = check.fingerprint;
      keyId = input.keyId ?? `key-${fingerprint.slice(0, 12)}`;
      // Externally supplied public keys ALWAYS require Proof-of-Possession challenge verification
      verificationState = "challenge_pending";
    } else {
      const generated = generateEd25519KeyPair(input.keyId);
      publicKeyPem = generated.publicKeyPem;
      fingerprint = generated.fingerprint;
      keyId = generated.keyId;
      // Controlled demo runtime holds private key server-side only (never exposed)
      controlledDemoPrivateKeys.set(`${sessionId}:${keyId}`, generated.privateKeyPem);
      verificationState = "verified";
    }

    try {
      const [createdAgent] = await this.db
        .insert(agents)
        .values({
          sessionId,
          handle: normalizedHandle,
          displayName: input.displayName,
          ownerOrg: input.ownerOrg,
          role: input.role,
          description: input.description,
          capabilities: input.capabilities,
          declaredScopes: input.declaredScopes,
          status: "active",
          // All newly registered agents start at initial "new" reputation regardless of identity verification
          reputationTier: "new",
          reputationScore: 10,
        })
        .returning();

      const [createdKey] = await this.db
        .insert(agentKeys)
        .values({
          sessionId,
          agentId: createdAgent.id,
          keyId,
          algorithm: "ed25519",
          publicKeyPem,
          keyFingerprint: fingerprint,
          verificationState,
          status: "active",
          verifiedAt: verificationState === "verified" ? new Date() : null,
        })
        .returning();

      await this.appendAudit(
        sessionId,
        "identity",
        createdAgent.id,
        "AGENT_REGISTERED",
        `Registered agent ${createdAgent.displayName} (${normalizedHandle}) with Ed25519 key ${keyId} (${verificationState}).`,
        {
          agentId: createdAgent.id,
          keyId,
          keyFingerprint: fingerprint,
          verificationState,
        }
      );

      return {
        ok: true,
        statusCode: 201,
        challengeRequired: verificationState === "challenge_pending",
        agent: this.formatPublicAgent(createdAgent, createdKey),
      };
    } catch (err) {
      if (getPgErrorCode(err) === "23505") {
        const constraint = getPgConstraintName(err) ?? "";
        if (constraint.includes("handle")) {
          return {
            ok: false,
            statusCode: 409,
            error: `Agent handle "${normalizedHandle}" is already registered in this session.`,
          };
        }
        return {
          ok: false,
          statusCode: 409,
          error: "Duplicate key identifier or public key fingerprint in this session.",
        };
      }
      throw err;
    }
  }

  async issueRegistrationChallenge(
    sessionId: string,
    agentId: string,
    ttlMs: number = DEFAULT_CHALLENGE_TTL_MS
  ): Promise<{ ok: boolean; statusCode: number; error?: string; challenge?: ChallengeRecord }> {
    const session = await this.getActiveSession(sessionId);
    if (!session) {
      return { ok: false, statusCode: 401, error: "Sandbox session is invalid or expired." };
    }

    const [keyRow] = await this.db
      .select()
      .from(agentKeys)
      .where(
        and(
          eq(agentKeys.sessionId, sessionId),
          eq(agentKeys.agentId, agentId),
          eq(agentKeys.status, "active")
        )
      )
      .limit(1);

    if (!keyRow) {
      return { ok: false, statusCode: 404, error: "Active agent key not found in this session." };
    }

    const nonce = generateCryptographicNonce(24);
    const expiresAt = new Date(Date.now() + ttlMs);

    const [created] = await this.db
      .insert(registrationChallenges)
      .values({
        sessionId,
        agentId,
        keyId: keyRow.keyId,
        publicKeyPem: keyRow.publicKeyPem,
        nonce,
        expiresAt,
      })
      .returning();

    await this.appendAudit(
      sessionId,
      "identity",
      agentId,
      "REGISTRATION_CHALLENGE_ISSUED",
      `Issued proof-of-possession challenge ${created.id} bound to key ${keyRow.keyId}.`,
      { challengeId: created.id, keyId: keyRow.keyId, expiresAt: expiresAt.toISOString() }
    );

    return {
      ok: true,
      statusCode: 201,
      challenge: {
        challengeId: created.id,
        sessionId,
        agentId,
        keyId: created.keyId,
        publicKeyPem: created.publicKeyPem,
        nonce: created.nonce,
        expiresAt: created.expiresAt.toISOString(),
      },
    };
  }

  async verifyRegistrationChallenge(
    sessionId: string,
    agentId: string,
    challengeId: string,
    signature: string
  ): Promise<{ ok: boolean; statusCode: number; error?: string; verifiedAt?: string }> {
    const session = await this.getActiveSession(sessionId);
    if (!session) {
      return { ok: false, statusCode: 401, error: "Sandbox session is invalid or expired." };
    }

    const [challenge] = await this.db
      .select()
      .from(registrationChallenges)
      .where(
        and(
          eq(registrationChallenges.id, challengeId),
          eq(registrationChallenges.sessionId, sessionId),
          eq(registrationChallenges.agentId, agentId)
        )
      )
      .limit(1);

    if (!challenge) {
      return { ok: false, statusCode: 404, error: "Challenge not found for this session and agent." };
    }

    if (challenge.consumedAt) {
      await this.appendAudit(
        sessionId,
        "security",
        agentId,
        "CHALLENGE_REPLAY_REJECTED",
        `Rejected already-consumed challenge ${challengeId}.`
      );
      return { ok: false, statusCode: 409, error: "Registration challenge has already been consumed." };
    }

    if (challenge.expiresAt.getTime() <= Date.now()) {
      await this.appendAudit(
        sessionId,
        "security",
        agentId,
        "CHALLENGE_EXPIRED_REJECTED",
        `Rejected expired challenge ${challengeId}.`
      );
      return { ok: false, statusCode: 410, error: "Registration challenge has expired." };
    }

    const validSig = verifyRegistrationChallengeSignature(
      {
        sessionId: challenge.sessionId,
        agentId: challenge.agentId,
        keyId: challenge.keyId,
        publicKeyPem: challenge.publicKeyPem,
        nonce: challenge.nonce,
        expiresAt: challenge.expiresAt.toISOString(),
      },
      signature,
      challenge.publicKeyPem
    );

    if (!validSig) {
      await this.appendAudit(
        sessionId,
        "security",
        agentId,
        "CHALLENGE_SIGNATURE_INVALID",
        `Rejected invalid Ed25519 proof-of-possession signature for challenge ${challengeId}.`
      );
      return {
        ok: false,
        statusCode: 401,
        error: "Invalid Ed25519 proof-of-possession signature.",
      };
    }

    // Atomic one-time challenge consumption (prevents concurrent double-consume)
    const now = new Date();
    const consumed = await this.db
      .update(registrationChallenges)
      .set({ consumedAt: now })
      .where(
        and(
          eq(registrationChallenges.id, challengeId),
          eq(registrationChallenges.sessionId, sessionId),
          eq(registrationChallenges.agentId, agentId),
          isNull(registrationChallenges.consumedAt)
        )
      )
      .returning();

    if (consumed.length === 0) {
      return { ok: false, statusCode: 409, error: "Registration challenge has already been consumed." };
    }

    await this.db
      .update(agentKeys)
      .set({ verificationState: "verified", verifiedAt: now })
      .where(
        and(
          eq(agentKeys.sessionId, sessionId),
          eq(agentKeys.agentId, agentId),
          eq(agentKeys.keyId, challenge.keyId),
          eq(agentKeys.status, "active")
        )
      );

    await this.appendAudit(
      sessionId,
      "identity",
      agentId,
      "IDENTITY_PROOF_OF_POSSESSION_VERIFIED",
      `Verified Ed25519 proof of key possession for key ${challenge.keyId}. Reputation remains separate at initial tier.`,
      { challengeId, keyId: challenge.keyId }
    );

    return { ok: true, statusCode: 200, verifiedAt: now.toISOString() };
  }

  // ---------------------------------------------------------------------------
  // 3. Directory & Public Identity Inspection (Zero Private Key Exposure)
  // ---------------------------------------------------------------------------

  async listAgents(sessionId: string): Promise<PublicAgentRecord[]> {
    const agentRows = await this.db
      .select()
      .from(agents)
      .where(eq(agents.sessionId, sessionId))
      .orderBy(desc(agents.createdAt));

    const keyRows = await this.db
      .select()
      .from(agentKeys)
      .where(eq(agentKeys.sessionId, sessionId));

    const keyByAgent = new Map(keyRows.map((k) => [k.agentId, k]));
    return agentRows.map((a) => this.formatPublicAgent(a, keyByAgent.get(a.id) ?? null));
  }

  async getAgentProfile(sessionId: string, agentId: string): Promise<PublicAgentRecord | null> {
    const [agentRow] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, sessionId), eq(agents.id, agentId)))
      .limit(1);

    if (!agentRow) return null;

    const [keyRow] = await this.db
      .select()
      .from(agentKeys)
      .where(and(eq(agentKeys.sessionId, sessionId), eq(agentKeys.agentId, agentId)))
      .orderBy(desc(agentKeys.createdAt))
      .limit(1);

    return this.formatPublicAgent(agentRow, keyRow ?? null);
  }

  // ---------------------------------------------------------------------------
  // 4. Signed Agent Message Verification (12-Step Sequence + Atomic Replay Guard)
  // ---------------------------------------------------------------------------

  async submitSignedMessage(
    authenticatedSessionId: string,
    rawEnvelope: unknown
  ): Promise<MessageSubmissionResult> {
    const recordDisposition = async (
      disposition: "accepted" | "rejected",
      reasonCode: string,
      reasonDetail: string,
      meta?: { messageId?: string; senderId?: string; recipientId?: string; messageType?: string }
    ): Promise<MessageSubmissionResult> => {
      await this.db.insert(protocolMessageDispositions).values({
        sessionId: authenticatedSessionId,
        messageId: meta?.messageId ?? null,
        senderId: meta?.senderId ?? null,
        recipientId: meta?.recipientId ?? null,
        messageType: meta?.messageType ?? null,
        disposition,
        reasonCode,
        reasonDetail,
      });

      await this.appendAudit(
        authenticatedSessionId,
        disposition === "accepted" ? "collaboration" : "security",
        meta?.senderId ?? "unknown-sender",
        disposition === "accepted" ? "PROTOCOL_MESSAGE_ACCEPTED" : "PROTOCOL_MESSAGE_REJECTED",
        `${reasonCode}: ${reasonDetail}`,
        { messageId: meta?.messageId, recipientId: meta?.recipientId, messageType: meta?.messageType }
      );

      return {
        accepted: disposition === "accepted",
        reasonCode,
        message: reasonDetail,
        messageId: meta?.messageId,
      };
    };

    // Step 1: Schema & protocol version validation
    const parsed = SignedMessageEnvelopeSchema.safeParse(rawEnvelope);
    if (!parsed.success) {
      return recordDisposition(
        "rejected",
        "INVALID_SCHEMA",
        "Message failed protocol schema or version validation."
      );
    }
    const env = parsed.data;
    const meta = {
      messageId: env.messageId,
      senderId: env.senderId,
      recipientId: env.recipientId,
      messageType: env.messageType,
    };

    // Step 2: Sandbox session association (blocks cross-session submission)
    if (env.sessionId !== authenticatedSessionId) {
      return recordDisposition(
        "rejected",
        "CROSS_SESSION_MISMATCH",
        "Message sessionId does not match the authenticated sandbox session.",
        meta
      );
    }

    const session = await this.getActiveSession(authenticatedSessionId);
    if (!session) {
      return {
        accepted: false,
        reasonCode: "SESSION_INVALID",
        message: "Sandbox session is invalid or expired.",
      };
    }
    if (session.emergencyStop) {
      return recordDisposition(
        "rejected",
        "EMERGENCY_STOP_ACTIVE",
        "Global emergency stop is active for this sandbox session.",
        meta
      );
    }

    // Step 3: Registered sender identity (strictly within authenticatedSessionId)
    const [sender] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, authenticatedSessionId), eq(agents.id, env.senderId)))
      .limit(1);

    if (!sender) {
      return recordDisposition(
        "rejected",
        "UNKNOWN_SENDER",
        "Sender agent is not registered in this sandbox session.",
        meta
      );
    }

    // Step 4 & 5: Sender-to-key association & key validity/revocation status
    const [keyRow] = await this.db
      .select()
      .from(agentKeys)
      .where(
        and(
          eq(agentKeys.sessionId, authenticatedSessionId),
          eq(agentKeys.agentId, env.senderId),
          eq(agentKeys.keyId, env.keyId)
        )
      )
      .limit(1);

    if (!keyRow) {
      return recordDisposition(
        "rejected",
        "KEY_NOT_ASSOCIATED",
        "Key identifier is not associated with the claimed sender in this session.",
        meta
      );
    }

    if (keyRow.status === "revoked" || keyRow.verificationState === "revoked") {
      return recordDisposition(
        "rejected",
        "KEY_REVOKED",
        "Signing key has been revoked and cannot authenticate messages.",
        meta
      );
    }

    if (keyRow.verificationState !== "verified") {
      return recordDisposition(
        "rejected",
        "IDENTITY_UNVERIFIED",
        "Sender key has not completed Ed25519 proof-of-possession verification.",
        meta
      );
    }

    // Step 6: Cryptographic signature verification (never penalizes claimed sender on forged sig!)
    const sigValid = verifyProtocolMessageSignature(env, keyRow.publicKeyPem);
    if (!sigValid) {
      return recordDisposition(
        "rejected",
        "INVALID_SIGNATURE",
        "Ed25519 signature verification failed (invalid signature or altered payload).",
        meta
      );
    }

    // Step 7: Intended recipient validation (must exist in SAME session)
    const [recipient] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, authenticatedSessionId), eq(agents.id, env.recipientId)))
      .limit(1);

    if (!recipient || recipient.status === "revoked") {
      return recordDisposition(
        "rejected",
        "INVALID_RECIPIENT",
        "Intended recipient does not exist or is revoked in this session.",
        meta
      );
    }

    // Step 8: Timestamp & expiration validation
    const nowMs = Date.now();
    const issuedMs = new Date(env.issuedAt).getTime();
    const expiresMs = new Date(env.expiresAt).getTime();
    if (
      !Number.isFinite(issuedMs) ||
      !Number.isFinite(expiresMs) ||
      issuedMs > nowMs + MAX_CLOCK_SKEW_MS ||
      expiresMs <= nowMs ||
      expiresMs <= issuedMs
    ) {
      return recordDisposition(
        "rejected",
        "MESSAGE_EXPIRED_OR_INVALID_TIME",
        "Message is expired or has an invalid issuance/expiration window.",
        meta
      );
    }

    // Step 11 (checked before insert): Agent execution state
    if (sender.status !== "active") {
      return recordDisposition(
        "rejected",
        "SENDER_INACTIVE",
        `Sender agent is currently "${sender.status}" and cannot send authenticated messages.`,
        meta
      );
    }

    // Step 12: Basic authorization check
    if (env.senderId === env.recipientId && env.messageType === "VERIFICATION_RESULT") {
      return recordDisposition(
        "rejected",
        "SELF_VERIFICATION_FORBIDDEN",
        "An agent cannot submit an independent VERIFICATION_RESULT to itself.",
        meta
      );
    }

    // Step 9 & 10: Atomic DB-backed Message ID uniqueness & Nonce Replay Protection
    try {
      await this.db.insert(protocolMessages).values({
        sessionId: authenticatedSessionId,
        messageId: env.messageId,
        protocolVersion: env.protocolVersion,
        senderAgentId: env.senderId,
        recipientAgentId: env.recipientId,
        keyId: env.keyId,
        taskId: env.taskId ?? null,
        workspaceId: env.workspaceId ?? null,
        messageType: env.messageType,
        nonce: env.nonce,
        payload: env.payload,
        signature: env.signature,
        issuedAt: new Date(env.issuedAt),
        expiresAt: new Date(env.expiresAt),
      });
    } catch (err) {
      if (getPgErrorCode(err) === "23505") {
        const constraint = getPgConstraintName(err) ?? "";
        if (constraint.includes("message_id")) {
          return recordDisposition(
            "rejected",
            "DUPLICATE_MESSAGE_ID",
            "Duplicate messageId rejected by atomic uniqueness constraint.",
            meta
          );
        }
        return recordDisposition(
          "rejected",
          "REPLAYED_NONCE",
          "Replayed nonce rejected by atomic database uniqueness constraint.",
          meta
        );
      }
      throw err;
    }

    return recordDisposition(
      "accepted",
      "ACCEPTED",
      `Verified and accepted ${env.messageType} message from ${sender.handle} to ${recipient.handle}.`,
      meta
    );
  }

  // ---------------------------------------------------------------------------
  // 5. Identity Lifecycle & Human Controls
  // ---------------------------------------------------------------------------

  async revokeAgentKey(
    sessionId: string,
    agentId: string,
    keyId: string | undefined,
    operatorId: string,
    reason: string
  ): Promise<{ ok: boolean; statusCode: number; error?: string }> {
    const whereClause = keyId
      ? and(
          eq(agentKeys.sessionId, sessionId),
          eq(agentKeys.agentId, agentId),
          eq(agentKeys.keyId, keyId)
        )
      : and(eq(agentKeys.sessionId, sessionId), eq(agentKeys.agentId, agentId));

    const updated = await this.db
      .update(agentKeys)
      .set({
        status: "revoked",
        verificationState: "revoked",
        revokedAt: new Date(),
      })
      .where(whereClause)
      .returning();

    if (updated.length === 0) {
      return { ok: false, statusCode: 404, error: "Agent key not found in this session." };
    }

    await this.appendAudit(
      sessionId,
      "human_control",
      operatorId,
      "AGENT_KEY_REVOKED",
      reason || `Revoked cryptographic key for agent ${agentId}.`,
      { agentId, revokedKeyIds: updated.map((k) => k.keyId) }
    );

    return { ok: true, statusCode: 200 };
  }

  async setAgentExecutionState(
    sessionId: string,
    agentId: string,
    nextStatus: "active" | "suspended" | "stopped",
    operatorId: string,
    reason: string
  ): Promise<{ ok: boolean; statusCode: number; error?: string; status?: string }> {
    const updated = await this.db
      .update(agents)
      .set({ status: nextStatus })
      .where(and(eq(agents.sessionId, sessionId), eq(agents.id, agentId)))
      .returning();

    if (updated.length === 0) {
      return { ok: false, statusCode: 404, error: "Agent not found in this session." };
    }

    await this.appendAudit(
      sessionId,
      "human_control",
      operatorId,
      nextStatus === "stopped"
        ? "AGENT_STOPPED"
        : nextStatus === "suspended"
          ? "AGENT_SUSPENDED"
          : "AGENT_RESTORED",
      reason || `Agent ${updated[0].handle} transitioned to ${nextStatus}.`,
      { agentId, status: nextStatus }
    );

    return { ok: true, statusCode: 200, status: nextStatus };
  }

  async listIdentityAuditEvents(sessionId: string, limit: number = 50) {
    return this.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.sessionId, sessionId))
      .orderBy(desc(auditEvents.blockIndex))
      .limit(Math.min(Math.max(limit, 1), 200));
  }

  // ---------------------------------------------------------------------------
  // Internal helpers
  // ---------------------------------------------------------------------------

  private formatPublicAgent(
    a: typeof agents.$inferSelect,
    k: typeof agentKeys.$inferSelect | null
  ): PublicAgentRecord {
    return {
      id: a.id,
      sessionId: a.sessionId,
      handle: a.handle,
      displayName: a.displayName,
      ownerOrg: a.ownerOrg,
      role: a.role,
      description: a.description,
      capabilities: a.capabilities,
      declaredScopes: a.declaredScopes,
      status: a.status,
      reputationTier: a.reputationTier,
      reputationScore: a.reputationScore,
      createdAt: a.createdAt.toISOString(),
      identity: k
        ? {
            keyId: k.keyId,
            algorithm: k.algorithm,
            publicKeyPem: k.publicKeyPem,
            keyFingerprint: k.keyFingerprint,
            verificationState: k.verificationState,
            keyStatus: k.status,
            registeredAt: k.createdAt.toISOString(),
            verifiedAt: k.verifiedAt ? k.verifiedAt.toISOString() : null,
          }
        : null,
    };
  }

  public async appendAudit(
    sessionId: string,
    category: string,
    actorId: string,
    action: string,
    reason: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    const [latest] = await this.db
      .select({ blockIndex: auditEvents.blockIndex, currHash: auditEvents.currHash })
      .from(auditEvents)
      .where(eq(auditEvents.sessionId, sessionId))
      .orderBy(desc(auditEvents.blockIndex))
      .limit(1);

    const blockIndex = latest ? latest.blockIndex + 1 : 0;
    const prevHash = latest ? latest.currHash : "0".repeat(64);
    const createdAt = new Date();
    const currHash = sha256Hex(
      canonicalJson({
        action,
        actorId,
        blockIndex,
        category,
        createdAt: createdAt.toISOString(),
        metadata: metadata ?? null,
        prevHash,
        reason,
        sessionId,
      })
    );

    try {
      await this.db.insert(auditEvents).values({
        sessionId,
        blockIndex,
        category,
        actorId,
        action,
        reason,
        prevHash,
        currHash,
        metadata: metadata ?? null,
        createdAt,
      });
    } catch (err) {
      // Under concurrent requests in the same session, retry once with refreshed tip
      if (getPgErrorCode(err) === "23505") {
        const [fresh] = await this.db
          .select({ blockIndex: auditEvents.blockIndex, currHash: auditEvents.currHash })
          .from(auditEvents)
          .where(eq(auditEvents.sessionId, sessionId))
          .orderBy(desc(auditEvents.blockIndex))
          .limit(1);
        const retryIdx = fresh ? fresh.blockIndex + 1 : 1;
        const retryPrev = fresh ? fresh.currHash : "0".repeat(64);
        const retryHash = sha256Hex(
          canonicalJson({
            action,
            actorId,
            blockIndex: retryIdx,
            category,
            createdAt: createdAt.toISOString(),
            metadata: metadata ?? null,
            prevHash: retryPrev,
            reason,
            sessionId,
          })
        );
        await this.db.insert(auditEvents).values({
          sessionId,
          blockIndex: retryIdx,
          category,
          actorId,
          action,
          reason,
          prevHash: retryPrev,
          currHash: retryHash,
          metadata: metadata ?? null,
          createdAt,
        });
      }
    }
  }

  /**
   * Verifies SHA-256 hash-chain linkage and per-block digest integrity across all audit events
   * in the visitor's sandbox session.
   *
   * Note: Hash chaining provides tamper evidence against in-place edits; it does not provide
   * absolute immutability against complete database history replacement.
   * When `simulateTamperOnCopy` is true, mutates an isolated in-memory copy (NEVER the DB)
   * to demonstrate tamper detection.
   */
  public async verifyAuditChain(
    sessionId: string,
    opts?: { simulateTamperOnCopy?: boolean }
  ): Promise<{
    valid: boolean;
    recordsChecked: number;
    simulatedTamperOnCopy: boolean;
    brokenBlockIndex: number | null;
    brokenEventId: string | null;
    detail: string;
    limitation: string;
  }> {
    const rows = await this.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.sessionId, sessionId))
      .orderBy(auditEvents.blockIndex);

    const working = rows.map((r) => ({ ...r }));
    const simulated = Boolean(opts?.simulateTamperOnCopy) && working.length > 0;
    if (simulated) {
      const targetIdx = Math.floor(working.length / 2);
      working[targetIdx] = {
        ...working[targetIdx],
        reason: `${working[targetIdx].reason} [ISOLATED COPY TAMPER SIMULATION]`,
      };
    }

    let expectedPrev = "0".repeat(64);
    for (let i = 0; i < working.length; i++) {
      const row = working[i];
      if (row.prevHash !== expectedPrev) {
        return {
          valid: false,
          recordsChecked: working.length,
          simulatedTamperOnCopy: simulated,
          brokenBlockIndex: row.blockIndex,
          brokenEventId: row.id,
          detail: `Broken prevHash linkage at block #${row.blockIndex} (event ${row.id.slice(0, 8)}).`,
          limitation:
            "Hash chaining provides tamper evidence against in-place edits, not absolute immutability against full history replacement.",
        };
      }

      const recomputed = sha256Hex(
        canonicalJson({
          action: row.action,
          actorId: row.actorId,
          blockIndex: row.blockIndex,
          category: row.category,
          createdAt: new Date(row.createdAt).toISOString(),
          metadata: row.metadata ?? null,
          prevHash: row.prevHash,
          reason: row.reason,
          sessionId: row.sessionId,
        })
      );

      if (recomputed !== row.currHash) {
        return {
          valid: false,
          recordsChecked: working.length,
          simulatedTamperOnCopy: simulated,
          brokenBlockIndex: row.blockIndex,
          brokenEventId: row.id,
          detail: `SHA-256 digest mismatch at block #${row.blockIndex} (event ${row.id.slice(0, 8)}) — payload tampering detected.`,
          limitation:
            "Hash chaining provides tamper evidence against in-place edits, not absolute immutability against full history replacement.",
        };
      }

      expectedPrev = row.currHash;
    }

    return {
      valid: true,
      recordsChecked: working.length,
      simulatedTamperOnCopy: simulated,
      brokenBlockIndex: null,
      brokenEventId: null,
      detail:
        working.length === 0
          ? "No audit blocks recorded in this session yet."
          : `Verified all ${working.length} audit block(s): unbroken prevHash linkage and valid SHA-256 digests.`,
      limitation:
        "Hash chaining provides tamper evidence against in-place edits, not absolute immutability against full history replacement.",
    };
  }
}
