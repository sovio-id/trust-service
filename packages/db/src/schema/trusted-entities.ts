import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const roleEnum = ["issuer", "verifier", "holder", "endorser"] as const;
export const statusEnum = ["active", "inactive", "revoked"] as const;

export const trustedEntities = sqliteTable("trusted_entities", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	name: text("name").notNull(),
	roles: text("roles", { mode: "json" })
		.notNull()
		.$type<typeof roleEnum[number][]>(),
	createdAt: integer("created_at", { mode: "timestamp" })
		.notNull()
		.default(sql`(unixepoch())`),
	updatedAt: integer("updated_at", { mode: "timestamp" })
		.notNull()
		.default(sql`(unixepoch())`),
	code: text("code").notNull().unique(),
	serviceEndpoint: text("service_endpoint").notNull(),
	consentRevocationEndpoint: text("consent_revocation_endpoint"),
	status: text("status", { enum: statusEnum }).notNull().default("active"),
	orgId: text("org_id").notNull(),
	ecosystemId: text("ecosystem_id").notNull(),
	isExternal: integer("is_external", { mode: "boolean" }).notNull().default(false),
});

export type TrustedEntity = typeof trustedEntities.$inferSelect;
export type NewTrustedEntity = typeof trustedEntities.$inferInsert;
