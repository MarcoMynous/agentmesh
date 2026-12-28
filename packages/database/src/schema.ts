import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// --- Explicit Lifecycle State Enums ---

export const sandboxSessionStatusEnum = pgEnum("sandbox_session_status", [
  "active",
  "expired",
  "reset",
]);

export const agentStatusEnum = pgEnum("agent_status", [
  "active",
  "paused",
  "suspended",
  "stopped",
  "restricted",
  "revoked",
]);

export const identityVerificationStateEnum = pgEnum("identity_verification_state", [
  "unverified",
  "challenge_pending",
  "verified",
  "revoked",
]);

export const messageDispositionEnum = pgEnum("message_disposition", [
  "accepted",
  "rejected",
]);

export const reputationTierEnum = pgEnum("reputation_tier", [
  "new",
  "established",
  "verified",
  "restricted",
]);

export const keyStatusEnum = pgEnum("agent_key_status", ["active", "rotated", "revoked"]);

export const taskStatusEnum = pgEnum("task_status", [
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

export const workspaceStatusEnum = pgEnum("workspace_status", [
  "initializing",
  "executing",
  "verifying",
  "needs_approval",
  "completed",
  "halted",
  "failed",
]);

export const permissionStatusEnum = pgEnum("permission_status", [
  "pending",
  "granted",
  "denied",
  "active",
  "expired",
  "revoked",
]);

export const attackOutcomeEnum = pgEnum("attack_outcome", [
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

export const executionAttemptStatusEnum = pgEnum("execution_attempt_status", [
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
  "timed_out",
]);

// --- 1. Sandbox Sessions ---

export const sandboxSessions = pgTable(
  "sandbox_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    status: sandboxSessionStatusEnum("status").notNull().default("active"),
    emergencyStop: boolean("emergency_stop").notNull().default(false),
    stopGeneration: integer("stop_generation").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    resetAt: timestamp("reset_at", { withTimezone: true }),
  },
  (t) => [index("sandbox_sessions_expires_idx").on(t.expiresAt)]
);

// --- 2. Agents ---

export const agents = pgTable(
  "agents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    handle: text("handle").notNull(),
    displayName: text("display_name").notNull(),
    ownerOrg: text("owner_org").notNull(),
    role: text("role").notNull(),
    description: text("description").notNull().default(""),
    capabilities: jsonb("capabilities").$type<string[]>().notNull().default([]),
    declaredScopes: jsonb("declared_scopes").$type<string[]>().notNull().default([]),
    status: agentStatusEnum("status").notNull().default("active"),
    reputationTier: reputationTierEnum("reputation_tier").notNull().default("new"),
    reputationScore: integer("reputation_score").notNull().default(10),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("agents_session_id_unique").on(t.sessionId, t.id),
    uniqueIndex("agents_session_handle_unique").on(t.sessionId, t.handle),
    index("agents_session_idx").on(t.sessionId),
  ]
);

// --- 3. Agent Keys (Identity separate from Reputation) ---

export const agentKeys = pgTable(
  "agent_keys",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    agentId: uuid("agent_id").notNull(),
    keyId: text("key_id").notNull(),
    algorithm: text("algorithm").notNull().default("ed25519"),
    publicKeyPem: text("public_key_pem").notNull(),
    keyFingerprint: text("key_fingerprint").notNull(),
    verificationState: identityVerificationStateEnum("verification_state")
      .notNull()
      .default("challenge_pending"),
    status: keyStatusEnum("status").notNull().default("active"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "agent_keys_session_agent_fk",
    }).onDelete("cascade"),
    uniqueIndex("agent_keys_session_key_id_unique").on(t.sessionId, t.keyId),
    uniqueIndex("agent_keys_session_fingerprint_unique").on(t.sessionId, t.keyFingerprint),
    index("agent_keys_session_idx").on(t.sessionId),
  ]
);

// --- 4. Registration Challenges ---

export const registrationChallenges = pgTable(
  "registration_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    agentId: uuid("agent_id").notNull(),
    keyId: text("key_id").notNull(),
    publicKeyPem: text("public_key_pem").notNull(),
    nonce: text("nonce").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "reg_challenges_session_agent_fk",
    }).onDelete("cascade"),
    uniqueIndex("reg_challenges_session_nonce_unique").on(t.sessionId, t.nonce),
    index("reg_challenges_session_idx").on(t.sessionId),
  ]
);

