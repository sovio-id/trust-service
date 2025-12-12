import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import db, { schema } from "@trust-service/db";
import { eq, and, like } from "drizzle-orm";

const app = new OpenAPIHono();

// Schemas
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
});

const UpdateTrustedEntitySchema = CreateTrustedEntitySchema.partial();

// Create
const createEntityRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["Trusted Entities"],
	summary: "Create a new trusted entity",
	description: "Register a new trusted entity in the system. Trusted entities can have one or more roles such as issuer, verifier, holder, or endorser.",
	request: {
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
	},
});

app.openapi(createEntityRoute, async (c) => {
	const body = c.req.valid("json");
	const [newEntity] = await db
		.insert(schema.trustedEntities)
		.values(body)
		.returning();
	return c.json(newEntity, 201);
});

// Get all
const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["Trusted Entities"],
	summary: "Get all trusted entities",
	description: "Retrieve a complete list of all registered trusted entities in the system.",
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(TrustedEntitySchema),
				},
			},
			description: "List of all trusted entities retrieved successfully",
		},
	},
});

app.openapi(getAllRoute, async (c) => {
	const entities = await db.select().from(schema.trustedEntities);
	return c.json(entities);
});

// Get by code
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
	description: "Retrieve a trusted entity by its unique code, returning name, serviceEndpoint, and consentRevocationEndpoint.",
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
		404: {
			description: "Trusted entity not found with the specified code",
		},
	},
});

app.openapi(getByCodeRoute, async (c) => {
	const { code } = c.req.valid("param");
	const [entity] = await db
		.select({
			name: schema.trustedEntities.name,
			serviceEndpoint: schema.trustedEntities.serviceEndpoint,
			consentRevocationEndpoint: schema.trustedEntities.consentRevocationEndpoint,
		})
		.from(schema.trustedEntities)
		.where(eq(schema.trustedEntities.code, code));

	if (!entity) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.json(entity);
});

// Get by ID or search
const getByIdRoute = createRoute({
	method: "get",
	path: "/{id}",
	tags: ["Trusted Entities"],
	summary: "Get trusted entity by ID or search criteria",
	description: "Retrieve a specific trusted entity by its unique identifier or search by name, roles, code, or status using query parameters.",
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
		query: z.object({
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
		404: {
			description: "Trusted entity not found with the specified ID",
		},
	},
});

app.openapi(getByIdRoute, async (c) => {
	const { id } = c.req.valid("param");
	const query = c.req.valid("query");

	// Build where conditions
	const conditions = [eq(schema.trustedEntities.id, id)];

	if (query.name) {
		conditions.push(like(schema.trustedEntities.name, `%${query.name}%`));
	}

	if (query.code) {
		conditions.push(eq(schema.trustedEntities.code, query.code));
	}

	if (query.status) {
		conditions.push(eq(schema.trustedEntities.status, query.status));
	}

	// Handle roles array search
	let results = await db
		.select()
		.from(schema.trustedEntities)
		.where(and(...conditions));

	// Filter by roles in memory if specified
	if (query.roles) {
		const requestedRoles = query.roles.split(',').map(r => r.trim());
		results = results.filter(entity =>
			requestedRoles.some(role => (entity.roles as string[]).includes(role))
		);
	}

	if (results.length === 0) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}

	// Return single entity if only one result, otherwise return array
	return c.json(results.length === 1 ? results[0] : results);
});

// Update
const updateRoute = createRoute({
	method: "put",
	path: "/{id}",
	tags: ["Trusted Entities"],
	summary: "Update a trusted entity",
	description: "Update an existing trusted entity by its ID. You can update the name, roles, code, service endpoint, or status.",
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
		404: {
			description: "Trusted entity not found with the specified ID",
		},
	},
});

app.openapi(updateRoute, async (c) => {
	const { id } = c.req.valid("param");
	const body = c.req.valid("json");

	const [updatedEntity] = await db
		.update(schema.trustedEntities)
		.set({ ...body, updatedAt: new Date() })
		.where(eq(schema.trustedEntities.id, id))
		.returning();

	if (!updatedEntity) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.json(updatedEntity);
});

// Delete
const deleteRoute = createRoute({
	method: "delete",
	path: "/{id}",
	tags: ["Trusted Entities"],
	summary: "Delete a trusted entity",
	description: "Permanently delete a trusted entity from the system by its ID.",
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
	},
	responses: {
		204: {
			description: "Trusted entity deleted successfully",
		},
		404: {
			description: "Trusted entity not found with the specified ID",
		},
	},
});

app.openapi(deleteRoute, async (c) => {
	const { id } = c.req.valid("param");
	const [deleted] = await db
		.delete(schema.trustedEntities)
		.where(eq(schema.trustedEntities.id, id))
		.returning();

	if (!deleted) {
		return c.json({ error: "Trusted entity not found" }, 404);
	}
	return c.body(null, 204);
});

export default app;
