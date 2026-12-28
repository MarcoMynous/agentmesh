import { z } from "zod";

/**
 * Domain-separated signing contexts to prevent cross-context signature reuse.
 */
export const PROTOCOL_VERSION = "1.0" as const;
export const SIGNING_CONTEXT_MESSAGE = "AGENTMESH_PROTOCOL_V1_MSG" as const;
export const SIGNING_CONTEXT_CHALLENGE = "AGENTMESH_PROTOCOL_V1_CHALLENGE" as const;

/**
 * Explicit lifecycle states for AgentMesh domain entities.
 * Identity and earned reputation are strictly separate concepts.
 */
export const AgentStatusSchema = z.enum(["active", "suspended", "stopped", "revoked"]);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

export const IdentityVerificationStateSchema = z.enum([
  "unverified",
  "challenge_pending",
  "verified",
  "revoked",
]);
export type IdentityVerificationState = z.infer<typeof IdentityVerificationStateSchema>;

export const KeyLifecycleStateSchema = z.enum(["active", "rotated", "revoked"]);
export type KeyLifecycleState = z.infer<typeof KeyLifecycleStateSchema>;

export const ReputationTierSchema = z.enum(["new", "established", "verified", "restricted"]);
export type ReputationTier = z.infer<typeof ReputationTierSchema>;

export const TaskStatusSchema = z.enum([
  "draft",
  "open",
  "discovering",
  "awaiting_approval",
  "assigned",
  "executing",
  "verifying",
  "completed",
  "failed",
  "stopped",
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const WorkspaceStatusSchema = z.enum([
  "initializing",
  "executing",
  "verifying",
  "needs_approval",
  "completed",
  "halted",
  "failed",
]);
export type WorkspaceStatus = z.infer<typeof WorkspaceStatusSchema>;

export const PermissionStatusSchema = z.enum([
  "pending",
  "granted",
  "denied",
  "active",
  "expired",
  "revoked",
]);
export type PermissionStatus = z.infer<typeof PermissionStatusSchema>;

export const AttackOutcomeSchema = z.enum([
  "ready",
  "running",
  "blocked",
  "detected",
  "recovered",
  "attack_succeeded",
  "failed",
  "inconclusive",
  "cancelled",
]);
export type AttackOutcome = z.infer<typeof AttackOutcomeSchema>;

export const AttackScenarioTypeSchema = z.enum([
  "impersonation",
  "fake_reviews",
  "bad_work",
]);
export type AttackScenarioType = z.infer<typeof AttackScenarioTypeSchema>;

export const AttackDefenseCheckSchema = z.object({
  id: z.string(),
  name: z.string(),
  attempted: z.string(),
  serviceResponse: z.string(),
  reasonCode: z.string().optional(),
  defended: z.boolean(),
  isPositiveControl: z.boolean().optional(),
  timestamp: z.string().datetime(),
});
export type AttackDefenseCheck = z.infer<typeof AttackDefenseCheckSchema>;

export const AttackPhaseSchema = z.object({
  phase: z.string(),
  status: z.enum(["completed", "blocked", "detected", "failed", "recovered"]),
  detail: z.string(),
  timestamp: z.string().datetime(),
});
export type AttackPhase = z.infer<typeof AttackPhaseSchema>;

export const AttackReportSchema = z.object({
  runId: z.string().uuid(),
  sessionId: z.string().uuid(),
  scenario: AttackScenarioTypeSchema,
  title: z.string(),
  mechanismTested: z.string(),
  outcome: AttackOutcomeSchema,
  attackerHandle: z.string(),
  attackerAgentId: z.string().uuid().optional(),
  targetHandle: z.string().optional(),
  targetAgentId: z.string().uuid().optional(),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime(),
  attemptedSummary: z.string(),
  networkResponseSummary: z.string(),
  reputationImpact: z.object({
    attackerBefore: z.number(),
    attackerAfter: z.number(),
    attackerTierBefore: z.string(),
    attackerTierAfter: z.string(),
    targetBefore: z.number().optional(),
    targetAfter: z.number().optional(),
  }),
  permissionImpact: z.object({
    attackerStatusAfter: z.string(),
    leasesRevoked: z.number(),
    summary: z.string(),
  }),
  phases: z.array(AttackPhaseSchema),
  defenseChecks: z.array(AttackDefenseCheckSchema),
  recoveryOutcome: z
    .object({
      attempted: z.boolean(),
      succeeded: z.boolean(),
      replacementAgentHandle: z.string().nullable(),
      verificationPassed: z.boolean(),
      receiptId: z.string().nullable(),
      summary: z.string(),
    })
    .optional(),
  evidenceReferences: z.array(z.string()),
  limitations: z.array(z.string()),
});
export type AttackReport = z.infer<typeof AttackReportSchema>;

export const ExecutionAttemptStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
  "timed_out",
]);
export type ExecutionAttemptStatus = z.infer<typeof ExecutionAttemptStatusSchema>;

