import db, { schema } from "@trust-service/db";
import { eq, and } from "drizzle-orm";
import type { AuthUser } from "../../auth/types";

export async function addDidHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");

	const [entity] = await db
		.select()
		.from(schema.trustedEntities)
		.where(
			and(
				eq(schema.trustedEntities.id, body.entityId),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!entity) {
		return c.json({ error: "Entity not found in this ecosystem" }, 404);
	}

	const user = (c as any).get("user") as AuthUser;
	const [newDid] = await db
		.insert(schema.dids)
		.values({ ...body, createdBy: user.id, updatedBy: user.id })
		.returning();
	return c.json(newDid, 201);
}

export async function getAllHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");

	const dids = await db
		.select({
			id: schema.dids.id,
			did: schema.dids.did,
			status: schema.dids.status,
			entityId: schema.dids.entityId,
			createdAt: schema.dids.createdAt,
			updatedAt: schema.dids.updatedAt,
			createdBy: schema.dids.createdBy,
			updatedBy: schema.dids.updatedBy,
		})
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(eq(schema.trustedEntities.ecosystemId, ecosystemId));

	return c.json(dids);
}

export async function getByIdHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const [did] = await db
		.select({
			id: schema.dids.id,
			did: schema.dids.did,
			status: schema.dids.status,
			entityId: schema.dids.entityId,
			createdAt: schema.dids.createdAt,
			updatedAt: schema.dids.updatedAt,
			createdBy: schema.dids.createdBy,
			updatedBy: schema.dids.updatedBy,
		})
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.dids.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)));

	if (!did) {
		return c.json({ error: "DID not found" }, 404);
	}
	return c.json(did);
}

export async function getByEntityIdHandler(c: any) {
	const { entityId } = c.req.valid("param");
	const { ecosystemId, id, did, status } = c.req.valid("query");

	const [entity] = await db
		.select()
		.from(schema.trustedEntities)
		.where(
			and(
				eq(schema.trustedEntities.id, entityId),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!entity) {
		return c.json({ error: "Entity not found in this ecosystem" }, 404);
	}

	const conditions = [eq(schema.dids.entityId, entityId)];

	if (id) conditions.push(eq(schema.dids.id, id));
	if (did) conditions.push(eq(schema.dids.did, did));
	if (status) conditions.push(eq(schema.dids.status, status));

	const dids = await db
		.select()
		.from(schema.dids)
		.where(and(...conditions));

	return c.json(dids);
}

export async function updateHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");

	const [existingDid] = await db
		.select({ id: schema.dids.id, entityId: schema.dids.entityId })
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.dids.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)));

	if (!existingDid) {
		return c.json({ error: "DID not found" }, 404);
	}

	const user = (c as any).get("user") as AuthUser;
	const [updatedDid] = await db
		.update(schema.dids)
		.set({ ...body, updatedAt: new Date(), updatedBy: user.id })
		.where(eq(schema.dids.id, id))
		.returning();

	return c.json(updatedDid);
}

export async function deleteHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const [existingDid] = await db
		.select({ id: schema.dids.id })
		.from(schema.dids)
		.innerJoin(schema.trustedEntities, eq(schema.dids.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.dids.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)));

	if (!existingDid) {
		return c.json({ error: "DID not found" }, 404);
	}

	await db.delete(schema.dids).where(eq(schema.dids.id, id));
	return c.body(null, 204);
}
