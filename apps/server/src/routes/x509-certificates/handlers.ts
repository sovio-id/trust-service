// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import db, { schema, sqlClient } from "@trust-service/db";
import { eq, and, asc, count, gt, inArray, ne, sql } from "drizzle-orm";
import type { AuthUser } from "../../auth/types";
import { isEcosystemMember } from "../../auth/roles";
import { TOKEN_TYPE, detectTokenType } from "../../auth/org-access";
import { normaliseCertificate, parseCertificate } from "./certificate";

/** SQL for the stored certificate with all whitespace removed (older rows may be line-wrapped). */
const storedCertificate = sql`regexp_replace(${schema.x509Certificates.certificateData}, '\\s', '', 'g')`;

/** A certificate is trusted only while it and its entity are active and it has not expired. */
const trustedNow = () =>
	and(
		eq(schema.x509Certificates.status, "active"),
		eq(schema.trustedEntities.status, "active"),
		gt(schema.x509Certificates.expiresAt, new Date()),
	);

export async function addCertHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");

	const parsed = parseCertificate(body.certificateData);
	if (!parsed) {
		return c.json({ error: "Invalid X.509 certificate. Unable to decode the provided certificate data." }, 400);
	}
	const { certificateData, expiresAt } = parsed;

	if (expiresAt <= new Date()) {
		return c.json({ error: "Certificate has expired" }, 400);
	}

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

	const [existing] = await db
		.select({ id: schema.x509Certificates.id })
		.from(schema.x509Certificates)
		.where(sql`${storedCertificate} = ${certificateData}`)
		.limit(1);
	if (existing) {
		return c.json({ error: "This certificate is already registered" }, 409);
	}

	const user = (c as any).get("user") as AuthUser;
	const [newCert] = await db
		.insert(schema.x509Certificates)
		.values({ ...body, certificateData, expiresAt, createdBy: user.id, updatedBy: user.id })
		.returning();
	return c.json(newCert, 201);
}

export async function getAllHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");

	const certificates = await db
		.select({
			id: schema.x509Certificates.id,
			certificateData: schema.x509Certificates.certificateData,
			status: schema.x509Certificates.status,
			entityId: schema.x509Certificates.entityId,
			createdAt: schema.x509Certificates.createdAt,
			updatedAt: schema.x509Certificates.updatedAt,
			createdBy: schema.x509Certificates.createdBy,
			updatedBy: schema.x509Certificates.updatedBy,
		})
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(eq(schema.trustedEntities.ecosystemId, ecosystemId))
		.orderBy(asc(schema.x509Certificates.expiresAt));

	return c.json(certificates);
}

export async function getByIdHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const [certificate] = await db
		.select({
			id: schema.x509Certificates.id,
			certificateData: schema.x509Certificates.certificateData,
			status: schema.x509Certificates.status,
			entityId: schema.x509Certificates.entityId,
			createdAt: schema.x509Certificates.createdAt,
			updatedAt: schema.x509Certificates.updatedAt,
			createdBy: schema.x509Certificates.createdBy,
			updatedBy: schema.x509Certificates.updatedBy,
		})
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.x509Certificates.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)));

	if (!certificate) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}
	return c.json(certificate);
}

