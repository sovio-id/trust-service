import { OpenAPIHono } from "@hono/zod-openapi";
import db, { schema, sqlClient } from "@trust-service/db";
import { jwtAuth, type AuthUser, type CredeblRole } from "../auth";
import { appendAudit } from "./audit";
import {
	assertEcosystemReadAllowed,
	assertEcosystemWriteAllowed,
	requireAuditor,
	requireOperator,
	requireRegistryAuth,
	requireWriter,
} from "./rbac";
import {
	adminAuditRoute,
	adminAuditVerifyRoute,
	adminCreateEcosystemRoute,
	adminCreateEntryRoute,
	adminCreateEntityRoute,
	adminCreateIdentifierRoute,
	adminUpdateEntryStatusRoute,
} from "./routes";
import { verifyAuditChain } from "./audit";

const app = new OpenAPIHono();

app.use("*", jwtAuth, requireRegistryAuth);

function actor(c: { get(key: "user"): AuthUser | undefined }) {
	const user = c.get("user")!;
	const role: CredeblRole =
		(user.roles.find((r) => r === "operator") ??
			user.roles.find((r) => r === "ecosystem_authority") ??
			user.roles.find((r) => r === "auditor") ??
			user.roles[0]) as CredeblRole;
	return { subject: user.id, role, user };
}

async function entityEcosystem(entityId: string): Promise<string | null> {
	const rows = await sqlClient<{ ecosystem_slug: string }[]>`
		SELECT ecosystem_slug FROM trust_service.registry_entities WHERE id = ${entityId}::uuid
	`;
	return rows[0]?.ecosystem_slug ?? null;
}

function deny(c: any, message: string) {
	return c.json({ error: "Access denied", message }, 403);
}

// --- Ecosystems (operator only) ---
app.use(adminCreateEcosystemRoute.getRoutingPath(), requireOperator);
app.openapi(adminCreateEcosystemRoute, async (c) => {
	const body = c.req.valid("json");
	const a = actor(c);
	try {
		const [row] = await db
			.insert(schema.registryEcosystems)
			.values({ slug: body.slug, name: body.name, description: body.description })
			.returning();
		await appendAudit({
			actorSubject: a.subject,
			actorRole: a.role,
			ecosystemSlug: body.slug,
			action: "ecosystem.create",
			targetId: body.slug,
			after: row,
		});
		return c.json(row!, 201);
	} catch {
		return c.json({ error: "Ecosystem already exists" }, 409);
	}
});

// --- Entities ---
app.use(adminCreateEntityRoute.getRoutingPath(), requireWriter);
app.openapi(adminCreateEntityRoute, async (c) => {
	const body = c.req.valid("json");
	const a = actor(c);
	if (!assertEcosystemWriteAllowed(a.user, body.ecosystemSlug)) {
		return deny(c, `You may not write to ecosystem '${body.ecosystemSlug}'`);
	}
	const [row] = await db
		.insert(schema.registryEntities)
		.values({
			ecosystemSlug: body.ecosystemSlug,
			kind: body.kind,
			name: body.name,
			contact: body.contact,
		})
		.returning();
	await appendAudit({
		actorSubject: a.subject,
		actorRole: a.role,
		ecosystemSlug: body.ecosystemSlug,
		action: "entity.create",
		targetId: row!.id,
		after: row,
	});
	return c.json(row!, 201);
});

// --- Identifiers ---
app.use(adminCreateIdentifierRoute.getRoutingPath(), requireWriter);
app.openapi(adminCreateIdentifierRoute, async (c) => {
	const body = c.req.valid("json");
	const a = actor(c);
	const eco = await entityEcosystem(body.entityId);
	if (!eco) return c.json({ error: "Entity not found" }, 404);
	if (!assertEcosystemWriteAllowed(a.user, eco)) {
		return deny(c, `You may not write to ecosystem '${eco}'`);
	}
	const [row] = await db
		.insert(schema.registryIdentifiers)
		.values({
			entityId: body.entityId,
			type: body.type,
			value: body.value,
			subjectConstraints: body.subjectConstraints ?? null,
		})
		.returning();
	await appendAudit({
		actorSubject: a.subject,
		actorRole: a.role,
		ecosystemSlug: eco,
		action: "identifier.create",
		targetId: row!.id,
		after: row,
	});
	return c.json(row!, 201);
});

