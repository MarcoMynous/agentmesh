CREATE TYPE "public"."identity_verification_state" AS ENUM('unverified', 'challenge_pending', 'verified', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."message_disposition" AS ENUM('accepted', 'rejected');--> statement-breakpoint
ALTER TYPE "public"."agent_status" ADD VALUE 'suspended' BEFORE 'restricted';--> statement-breakpoint
ALTER TYPE "public"."agent_status" ADD VALUE 'stopped' BEFORE 'restricted';--> statement-breakpoint
CREATE TABLE "protocol_message_dispositions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"message_id" text,
	"sender_id" text,
	"recipient_id" text,
	"message_type" text,
	"disposition" "message_disposition" NOT NULL,
	"reason_code" text NOT NULL,
	"reason_detail" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "protocol_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"protocol_version" text NOT NULL,
	"sender_agent_id" uuid NOT NULL,
	"recipient_agent_id" uuid NOT NULL,
	"key_id" text NOT NULL,
	"task_id" uuid,
	"workspace_id" uuid,
	"message_type" text NOT NULL,
	"nonce" text NOT NULL,
	"payload" jsonb NOT NULL,
	"signature" text NOT NULL,
	"issued_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "registration_challenges" ALTER COLUMN "agent_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_keys" ADD COLUMN "key_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_keys" ADD COLUMN "verification_state" "identity_verification_state" DEFAULT 'challenge_pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_keys" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "registration_challenges" ADD COLUMN "key_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "registration_challenges" ADD COLUMN "public_key_pem" text NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol_message_dispositions" ADD CONSTRAINT "protocol_message_dispositions_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_messages" ADD CONSTRAINT "protocol_messages_session_id_sandbox_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sandbox_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_messages" ADD CONSTRAINT "proto_msgs_session_sender_fk" FOREIGN KEY ("session_id","sender_agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_messages" ADD CONSTRAINT "proto_msgs_session_recipient_fk" FOREIGN KEY ("session_id","recipient_agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proto_disp_session_idx" ON "protocol_message_dispositions" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "proto_msgs_session_message_id_unique" ON "protocol_messages" USING btree ("session_id","message_id");--> statement-breakpoint
CREATE UNIQUE INDEX "proto_msgs_session_sender_nonce_unique" ON "protocol_messages" USING btree ("session_id","sender_agent_id","nonce");--> statement-breakpoint
CREATE INDEX "proto_msgs_session_expires_idx" ON "protocol_messages" USING btree ("session_id","expires_at");--> statement-breakpoint
ALTER TABLE "registration_challenges" ADD CONSTRAINT "reg_challenges_session_agent_fk" FOREIGN KEY ("session_id","agent_id") REFERENCES "public"."agents"("session_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_keys_session_key_id_unique" ON "agent_keys" USING btree ("session_id","key_id");