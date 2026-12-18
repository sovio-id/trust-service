// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { createRoute, z } from "@hono/zod-openapi";
import {
	AddTrustedEntitySchema,
	EcosystemIdQuerySchema,
	StatusSchema,
	TrustedEntityByCodeSchema,
	TrustedEntitySchema,
	UpdateTrustedEntitySchema,
} from "./schemas";

export const addEntityRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["Trusted Entities"],
	summary: "Add a new trusted entity",
	description: "Register a new trusted entity in the system. Requires ecosystem lead role.",
	request: {
		query: EcosystemIdQuerySchema,
		body: {
			content: { "application/json": { schema: AddTrustedEntitySchema } },
			description: "Trusted entity registration details",
			required: true,
		},
	},
	responses: {
		201: {
			content: { "application/json": { schema: TrustedEntitySchema } },
			description: "Trusted entity added successfully",
		},
		400: { description: "Bad request - Invalid input data or validation error" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
	},
});

export const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["Trusted Entities"],
	summary: "Get all trusted entities",
	description: "Retrieve all trusted entities for a specific ecosystem. Requires ecosystem member role.",
	request: { query: EcosystemIdQuerySchema },
	responses: {
		200: {
			content: { "application/json": { schema: z.array(TrustedEntitySchema) } },
			description: "List of all trusted entities retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
	},
});

export const getByCodeRoute = createRoute({
	method: "get",
	path: "/code/{code}",
	tags: ["Trusted Entities"],
	summary: "Get trusted entity by code",
	description: "Retrieve a trusted entity by its unique code. Requires ecosystem member role.",
	request: {
		params: z.object({
			code: z
				.string()
				.min(1, "Code is required")
				.openapi({ param: { name: "code", in: "path" }, example: "ENT001" }),
		}),
		query: EcosystemIdQuerySchema,
	},
	responses: {
		200: {
			content: { "application/json": { schema: TrustedEntityByCodeSchema } },
			description: "Trusted entity found and retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
		404: { description: "Trusted entity not found with the specified code" },
	},
});

export const getByIdRoute = createRoute({
	method: "get",
	path: "/{id}",
	tags: ["Trusted Entities"],
	summary: "Get trusted entity by ID",
	description: "Retrieve a specific trusted entity by its unique identifier. Requires ecosystem member role.",
	request: {
		params: z.object({
			id: z
				.string()
				.uuid("Invalid ID format. Must be a valid UUID")
				.openapi({ param: { name: "id", in: "path" }, example: "550e8400-e29b-41d4-a716-446655440000" }),
		}),
		query: EcosystemIdQuerySchema.extend({
			name: z.string().optional().openapi({ example: "Example Entity" }),
			roles: z.string().optional().openapi({ example: "issuer,verifier" }),
			code: z.string().optional().openapi({ example: "ENT001" }),
			status: StatusSchema.optional(),
		}),
	},
	responses: {
		200: {
			content: { "application/json": { schema: z.union([TrustedEntitySchema, z.array(TrustedEntitySchema)]) } },
			description: "Trusted entity found and retrieved successfully",
		},
		403: { description: "Forbidden - User is not a member of the ecosystem" },
		404: { description: "Trusted entity not found with the specified ID" },
	},
});

export const updateRoute = createRoute({
	method: "put",
	path: "/{id}",
	tags: ["Trusted Entities"],
	summary: "Update a trusted entity",
	description: "Update an existing trusted entity by its ID. Requires ecosystem lead role.",
	request: {
		params: z.object({
			id: z
				.string()
				.uuid("Invalid ID format. Must be a valid UUID")
				.openapi({ param: { name: "id", in: "path" }, example: "550e8400-e29b-41d4-a716-446655440000" }),
		}),
		query: EcosystemIdQuerySchema,
		body: {
			content: { "application/json": { schema: UpdateTrustedEntitySchema } },
			description: "Updated trusted entity details",
			required: true,
		},
	},
	responses: {
		200: {
			content: { "application/json": { schema: TrustedEntitySchema } },
			description: "Trusted entity updated successfully",
		},
		400: { description: "Bad request - Invalid input data or validation error" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
		404: { description: "Trusted entity not found with the specified ID" },
	},
});

export const deleteRoute = createRoute({
	method: "delete",
	path: "/{id}",
	tags: ["Trusted Entities"],
	summary: "Delete a trusted entity",
	description: "Permanently delete a trusted entity from the system by its ID. Requires ecosystem lead role.",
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
		204: { description: "Trusted entity deleted successfully" },
		403: { description: "Forbidden - User is not a lead of the ecosystem" },
		404: { description: "Trusted entity not found with the specified ID" },
	},
});
