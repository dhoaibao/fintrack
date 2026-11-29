ALTER TABLE "ai_parses" ADD COLUMN "provider_id" uuid;--> statement-breakpoint
ALTER TABLE "ai_parses" ADD COLUMN "first_provider_failed" boolean;--> statement-breakpoint
ALTER TABLE "ai_parses" ADD CONSTRAINT "ai_parses_provider_id_ai_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."ai_providers"("id") ON DELETE set null ON UPDATE no action;