export async function getByEntityIdHandler(c: any) {
	const { entityId } = c.req.valid("param");
	const { ecosystemId, page, limit } = c.req.valid("query");

	const [entity] = await db
		.select()
		.from(schema.trustedEntities)
		.where(and(eq(schema.trustedEntities.id, entityId), eq(schema.trustedEntities.ecosystemId, ecosystemId)));

	if (!entity) {
		return c.json({ error: "Entity not found in this ecosystem" }, 404);
	}

	const offset = (page - 1) * limit;

	const [totalResult] = await db
		.select({ count: count() })
		.from(schema.x509Certificates)
		.where(eq(schema.x509Certificates.entityId, entityId));

	const total = totalResult?.count || 0;

	const certificates = await db
		.select()
		.from(schema.x509Certificates)
		.where(eq(schema.x509Certificates.entityId, entityId))
		.orderBy(asc(schema.x509Certificates.expiresAt))
		.limit(limit)
		.offset(offset);

	return c.json({ data: certificates, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}

export async function updateHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");

	const [existingCert] = await db
		.select({ id: schema.x509Certificates.id, entityId: schema.x509Certificates.entityId })
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.x509Certificates.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)));

	if (!existingCert) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}

	let expiresAt: Date | undefined;
	let certificateData: string | undefined;
	if (body.certificateData) {
		const parsed = parseCertificate(body.certificateData);
		if (!parsed) {
			return c.json({ error: "Invalid X.509 certificate. Unable to decode the provided certificate data." }, 400);
		}
		({ certificateData, expiresAt } = parsed);

		if (expiresAt <= new Date()) {
			return c.json({ error: "Certificate has expired" }, 400);
		}

		const [duplicate] = await db
			.select({ id: schema.x509Certificates.id })
			.from(schema.x509Certificates)
			.where(and(sql`${storedCertificate} = ${certificateData}`, ne(schema.x509Certificates.id, id)))
			.limit(1);
		if (duplicate) {
			return c.json({ error: "This certificate is already registered" }, 409);
		}
	}

	const user = (c as any).get("user") as AuthUser;
	const [updatedCert] = await db
		.update(schema.x509Certificates)
		.set({ ...body, ...(certificateData && { certificateData }), ...(expiresAt && { expiresAt }), updatedAt: new Date(), updatedBy: user.id })
		.where(eq(schema.x509Certificates.id, id))
		.returning();

	return c.json(updatedCert);
}

export async function deleteHandler(c: any) {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const [existingCert] = await db
		.select({ id: schema.x509Certificates.id })
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(and(eq(schema.x509Certificates.id, id), eq(schema.trustedEntities.ecosystemId, ecosystemId)));

	if (!existingCert) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}

	await db.delete(schema.x509Certificates).where(eq(schema.x509Certificates.id, id));
	return c.body(null, 204);
}

export async function getByEcosystemIdsHandler(c: any) {
	const { ecosystemIds } = c.req.valid("query");
	const user = (c as any).get("user") as AuthUser;

	let ids: string[];

	if (ecosystemIds) {
		ids = ecosystemIds.split(",").map((id: string) => id.trim()).filter(Boolean);
		const notAllowed = ids.filter((id) => !isEcosystemMember(user, id));
		if (notAllowed.length > 0) {
			return c.json(
				{ error: "Access denied", message: `You must be a member of ecosystem '${notAllowed[0]}' to read its certificates` },
				403
			);
		}
	} else {
		ids = Object.values(user.ecosystemAccess).flatMap((orgAccess) => [
			...orgAccess.ecosystem_role.lead,
			...orgAccess.ecosystem_role.member,
		]);
	}

	if (ids.length === 0) {
		return c.json(
			{ error: "No ecosystem IDs provided and none found in token. Pass ecosystemIds as a query parameter." },
			400
		);
	}

	const certificates = await db
		.select({
			id: schema.x509Certificates.id,
			certificateData: schema.x509Certificates.certificateData,
			status: schema.x509Certificates.status,
			entityId: schema.x509Certificates.entityId,
			createdAt: schema.x509Certificates.createdAt,
			updatedAt: schema.x509Certificates.updatedAt,
			createdBy: schema.x509Certificates.createdBy,
			updatedBy: schema.x509Certificates.updatedBy,
		})
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(inArray(schema.trustedEntities.ecosystemId, ids))
		.orderBy(asc(schema.x509Certificates.expiresAt));

	return c.json(certificates);
}

export async function getByOrgIdHandler(c: any) {
	const { orgId } = c.req.valid("param");

	// Fetch all ecosystem IDs associated with this org
	const ecosystemRows = await sqlClient<{ ecosystem_id: string }[]>`
		SELECT DISTINCT ecosystem_id
		FROM trust_service.user_org_ecosystem_details
		WHERE org_id = ${orgId}
		  AND ecosystem_id IS NOT NULL
	`;

	if (ecosystemRows.length === 0) {
		return c.json({ error: `No ecosystems found for organization '${orgId}'` }, 404);
	}

	const ecosystemIds = ecosystemRows.map((r) => r.ecosystem_id);

	const certificates = await db
		.select({
			id: schema.x509Certificates.id,
			certificateData: schema.x509Certificates.certificateData,
			status: schema.x509Certificates.status,
			entityId: schema.x509Certificates.entityId,
			createdAt: schema.x509Certificates.createdAt,
			updatedAt: schema.x509Certificates.updatedAt,
			createdBy: schema.x509Certificates.createdBy,
			updatedBy: schema.x509Certificates.updatedBy,
		})
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(inArray(schema.trustedEntities.ecosystemId, ecosystemIds))
		.orderBy(asc(schema.x509Certificates.expiresAt));

	return c.json(certificates);
}

