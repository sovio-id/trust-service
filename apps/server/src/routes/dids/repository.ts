// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import db, { schema, sqlClient } from "@trust-service/db";
import { eq, and, asc, inArray, type SQL } from "drizzle-orm";

type NewDid = typeof schema.dids.$inferInsert;

const didColumns = {
	id: schema.dids.id,
	did: schema.dids.did,
	status: schema.dids.status,
	entityId: schema.dids.entityId,
	createdAt: schema.dids.createdAt,
	updatedAt: schema.dids.updatedAt,
	createdBy: schema.dids.createdBy,
	updatedBy: schema.dids.updatedBy,
};

export async function findEntityInEcosystem(entityId: string, ecosystemId: string) {
	const [entity] = await db
		.select()
		.from(schema.trustedEntities)
		.where(and(eq(schema.trustedEntities.id, entityId), eq(schema.trustedEntities.ecosystemId, ecosystemId)));
	return entity ?? null;
}

export async function insertDid(values: NewDid) {
	const [newDid] = await db.insert(schema.dids).values(values).returning();
	return newDid!;
}

export async function findDidsByEcosystem(ecosystemId: string) {
	return db
		.select(didColumns)
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(eq(schema.trustedEntities.ecosystemId, ecosystemId));
}

export async function findDidById(id: string, ecosystemId: string) {
	const [did] = await db
		.select(didColumns)
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.dids.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)));
	return did ?? null;
}

export async function findDidsByEntityId(conditions: SQL[]) {
	return db
		.select()
		.from(schema.dids)
		.where(and(...conditions));
}

export async function findDidInEcosystem(id: string, ecosystemId: string) {
	const [did] = await db
		.select({ id: schema.dids.id, entityId: schema.dids.entityId })
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.dids.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)));
	return did ?? null;
}

export async function updateDid(id: string, values: Partial<NewDid>) {
	const [updated] = await db
		.update(schema.dids)
		.set({ ...values, updatedAt: new Date() })
		.where(eq(schema.dids.id, id))
		.returning();
	return updated!;
}

export async function deleteDid(id: string) {
	await db.delete(schema.dids).where(eq(schema.dids.id, id));
}

/** A DID is trusted only while both the DID and its entity are active. */
const trustedDid = and(eq(schema.dids.status, "active"), eq(schema.trustedEntities.status, "active"));

export async function checkDidExists(did: string, ecosystemId?: string) {
	const [result] = await db
		.select({ id: schema.dids.id })
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(
			and(
				eq(schema.dids.did, did),
				trustedDid,
				ecosystemId ? eq(schema.trustedEntities.ecosystemId, ecosystemId) : undefined
			)
		)
		.limit(1);
	return result ?? null;
}

/** DIDs for the public trust list: trusted (active DID, active entity), oldest first. */
export async function findTrustedDids(ecosystemId?: string) {
	const rows = await db
		.select({ did: schema.dids.did })
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(and(trustedDid, ecosystemId ? eq(schema.trustedEntities.ecosystemId, ecosystemId) : undefined))
		.orderBy(asc(schema.dids.createdAt));
	return rows.map((row) => row.did);
}

export async function findOrgIdByTenantId(tenantId: string) {
	const [row] = await sqlClient<{ orgId: string }[]>`
		SELECT "orgId" FROM public.org_agents
		WHERE "tenantId" = ${tenantId}
		LIMIT 1
	`;
	return row?.orgId ?? null;
}

export async function findEcosystemIdsByOrgId(orgId: string) {
	const rows = await sqlClient<{ ecosystem_id: string }[]>`
		SELECT DISTINCT ecosystem_id
		FROM trust_service.user_org_ecosystem_details
		WHERE org_id = ${orgId}
		  AND ecosystem_id IS NOT NULL
	`;
	return rows.map((r) => r.ecosystem_id);
}

export async function findDidInEcosystems(did: string, ecosystemIds: string[]) {
	const [result] = await db
		.select({ id: schema.dids.id })
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.dids.did, did), trustedDid, inArray(schema.trustedEntities.ecosystemId, ecosystemIds)))
		.limit(1);
	return result ?? null;
}
