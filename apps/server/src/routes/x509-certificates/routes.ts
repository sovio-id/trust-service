// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { createRoute, z } from "@hono/zod-openapi";
import {
	AddX509CertificateSchema,
	EcosystemIdQuerySchema,
	EcosystemIdsQuerySchema,
	MatchCertsSchema,
	OrgIdParamSchema,
	PaginatedX509ResponseSchema,
	UpdateX509CertificateSchema,
	VerifyCertificateSchema,
	X509CertificateSchema,
} from "./schemas";

export const addCertRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["X509 Certificates"],
	summary: "Add a new X.509 certificate",
	description: "Register a new X.509 certificate for a trusted entity. Requires ecosystem lead role.",
	request: {
		query: EcosystemIdQuerySchema,
		body: {
			content: { "application/json": { schema: AddX509CertificateSchema } },
			description: "X.509 certificate registration details",
			required: true,
		},
	},
	responses: {
		201: {
			content: { "application/json": { schema: X509CertificateSchema } },
			description: "X.509 certificate added successfully",
		},
		400: { description: "Bad request - Invalid certificate format or validation error" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
	},
});

export const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["X509 Certificates"],
	summary: "Get all X.509 certificates",
	description: "Retrieve all X.509 certificates for entities in the specified ecosystem. Requires ecosystem member role.",
	request: { query: EcosystemIdQuerySchema },
	responses: {
		200: {
			content: { "application/json": { schema: z.array(X509CertificateSchema) } },
			description: "List of all X.509 certificates retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
	},
});

export const getByIdRoute = createRoute({
	method: "get",
	path: "/{id}",
	tags: ["X509 Certificates"],
	summary: "Get X.509 certificate by ID",
	description: "Retrieve a specific X.509 certificate by its unique identifier. Requires ecosystem member role.",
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
			content: { "application/json": { schema: X509CertificateSchema } },
			description: "X.509 certificate found and retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
		404: { description: "X.509 certificate not found with the specified ID" },
	},
});

export const getByEntityIdRoute = createRoute({
	method: "get",
	path: "/entity/{entityId}",
	tags: ["X509 Certificates"],
	summary: "Get X.509 certificates by entity ID with pagination",
	description: "Retrieve all X.509 certificates associated with a specific trusted entity. Requires ecosystem member role.",
	request: {
		params: z.object({
			entityId: z
				.string()
				.uuid("Invalid entity ID format. Must be a valid UUID")
				.openapi({ param: { name: "entityId", in: "path" }, example: "550e8400-e29b-41d4-a716-446655440000" }),
		}),
		query: EcosystemIdQuerySchema.extend({
			page: z.coerce.number().int().min(1).optional().default(1).openapi({ example: 1 }),
			limit: z.coerce.number().int().min(1).max(100).optional().default(10).openapi({ example: 10 }),
		}),
	},
	responses: {
		200: {
			content: { "application/json": { schema: PaginatedX509ResponseSchema } },
			description: "Paginated list of X.509 certificates for the entity retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
		404: { description: "Entity not found in this ecosystem" },
	},
});

export const updateRoute = createRoute({
	method: "put",
	path: "/{id}",
	tags: ["X509 Certificates"],
	summary: "Update an X.509 certificate",
	description: "Update an existing X.509 certificate by its ID. Requires ecosystem lead role.",
	request: {
		params: z.object({
			id: z
				.string()
				.uuid("Invalid ID format. Must be a valid UUID")
				.openapi({ param: { name: "id", in: "path" }, example: "550e8400-e29b-41d4-a716-446655440000" }),
		}),
		query: EcosystemIdQuerySchema,
		body: {
			content: { "application/json": { schema: UpdateX509CertificateSchema } },
			description: "Updated X.509 certificate details",
			required: true,
		},
	},
	responses: {
		200: {
			content: { "application/json": { schema: X509CertificateSchema } },
			description: "X.509 certificate updated successfully",
		},
		400: { description: "Bad request - Invalid certificate format or validation error" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
		404: { description: "X.509 certificate not found with the specified ID" },
	},
});

export const deleteRoute = createRoute({
	method: "delete",
	path: "/{id}",
	tags: ["X509 Certificates"],
	summary: "Delete an X.509 certificate",
	description: "Permanently delete an X.509 certificate from the system by its ID. Requires ecosystem lead role.",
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
		204: { description: "X.509 certificate deleted successfully" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
		404: { description: "X.509 certificate not found with the specified ID" },
	},
});

export const getByEcosystemIdsRoute = createRoute({
	method: "get",
	path: "/ecosystems",
	tags: ["X509 Certificates"],
	summary: "Get X.509 certificates by ecosystem IDs",
	description: "Retrieve X.509 certificates for one or more ecosystems. Pass a single or comma-separated list of ecosystem IDs. If omitted, ecosystem IDs are derived from the token's ecosystem_access claim.",
	request: {
		query: EcosystemIdsQuerySchema,
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.array(X509CertificateSchema) } },
			description: "List of X.509 certificates for the specified ecosystems",
		},
		400: { description: "Bad request - no ecosystem IDs provided and none found in token" },
		401: { description: "Unauthorized - invalid or missing token" },
	},
});

export const getByOrgIdRoute = createRoute({
	method: "get",
	path: "/org/{orgId}",
	tags: ["X509 Certificates"],
	summary: "Get X.509 certificates by organization ID",
	description: "Retrieve all X.509 certificates across all ecosystems for a given organization. Accepts user and client-credentials tokens only.",
	request: {
		params: OrgIdParamSchema,
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.array(X509CertificateSchema) } },
			description: "List of X.509 certificates for the organization",
		},
		401: { description: "Unauthorized - trust-service token or invalid token" },
		403: { description: "Forbidden - token not authorized for this organization" },
		404: { description: "No ecosystems found for the organization" },
	},
});

export const matchCertsRoute = createRoute({
	method: "post",
	path: "/validate",
	tags: ["X509 Certificates"],
	summary: "Validate X.509 certificates against trusted store",
	description:
		"Verifies whether the provided certificate chain matches trusted certificates. ",
	request: {
		body: {
			content: { "application/json": { schema: MatchCertsSchema } },
			required: true,
		},
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.object({ matched: z.boolean() }) } },
			description: "Validation result",
		},
		400: { description: "Bad request - tenantId required for trust-service token" },
		401: { description: "Unauthorized - user tokens are not permitted" },
		404: { description: "Tenant or organization not found" },
	},
});

export const verifyCertRoute = createRoute({
	method: "post",
	path: "/verify",
	tags: ["X509 Certificates"],
	summary: "Verify an X.509 certificate",
	description: "Check if an X.509 certificate exists in the specified ecosystems. If ecosystemIds is not provided, checks against all certificates in the system.",
	request: {
		body: {
			content: { "application/json": { schema: VerifyCertificateSchema } },
			description: "Certificate data and optional ecosystem IDs to verify against",
			required: true,
		},
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.object({ verified: z.boolean() }) } },
			description: "Verification result",
		},
	},
});

export const trustListRoute = createRoute({
	method: "get",
	path: "/trust-list",
	tags: ["X509 Certificates"],
	summary: "Get the X.509 trust list",
	description:
		"Public endpoint returning the trust list as a JSON array of base64-encoded DER certificates, " +
		"the format wallet and verifier agents read from their TRUST_LIST_URL. " +
		"Only certificates that are active, not expired, and belong to an active trusted entity are included. " +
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
			content: { "application/json": { schema: z.array(z.string()) } },
			description: "Base64-encoded DER certificates",
		},
		429: { description: "Too many requests - Rate limit exceeded" },
	},
});
