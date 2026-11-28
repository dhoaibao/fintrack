CREATE TABLE "ai_parses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"input_text" text NOT NULL,
	"status" text DEFAULT 'parsed' NOT NULL,
	"latency_ms" integer NOT NULL,
	"result" jsonb NOT NULL,
	"saved_items" jsonb,
	"correct_first_try" boolean,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_parses_workspace_id_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "ai_parses_status_check" CHECK ("ai_parses"."status" in ('parsed', 'saved', 'undone')),
	CONSTRAINT "ai_parses_latency_check" CHECK ("ai_parses"."latency_ms" >= 0),
	CONSTRAINT "ai_parses_saved_shape_check" CHECK (("ai_parses"."status" = 'parsed') = ("ai_parses"."saved_items" is null) and ("ai_parses"."saved_items" is null) = ("ai_parses"."correct_first_try" is null))
);
--> statement-breakpoint
CREATE TABLE "correction_examples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"ai_parse_id" uuid NOT NULL,
	"item_text" text NOT NULL,
	"corrected" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "merchant_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"pattern" text NOT NULL,
	"category_id" uuid NOT NULL,
	"wallet_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "merchant_rules_workspace_pattern_unique" UNIQUE("workspace_id","pattern")
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "source" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "ai_parse_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "removed_by_parse_undo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_parses" ADD CONSTRAINT "ai_parses_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_parses" ADD CONSTRAINT "ai_parses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_examples" ADD CONSTRAINT "correction_examples_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_examples" ADD CONSTRAINT "correction_examples_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correction_examples" ADD CONSTRAINT "correction_examples_parse_fk" FOREIGN KEY ("workspace_id","ai_parse_id") REFERENCES "public"."ai_parses"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_rules" ADD CONSTRAINT "merchant_rules_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_rules" ADD CONSTRAINT "merchant_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_rules" ADD CONSTRAINT "merchant_rules_category_fk" FOREIGN KEY ("workspace_id","category_id") REFERENCES "public"."categories"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_rules" ADD CONSTRAINT "merchant_rules_wallet_fk" FOREIGN KEY ("workspace_id","wallet_id") REFERENCES "public"."wallets"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_ai_parse_fk" FOREIGN KEY ("workspace_id","ai_parse_id") REFERENCES "public"."ai_parses"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_workspace_ai_parse_idx" ON "transactions" USING btree ("workspace_id","ai_parse_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_source_check" CHECK ("transactions"."source" in ('manual', 'quick_add'));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_source_parse_check" CHECK (("transactions"."source" = 'quick_add') = ("transactions"."ai_parse_id" is not null));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_parse_undo_check" CHECK (not "transactions"."removed_by_parse_undo" or ("transactions"."source" = 'quick_add' and "transactions"."deleted_at" is not null));