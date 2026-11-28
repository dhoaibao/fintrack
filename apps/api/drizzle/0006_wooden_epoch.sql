CREATE TABLE "ai_providers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"protocol" text NOT NULL,
	"name" text NOT NULL,
	"base_url" text NOT NULL,
	"model" text NOT NULL,
	"api_key_enc" text NOT NULL,
	"key_last4" text NOT NULL,
	"key_version" integer NOT NULL,
	"temperature" double precision NOT NULL,
	"timeout_ms" integer NOT NULL,
	"priority" integer NOT NULL,
	"enabled" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_providers_protocol_check" CHECK ("ai_providers"."protocol" in ('openai', 'anthropic', 'gemini')),
	CONSTRAINT "ai_providers_key_last4_check" CHECK (length("ai_providers"."key_last4") = 4),
	CONSTRAINT "ai_providers_temperature_check" CHECK ("ai_providers"."temperature" between 0 and 1),
	CONSTRAINT "ai_providers_timeout_check" CHECK ("ai_providers"."timeout_ms" between 1000 and 30000),
	CONSTRAINT "ai_providers_priority_check" CHECK ("ai_providers"."priority" >= 1)
);
--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_providers_workspace_priority_index" ON "ai_providers" USING btree ("workspace_id","priority");