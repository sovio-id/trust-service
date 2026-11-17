ALTER TABLE "trust_service"."dids" ADD COLUMN "created_by" text NOT NULL DEFAULT 'system';--> statement-breakpoint
ALTER TABLE "trust_service"."dids" ADD COLUMN "updated_by" text NOT NULL DEFAULT 'system';--> statement-breakpoint
ALTER TABLE "trust_service"."trusted_entities" ADD COLUMN "created_by" text NOT NULL DEFAULT 'system';--> statement-breakpoint
ALTER TABLE "trust_service"."trusted_entities" ADD COLUMN "updated_by" text NOT NULL DEFAULT 'system';--> statement-breakpoint
ALTER TABLE "trust_service"."x509_certificates" ADD COLUMN "created_by" text NOT NULL DEFAULT 'system';--> statement-breakpoint
ALTER TABLE "trust_service"."x509_certificates" ADD COLUMN "updated_by" text NOT NULL DEFAULT 'system';