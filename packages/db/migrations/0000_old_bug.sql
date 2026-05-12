CREATE SCHEMA IF NOT EXISTS "trust_service";
--> statement-breakpoint
CREATE TABLE "trust_service"."dids" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"did" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"entity_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "dids_did_unique" UNIQUE("did")
);
--> statement-breakpoint
CREATE TABLE "trust_service"."trusted_entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"roles" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"code" text NOT NULL,
	"service_endpoint" text NOT NULL,
	"consent_revocation_endpoint" text,
	"status" text DEFAULT 'active' NOT NULL,
	"org_id" text NOT NULL,
	"ecosystem_id" text NOT NULL,
	"is_external" boolean DEFAULT false NOT NULL,
	CONSTRAINT "trusted_entities_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "trust_service"."x509_certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"certificate_data" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"entity_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trust_service"."dids" ADD CONSTRAINT "dids_entity_id_trusted_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "trust_service"."trusted_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trust_service"."x509_certificates" ADD CONSTRAINT "x509_certificates_entity_id_trusted_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "trust_service"."trusted_entities"("id") ON DELETE cascade ON UPDATE no action;