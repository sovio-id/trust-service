import { createRoute, z } from "@hono/zod-openapi";
import {
	AddX509CertificateSchema,
	EcosystemIdQuerySchema,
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
	description: "Retrieve all X.509 certificates for entities across multiple ecosystems. Pass comma-separated ecosystem IDs.",
	request: {
		query: z.object({
			ecosystemIds: z
				.string()
				.min(1, "At least one ecosystem ID is required")
				.openapi({
					param: { name: "ecosystemIds", in: "query" },
					example: "8daf616f-d795-49bd-b5c1-f6e400c406af,36b23b03-ecce-4ac6-8360-a40098706442",
				}),
		}),
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.array(X509CertificateSchema) } },
			description: "List of X.509 certificates across specified ecosystems",
		},
		400: { description: "Bad request - ecosystemIds is required" },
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
