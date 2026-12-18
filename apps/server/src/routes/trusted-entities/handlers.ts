// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import db, { schema, sqlClient } from "@trust-service/db";
import { eq, and, like } from "drizzle-orm";
import type { AuthUser } from "../../auth/types";

export async function addEntityHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");
	const user = (c as any).get("user") as AuthUser;

	if (body.orgId) {
		const rows = await sqlClient<{ org_id: string }[]>`
			SELECT org_id FROM trust_service.user_org_ecosystem_details
			WHERE org_id = ${body.orgId}
			  AND ecosystem_id = ${ecosystemId}
			LIMIT 1
		`;

		if (rows.length === 0) {
			return c.json(
				{ error: `Organization '${body.orgId}' not found in ecosystem '${ecosystemId}'` },
				404
			);
		}
	}

	try {
		const [newEntity] = await db
			.insert(schema.trustedEntities)
			.values({ ...body, ecosystemId, createdBy: user.id, updatedBy: user.id })
			.returning();
		return c.json(newEntity, 201);
	} catch (err: any) {
		if (err?.code === "23505" || err?.cause?.code === "23505" || err?.routine === "_bt_check_unique") {
			return c.json({ error: `A trusted entity with code '${body.code}' already exists` }, 409);
		}
		throw err;
	}
}

export async function getAllHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");

	const entities = await db
		.select()
		.from(schema.trustedEntities)
		.where(eq(schema.trustedEntities.ecosystemId, ecosystemId));
	return c.json(entities);
}

export async function getByCodeHandler(c: any) {
	const { code } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const [entity] = await db
		.select({
			name: schema.trustedEntities.name,
			serviceEndpoint: schema.trustedEntities.serviceEndpoint,
		})
		.from(schema.trustedEntities)
		.where(and(eq(schema.trustedEntities.code, code), eq(schema.trustedEntities.ecosystemId, ecosystemId)));

	if (!entity) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.json(entity);
}

export async function getByIdHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId, name, roles, code, status } = c.req.valid("query");

	const conditions = [
		eq(schema.trustedEntities.id, id),
		eq(schema.trustedEntities.ecosystemId, ecosystemId),
	];

	if (name) conditions.push(like(schema.trustedEntities.name, `%${name}%`));
	if (code) conditions.push(eq(schema.trustedEntities.code, code));
	if (status) conditions.push(eq(schema.trustedEntities.status, status));

	let results = await db
		.select()
		.from(schema.trustedEntities)
		.where(and(...conditions));

	if (roles) {
		const requestedRoles = roles.split(",").map((r: string) => r.trim());
		results = results.filter((entity) =>
			requestedRoles.some((role: string) => (entity.roles as string[]).includes(role))
		);
	}

	if (results.length === 0) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}

	return c.json(results.length === 1 ? results[0] : results);
}

export async function updateHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");
	const user = (c as any).get("user") as AuthUser;

	const [updatedEntity] = await db
		.update(schema.trustedEntities)
		.set({ ...body, updatedAt: new Date(), updatedBy: user.id })
		.where(and(eq(schema.trustedEntities.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)))
		.returning();

	if (!updatedEntity) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.json(updatedEntity);
}

export async function deleteHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const [deleted] = await db
		.delete(schema.trustedEntities)
		.where(and(eq(schema.trustedEntities.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)))
		.returning();

	if (!deleted) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.body(null, 204);
}
