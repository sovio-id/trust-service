// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { trustedEntities, trustServiceSchema } from "./trusted-entities";

export const didStatusEnum = ["active", "inactive"] as const;

export const dids = trustServiceSchema.table("dids", {
	id: uuid("id").primaryKey().defaultRandom(),
	did: text("did").notNull().unique(),
	status: text("status", { enum: didStatusEnum }).notNull().default("active"),
	entityId: uuid("entity_id")
		.notNull()
		.references(() => trustedEntities.id, { onDelete: "cascade" }),
	createdAt: timestamp("created_at").notNull().defaultNow(),
	updatedAt: timestamp("updated_at").notNull().defaultNow(),
	createdBy: text("created_by").notNull(),
	updatedBy: text("updated_by").notNull(),
});

export type Did = typeof dids.$inferSelect;
export type NewDid = typeof dids.$inferInsert;
