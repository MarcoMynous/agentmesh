-- Additive Phase 3 Governance, Reputation & Permission Lease Migration
ALTER TABLE "sandbox_sessions" ADD COLUMN IF NOT EXISTS "stop_generation" integer DEFAULT 0 NOT NULL;

ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "task_id" uuid;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "action" text DEFAULT 'write:patch' NOT NULL;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "resource_scope" text DEFAULT 'fixtures/repository-audit' NOT NULL;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "decided_by" text;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "decided_at" timestamp with time zone;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "decision_reason" text;

ALTER TABLE "permission_leases" ADD COLUMN IF NOT EXISTS "task_id" uuid;
ALTER TABLE "permission_leases" ADD COLUMN IF NOT EXISTS "request_id" uuid;
ALTER TABLE "permission_leases" ADD COLUMN IF NOT EXISTS "action" text DEFAULT 'write:patch' NOT NULL;
ALTER TABLE "permission_leases" ADD COLUMN IF NOT EXISTS "resource_scope" text DEFAULT 'fixtures/repository-audit' NOT NULL;
ALTER TABLE "permission_leases" ADD COLUMN IF NOT EXISTS "reason" text DEFAULT '' NOT NULL;
ALTER TABLE "permission_leases" ADD COLUMN IF NOT EXISTS "granted_by" text DEFAULT 'policy:auto' NOT NULL;
ALTER TABLE "permission_leases" ADD COLUMN IF NOT EXISTS "execution_generation" integer DEFAULT 0 NOT NULL;

ALTER TABLE "reputation_events" ADD COLUMN IF NOT EXISTS "event_type" text DEFAULT 'receipt_credit' NOT NULL;
ALTER TABLE "reputation_events" ADD COLUMN IF NOT EXISTS "idempotency_key" text;
ALTER TABLE "reputation_events" ADD COLUMN IF NOT EXISTS "policy_version" text DEFAULT 'trust-policy-v1' NOT NULL;
ALTER TABLE "reputation_events" ADD COLUMN IF NOT EXISTS "tier_before" "reputation_tier";
ALTER TABLE "reputation_events" ADD COLUMN IF NOT EXISTS "tier_after" "reputation_tier";
ALTER TABLE "reputation_events" ADD COLUMN IF NOT EXISTS "components" jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS "rep_events_session_idempotency_unique"
  ON "reputation_events" USING btree ("session_id", "idempotency_key");

CREATE UNIQUE INDEX IF NOT EXISTS "endorsements_unique_per_receipt"
  ON "endorsements" USING btree ("session_id", "receipt_id", "reviewer_agent_id", "target_agent_id");
