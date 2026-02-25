import { sql } from "drizzle-orm";
import { pgTable, pgSchema, text, timestamp, boolean, jsonb, uuid } from "drizzle-orm/pg-core";

export const trustServiceSchema = pgSchema("trust_service");

export const roleEnum = ["issuer", "verifier", "holder", "endorser"] as const;
export const statusEnum = ["active", "inactive", "suspended"] as const;

export const trustedEntities = trustServiceSchema.table("trusted_entities", {
	id: uuid("id").primaryKey().defaultRandom(),
	name: text("name").notNull(),
	roles: jsonb("roles").notNull().$type<(typeof roleEnum)[number][]>(),
	createdAt: timestamp("created_at").notNull().defaultNow(),
	updatedAt: timestamp("updated_at").notNull().defaultNow(),
	code: text("code").notNull().unique(),
	serviceEndpoint: text("service_endpoint").notNull(),
	consentRevocationEndpoint: text("consent_revocation_endpoint"),
	status: text("status", { enum: statusEnum }).notNull().default("active"),
	orgId: text("org_id").notNull(),
	ecosystemId: text("ecosystem_id").notNull(),
	isExternal: boolean("is_external").notNull().default(false),
	createdBy: text("created_by").notNull(),
	updatedBy: text("updated_by").notNull(),
});

export type TrustedEntity = typeof trustedEntities.$inferSelect;
export type NewTrustedEntity = typeof trustedEntities.$inferInsert;
