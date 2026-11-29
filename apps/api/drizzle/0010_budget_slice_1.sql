CREATE TABLE "budget_buckets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"method" text NOT NULL,
	"parent_id" uuid,
	"key" text,
	"role" text NOT NULL,
	"name" text NOT NULL,
	"share_bps" smallint,
	"limit_amount" bigint DEFAULT 0 NOT NULL,
	"position" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_buckets_workspace_id_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "budget_buckets_workspace_method_id_unique" UNIQUE("workspace_id","method","id"),
	CONSTRAINT "budget_buckets_workspace_method_key_unique" UNIQUE("workspace_id","method","key"),
	CONSTRAINT "budget_buckets_method_check" CHECK ("budget_buckets"."method" in ('jars', 'fifty_thirty_twenty', 'envelopes', 'zero_based')),
	CONSTRAINT "budget_buckets_role_check" CHECK ("budget_buckets"."role" in ('group', 'bucket', 'other')),
	CONSTRAINT "budget_buckets_share_check" CHECK ("budget_buckets"."share_bps" is null or "budget_buckets"."share_bps" between 0 and 10000),
	CONSTRAINT "budget_buckets_group_share_check" CHECK (("budget_buckets"."role" = 'group') = ("budget_buckets"."share_bps" is not null)),
	CONSTRAINT "budget_buckets_limit_check" CHECK ("budget_buckets"."limit_amount" >= 0),
	CONSTRAINT "budget_buckets_limit_max_check" CHECK ("budget_buckets"."limit_amount" <= 999999999999999),
	CONSTRAINT "budget_buckets_position_check" CHECK ("budget_buckets"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "budget_category_mappings" (
	"workspace_id" uuid NOT NULL,
	"method" text NOT NULL,
	"category_id" uuid NOT NULL,
	"bucket_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_category_mappings_workspace_id_method_category_id_pk" PRIMARY KEY("workspace_id","method","category_id"),
	CONSTRAINT "budget_category_mappings_method_check" CHECK ("budget_category_mappings"."method" in ('jars', 'fifty_thirty_twenty', 'envelopes', 'zero_based'))
);
--> statement-breakpoint
CREATE TABLE "budget_period_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"method" text NOT NULL,
	"income" bigint NOT NULL,
	"snapshot" jsonb NOT NULL,
	"closed_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_period_snapshots_workspace_start_unique" UNIQUE("workspace_id","period_start"),
	CONSTRAINT "budget_period_snapshots_period_check" CHECK ("budget_period_snapshots"."period_end" >= "budget_period_snapshots"."period_start"),
	CONSTRAINT "budget_period_snapshots_method_check" CHECK ("budget_period_snapshots"."method" in ('jars', 'fifty_thirty_twenty', 'envelopes', 'zero_based')),
	CONSTRAINT "budget_period_snapshots_income_check" CHECK ("budget_period_snapshots"."income" >= 0),
	CONSTRAINT "budget_period_snapshots_income_max_check" CHECK ("budget_period_snapshots"."income" <= 999999999999999)
);
--> statement-breakpoint
CREATE TABLE "budget_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"method" text NOT NULL,
	"income" bigint NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_plans_workspace_id_unique" UNIQUE("workspace_id"),
	CONSTRAINT "budget_plans_method_check" CHECK ("budget_plans"."method" in ('jars', 'fifty_thirty_twenty', 'envelopes', 'zero_based')),
	CONSTRAINT "budget_plans_income_check" CHECK ("budget_plans"."income" >= 0),
	CONSTRAINT "budget_plans_income_max_check" CHECK ("budget_plans"."income" <= 999999999999999),
	CONSTRAINT "budget_plans_status_check" CHECK ("budget_plans"."status" in ('draft', 'active')),
	CONSTRAINT "budget_plans_draft_check" CHECK ("budget_plans"."status" = 'active' or "budget_plans"."method" = 'zero_based')
);
--> statement-breakpoint
CREATE TABLE "budget_start_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"start_day" smallint NOT NULL,
	"effective_from" date NOT NULL,
	"bridging_end" date,
	"previous_start_day" smallint,
	"confirmed_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_start_days_workspace_effective_unique" UNIQUE("workspace_id","effective_from"),
	CONSTRAINT "budget_start_days_start_day_check" CHECK ("budget_start_days"."start_day" between 1 and 28),
	CONSTRAINT "budget_start_days_previous_start_day_check" CHECK ("budget_start_days"."previous_start_day" is null or "budget_start_days"."previous_start_day" between 1 and 28),
	CONSTRAINT "budget_start_days_bridging_check" CHECK ("budget_start_days"."bridging_end" is null or "budget_start_days"."bridging_end" >= "budget_start_days"."effective_from")
);
--> statement-breakpoint
ALTER TABLE "budget_buckets" ADD CONSTRAINT "budget_buckets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_buckets" ADD CONSTRAINT "budget_buckets_parent_fk" FOREIGN KEY ("workspace_id","method","parent_id") REFERENCES "public"."budget_buckets"("workspace_id","method","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_category_mappings" ADD CONSTRAINT "budget_category_mappings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_category_mappings" ADD CONSTRAINT "budget_category_mappings_category_fk" FOREIGN KEY ("workspace_id","category_id") REFERENCES "public"."categories"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_category_mappings" ADD CONSTRAINT "budget_category_mappings_bucket_fk" FOREIGN KEY ("workspace_id","method","bucket_id") REFERENCES "public"."budget_buckets"("workspace_id","method","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_period_snapshots" ADD CONSTRAINT "budget_period_snapshots_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_period_snapshots" ADD CONSTRAINT "budget_period_snapshots_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_plans" ADD CONSTRAINT "budget_plans_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_start_days" ADD CONSTRAINT "budget_start_days_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_start_days" ADD CONSTRAINT "budget_start_days_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "budget_buckets_workspace_method_position_idx" ON "budget_buckets" USING btree ("workspace_id","method","position");--> statement-breakpoint
CREATE INDEX "budget_start_days_workspace_effective_idx" ON "budget_start_days" USING btree ("workspace_id","effective_from");