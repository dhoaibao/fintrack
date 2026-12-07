CREATE TABLE "debt_schedule_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"debt_id" uuid NOT NULL,
	"due_on" date NOT NULL,
	"amount" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debt_schedule_entries_amount_check" CHECK ("debt_schedule_entries"."amount" > 0),
	CONSTRAINT "debt_schedule_entries_amount_max_check" CHECK ("debt_schedule_entries"."amount" <= 999999999999999)
);
--> statement-breakpoint
ALTER TABLE "debts" ADD COLUMN "schedule_paid_base" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "debt_schedule_entries" ADD CONSTRAINT "debt_schedule_entries_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_schedule_entries" ADD CONSTRAINT "debt_schedule_entries_debt_fk" FOREIGN KEY ("workspace_id","debt_id") REFERENCES "public"."debts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "debt_schedule_entries_date_unique" ON "debt_schedule_entries" USING btree ("workspace_id","debt_id","due_on");--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_schedule_paid_base_check" CHECK ("debts"."schedule_paid_base" >= 0);