/**
 * Foundational Phase 1 structured agent-to-agent message types.
 */
export const ProtocolMessageTypeSchema = z.enum([
  "AGENT_DISCOVER",
  "TASK_DELEGATION",
  "TASK_ACCEPTED",
  "PERMISSION_REQUEST",
  "DELIVERABLE_SUBMITTED",
  "VERIFICATION_REQUEST",
  "VERIFICATION_RESULT",
]);
export type ProtocolMessageType = z.infer<typeof ProtocolMessageTypeSchema>;

export const CapabilitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  description: z.string().optional(),
});
export type Capability = z.infer<typeof CapabilitySchema>;

export const AgentIdentitySchema = z.object({
  agentId: z.string().uuid(),
  sessionId: z.string().uuid(),
  keyId: z.string().min(4).max(128),
  algorithm: z.literal("ed25519"),
  publicKeyPem: z.string().min(1),
  keyFingerprint: z.string().min(8),
  verificationState: IdentityVerificationStateSchema,
  keyStatus: KeyLifecycleStateSchema,
  registeredAt: z.string().datetime(),
  verifiedAt: z.string().datetime().nullable(),
});
export type AgentIdentity = z.infer<typeof AgentIdentitySchema>;

export const AgentSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  handle: z.string().min(2).max(64),
  displayName: z.string().min(1).max(120),
  ownerOrg: z.string().min(1).max(120),
  role: z.string().min(1).max(120),
  description: z.string().max(1000),
  capabilities: z.array(z.string().min(1)).min(1),
  declaredScopes: z.array(z.string().min(1)),
  status: AgentStatusSchema,
  reputationTier: ReputationTierSchema,
  reputationScore: z.number().min(0).max(100),
  createdAt: z.string().datetime(),
});
export type Agent = z.infer<typeof AgentSchema>;

/**
 * Registration & Proof-of-Possession schemas (Phase 1)
 */
export const RegisterAgentRequestSchema = z.object({
  handle: z
    .string()
    .min(2)
    .max(64)
    .regex(/^@?[a-zA-Z0-9._-]+$/, "Handle may only contain letters, digits, ., _, -"),
  displayName: z.string().min(1).max(120),
  ownerOrg: z.string().min(1).max(120),
  role: z.string().min(1).max(120).default("Autonomous Agent"),
  description: z.string().max(1000).default(""),
  capabilities: z.array(z.string().min(1)).min(1).max(20),
  declaredScopes: z.array(z.string().min(1)).max(20).default(["read:repo"]),
  publicKeyPem: z.string().min(32).max(4096).optional(),
  keyId: z.string().min(4).max(128).optional(),
});
export type RegisterAgentRequest = z.infer<typeof RegisterAgentRequestSchema>;

export const VerifyChallengeRequestSchema = z.object({
  challengeId: z.string().uuid(),
  signature: z.string().min(16).max(512),
});
export type VerifyChallengeRequest = z.infer<typeof VerifyChallengeRequestSchema>;

export const TaskSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  title: z.string().min(1).max(200),
  description: z.string().min(1),
  createdBy: z.string().min(1),
  requiredCapabilities: z.array(z.string().min(1)).min(1),
  minReputationTier: ReputationTierSchema,
  status: TaskStatusSchema,
  createdAt: z.string().datetime(),
});
export type Task = z.infer<typeof TaskSchema>;

export const WorkspaceSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  taskId: z.string().uuid(),
  status: WorkspaceStatusSchema,
  currentStage: z.number().int().min(1).max(6),
  totalStages: z.number().int().min(1).max(6).default(6),
  createdAt: z.string().datetime(),
});
export type Workspace = z.infer<typeof WorkspaceSchema>;

