CREATE TABLE "debt_payments" (
	"workspace_id" uuid NOT NULL,
	"debt_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debt_payments_pk" PRIMARY KEY("workspace_id","transaction_id")
);
--> statement-breakpoint
CREATE TABLE "debt_settings" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"strategy" text NOT NULL,
	"extra_amount" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debt_settings_strategy_check" CHECK ("debt_settings"."strategy" in ('avalanche', 'snowball')),
	CONSTRAINT "debt_settings_extra_check" CHECK ("debt_settings"."extra_amount" >= 0),
	CONSTRAINT "debt_settings_extra_max_check" CHECK ("debt_settings"."extra_amount" <= 999999999999999)
);
--> statement-breakpoint
CREATE TABLE "debts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"icon" text NOT NULL,
	"lender" text,
	"principal" bigint,
	"owed_base" bigint NOT NULL,
	"apr_bps" smallint NOT NULL,
	"min_payment" bigint,
	"statement_day" smallint,
	"due_day" smallint,
	"wallet_id" uuid,
	"deleted_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debts_workspace_id_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "debts_kind_check" CHECK ("debts"."kind" in ('credit_card', 'installment', 'personal')),
	CONSTRAINT "debts_icon_check" CHECK ("debts"."icon" in ('card', 'vehicle', 'book', 'gift')),
	CONSTRAINT "debts_shape_check" CHECK ((("debts"."kind" = 'credit_card' and "debts"."wallet_id" is not null and "debts"."statement_day" is not null and "debts"."due_day" is not null and "debts"."min_payment" is not null and "debts"."principal" is null and "debts"."lender" is null) or ("debts"."kind" = 'installment' and "debts"."wallet_id" is null and "debts"."statement_day" is null and "debts"."lender" is not null and "debts"."principal" is not null and "debts"."min_payment" is not null and "debts"."due_day" is not null) or ("debts"."kind" = 'personal' and "debts"."wallet_id" is null and "debts"."statement_day" is null and "debts"."principal" is not null))),
	CONSTRAINT "debts_apr_check" CHECK ("debts"."apr_bps" between 0 and 10000),
	CONSTRAINT "debts_principal_check" CHECK ("debts"."principal" > 0),
	CONSTRAINT "debts_principal_max_check" CHECK ("debts"."principal" <= 999999999999999),
	CONSTRAINT "debts_min_payment_check" CHECK ("debts"."min_payment" > 0),
	CONSTRAINT "debts_min_payment_max_check" CHECK ("debts"."min_payment" <= 999999999999999),
	CONSTRAINT "debts_due_day_check" CHECK ("debts"."due_day" between 1 and 31),
	CONSTRAINT "debts_statement_day_check" CHECK ("debts"."statement_day" between 1 and 31)
);
--> statement-breakpoint
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_debt_fk" FOREIGN KEY ("workspace_id","debt_id") REFERENCES "public"."debts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_transaction_fk" FOREIGN KEY ("workspace_id","transaction_id") REFERENCES "public"."transactions"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_settings" ADD CONSTRAINT "debt_settings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_wallet_fk" FOREIGN KEY ("workspace_id","wallet_id") REFERENCES "public"."wallets"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "debt_payments_debt_idx" ON "debt_payments" USING btree ("workspace_id","debt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "debts_live_wallet_unique" ON "debts" USING btree ("workspace_id","wallet_id") WHERE "debts"."deleted_at" is null;