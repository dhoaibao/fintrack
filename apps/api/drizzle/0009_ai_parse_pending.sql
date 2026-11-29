ALTER TABLE "ai_parses" ADD COLUMN "pending" jsonb;--> statement-breakpoint
CREATE INDEX "ai_parses_workspace_pending_index" ON "ai_parses" USING btree ("workspace_id","created_at") WHERE "ai_parses"."pending" is not null;--> statement-breakpoint
ALTER TABLE "ai_parses" ADD CONSTRAINT "ai_parses_pending_status_check" CHECK ("ai_parses"."pending" is null or "ai_parses"."status" = 'saved');