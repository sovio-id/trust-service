import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import db, { schema } from "@trust-service/db";
import { eq, and, like } from "drizzle-orm";
import { requireEcosystemLead, requireEcosystemMember } from "../auth";

const app = new OpenAPIHono();

const EcosystemIdQuerySchema = z.object({
	ecosystemId: z
		.string()
		.min(1, "Ecosystem ID is required")
		.openapi({
			param: { name: "ecosystemId", in: "query" },
			example: "8daf616f-d795-49bd-b5c1-f6e400c406af",
		}),
});

const RoleSchema = z.enum(["issuer", "verifier", "holder", "endorser"]);
const StatusSchema = z.enum(["active", "inactive", "revoked"]);

const TrustedEntitySchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	roles: z.array(RoleSchema),
	createdAt: z.date(),
	updatedAt: z.date(),
	code: z.string(),
	serviceEndpoint: z.string(),
	consentRevocationEndpoint: z.string().nullable(),
	status: StatusSchema,
	orgId: z.string(),
	ecosystemId: z.string(),
	isExternal: z.boolean(),
});

const CreateTrustedEntitySchema = z.object({
	name: z
		.string()
		.min(1, "Name is required")
		.max(255, "Name must not exceed 255 characters")
		.openapi({ example: "Example Entity" }),
	roles: z
		.array(RoleSchema)
		.min(1, "At least one role is required")
		.max(10, "Cannot assign more than 10 roles")
		.openapi({ example: ["issuer", "verifier"] }),
	code: z
		.string()
		.min(1, "Code is required")
		.max(50, "Code must not exceed 50 characters")
		.regex(/^[A-Z0-9_-]+$/, "Code must contain only uppercase letters, numbers, underscores, and hyphens")
		.openapi({ example: "ENT001" }),
	serviceEndpoint: z
		.string()
		.url("Invalid URL format for service endpoint")
		.openapi({ example: "https://example.com/api" }),
	consentRevocationEndpoint: z
		.string()
		.url("Invalid URL format for consent revocation endpoint")
		.optional()
		.openapi({ example: "https://example.com/revoke" }),
	status: StatusSchema.optional().default("active").openapi({ example: "active" }),
	orgId: z
		.string()
		.min(1, "Organization ID is required")
		.openapi({ example: "org-123" }),
	isExternal: z
		.boolean()
		.optional()
		.default(false)
		.openapi({ example: false }),
});

const UpdateTrustedEntitySchema = CreateTrustedEntitySchema.partial();

const createEntityRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["Trusted Entities"],
	summary: "Create a new trusted entity",
	description: "Register a new trusted entity in the system. Requires ecosystem lead role.",
	request: {
		query: EcosystemIdQuerySchema,
		body: {
			content: {
				"application/json": {
					schema: CreateTrustedEntitySchema,
				},
			},
			description: "Trusted entity registration details",
			required: true,
		},
	},
	responses: {
		201: {
			content: {
				"application/json": {
					schema: TrustedEntitySchema,
				},
			},
			description: "Trusted entity created successfully",
		},
		400: {
			description: "Bad request - Invalid input data or validation error",
		},
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
	},
});

app.use(createEntityRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(createEntityRoute, async (c) => {
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");
	const [newEntity] = await db
		.insert(schema.trustedEntities)
		.values({ ...body, ecosystemId })
		.returning();
	return c.json(newEntity, 201);
});

const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["Trusted Entities"],
	summary: "Get all trusted entities",
	description: "Retrieve all trusted entities for a specific ecosystem. Requires ecosystem member role.",
	request: {
		query: EcosystemIdQuerySchema,
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(TrustedEntitySchema),
				},
			},
			description: "List of all trusted entities retrieved successfully",
		},
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
	},
});

