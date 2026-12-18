// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { eq } from "drizzle-orm";
import { schema } from "@trust-service/db";
import type { AuthUser } from "../../auth/types";
import { TOKEN_TYPE, detectTokenType } from "../../auth/org-access";
import {
	checkDidExists,
	deleteDid,
	findDidById,
	findDidInEcosystem,
	findDidInEcosystems,
	findDidsByEcosystem,
	findDidsByEntityId,
	findEcosystemIdsByOrgId,
	findEntityInEcosystem,
	findOrgIdByTenantId,
	findTrustedDids,
	insertDid,
	updateDid,
} from "./repository";
import { normalizeDid } from "./schemas";

export async function addDidHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");
	const input = c.req.valid("json");
	const body = { ...input, did: normalizeDid(input.did) };

	const entity = await findEntityInEcosystem(body.entityId, ecosystemId);
	if (!entity) {
		return c.json({ error: "Entity not found in this ecosystem" }, 404);
	}

	const user = (c as any).get("user") as AuthUser;
	try {
		const newDid = await insertDid({ ...body, createdBy: user.id, updatedBy: user.id });
		return c.json(newDid, 201);
	} catch (err: any) {
		if (err?.code === "23505" || err?.cause?.code === "23505") {
			return c.json({ error: `DID '${body.did}' is already registered` }, 409);
		}
		throw err;
	}
}

export async function getAllHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");
	const dids = await findDidsByEcosystem(ecosystemId);
	return c.json(dids);
}

export async function getByIdHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const did = await findDidById(id, ecosystemId);
	if (!did) {
		return c.json({ error: "DID not found" }, 404);
	}
	return c.json(did);
}

export async function getByEntityIdHandler(c: any) {
	const { entityId } = c.req.valid("param");
	const { ecosystemId, id, did, status } = c.req.valid("query");

	const entity = await findEntityInEcosystem(entityId, ecosystemId);
	if (!entity) {
		return c.json({ error: "Entity not found in this ecosystem" }, 404);
	}

	const conditions = [eq(schema.dids.entityId, entityId)];
	if (id) conditions.push(eq(schema.dids.id, id));
	if (did) conditions.push(eq(schema.dids.did, normalizeDid(did)));
	if (status) conditions.push(eq(schema.dids.status, status));

	const dids = await findDidsByEntityId(conditions);
	return c.json(dids);
}

export async function updateHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const input = c.req.valid("json");
	const body = input.did === undefined ? input : { ...input, did: normalizeDid(input.did) };

	const existing = await findDidInEcosystem(id, ecosystemId);
	if (!existing) {
		return c.json({ error: "DID not found" }, 404);
	}

	const user = (c as any).get("user") as AuthUser;
	try {
		const updated = await updateDid(id, { ...body, updatedBy: user.id });
		return c.json(updated);
	} catch (err: any) {
		if (err?.code === "23505" || err?.cause?.code === "23505") {
			return c.json({ error: `DID '${body.did}' is already registered` }, 409);
		}
		throw err;
	}
}

export async function deleteHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const existing = await findDidInEcosystem(id, ecosystemId);
	if (!existing) {
		return c.json({ error: "DID not found" }, 404);
	}

	await deleteDid(id);
	return c.body(null, 204);
}

export async function checkDidHandler(c: any) {
	const { did, ecosystemId } = c.req.valid("query");
	const result = await checkDidExists(normalizeDid(did), ecosystemId);
	return c.json({ exists: result !== null });
}

export async function verifyDidHandler(c: any) {
	const user = (c as any).get("user") as AuthUser;
	const { did, tenantId } = c.req.valid("json");

	const tokenType = detectTokenType(user);

	if (tokenType === TOKEN_TYPE.USER) {
		return c.json({ error: "User tokens are not permitted for this endpoint" }, 401);
	}

	let orgId: string;

	if (tokenType === TOKEN_TYPE.TRUST_SERVICE) {
		if (!tenantId) {
			return c.json({ error: "tenantId is required for trust-service tokens" }, 400);
		}
		const resolvedOrgId = await findOrgIdByTenantId(tenantId);
		if (!resolvedOrgId) {
			return c.json({ error: `No organization found for tenantId '${tenantId}'` }, 404);
		}
		orgId = resolvedOrgId;
	} else {
		const clientId = user.rawPayload.client_id;
		if (!clientId) {
			return c.json({ error: "Invalid token: missing client_id claim" }, 401);
		}
		orgId = clientId;
	}

	const ecosystemIds = await findEcosystemIdsByOrgId(orgId);
	if (ecosystemIds.length === 0) {
		return c.json({ verified: false });
	}

	const match = await findDidInEcosystems(normalizeDid(did), ecosystemIds);
	return c.json({ verified: match !== null });
}

export async function trustListHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");
	const dids = await findTrustedDids(ecosystemId);
	return c.json([...new Set(dids)]);
}
