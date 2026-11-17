import { sql } from "drizzle-orm";
import {
	bigserial,
	integer,
	jsonb,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";
import { trustServiceSchema } from "./trusted-entities";

/**
 * v0.2 trust-registry PoC model (vericred#2 / CDPI A.2).
 *
 * These tables are additive: the legacy trusted_entities / dids /
 * x509_certificates tables are untouched so existing develop data is
 * preserved. The long-term PARC/TRQP model lives in docs/trust-registry/*.
 */

export const registryEcosystemKind = ["issuer", "verifier"] as const;
export const registryIdentifierKind = ["did", "x509_anchor"] as const;
export const registryAction = ["issue", "verify"] as const;
export const registryFormat = ["dc+sd-jwt", "mso_mdoc"] as const;
export const registryEntryStatus = ["active", "suspended", "revoked"] as const;

export type SubjectConstraints = {
	C?: string;
	O?: string;
	OU?: string;
	CN?: string;
};

export const registryEcosystems = trustServiceSchema.table("registry_ecosystems", {
	slug: text("slug").primaryKey(),
	name: text("name").notNull(),
	description: text("description"),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const registryEntities = trustServiceSchema.table("registry_entities", {
	id: uuid("id").primaryKey().defaultRandom(),
	ecosystemSlug: text("ecosystem_slug")
		.notNull()
		.references(() => registryEcosystems.slug),
	kind: text("kind", { enum: registryEcosystemKind }).notNull(),
	name: text("name").notNull(),
	contact: text("contact"),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const registryIdentifiers = trustServiceSchema.table("registry_identifiers", {
	id: uuid("id").primaryKey().defaultRandom(),
	entityId: uuid("entity_id")
		.notNull()
		.references(() => registryEntities.id, { onDelete: "cascade" }),
	type: text("type", { enum: registryIdentifierKind }).notNull(),
	value: text("value").notNull(),
	subjectConstraints: jsonb("subject_constraints").$type<SubjectConstraints | null>(),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const registryEntries = trustServiceSchema.table("registry_entries", {
	id: uuid("id").primaryKey().defaultRandom(),
	ecosystemSlug: text("ecosystem_slug")
		.notNull()
		.references(() => registryEcosystems.slug),
	entityId: uuid("entity_id")
		.notNull()
		.references(() => registryEntities.id),
	action: text("action", { enum: registryAction }).notNull(),
	format: text("format", { enum: registryFormat }).notNull(),
	credentialType: text("credential_type").notNull(),
	validFrom: timestamp("valid_from", { withTimezone: true }).notNull().defaultNow(),
	validTo: timestamp("valid_to", { withTimezone: true }),
	status: text("status", { enum: registryEntryStatus }).notNull().default("active"),
	version: integer("version").notNull().default(1),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const registryAuditLog = trustServiceSchema.table("registry_audit_log", {
	seq: bigserial("seq", { mode: "number" }).primaryKey(),
	at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
	actorSubject: text("actor_subject").notNull(),
	actorRole: text("actor_role").notNull(),
	ecosystemSlug: text("ecosystem_slug"),
	action: text("action").notNull(),
	targetId: text("target_id").notNull(),
	before: jsonb("before"),
	after: jsonb("after"),
	prevHash: text("prev_hash"),
	hash: text("hash").notNull(),
});

export const registrySigningKeys = trustServiceSchema.table("registry_signing_keys", {
	kid: text("kid").primaryKey(),
	alg: text("alg").notNull(),
	publicJwk: jsonb("public_jwk").notNull(),
	status: text("status", { enum: ["active", "retired"] }).notNull().default("active"),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	retiredAt: timestamp("retired_at", { withTimezone: true }),
});

// Ensure only one active signing key at a time.
export const registryOneActiveSigningKey = sql`CREATE UNIQUE INDEX IF NOT EXISTS registry_one_active_signing_key ON trust_service.registry_signing_keys ((status)) WHERE status = 'active'`;

export type RegistryEcosystem = typeof registryEcosystems.$inferSelect;
export type RegistryEntity = typeof registryEntities.$inferSelect;
export type RegistryIdentifier = typeof registryIdentifiers.$inferSelect;
export type RegistryEntry = typeof registryEntries.$inferSelect;
export type RegistryAuditEvent = typeof registryAuditLog.$inferSelect;
export type RegistrySigningKey = typeof registrySigningKeys.$inferSelect;
