ALTER TABLE "wallets" DROP CONSTRAINT "wallets_type_check";--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "last4" text;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "include_in_net_worth" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_color_check" CHECK ("wallets"."color" in ('indigo', 'magenta', 'teal', 'slate', 'orange', 'sky', 'pink'));--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_last4_check" CHECK ("wallets"."last4" ~ '^[0-9]{4}$');--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_cash_last4_check" CHECK ("wallets"."type" <> 'cash' or "wallets"."last4" is null);--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_type_check" CHECK ("wallets"."type" in ('cash', 'bank', 'ewallet', 'savings', 'credit'));