// --- 5. Tasks ---

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    createdBy: text("created_by").notNull(),
    requiredCapabilities: jsonb("required_capabilities").$type<string[]>().notNull().default([]),
    minReputationTier: reputationTierEnum("min_reputation_tier").notNull().default("new"),
    status: taskStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("tasks_session_id_unique").on(t.sessionId, t.id),
    index("tasks_session_idx").on(t.sessionId),
  ]
);

// --- 6. Discovery Runs ---

export const discoveryRuns = pgTable(
  "discovery_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").notNull(),
    requesterAgentId: uuid("requester_agent_id"),
    selectedAgentId: uuid("selected_agent_id"),
    candidates: jsonb("candidates").$type<Record<string, unknown>[]>().notNull().default([]),
    reasoning: text("reasoning").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.taskId],
      foreignColumns: [tasks.sessionId, tasks.id],
      name: "discovery_runs_session_task_fk",
    }).onDelete("cascade"),
    index("discovery_runs_session_idx").on(t.sessionId),
  ]
);

// --- 7. Workspaces ---

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").notNull(),
    status: workspaceStatusEnum("status").notNull().default("initializing"),
    currentStage: integer("current_stage").notNull().default(1),
    totalStages: integer("total_stages").notNull().default(6),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("workspaces_session_id_unique").on(t.sessionId, t.id),
    foreignKey({
      columns: [t.sessionId, t.taskId],
      foreignColumns: [tasks.sessionId, tasks.id],
      name: "workspaces_session_task_fk",
    }).onDelete("cascade"),
    index("workspaces_session_idx").on(t.sessionId),
  ]
);

// --- 8. Workspace Members ---

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id").notNull(),
    agentId: uuid("agent_id").notNull(),
    role: text("role").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.workspaceId],
      foreignColumns: [workspaces.sessionId, workspaces.id],
      name: "ws_members_session_ws_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "ws_members_session_agent_fk",
    }).onDelete("cascade"),
    uniqueIndex("ws_members_unique").on(t.sessionId, t.workspaceId, t.agentId),
  ]
);

// --- 9. Applications ---

export const applications = pgTable(
  "applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").notNull(),
    agentId: uuid("agent_id").notNull(),
    pitch: text("pitch").notNull().default(""),
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.taskId],
      foreignColumns: [tasks.sessionId, tasks.id],
      name: "applications_session_task_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "applications_session_agent_fk",
    }).onDelete("cascade"),
    index("applications_session_idx").on(t.sessionId),
  ]
);

// --- 10. Messages ---

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id").notNull(),
    senderId: text("sender_id").notNull(),
    senderType: text("sender_type").notNull(),
    kind: text("kind").notNull(),
    content: text("content").notNull(),
    signature: text("signature"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.workspaceId],
      foreignColumns: [workspaces.sessionId, workspaces.id],
      name: "messages_session_ws_fk",
    }).onDelete("cascade"),
    index("messages_session_ws_idx").on(t.sessionId, t.workspaceId),
  ]
);

// --- 11. Permission Requests ---

export const permissionRequests = pgTable(
  "permission_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    taskId: uuid("task_id"),
    workspaceId: uuid("workspace_id").notNull(),
    agentId: uuid("agent_id").notNull(),
    action: text("action").notNull().default("write:patch"),
    resourceScope: text("resource_scope").notNull().default("fixtures/repository-audit"),
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    reason: text("reason").notNull(),
    ttlSeconds: integer("ttl_seconds").notNull().default(3600),
    status: permissionStatusEnum("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionReason: text("decision_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.workspaceId],
      foreignColumns: [workspaces.sessionId, workspaces.id],
      name: "perm_req_session_ws_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "perm_req_session_agent_fk",
    }).onDelete("cascade"),
    index("perm_req_session_idx").on(t.sessionId),
  ]
);

// --- 12. Permission Leases ---

