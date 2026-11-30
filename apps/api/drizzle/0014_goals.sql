CREATE TABLE "goal_contributions" (
	"workspace_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"due_on" date NOT NULL,
	"transaction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goal_contributions_pk" PRIMARY KEY("workspace_id","goal_id","due_on"),
	CONSTRAINT "goal_contributions_transaction_unique" UNIQUE("workspace_id","transaction_id")
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"icon" text,
	"target" bigint,
	"deadline" date,
	"months" smallint,
	"wallet_id" uuid NOT NULL,
	"auto_amount" bigint,
	"auto_day" smallint,
	"auto_wallet_id" uuid,
	"next_contribution_on" date,
	"deleted_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goals_workspace_id_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "goals_kind_check" CHECK ("goals"."kind" in ('emergency', 'sinking')),
	CONSTRAINT "goals_icon_check" CHECK ("goals"."icon" in ('gift', 'book', 'plane', 'trending', 'home')),
	CONSTRAINT "goals_shape_check" CHECK ((("goals"."kind" = 'sinking' and "goals"."icon" is not null and "goals"."target" is not null and "goals"."deadline" is not null and "goals"."months" is null) or ("goals"."kind" = 'emergency' and "goals"."icon" is null and "goals"."target" is null and "goals"."deadline" is null and "goals"."months" is not null))),
	CONSTRAINT "goals_target_check" CHECK ("goals"."target" > 0),
	CONSTRAINT "goals_target_max_check" CHECK ("goals"."target" <= 999999999999999),
	CONSTRAINT "goals_deadline_check" CHECK (extract(day from "goals"."deadline") = 1),
	CONSTRAINT "goals_months_check" CHECK ("goals"."months" between 1 and 12),
	CONSTRAINT "goals_auto_shape_check" CHECK (num_nulls("goals"."auto_amount", "goals"."auto_day", "goals"."auto_wallet_id") in (0, 3)),
	CONSTRAINT "goals_auto_on_check" CHECK ("goals"."next_contribution_on" is null or "goals"."auto_amount" is not null),
	CONSTRAINT "goals_auto_amount_check" CHECK ("goals"."auto_amount" > 0),
	CONSTRAINT "goals_auto_amount_max_check" CHECK ("goals"."auto_amount" <= 999999999999999),
	CONSTRAINT "goals_auto_day_check" CHECK ("goals"."auto_day" between 1 and 28),
	CONSTRAINT "goals_auto_wallet_check" CHECK ("goals"."auto_wallet_id" <> "goals"."wallet_id")
);
--> statement-breakpoint
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_source_check";--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_goal_fk" FOREIGN KEY ("workspace_id","goal_id") REFERENCES "public"."goals"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_transaction_fk" FOREIGN KEY ("workspace_id","transaction_id") REFERENCES "public"."transactions"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_wallet_fk" FOREIGN KEY ("workspace_id","wallet_id") REFERENCES "public"."wallets"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_auto_wallet_fk" FOREIGN KEY ("workspace_id","auto_wallet_id") REFERENCES "public"."wallets"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "goals_live_wallet_unique" ON "goals" USING btree ("workspace_id","wallet_id") WHERE "goals"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "goals_live_emergency_unique" ON "goals" USING btree ("workspace_id") WHERE "goals"."kind" = 'emergency' and "goals"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "goals_due_idx" ON "goals" USING btree ("next_contribution_on") WHERE "goals"."next_contribution_on" is not null and "goals"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_source_check" CHECK ("transactions"."source" in ('manual', 'quick_add', 'recurring', 'transfer'));