app.use(getAllRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getAllRoute, async (c) => {
	const { ecosystemId } = c.req.valid("query");
	const entities = await db
		.select()
		.from(schema.trustedEntities)
		.where(eq(schema.trustedEntities.ecosystemId, ecosystemId));
	return c.json(entities);
});

const TrustedEntityByCodeSchema = z.object({
	name: z.string(),
	serviceEndpoint: z.string(),
	consentRevocationEndpoint: z.string().nullable(),
});

const getByCodeRoute = createRoute({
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
				.openapi({
					param: { name: "code", in: "path" },
					example: "ENT001",
				}),
		}),
		query: EcosystemIdQuerySchema,
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: TrustedEntityByCodeSchema,
				},
			},
			description: "Trusted entity found and retrieved successfully",
		},
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
		404: {
			description: "Trusted entity not found with the specified code",
		},
	},
});

app.use(getByCodeRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getByCodeRoute, async (c) => {
	const { code } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const [entity] = await db
		.select({
			name: schema.trustedEntities.name,
			serviceEndpoint: schema.trustedEntities.serviceEndpoint,
			consentRevocationEndpoint: schema.trustedEntities.consentRevocationEndpoint,
		})
		.from(schema.trustedEntities)
		.where(
			and(
				eq(schema.trustedEntities.code, code),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!entity) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.json(entity);
});

const getByIdRoute = createRoute({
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
				.openapi({
					param: { name: "id", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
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
			content: {
				"application/json": {
					schema: z.union([TrustedEntitySchema, z.array(TrustedEntitySchema)]),
				},
			},
			description: "Trusted entity found and retrieved successfully",
		},
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
		404: {
			description: "Trusted entity not found with the specified ID",
		},
	},
});

app.use(getByIdRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getByIdRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId, name, roles, code, status } = c.req.valid("query");

	const conditions = [
		eq(schema.trustedEntities.id, id),
		eq(schema.trustedEntities.ecosystemId, ecosystemId),
	];

	if (name) {
		conditions.push(like(schema.trustedEntities.name, `%${name}%`));
	}

	if (code) {
		conditions.push(eq(schema.trustedEntities.code, code));
	}

	if (status) {
		conditions.push(eq(schema.trustedEntities.status, status));
	}

	let results = await db
		.select()
		.from(schema.trustedEntities)
		.where(and(...conditions));

	if (roles) {
		const requestedRoles = roles.split(',').map(r => r.trim());
		results = results.filter(entity =>
			requestedRoles.some(role => (entity.roles as string[]).includes(role))
		);
	}

	if (results.length === 0) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}

	return c.json(results.length === 1 ? results[0] : results);
});

const updateRoute = createRoute({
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
				.openapi({
					param: { name: "id", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema,
		body: {
			content: {
				"application/json": {
					schema: UpdateTrustedEntitySchema,
				},
			},
			description: "Updated trusted entity details",
			required: true,
		},
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: TrustedEntitySchema,
				},
			},
			description: "Trusted entity updated successfully",
		},
		400: {
			description: "Bad request - Invalid input data or validation error",
		},
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
		404: {
			description: "Trusted entity not found with the specified ID",
		},
	},
});

app.use(updateRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(updateRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");

	const [updatedEntity] = await db
		.update(schema.trustedEntities)
		.set({ ...body, updatedAt: new Date() })
		.where(
			and(
				eq(schema.trustedEntities.id, id),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		)
		.returning();

	if (!updatedEntity) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.json(updatedEntity);
});

const deleteRoute = createRoute({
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
				.openapi({
					param: { name: "id", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema,
	},
	responses: {
		204: {
			description: "Trusted entity deleted successfully",
		},
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
		404: {
			description: "Trusted entity not found with the specified ID",
		},
	},
});

app.use(deleteRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(deleteRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const [deleted] = await db
		.delete(schema.trustedEntities)
		.where(
			and(
				eq(schema.trustedEntities.id, id),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		)
		.returning();

	if (!deleted) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.body(null, 204);
});

export default app;