// --- Entries ---
app.use(adminCreateEntryRoute.getRoutingPath(), requireWriter);
app.openapi(adminCreateEntryRoute, async (c) => {
	const body = c.req.valid("json");
	const a = actor(c);
	const eco = await entityEcosystem(body.entityId);
	if (!eco) return c.json({ error: "Entity not found" }, 404);
	if (eco !== body.ecosystemSlug) {
		return c.json({ error: "entityId does not belong to ecosystemSlug" }, 400);
	}
	if (!assertEcosystemWriteAllowed(a.user, eco)) {
		return deny(c, `You may not write to ecosystem '${eco}'`);
	}
	try {
		const [row] = await db
			.insert(schema.registryEntries)
			.values({
				ecosystemSlug: body.ecosystemSlug,
				entityId: body.entityId,
				action: body.action,
				format: body.format,
				credentialType: body.credentialType,
				validFrom: body.validFrom ? new Date(body.validFrom) : new Date(),
				validTo: body.validTo ? new Date(body.validTo) : null,
				status: body.status ?? "active",
			})
			.returning();
		await appendAudit({
			actorSubject: a.subject,
			actorRole: a.role,
			ecosystemSlug: eco,
			action: "entry.create",
			targetId: row!.id,
			after: row,
		});
		return c.json(row!, 201);
	} catch {
		return c.json({ error: "An entry with this tuple already exists" }, 409);
	}
});

app.use(adminUpdateEntryStatusRoute.getRoutingPath(), requireWriter);
app.openapi(adminUpdateEntryStatusRoute, async (c) => {
	const { id } = c.req.valid("param");
	const body = c.req.valid("json");
	const a = actor(c);
	const before = (await sqlClient`SELECT * FROM trust_service.registry_entries WHERE id = ${id}::uuid`)[0];
	if (!before) return c.json({ error: "Entry not found" }, 404);
	const eco = (before as { ecosystem_slug: string }).ecosystem_slug;
	if (!assertEcosystemWriteAllowed(a.user, eco)) {
		return deny(c, `You may not write to ecosystem '${eco}'`);
	}
	const rows = await sqlClient`
		UPDATE trust_service.registry_entries
		SET status = ${body.status}, version = version + 1, updated_at = now()
		WHERE id = ${id}::uuid
		RETURNING *
	`;
	const after = rows[0];
	await appendAudit({
		actorSubject: a.subject,
		actorRole: a.role,
		ecosystemSlug: eco,
		action: `entry.status.${body.status}`,
		targetId: id,
		before,
		after,
	});
	return c.json(after, 200);
});

// --- Audit ---
app.use(adminAuditRoute.getRoutingPath(), requireAuditor);
app.openapi(adminAuditRoute, async (c) => {
	const a = actor(c);
	const q = c.req.valid("query");
	if (q.ecosystem && !assertEcosystemReadAllowed(a.user, q.ecosystem)) {
		return deny(c, `You may not read audit events for '${q.ecosystem}'`);
	}
	const rows = await sqlClient`
		SELECT seq, at, actor_subject AS "actorSubject", actor_role AS "actorRole",
		       ecosystem_slug AS "ecosystemSlug", action, target_id AS "targetId",
		       prev_hash AS "prevHash", hash
		FROM trust_service.registry_audit_log
		ORDER BY seq DESC LIMIT ${q.limit ?? 50}
	`;
	return c.json(rows, 200);
});

app.use(adminAuditVerifyRoute.getRoutingPath(), requireAuditor);
app.openapi(adminAuditVerifyRoute, async (c) => {
	const result = await verifyAuditChain();
	return c.json(result, 200);
});

export default app;
