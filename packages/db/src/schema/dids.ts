import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { trustedEntities } from "./trusted-entities";

export const didStatusEnum = ["active", "inactive"] as const;

export const dids = sqliteTable("dids", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	did: text("did").notNull().unique(),
	status: text("status", { enum: didStatusEnum }).notNull().default("active"),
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

export type Did = typeof dids.$inferSelect;
export type NewDid = typeof dids.$inferInsert;
