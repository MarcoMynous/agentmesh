CREATE TYPE "public"."agent_status" AS ENUM('active', 'paused', 'restricted', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."attack_outcome" AS ENUM('ready', 'running', 'blocked', 'detected', 'recovered', 'attack_succeeded', 'inconclusive');--> statement-breakpoint
CREATE TYPE "public"."execution_attempt_status" AS ENUM('queued', 'running', 'completed', 'failed', 'cancelled', 'timed_out');--> statement-breakpoint
CREATE TYPE "public"."agent_key_status" AS ENUM('active', 'rotated', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."permission_status" AS ENUM('pending', 'granted', 'denied', 'active', 'expired', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."reputation_tier" AS ENUM('new', 'established', 'verified', 'restricted');--> statement-breakpoint
CREATE TYPE "public"."sandbox_session_status" AS ENUM('active', 'expired', 'reset');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('draft', 'open', 'discovering', 'awaiting_approval', 'assigned', 'executing', 'verifying', 'completed', 'failed', 'stopped');--> statement-breakpoint
CREATE TYPE "public"."workspace_status" AS ENUM('initializing', 'executing', 'verifying', 'needs_approval', 'completed', 'halted', 'failed');--> statement-breakpoint
CREATE TABLE "agent_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"algorithm" text DEFAULT 'ed25519' NOT NULL,
	"public_key_pem" text NOT NULL,
	"key_fingerprint" text NOT NULL,
	"status" "agent_key_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"handle" text NOT NULL,
	"display_name" text NOT NULL,
	"owner_org" text NOT NULL,
	"role" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"capabilities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"declared_scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "agent_status" DEFAULT 'active' NOT NULL,
	"reputation_tier" "reputation_tier" DEFAULT 'new' NOT NULL,
	"reputation_score" integer DEFAULT 10 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"pitch" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"author_agent_id" uuid NOT NULL,
	"name" text NOT NULL,
	"content_hash" text NOT NULL,
	"summary" text NOT NULL,
	"payload" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attack_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"scenario" text NOT NULL,
	"outcome" "attack_outcome" NOT NULL,
	"attacker_id" text NOT NULL,
	"target_id" text,
	"attempted" text NOT NULL,
	"network_response" text NOT NULL,
	"reputation_before" integer NOT NULL,
	"reputation_after" integer NOT NULL,
	"evidence" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"block_index" integer NOT NULL,
	"category" text NOT NULL,
	"actor_id" text NOT NULL,
	"action" text NOT NULL,
	"reason" text NOT NULL,
	"prev_hash" text NOT NULL,
	"curr_hash" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discovery_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"requester_agent_id" uuid,
	"selected_agent_id" uuid,
	"candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"reasoning" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "endorsements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"receipt_id" uuid,
	"reviewer_agent_id" uuid NOT NULL,
	"target_agent_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"accepted" boolean DEFAULT false NOT NULL,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "execution_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"workspace_id" uuid,
	"kind" text NOT NULL,
	"status" "execution_attempt_status" DEFAULT 'queued' NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"error_message" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interventions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"operator_id" text NOT NULL,
	"action" text NOT NULL,
	"target_id" text NOT NULL,
	"justification" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"sender_id" text NOT NULL,
	"sender_type" text NOT NULL,
	"kind" text NOT NULL,
	"content" text NOT NULL,
	"signature" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permission_leases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"scopes" jsonb NOT NULL,
	"status" "permission_status" DEFAULT 'active' NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revocation_reason" text
);
--> statement-breakpoint
CREATE TABLE "permission_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"scopes" jsonb NOT NULL,
	"reason" text NOT NULL,
	"ttl_seconds" integer DEFAULT 3600 NOT NULL,
	"status" "permission_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"worker_agent_id" uuid NOT NULL,
	"verifier_agent_id" uuid NOT NULL,
	"deliverable_hash" text NOT NULL,
	"passed" boolean NOT NULL,
	"verifier_signature" text NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registration_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"agent_id" uuid,
	"nonce" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reputation_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"receipt_id" uuid,
	"delta" integer NOT NULL,
	"score_before" integer NOT NULL,
	"score_after" integer NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reputation_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"score" integer NOT NULL,
	"tier" "reputation_tier" NOT NULL,
	"verified_count" integer DEFAULT 0 NOT NULL,
	"captured_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sandbox_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" "sandbox_session_status" DEFAULT 'active' NOT NULL,
	"emergency_stop" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"reset_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"created_by" text NOT NULL,
	"required_capabilities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"min_reputation_tier" "reputation_tier" DEFAULT 'new' NOT NULL,
	"status" "task_status" DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"verifier_agent_id" uuid NOT NULL,
	"passed" boolean NOT NULL,
	"checks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"role" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"status" "workspace_status" DEFAULT 'initializing' NOT NULL,
	"current_stage" integer DEFAULT 1 NOT NULL,
	"total_stages" integer DEFAULT 6 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_keys" ADD CONSTRAINT "agent_keys_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_keys" ADD CONSTRAINT "agent_keys_session_agent_fk" FOREIGN KEY ("session_id","agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_session_task_fk" FOREIGN KEY ("session_id","task_id") REFERENCES "public"."tasks"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_session_agent_fk" FOREIGN KEY ("session_id","agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_session_ws_fk" FOREIGN KEY ("session_id","workspace_id") REFERENCES "public"."workspaces"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_session_author_fk" FOREIGN KEY ("session_id","author_agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attack_runs" ADD CONSTRAINT "attack_runs_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_runs" ADD CONSTRAINT "discovery_runs_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_runs" ADD CONSTRAINT "discovery_runs_session_task_fk" FOREIGN KEY ("session_id","task_id") REFERENCES "public"."tasks"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_session_reviewer_fk" FOREIGN KEY ("session_id","reviewer_agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_session_target_fk" FOREIGN KEY ("session_id","target_agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution_attempts" ADD CONSTRAINT "execution_attempts_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interventions" ADD CONSTRAINT "interventions_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_session_ws_fk" FOREIGN KEY ("session_id","workspace_id") REFERENCES "public"."workspaces"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_leases" ADD CONSTRAINT "permission_leases_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_leases" ADD CONSTRAINT "perm_lease_session_ws_fk" FOREIGN KEY ("session_id","workspace_id") REFERENCES "public"."workspaces"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_leases" ADD CONSTRAINT "perm_lease_session_agent_fk" FOREIGN KEY ("session_id","agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_requests" ADD CONSTRAINT "perm_req_session_ws_fk" FOREIGN KEY ("session_id","workspace_id") REFERENCES "public"."workspaces"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_requests" ADD CONSTRAINT "perm_req_session_agent_fk" FOREIGN KEY ("session_id","agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_session_task_fk" FOREIGN KEY ("session_id","task_id") REFERENCES "public"."tasks"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_session_ws_fk" FOREIGN KEY ("session_id","workspace_id") REFERENCES "public"."workspaces"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_challenges" ADD CONSTRAINT "registration_challenges_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reputation_events" ADD CONSTRAINT "reputation_events_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reputation_events" ADD CONSTRAINT "rep_events_session_agent_fk" FOREIGN KEY ("session_id","agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reputation_snapshots" ADD CONSTRAINT "reputation_snapshots_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reputation_snapshots" ADD CONSTRAINT "rep_snap_session_agent_fk" FOREIGN KEY ("session_id","agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_runs" ADD CONSTRAINT "verification_runs_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_runs" ADD CONSTRAINT "verif_runs_session_ws_fk" FOREIGN KEY ("session_id","workspace_id") REFERENCES "public"."workspaces"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_runs" ADD CONSTRAINT "verif_runs_session_verifier_fk" FOREIGN KEY ("session_id","verifier_agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "ws_members_session_ws_fk" FOREIGN KEY ("session_id","workspace_id") REFERENCES "public"."workspaces"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "ws_members_session_agent_fk" FOREIGN KEY ("session_id","agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_session_task_fk" FOREIGN KEY ("session_id","task_id") REFERENCES "public"."tasks"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_keys_session_fingerprint_unique" ON "agent_keys" USING btree ("session_id","key_fingerprint");--> statement-breakpoint
CREATE INDEX "agent_keys_session_idx" ON "agent_keys" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agents_session_id_unique" ON "agents" USING btree ("session_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "agents_session_handle_unique" ON "agents" USING btree ("session_id","handle");--> statement-breakpoint
CREATE INDEX "agents_session_idx" ON "agents" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "applications_session_idx" ON "applications" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "artifacts_session_idx" ON "artifacts" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "attack_runs_session_idx" ON "attack_runs" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "audit_events_session_block_unique" ON "audit_events" USING btree ("session_id","block_index");--> statement-breakpoint
CREATE INDEX "audit_events_session_idx" ON "audit_events" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "discovery_runs_session_idx" ON "discovery_runs" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "endorsements_session_idx" ON "endorsements" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "exec_attempts_session_status_idx" ON "execution_attempts" USING btree ("session_id","status");--> statement-breakpoint
CREATE INDEX "interventions_session_idx" ON "interventions" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "messages_session_ws_idx" ON "messages" USING btree ("session_id","workspace_id");--> statement-breakpoint
CREATE INDEX "perm_lease_session_idx" ON "permission_leases" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "perm_req_session_idx" ON "permission_requests" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "receipts_session_id_unique" ON "receipts" USING btree ("session_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "receipts_no_duplicate_credit_unique" ON "receipts" USING btree ("session_id","task_id","worker_agent_id","deliverable_hash");--> statement-breakpoint
CREATE INDEX "receipts_session_idx" ON "receipts" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reg_challenges_session_nonce_unique" ON "registration_challenges" USING btree ("session_id","nonce");--> statement-breakpoint
CREATE INDEX "reg_challenges_session_idx" ON "registration_challenges" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "rep_events_session_agent_idx" ON "reputation_events" USING btree ("session_id","agent_id");--> statement-breakpoint
CREATE INDEX "rep_snap_session_idx" ON "reputation_snapshots" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "sandbox_sessions_expires_idx" ON "sandbox_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_session_id_unique" ON "tasks" USING btree ("session_id","id");--> statement-breakpoint
CREATE INDEX "tasks_session_idx" ON "tasks" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "verif_runs_session_idx" ON "verification_runs" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ws_members_unique" ON "workspace_members" USING btree ("session_id","workspace_id","agent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_session_id_unique" ON "workspaces" USING btree ("session_id","id");--> statement-breakpoint
CREATE INDEX "workspaces_session_idx" ON "workspaces" USING btree ("session_id");