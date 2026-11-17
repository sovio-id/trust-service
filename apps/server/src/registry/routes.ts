import { createRoute, z } from "@hono/zod-openapi";
import {
	AuditQuerySchema,
	AuthorizationQuerySchema,
	CreateEcosystemSchema,
	CreateEntrySchema,
	CreateEntitySchema,
	CreateIdentifierSchema,
	ErrorSchema,
	SignedAnswerSchema,
	UpdateEntryStatusSchema,
} from "./schemas";

const jsonError = { content: { "application/json": { schema: ErrorSchema } } };

export const authorizationsRoute = createRoute({
	method: "get",
	path: "/authorizations",
	tags: ["Trust Registry v0.2"],
	summary: "Query a trust decision",
	description:
		"Return a signed trust decision for the exact (ecosystem, identifier, action, format, credential type) tuple. " +
		"Negative decisions are returned with HTTP 200 and a decision code. " +
		"Send `Accept: application/jwt` to receive only the compact JWS.",
	request: { query: AuthorizationQuerySchema },
	responses: {
		200: {
			description: "Signed trust decision",
			content: {
				"application/json": { schema: SignedAnswerSchema },
				"application/jwt": { schema: z.string() },
			},
		},
		400: { description: "Invalid query", ...jsonError },
		429: { description: "Rate limit exceeded", ...jsonError },
	},
});

export const jwksRoute = createRoute({
	method: "get",
	path: "/jwks.json",
	tags: ["Trust Registry v0.2"],
	summary: "Registry signing public keys (JWKS)",
	responses: {
		200: {
			description: "JSON Web Key Set",
			content: {
				"application/json": {
					schema: z.object({ keys: z.array(z.record(z.string(), z.unknown())) }),
				},
			},
		},
	},
});

export const listEcosystemsRoute = createRoute({
	method: "get",
	path: "/ecosystems",
	tags: ["Trust Registry v0.2"],
	summary: "List registered ecosystems",
	responses: {
		200: {
			description: "Ecosystems",
			content: {
				"application/json": {
					schema: z.array(z.object({ slug: z.string(), name: z.string() })),
				},
			},
		},
	},
});

export const getEcosystemRoute = createRoute({
	method: "get",
	path: "/ecosystems/{slug}/issuers",
	tags: ["Trust Registry v0.2"],
	summary: "List issuers in an ecosystem",
	request: {
		params: z.object({ slug: z.string().openapi({ param: { name: "slug", in: "path" } }) }),
	},
	responses: {
		200: {
			description: "Issuers with their identifiers and entries",
			content: { "application/json": { schema: z.array(z.record(z.string(), z.unknown())) } },
		},
		404: { description: "Ecosystem not found", ...jsonError },
	},
});

export const listEntriesRoute = createRoute({
	method: "get",
	path: "/entries",
	tags: ["Trust Registry v0.2"],
	summary: "List registry entries",
	request: {
		query: z.object({
			ecosystem: z.string().optional(),
			entity: z.string().optional(),
			status: z.string().optional(),
			credentialType: z.string().optional(),
			limit: z.coerce.number().int().min(1).max(200).default(50).optional(),
			offset: z.coerce.number().int().min(0).default(0).optional(),
		}),
	},
	responses: {
		200: {
			description: "Entries",
			content: { "application/json": { schema: z.array(z.record(z.string(), z.unknown())) } },
		},
	},
});

// --- Admin routes ---

export const adminCreateEcosystemRoute = createRoute({
	method: "post",
	path: "/admin/ecosystems",
	tags: ["Trust Registry Admin"],
	summary: "Create an ecosystem (operator)",
	request: { body: { content: { "application/json": { schema: CreateEcosystemSchema } }, required: true } },
	responses: {
		201: { description: "Created", content: { "application/json": { schema: z.record(z.string(), z.unknown()) } } },
		409: { description: "Already exists", ...jsonError },
	},
});

export const adminCreateEntityRoute = createRoute({
	method: "post",
	path: "/admin/entities",
	tags: ["Trust Registry Admin"],
	summary: "Create an entity (operator / ecosystem_authority)",
	request: { body: { content: { "application/json": { schema: CreateEntitySchema } }, required: true } },
	responses: {
		201: { description: "Created", content: { "application/json": { schema: z.record(z.string(), z.unknown()) } } },
		403: { description: "Forbidden", ...jsonError },
	},
});

export const adminCreateIdentifierRoute = createRoute({
	method: "post",
	path: "/admin/identifiers",
	tags: ["Trust Registry Admin"],
	summary: "Attach an identifier to an entity (operator / ecosystem_authority)",
	request: { body: { content: { "application/json": { schema: CreateIdentifierSchema } }, required: true } },
	responses: {
		201: { description: "Created", content: { "application/json": { schema: z.record(z.string(), z.unknown()) } } },
		404: { description: "Entity not found", ...jsonError },
	},
});

export const adminCreateEntryRoute = createRoute({
	method: "post",
	path: "/admin/entries",
	tags: ["Trust Registry Admin"],
	summary: "Create an authorization entry (operator / ecosystem_authority)",
	request: { body: { content: { "application/json": { schema: CreateEntrySchema } }, required: true } },
	responses: {
		201: { description: "Created", content: { "application/json": { schema: z.record(z.string(), z.unknown()) } } },
		409: { description: "Duplicate entry", ...jsonError },
	},
});

export const adminUpdateEntryStatusRoute = createRoute({
	method: "patch",
	path: "/admin/entries/{id}/status",
	tags: ["Trust Registry Admin"],
	summary: "Suspend, revoke or reactivate an entry (operator / ecosystem_authority)",
	request: {
		params: z.object({ id: z.string().uuid() }),
		body: { content: { "application/json": { schema: UpdateEntryStatusSchema } }, required: true },
	},
	responses: {
		200: { description: "Updated", content: { "application/json": { schema: z.record(z.string(), z.unknown()) } } },
		404: { description: "Entry not found", ...jsonError },
	},
});

export const adminAuditRoute = createRoute({
	method: "get",
	path: "/admin/audit",
	tags: ["Trust Registry Admin"],
	summary: "Read the append-only audit log (auditor)",
	request: { query: AuditQuerySchema },
	responses: {
		200: { description: "Audit events", content: { "application/json": { schema: z.array(z.record(z.string(), z.unknown())) } } },
	},
});

export const adminAuditVerifyRoute = createRoute({
	method: "get",
	path: "/admin/audit/verify",
	tags: ["Trust Registry Admin"],
	summary: "Verify the audit hash chain (auditor)",
	responses: {
		200: { description: "Chain verification result", content: { "application/json": { schema: z.record(z.string(), z.unknown()) } } },
	},
});
