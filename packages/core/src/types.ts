export type AgentStatus = "active" | "paused" | "revoked";

export type Capability =
  | "scan-code"
  | "fix-bugs"
  | "verify-fixes"
  | "audit-security"
  | "coordinate";

export type PermissionScope =
  | "read:repo"
  | "write:patch"
  | "run:checks"
  | "discover:agents"
  | "sign:receipt";

export interface TrustHistoryPoint {
  timestamp: string;
  score: number;
  delta: number;
  reason: string;
}

export interface AgentProfile {
  id: string;
  name: string;
  role: string;
  description: string;
  owner: string;
  capabilities: Capability[];
  permissions: PermissionScope[];
  publicKeyPem: string;
  keyFingerprint: string;
  trustScore: number; // 0..100
  stakedTrust: number;
  status: AgentStatus;
  tasksCompleted: number;
  tasksFailed: number;
  createdAt: string;
  trustHistory: TrustHistoryPoint[];
  isAdversarial?: boolean;
}

export interface SignedEnvelope<T = Record<string, unknown>> {
  agentId: string;
  action: string;
  payload: T;
  timestamp: string;
  nonce: string;
  signature: string;
}

export interface PermissionLease {
  id: string;
  taskId: string;
  agentId: string;
  scopes: PermissionScope[];
  issuedAt: string;
  expiresAt: string;
  status: "active" | "expired" | "revoked";
  revocationReason?: string;
  leaseHash: string;
}

export interface DiscoveryRequest {
  requesterId: string;
  requiredCapabilities: Capability[];
  requiredPermissions: PermissionScope[];
  minTrustScore?: number;
  excludeAgentIds?: string[];
}

export interface DiscoveryCandidate {
  agentId: string;
  agentName: string;
  trustScore: number;
  status: AgentStatus;
  eligible: boolean;
  rejectionReason?: string;
  capabilityScore: number;
  compositeScore: number;
}

export interface DiscoveryResult {
  requesterId: string;
  selected: AgentProfile | null;
  candidates: DiscoveryCandidate[];
  reason: string;
}

export interface TaskReceipt {
  id: string;
  taskId: string;
  title: string;
  requesterId: string;
  workerId: string;
  verifierId: string;
  verified: boolean;
  deliverableHash: string;
  workerSignature: string;
  verifierSignature: string;
  timestamp: string;
}

export interface ReviewRecord {
  id: string;
  taskId: string;
  reviewerId: string;
  targetId: string;
  rating: number; // 1..5
  comment: string;
  effectiveWeight: number;
  accepted: boolean;
  rejectionReason?: string;
  timestamp: string;
}

export type AuditCategory =
  | "system"
  | "registration"
  | "discovery"
  | "lease"
  | "teamwork"
  | "trust"
  | "attack"
  | "human_control";

export interface AuditEntry {
  index: number;
  id: string;
  timestamp: string;
  category: AuditCategory;
  actorId: string;
  action: string;
  reason: string;
  metadata?: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

export interface AuditChainVerification {
  valid: boolean;
  totalEntries: number;
  verifiedEntries: number;
  brokenAtIndex?: number;
  message: string;
}

export interface SyntheticFile {
  path: string;
  content: string;
}

export interface CodeIssue {
  id: string;
  file: string;
  severity: "high" | "medium";
  title: string;
  detail: string;
}

export interface FileDiff {
  path: string;
  before: string;
  after: string;
}

export interface VerificationCheck {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

export interface MissionStep {
  step: number;
  agentId: string;
  agentName: string;
  title: string;
  status: "success" | "warning" | "blocked";
  detail: string;
  timestamp: string;
  signaturePreview?: string;
}

export interface MissionResult {
  taskId: string;
  title: string;
  success: boolean;
  durationMs: number;
  error?: string;
  scoutId: string;
  builderId?: string;
  verifierId?: string;
  builderDiscovery?: DiscoveryResult;
  verifierDiscovery?: DiscoveryResult;
  lease?: PermissionLease;
  issuesFound: CodeIssue[];
  diffs: FileDiff[];
  checks: VerificationCheck[];
  receipt?: TaskReceipt;
  steps: MissionStep[];
}

export type AttackType = "impersonation" | "fake-reviews" | "bad-work";

export interface AttackStep {
  phase: string;
  actor: string;
  attempt: string;
  outcome: "blocked" | "caught" | "recovered" | "penalized";
  detail: string;
}

export interface AttackReport {
  attackType: AttackType;
  title: string;
  stopped: boolean;
  attackerId: string;
  attackerName: string;
  targetId?: string;
  whatAttackerTried: string;
  howNetworkResponded: string;
  reputationBefore: number;
  reputationAfter: number;
  reputationDelta: number;
  steps: AttackStep[];
  recoverySummary?: string;
  timestamp: string;
}

export interface NetworkSnapshot {
  version: number;
  globalEmergencyStop: boolean;
  agents: AgentProfile[];
  privateKeys: Record<string, string>; // Demo-only synthetic Ed25519 keys for stateless Vercel hydration
  usedNonces: string[];
  leases: PermissionLease[];
  receipts: TaskReceipt[];
  reviews: ReviewRecord[];
  auditLog: AuditEntry[];
}
