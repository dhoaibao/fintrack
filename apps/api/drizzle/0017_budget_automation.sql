ALTER TABLE "budget_plans" ADD COLUMN "split_on_payday" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "budget_plans" ADD COLUMN "split_period_start" date;--> statement-breakpoint
ALTER TABLE "budget_plans" ADD COLUMN "suggest_leftover" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "budget_plans" ADD COLUMN "leftover_period_start" date;