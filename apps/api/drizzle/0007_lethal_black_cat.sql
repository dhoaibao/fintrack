ALTER TABLE "ai_providers" ADD COLUMN "last_outcome" text;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "last_http_status" integer;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "last_latency_ms" integer;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_last_outcome_check" CHECK ("ai_providers"."last_outcome" in ('success', 'http_error', 'timeout', 'refused_address', 'schema_mismatch', 'network_error', 'key_unreadable'));--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_last_call_shape_check" CHECK (("ai_providers"."last_outcome" is null) = ("ai_providers"."last_latency_ms" is null) and ("ai_providers"."last_outcome" is not null or "ai_providers"."last_http_status" is null));--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_last_latency_check" CHECK ("ai_providers"."last_latency_ms" >= 0);