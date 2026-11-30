CREATE TABLE "recurring_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"amount" bigint NOT NULL,
	"wallet_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"title" text,
	"note" text,
	"rrule" text NOT NULL,
	"starts_on" date NOT NULL,
	"next_run_on" date,
	"paused_at" timestamp with time zone,
	"pause_reason" text,
	"deleted_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_rules_workspace_id_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "recurring_rules_kind_check" CHECK ("recurring_rules"."kind" in ('expense', 'income')),
	CONSTRAINT "recurring_rules_amount_check" CHECK ("recurring_rules"."amount" > 0),
	CONSTRAINT "recurring_rules_amount_max_check" CHECK ("recurring_rules"."amount" <= 999999999999999),
	CONSTRAINT "recurring_rules_next_run_check" CHECK ("recurring_rules"."next_run_on" is null or "recurring_rules"."next_run_on" >= "recurring_rules"."starts_on"),
	CONSTRAINT "recurring_rules_pause_check" CHECK (("recurring_rules"."paused_at" is null) = ("recurring_rules"."pause_reason" is null)),
	CONSTRAINT "recurring_rules_pause_reason_check" CHECK ("recurring_rules"."pause_reason" in ('owner', 'wallet_invalid', 'category_invalid'))
);
--> statement-breakpoint
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_source_check";--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "recurring_rule_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "recurring_on" date;--> statement-breakpoint
ALTER TABLE "recurring_rules" ADD CONSTRAINT "recurring_rules_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rules" ADD CONSTRAINT "recurring_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rules" ADD CONSTRAINT "recurring_rules_wallet_fk" FOREIGN KEY ("workspace_id","wallet_id") REFERENCES "public"."wallets"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rules" ADD CONSTRAINT "recurring_rules_category_fk" FOREIGN KEY ("workspace_id","category_id") REFERENCES "public"."categories"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recurring_rules_due_idx" ON "recurring_rules" USING btree ("next_run_on") WHERE "recurring_rules"."paused_at" is null and "recurring_rules"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_recurring_rule_fk" FOREIGN KEY ("workspace_id","recurring_rule_id") REFERENCES "public"."recurring_rules"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_workspace_recurring_unique" UNIQUE("workspace_id","recurring_rule_id","recurring_on");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_source_recurring_check" CHECK (("transactions"."source" = 'recurring') = ("transactions"."recurring_rule_id" is not null));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_recurring_date_check" CHECK (("transactions"."recurring_rule_id" is null) = ("transactions"."recurring_on" is null));--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_source_check" CHECK ("transactions"."source" in ('manual', 'quick_add', 'recurring'));