-- Trust registry v0.2 PoC model (vericred#2 / CDPI A.2).
-- Additive only: legacy tables and their data are preserved.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trust_service"."registry_ecosystems" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamptz DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trust_service"."registry_entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ecosystem_slug" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"contact" text,
	"created_at" timestamptz DEFAULT now() NOT NULL,
	CONSTRAINT registry_entity_kind CHECK (kind IN ('issuer','verifier')),
	CONSTRAINT registry_entity_eco_fk FOREIGN KEY (ecosystem_slug) REFERENCES "trust_service"."registry_ecosystems"(slug)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trust_service"."registry_identifiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_id" uuid NOT NULL,
	"type" text NOT NULL,
	"value" text NOT NULL,
	"subject_constraints" jsonb,
	"created_at" timestamptz DEFAULT now() NOT NULL,
	CONSTRAINT registry_identifier_type CHECK (type IN ('did','x509_anchor')),
	CONSTRAINT registry_identifier_entity_fk FOREIGN KEY (entity_id) REFERENCES "trust_service"."registry_entities"(id) ON DELETE CASCADE
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS registry_identifier_unique ON "trust_service"."registry_identifiers" (entity_id, type, value);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trust_service"."registry_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ecosystem_slug" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"action" text NOT NULL,
	"format" text NOT NULL,
	"credential_type" text NOT NULL,
	"valid_from" timestamptz DEFAULT now() NOT NULL,
	"valid_to" timestamptz,
	"status" text DEFAULT 'active' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamptz DEFAULT now() NOT NULL,
	"updated_at" timestamptz DEFAULT now() NOT NULL,
	CONSTRAINT registry_entry_action CHECK (action IN ('issue','verify')),
	CONSTRAINT registry_entry_format CHECK (format IN ('dc+sd-jwt','mso_mdoc')),
	CONSTRAINT registry_entry_status CHECK (status IN ('active','suspended','revoked')),
	CONSTRAINT registry_entry_validity CHECK (valid_to IS NULL OR valid_to > valid_from),
	CONSTRAINT registry_entry_entity_fk FOREIGN KEY (entity_id) REFERENCES "trust_service"."registry_entities"(id),
	CONSTRAINT registry_entry_eco_fk FOREIGN KEY (ecosystem_slug) REFERENCES "trust_service"."registry_ecosystems"(slug)
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS registry_entry_unique ON "trust_service"."registry_entries" (ecosystem_slug, entity_id, action, format, credential_type);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS registry_entry_lookup ON "trust_service"."registry_entries" (ecosystem_slug, action, format, credential_type, status);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trust_service"."registry_audit_log" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"at" timestamptz DEFAULT now() NOT NULL,
	"actor_subject" text NOT NULL,
	"actor_role" text NOT NULL,
	"ecosystem_slug" text,
	"action" text NOT NULL,
	"target_id" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"prev_hash" text,
	"hash" text NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS registry_audit_eco ON "trust_service"."registry_audit_log" (ecosystem_slug, seq DESC);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trust_service"."registry_signing_keys" (
	"kid" text PRIMARY KEY NOT NULL,
	"alg" text NOT NULL,
	"public_jwk" jsonb NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamptz DEFAULT now() NOT NULL,
	"retired_at" timestamptz
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS registry_one_active_signing_key ON "trust_service"."registry_signing_keys" ((status)) WHERE status = 'active';
