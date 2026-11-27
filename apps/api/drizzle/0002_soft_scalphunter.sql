CREATE TABLE "transaction_splits" (
	"transaction_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"total_amount" bigint NOT NULL,
	"people_count" smallint NOT NULL,
	"my_share" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transaction_splits_people_count_check" CHECK ("transaction_splits"."people_count" between 2 and 100),
	CONSTRAINT "transaction_splits_amounts_check" CHECK ("transaction_splits"."my_share" > 0 and "transaction_splits"."total_amount" >= "transaction_splits"."my_share")
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"amount" bigint NOT NULL,
	"wallet_id" uuid NOT NULL,
	"to_wallet_id" uuid,
	"category_id" uuid,
	"occurred_at" timestamp with time zone NOT NULL,
	"note" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_workspace_id_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "transactions_kind_check" CHECK ("transactions"."kind" in ('expense', 'income', 'transfer')),
	CONSTRAINT "transactions_amount_check" CHECK ("transactions"."amount" > 0),
	CONSTRAINT "transactions_kind_shape_check" CHECK ((("transactions"."kind" = 'transfer' and "transactions"."to_wallet_id" is not null and "transactions"."to_wallet_id" <> "transactions"."wallet_id" and "transactions"."category_id" is null) or ("transactions"."kind" in ('expense', 'income') and "transactions"."to_wallet_id" is null and "transactions"."category_id" is not null)))
);
--> statement-breakpoint
ALTER TABLE "transaction_splits" ADD CONSTRAINT "transaction_splits_transaction_fk" FOREIGN KEY ("workspace_id","transaction_id") REFERENCES "public"."transactions"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_wallet_fk" FOREIGN KEY ("workspace_id","wallet_id") REFERENCES "public"."wallets"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_to_wallet_fk" FOREIGN KEY ("workspace_id","to_wallet_id") REFERENCES "public"."wallets"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_fk" FOREIGN KEY ("workspace_id","category_id") REFERENCES "public"."categories"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_workspace_wallet_occurred_idx" ON "transactions" USING btree ("workspace_id","wallet_id","occurred_at");--> statement-breakpoint
CREATE INDEX "transactions_workspace_occurred_idx" ON "transactions" USING btree ("workspace_id","occurred_at");