export const permissionLeases = pgTable(
  "permission_leases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    taskId: uuid("task_id"),
    requestId: uuid("request_id"),
    workspaceId: uuid("workspace_id").notNull(),
    agentId: uuid("agent_id").notNull(),
    action: text("action").notNull().default("write:patch"),
    resourceScope: text("resource_scope").notNull().default("fixtures/repository-audit"),
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    reason: text("reason").notNull().default(""),
    grantedBy: text("granted_by").notNull().default("policy:auto"),
    executionGeneration: integer("execution_generation").notNull().default(0),
    status: permissionStatusEnum("status").notNull().default("active"),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revocationReason: text("revocation_reason"),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.workspaceId],
      foreignColumns: [workspaces.sessionId, workspaces.id],
      name: "perm_lease_session_ws_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "perm_lease_session_agent_fk",
    }).onDelete("cascade"),
    index("perm_lease_session_idx").on(t.sessionId),
  ]
);

// --- 13. Artifacts (Deliverables) ---

export const artifacts = pgTable(
  "artifacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id").notNull(),
    authorAgentId: uuid("author_agent_id").notNull(),
    name: text("name").notNull(),
    contentHash: text("content_hash").notNull(),
    summary: text("summary").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.workspaceId],
      foreignColumns: [workspaces.sessionId, workspaces.id],
      name: "artifacts_session_ws_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.authorAgentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "artifacts_session_author_fk",
    }).onDelete("cascade"),
    index("artifacts_session_idx").on(t.sessionId),
  ]
);

// --- 14. Verification Runs ---

export const verificationRuns = pgTable(
  "verification_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id").notNull(),
    verifierAgentId: uuid("verifier_agent_id").notNull(),
    passed: boolean("passed").notNull(),
    checks: jsonb("checks").$type<Record<string, unknown>[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.workspaceId],
      foreignColumns: [workspaces.sessionId, workspaces.id],
      name: "verif_runs_session_ws_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.verifierAgentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "verif_runs_session_verifier_fk",
    }).onDelete("cascade"),
    index("verif_runs_session_idx").on(t.sessionId),
  ]
);

// --- 15. Receipts (Unique per session+task+deliverableHash to prevent duplicate credit) ---

export const receipts = pgTable(
  "receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").notNull(),
    workspaceId: uuid("workspace_id").notNull(),
    workerAgentId: uuid("worker_agent_id").notNull(),
    verifierAgentId: uuid("verifier_agent_id").notNull(),
    deliverableHash: text("deliverable_hash").notNull(),
    passed: boolean("passed").notNull(),
    verifierSignature: text("verifier_signature").notNull(),
    evidence: jsonb("evidence").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("receipts_session_id_unique").on(t.sessionId, t.id),
    uniqueIndex("receipts_no_duplicate_credit_unique").on(
      t.sessionId,
      t.taskId,
      t.workerAgentId,
      t.deliverableHash
    ),
    foreignKey({
      columns: [t.sessionId, t.taskId],
      foreignColumns: [tasks.sessionId, tasks.id],
      name: "receipts_session_task_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.workspaceId],
      foreignColumns: [workspaces.sessionId, workspaces.id],
      name: "receipts_session_ws_fk",
    }).onDelete("cascade"),
    index("receipts_session_idx").on(t.sessionId),
  ]
);

// --- 16. Endorsements (Receipt-gated) ---

export const endorsements = pgTable(
  "endorsements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    receiptId: uuid("receipt_id"),
    reviewerAgentId: uuid("reviewer_agent_id").notNull(),
    targetAgentId: uuid("target_agent_id").notNull(),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull().default(""),
    accepted: boolean("accepted").notNull().default(false),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.reviewerAgentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "endorsements_session_reviewer_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.targetAgentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "endorsements_session_target_fk",
    }).onDelete("cascade"),
    uniqueIndex("endorsements_unique_per_receipt").on(
      t.sessionId,
      t.receiptId,
      t.reviewerAgentId,
      t.targetAgentId
    ),
    index("endorsements_session_idx").on(t.sessionId),
  ]
);

// --- 17. Reputation Events ---

export const reputationEvents = pgTable(
  "reputation_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    agentId: uuid("agent_id").notNull(),
    receiptId: uuid("receipt_id"),
    eventType: text("event_type").notNull().default("receipt_credit"),
    idempotencyKey: text("idempotency_key"),
    policyVersion: text("policy_version").notNull().default("trust-policy-v1"),
    delta: integer("delta").notNull(),
    scoreBefore: integer("score_before").notNull(),
    scoreAfter: integer("score_after").notNull(),
    tierBefore: reputationTierEnum("tier_before"),
    tierAfter: reputationTierEnum("tier_after"),
    components: jsonb("components").$type<Record<string, unknown>>(),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "rep_events_session_agent_fk",
    }).onDelete("cascade"),
    uniqueIndex("rep_events_session_idempotency_unique").on(t.sessionId, t.idempotencyKey),
    index("rep_events_session_agent_idx").on(t.sessionId, t.agentId),
  ]
);