async function getEcosystemIdsByOrgId(orgId: string): Promise<string[]> {
	const rows = await sqlClient<{ ecosystem_id: string }[]>`
		SELECT DISTINCT ecosystem_id
		FROM trust_service.user_org_ecosystem_details
		WHERE org_id = ${orgId}
		  AND ecosystem_id IS NOT NULL
	`;
	return rows.map((r) => r.ecosystem_id);
}

async function matchLeafCertInEcosystems(leafCert: string, ecosystemIds: string[]): Promise<boolean> {
	const results = await db
		.select({ id: schema.x509Certificates.id })
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(
			and(
				sql`${storedCertificate} = ${normaliseCertificate(leafCert)}`,
				inArray(schema.trustedEntities.ecosystemId, ecosystemIds),
				trustedNow()
			)
		)
		.limit(1);
	return results.length > 0;
}

export async function matchCertsHandler(c: any) {
	const user = (c as any).get("user") as AuthUser;
	const { x509, tenantId } = c.req.valid("json");
	const leafCert = x509[0];

	const tokenType = detectTokenType(user);

	if (tokenType === TOKEN_TYPE.USER) {
		return c.json({ error: "User tokens are not permitted for this endpoint" }, 401);
	}

	let ecosystemIds: string[];

	if (tokenType === TOKEN_TYPE.TRUST_SERVICE) {
		// SHARED flow — tenantId is required
		if (!tenantId) {
			return c.json({ error: "tenantId is required for trust-service tokens" }, 400);
		}

		const agentRows = await sqlClient<{ orgId: string }[]>`
			SELECT "orgId" FROM public.org_agents
			WHERE "tenantId" = ${tenantId}
			LIMIT 1
		`;

		if (agentRows.length === 0) {
			return c.json({ error: `No organization found for tenantId '${tenantId}'` }, 404);
		}

		const orgId = agentRows[0]!.orgId;
		ecosystemIds = await getEcosystemIdsByOrgId(orgId);
	} else {
		// Client-credentials flow — orgId = client_id from token
		const orgId = user.rawPayload.client_id;
		if (!orgId) {
			return c.json({ error: "Invalid token: missing client_id claim" }, 401);
		}
		ecosystemIds = await getEcosystemIdsByOrgId(orgId);
	}

	if (ecosystemIds.length === 0) {
		return c.json({ matched: false });
	}

	const matched = await matchLeafCertInEcosystems(leafCert, ecosystemIds);
	return c.json({ matched });
}

export async function verifyCertHandler(c: any) {
	const { certificateData, ecosystemIds } = c.req.valid("json");

	const wanted = normaliseCertificate(certificateData);
	const scope = ecosystemIds && ecosystemIds.length > 0 ? inArray(schema.trustedEntities.ecosystemId, ecosystemIds) : undefined;

	const certificates = await db
		.select({ id: schema.x509Certificates.id })
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(and(sql`${storedCertificate} = ${wanted}`, scope, trustedNow()))
		.limit(1);

	return c.json({ verified: certificates.length > 0 });
}

export async function trustListHandler(c: any) {
	const { ecosystemId } = c.req.valid("query");

	const rows = await db
		.select({ certificateData: schema.x509Certificates.certificateData })
		.from(schema.x509Certificates)
		.innerJoin(schema.trustedEntities, eq(schema.x509Certificates.entityId, schema.trustedEntities.id))
		.where(
			and(
				eq(schema.x509Certificates.status, "active"),
				eq(schema.trustedEntities.status, "active"),
				gt(schema.x509Certificates.expiresAt, new Date()),
				ecosystemId ? eq(schema.trustedEntities.ecosystemId, ecosystemId) : undefined,
			),
		)
		.orderBy(asc(schema.x509Certificates.createdAt));

	return c.json([...new Set(rows.map((row) => row.certificateData.replace(/\s+/g, "")))]);
}
