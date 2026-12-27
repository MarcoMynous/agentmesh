import { z } from "zod";

/**
 * Explicit lifecycle states for AgentMesh domain entities.
 * Identity and earned reputation are strictly separate concepts.
 */
export const AgentStatusSchema = z.enum(["active", "paused", "restricted", "revoked"]);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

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
  "inconclusive",
]);
export type AttackOutcome = z.infer<typeof AttackOutcomeSchema>;

export const ExecutionAttemptStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
  "timed_out",
]);
export type ExecutionAttemptStatus = z.infer<typeof ExecutionAttemptStatusSchema>;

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
  algorithm: z.literal("ed25519"),
  publicKeyPem: z.string().min(1),
  keyFingerprint: z.string().min(8),
  keyStatus: z.enum(["active", "rotated", "revoked"]),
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
  kind: z.enum(["discovery", "tool_result", "permission_request", "directive", "deliverable", "verification"]),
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
 * Typed Signed Message Envelope.
 * Cryptographic signing, verification, and replay-nonce enforcement belong to Phase 1 (@agentmesh/identity).
 */
export const SignedMessageEnvelopeSchema = z.object({
  protocolVersion: z.literal("1.0"),
  sessionId: z.string().uuid(),
  senderAgentId: z.string().uuid(),
  action: z.string().min(1),
  nonce: z.string().min(16),
  timestamp: z.string().datetime(),
  payload: z.record(z.unknown()),
  signature: z.string().min(1),
  keyFingerprint: z.string().min(8),
});
export type SignedMessageEnvelope = z.infer<typeof SignedMessageEnvelopeSchema>;