// --- 18. Reputation Snapshots ---

export const reputationSnapshots = pgTable(
  "reputation_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    agentId: uuid("agent_id").notNull(),
    score: integer("score").notNull(),
    tier: reputationTierEnum("tier").notNull(),
    verifiedCount: integer("verified_count").notNull().default(0),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "rep_snap_session_agent_fk",
    }).onDelete("cascade"),
    index("rep_snap_session_idx").on(t.sessionId),
  ]
);

// --- 19. Audit Events (SHA-256 Hash-Chained) ---

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    blockIndex: integer("block_index").notNull(),
    category: text("category").notNull(),
    actorId: text("actor_id").notNull(),
    action: text("action").notNull(),
    reason: text("reason").notNull(),
    prevHash: text("prev_hash").notNull(),
    currHash: text("curr_hash").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("audit_events_session_block_unique").on(t.sessionId, t.blockIndex),
    index("audit_events_session_idx").on(t.sessionId),
  ]
);

// --- 20. Attack Runs ---

export const attackRuns = pgTable(
  "attack_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    scenario: text("scenario").notNull(),
    outcome: attackOutcomeEnum("outcome").notNull(),
    attackerId: text("attacker_id").notNull(),
    targetId: text("target_id"),
    attempted: text("attempted").notNull(),
    networkResponse: text("network_response").notNull(),
    reputationBefore: integer("reputation_before").notNull(),
    reputationAfter: integer("reputation_after").notNull(),
    evidence: jsonb("evidence").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attack_runs_session_idx").on(t.sessionId)]
);

// --- 21. Human Interventions ---

export const interventions = pgTable(
  "interventions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    operatorId: text("operator_id").notNull(),
    action: text("action").notNull(),
    targetId: text("target_id").notNull(),
    justification: text("justification").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("interventions_session_idx").on(t.sessionId)]
);

// --- 22. Execution Attempts (Worker Boundary) ---

export const executionAttempts = pgTable(
  "execution_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id"),
    kind: text("kind").notNull(),
    status: executionAttemptStatusEnum("status").notNull().default("queued"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    errorMessage: text("error_message"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("exec_attempts_session_status_idx").on(t.sessionId, t.status)]
);

// --- 23. Protocol Messages (Accepted Signed Messages — Atomic Replay & Uniqueness Guards) ---

export const protocolMessages = pgTable(
  "protocol_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    messageId: uuid("message_id").notNull(),
    protocolVersion: text("protocol_version").notNull(),
    senderAgentId: uuid("sender_agent_id").notNull(),
    recipientAgentId: uuid("recipient_agent_id").notNull(),
    keyId: text("key_id").notNull(),
    taskId: uuid("task_id"),
    workspaceId: uuid("workspace_id"),
    messageType: text("message_type").notNull(),
    nonce: text("nonce").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    signature: text("signature").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.sessionId, t.senderAgentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "proto_msgs_session_sender_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.sessionId, t.recipientAgentId],
      foreignColumns: [agents.sessionId, agents.id],
      name: "proto_msgs_session_recipient_fk",
    }).onDelete("cascade"),
    uniqueIndex("proto_msgs_session_message_id_unique").on(t.sessionId, t.messageId),
    uniqueIndex("proto_msgs_session_sender_nonce_unique").on(
      t.sessionId,
      t.senderAgentId,
      t.nonce
    ),
    index("proto_msgs_session_expires_idx").on(t.sessionId, t.expiresAt),
  ]
);

// --- 24. Protocol Message Dispositions (Full Accepted & Rejected Audit Trail) ---

export const protocolMessageDispositions = pgTable(
  "protocol_message_dispositions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sandboxSessions.id, { onDelete: "cascade" }),
    messageId: text("message_id"),
    senderId: text("sender_id"),
    recipientId: text("recipient_id"),
    messageType: text("message_type"),
    disposition: messageDispositionEnum("disposition").notNull(),
    reasonCode: text("reason_code").notNull(),
    reasonDetail: text("reason_detail").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("proto_disp_session_idx").on(t.sessionId, t.createdAt)]
);
