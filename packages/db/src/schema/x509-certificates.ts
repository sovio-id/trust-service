import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { trustedEntities } from "./trusted-entities";

export const certificateStatusEnum = ["active", "inactive"] as const;

export const x509Certificates = sqliteTable("x509_certificates", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	certificateData: text("certificate_data").notNull(),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	status: text("status", { enum: certificateStatusEnum })
		.notNull()
		.default("active"),
	entityId: text("entity_id")
		.notNull()
		.references(() => trustedEntities.id, { onDelete: "cascade" }),
	createdAt: integer("created_at", { mode: "timestamp" })
		.notNull()
		.default(sql`(unixepoch())`),
	updatedAt: integer("updated_at", { mode: "timestamp" })
		.notNull()
		.default(sql`(unixepoch())`),
});

export type X509Certificate = typeof x509Certificates.$inferSelect;
export type NewX509Certificate = typeof x509Certificates.$inferInsert;
