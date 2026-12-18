// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { createRoute, z } from "@hono/zod-openapi";
import { AddDidSchema, CheckDidQuerySchema, DidSchema, DidStatusSchema, EcosystemIdQuerySchema, UpdateDidSchema, VerifyDidSchema } from "./schemas";

export const addDidRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["DIDs"],
	summary: "Add a new DID",
	description: "Register a new Decentralized Identifier (DID) for a trusted entity. Requires ecosystem lead role.",
	request: {
		query: EcosystemIdQuerySchema,
		body: {
			content: { "application/json": { schema: AddDidSchema } },
			description: "DID registration details",
			required: true,
		},
	},
	responses: {
		201: {
			content: { "application/json": { schema: DidSchema } },
			description: "DID added successfully",
		},
		400: { description: "Bad request - Invalid input data or DID format" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
	},
});

export const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["DIDs"],
	summary: "Get all DIDs",
	description: "Retrieve all DIDs for entities in the specified ecosystem. Requires ecosystem member role.",
	request: { query: EcosystemIdQuerySchema },
	responses: {
		200: {
			content: { "application/json": { schema: z.array(DidSchema) } },
			description: "List of all DIDs retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
	},
});

export const getByIdRoute = createRoute({
	method: "get",
	path: "/{id}",
	tags: ["DIDs"],
	summary: "Get DID by ID",
	description: "Retrieve a specific DID by its unique identifier. Requires ecosystem member role.",
	request: {
		params: z.object({
			id: z
				.string()
				.uuid("Invalid ID format. Must be a valid UUID")
				.openapi({ param: { name: "id", in: "path" }, example: "550e8400-e29b-41d4-a716-446655440000" }),
		}),
		query: EcosystemIdQuerySchema,
	},
	responses: {
		200: {
			content: { "application/json": { schema: DidSchema } },
			description: "DID found and retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
		404: { description: "DID not found with the specified ID" },
	},
});

export const getByEntityIdRoute = createRoute({
	method: "get",
	path: "/entity/{entityId}",
	tags: ["DIDs"],
	summary: "Get DIDs by entity ID with optional filters",
	description: "Retrieve all DIDs associated with a specific trusted entity. Requires ecosystem member role.",
	request: {
		params: z.object({
			entityId: z
				.string()
				.uuid("Invalid entity ID format. Must be a valid UUID")
				.openapi({ param: { name: "entityId", in: "path" }, example: "550e8400-e29b-41d4-a716-446655440000" }),
		}),
		query: EcosystemIdQuerySchema.extend({
			id: z.string().uuid().optional().openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
			did: z.string().optional().openapi({ example: "did:example:123456789abcdefghi" }),
			status: DidStatusSchema.optional(),
		}),
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.array(DidSchema) } },
			description: "List of DIDs for the entity retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
	},
});

export const updateRoute = createRoute({
	method: "put",
	path: "/{id}",
	tags: ["DIDs"],
	summary: "Update a DID",
	description: "Update an existing DID by its ID. Requires ecosystem lead role.",
	request: {
		params: z.object({
			id: z
				.string()
				.uuid("Invalid ID format. Must be a valid UUID")
				.openapi({ param: { name: "id", in: "path" }, example: "550e8400-e29b-41d4-a716-446655440000" }),
		}),
		query: EcosystemIdQuerySchema,
		body: {
			content: { "application/json": { schema: UpdateDidSchema } },
			description: "Updated DID details",
			required: true,
		},
	},
	responses: {
		200: {
			content: { "application/json": { schema: DidSchema } },
			description: "DID updated successfully",
		},
		400: { description: "Bad request - Invalid input data or DID format" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
		404: { description: "DID not found with the specified ID" },
	},
});

export const checkDidRoute = createRoute({
	method: "get",
	path: "/check",
	tags: ["DIDs"],
	summary: "Check if a DID exists",
	description:
		"Public endpoint to check whether a DID is registered in the trust service. " +
		"If ecosystemId is provided, the check is scoped to that ecosystem only. " +
		"If omitted, the DID is matched across all records.",
	request: {
		query: CheckDidQuerySchema,
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.object({ exists: z.boolean() }) } },
			description: "DID existence check result",
		},
		400: { description: "Bad request - Invalid DID format or query parameters" },
		429: { description: "Too many requests - Rate limit exceeded" },
	},
});

export const trustListRoute = createRoute({
	method: "get",
	path: "/trust-list",
	tags: ["DIDs"],
	summary: "Get the DID trust list",
	description:
		"Public endpoint returning the DID trust list as a JSON array of DID strings, the DID counterpart of " +
		"GET /api/x509-certificates/trust-list for wallet and verifier agents. " +
		"Only DIDs that are active and belong to an active trusted entity are included. " +
		"If ecosystemId is provided, the list is scoped to that ecosystem; otherwise all ecosystems are included.",
	request: {
		query: z.object({
			ecosystemId: z.string().min(1).optional().openapi({
				param: { name: "ecosystemId", in: "query" },
				example: "8daf616f-d795-49bd-b5c1-f6e400c406af",
			}),
		}),
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(z.string()).openapi({ example: ["did:web:issuer.example.com", "did:web:localhost%3A8443"] }),
				},
			},
			description: "DIDs, as stored (percent-encoded octets kept as they are)",
		},
		429: { description: "Too many requests - Rate limit exceeded" },
	},
});

export const verifyDidRoute = createRoute({
	method: "post",
	path: "/verify",
	tags: ["DIDs"],
	summary: "Verify a DID exists in the trust-service",
	description:
		"Checks whether a DID is registered in the trust-service across the caller's ecosystems. " +
		"trust-service token: requires tenantId to resolve org and ecosystems. " +
		"Client-credentials token: resolves ecosystems from client_id. " +
		"User tokens are rejected.",
	request: {
		body: {
			content: { "application/json": { schema: VerifyDidSchema } },
			required: true,
		},
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.object({ verified: z.boolean() }) } },
			description: "Verification result",
		},
		400: { description: "Bad request - tenantId required for trust-service token" },
		401: { description: "Unauthorized - user tokens are not permitted" },
		404: { description: "Tenant or organization not found" },
	},
});

export const deleteRoute = createRoute({
	method: "delete",
	path: "/{id}",
	tags: ["DIDs"],
	summary: "Delete a DID",
	description: "Permanently delete a DID from the system by its ID. Requires ecosystem lead role.",
	request: {
		params: z.object({
			id: z
				.string()
				.uuid("Invalid ID format. Must be a valid UUID")
				.openapi({ param: { name: "id", in: "path" }, example: "550e8400-e29b-41d4-a716-446655440000" }),
		}),
		query: EcosystemIdQuerySchema,
	},
	responses: {
		204: { description: "DID deleted successfully" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
		404: { description: "DID not found with the specified ID" },
	},
});
