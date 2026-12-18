// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { trustedEntities, trustServiceSchema } from "./trusted-entities";

export const certificateStatusEnum = ["active", "inactive"] as const;

export const x509Certificates = trustServiceSchema.table("x509_certificates", {
	id: uuid("id").primaryKey().defaultRandom(),
	certificateData: text("certificate_data").notNull(),
	expiresAt: timestamp("expires_at").notNull(),
	status: text("status", { enum: certificateStatusEnum })
		.notNull()
		.default("active"),
	entityId: uuid("entity_id")
		.notNull()
		.references(() => trustedEntities.id, { onDelete: "cascade" }),
	createdAt: timestamp("created_at").notNull().defaultNow(),
	updatedAt: timestamp("updated_at").notNull().defaultNow(),
	createdBy: text("created_by").notNull(),
	updatedBy: text("updated_by").notNull(),
});

export type X509Certificate = typeof x509Certificates.$inferSelect;
export type NewX509Certificate = typeof x509Certificates.$inferInsert;
