CREATE TABLE "budget_income_exclusions" (
	"workspace_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_income_exclusions_workspace_id_transaction_id_pk" PRIMARY KEY("workspace_id","transaction_id")
);
--> statement-breakpoint
ALTER TABLE "budget_income_exclusions" ADD CONSTRAINT "budget_income_exclusions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_income_exclusions" ADD CONSTRAINT "budget_income_exclusions_transaction_fk" FOREIGN KEY ("workspace_id","transaction_id") REFERENCES "public"."transactions"("workspace_id","id") ON DELETE cascade ON UPDATE no action;