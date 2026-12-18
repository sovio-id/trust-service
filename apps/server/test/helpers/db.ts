// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

// MUST be imported before any module that imports @trust-service/db: that package opens its
// connection from DATABASE_URL at import time. We point it at TEST_DATABASE_URL (never at a
// developer's real DATABASE_URL, which bun may load from .env) or at a dead address.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const url = process.env.TEST_DATABASE_URL;
export const dbEnabled = Boolean(url);

if (url) {
	const host = new URL(url).hostname;
	if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
		throw new Error(`Refusing to run DB tests against non-local host '${host}'`);
	}
	process.env.DATABASE_URL = url;
} else {
	process.env.DATABASE_URL = "postgres://nobody@127.0.0.1:1/none";
}
process.env.TRUST_SERVICE_CLIENT_ID = "trust-service";

const { default: db, schema, sqlClient, runMigrations } = await import("@trust-service/db");
export { db, schema, sqlClient };

const STUB_SQL = resolve(import.meta.dir, "../../../../.github/ci/platform-stub.sql");

/** Create the stand-in CREDEBL tables, then run the real migrations. Idempotent. */
export async function setupDatabase() {
	await sqlClient.unsafe(readFileSync(STUB_SQL, "utf8"));
	await runMigrations();
}

export async function resetData() {
	await sqlClient.unsafe(`
		TRUNCATE trust_service.trusted_entities, trust_service.dids, trust_service.x509_certificates,
		  public."user", public.organisation, public.org_roles, public.user_org_roles,
		  public.ecosystem, public.ecosystem_roles, public.ecosystem_orgs, public.org_agents
		RESTART IDENTITY CASCADE
	`);
}

export async function seedEntity(ecosystemId: string, over: Partial<typeof schema.trustedEntities.$inferInsert> = {}) {
	const [row] = await db
		.insert(schema.trustedEntities)
		.values({
			name: "Entity",
			code: `code-${crypto.randomUUID()}`,
			roles: ["issuer"],
			ecosystemId,
			createdBy: "seed",
			updatedBy: "seed",
			...over,
		})
		.returning();
	return row!;
}

export async function seedDid(entityId: string, did: string, over: Partial<typeof schema.dids.$inferInsert> = {}) {
	const [row] = await db
		.insert(schema.dids)
		.values({ did, entityId, createdBy: "seed", updatedBy: "seed", ...over })
		.returning();
	return row!;
}

export async function seedCert(
	entityId: string,
	certificateData: string,
	over: Partial<typeof schema.x509Certificates.$inferInsert> = {},
) {
	const [row] = await db
		.insert(schema.x509Certificates)
		.values({
			certificateData,
			entityId,
			expiresAt: new Date("2126-01-01T00:00:00Z"),
			createdBy: "seed",
			updatedBy: "seed",
			...over,
		})
		.returning();
	return row!;
}

/** Make `orgId` a member of `ecosystemId` as seen by trust_service.user_org_ecosystem_details. */
export async function linkOrgToEcosystem(orgId: string, ecosystemId: string) {
	const userId = crypto.randomUUID();
	await sqlClient`INSERT INTO public."user" (id, "keycloakUserId", email) VALUES (${userId}, ${`kc-${userId}`}, 'u@example.com')`;
	await sqlClient`INSERT INTO public.organisation (id, name) VALUES (${orgId}, 'Org') ON CONFLICT DO NOTHING`;
	await sqlClient`INSERT INTO public.user_org_roles (id, "userId", "orgId") VALUES (${crypto.randomUUID()}, ${userId}, ${orgId})`;
	await sqlClient`INSERT INTO public.ecosystem (id, name) VALUES (${ecosystemId}, 'Eco') ON CONFLICT DO NOTHING`;
	await sqlClient`INSERT INTO public.ecosystem_orgs (id, "orgId", "ecosystemId") VALUES (${crypto.randomUUID()}, ${orgId}, ${ecosystemId})`;
}

export async function linkTenantToOrg(tenantId: string, orgId: string) {
	await sqlClient`INSERT INTO public.org_agents ("orgId", "tenantId") VALUES (${orgId}, ${tenantId})`;
}