export const AgentMessageSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  senderId: z.string().min(1),
  senderType: z.enum(["agent", "human", "system"]),
  kind: z.enum([
    "discovery",
    "tool_result",
    "permission_request",
    "directive",
    "deliverable",
    "verification",
  ]),
  content: z.string().min(1),
  signature: z.string().optional(),
  createdAt: z.string().datetime(),
});
export type AgentMessage = z.infer<typeof AgentMessageSchema>;

export const PermissionRequestSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  agentId: z.string().uuid(),
  scopes: z.array(z.string().min(1)).min(1),
  reason: z.string().min(1),
  ttlSeconds: z.number().int().min(60).max(86400),
  status: PermissionStatusSchema,
  createdAt: z.string().datetime(),
});
export type PermissionRequest = z.infer<typeof PermissionRequestSchema>;

export const PermissionLeaseSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  agentId: z.string().uuid(),
  scopes: z.array(z.string().min(1)).min(1),
  status: z.enum(["active", "expired", "revoked"]),
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  revokedAt: z.string().datetime().nullable(),
  revocationReason: z.string().nullable(),
});
export type PermissionLease = z.infer<typeof PermissionLeaseSchema>;

export const DeliverableSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  authorAgentId: z.string().uuid(),
  name: z.string().min(1),
  contentHash: z.string().min(16),
  summary: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type Deliverable = z.infer<typeof DeliverableSchema>;

export const VerificationReceiptSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  taskId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  workerAgentId: z.string().uuid(),
  verifierAgentId: z.string().uuid(),
  deliverableHash: z.string().min(16),
  passed: z.boolean(),
  evidence: z.record(z.unknown()),
  verifierSignature: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type VerificationReceipt = z.infer<typeof VerificationReceiptSchema>;

export const ReputationEventSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  agentId: z.string().uuid(),
  receiptId: z.string().uuid().nullable(),
  delta: z.number(),
  scoreBefore: z.number().min(0).max(100),
  scoreAfter: z.number().min(0).max(100),
  reason: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type ReputationEvent = z.infer<typeof ReputationEventSchema>;

export const AuditEventSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  blockIndex: z.number().int().min(0),
  category: z.enum([
    "identity",
    "discovery",
    "collaboration",
    "permissions",
    "verification",
    "reputation",
    "security",
    "human_control",
  ]),
  actorId: z.string().min(1),
  action: z.string().min(1),
  reason: z.string().min(1),
  prevHash: z.string().min(16),
  currHash: z.string().min(16),
  metadata: z.record(z.unknown()).optional(),
  createdAt: z.string().datetime(),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const AttackResultSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  scenario: z.enum(["impersonation", "fake_reviews", "bad_work"]),
  outcome: AttackOutcomeSchema,
  attackerId: z.string().min(1),
  targetId: z.string().nullable(),
  attempted: z.string().min(1),
  networkResponse: z.string().min(1),
  reputationBefore: z.number().min(0).max(100),
  reputationAfter: z.number().min(0).max(100),
  createdAt: z.string().datetime(),
});
export type AttackResult = z.infer<typeof AttackResultSchema>;

export const SandboxSessionSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["active", "expired", "reset"]),
  emergencyStop: z.boolean().default(false),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});
export type SandboxSession = z.infer<typeof SandboxSessionSchema>;

/**
 * Unsigned payload portion of a Phase 1 structured signed agent message.
 */
export const SignedMessageBodySchema = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  sessionId: z.string().uuid(),
  messageId: z.string().uuid(),
  senderId: z.string().uuid(),
  recipientId: z.string().uuid(),
  keyId: z.string().min(4).max(128),
  taskId: z.string().uuid().optional(),
  workspaceId: z.string().uuid().optional(),
  messageType: ProtocolMessageTypeSchema,
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  nonce: z.string().min(16).max(128),
  payload: z.record(z.unknown()),
});
export type SignedMessageBody = z.infer<typeof SignedMessageBodySchema>;

/**
 * Full Signed Agent Message Envelope (Phase 1).
 */
export const SignedMessageEnvelopeSchema = SignedMessageBodySchema.extend({
  signature: z.string().min(16).max(512),
});
export type SignedMessageEnvelope = z.infer<typeof SignedMessageEnvelopeSchema>;
