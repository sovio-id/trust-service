import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import db, { schema } from "@trust-service/db";
import { eq, and } from "drizzle-orm";

const app = new OpenAPIHono();

// Schemas
const DidStatusSchema = z.enum(["active", "inactive"]);

const DidSchema = z.object({
	id: z.string().uuid(),
	did: z.string(),
	status: DidStatusSchema,
	entityId: z.string().uuid(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

const CreateDidSchema = z.object({
	did: z
		.string()
		.min(1, "DID is required")
		.regex(/^did:[a-z0-9]+:[a-zA-Z0-9.\-:_]+$/, "Invalid DID format. Must follow the pattern 'did:method:identifier'")
		.openapi({ example: "did:example:123456789abcdefghi" }),
	status: DidStatusSchema.optional().default("active").openapi({ example: "active" }),
	entityId: z
		.string()
		.uuid("Invalid entity ID format. Must be a valid UUID")
		.openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
});

const UpdateDidSchema = CreateDidSchema.partial().omit({ entityId: true });

// Create
const createDidRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["DIDs"],
	summary: "Create a new DID",
	description: "Register a new Decentralized Identifier (DID) for a trusted entity. The DID must follow the W3C DID specification format.",
	request: {
		body: {
			content: {
				"application/json": {
					schema: CreateDidSchema,
				},
			},
			description: "DID registration details",
			required: true,
		},
	},
	responses: {
		201: {
			content: {
				"application/json": {
					schema: DidSchema,
				},
			},
			description: "DID created successfully",
		},
		400: {
			description: "Bad request - Invalid input data or DID format",
		},
	},
});

app.openapi(createDidRoute, async (c) => {
	const body = c.req.valid("json");
	const [newDid] = await db.insert(schema.dids).values(body).returning();
	return c.json(newDid, 201);
});

// Get all
const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["DIDs"],
	summary: "Get all DIDs",
	description: "Retrieve a complete list of all registered Decentralized Identifiers (DIDs) in the system.",
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(DidSchema),
				},
			},
			description: "List of all DIDs retrieved successfully",
		},
	},
});

app.openapi(getAllRoute, async (c) => {
	const dids = await db.select().from(schema.dids);
	return c.json(dids);
});

// Get by ID
const getByIdRoute = createRoute({
	method: "get",
	path: "/{id}",
	tags: ["DIDs"],
	summary: "Get DID by ID",
	description: "Retrieve a specific Decentralized Identifier (DID) by its unique identifier.",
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
		200: {
			content: {
				"application/json": {
					schema: DidSchema,
				},
			},
			description: "DID found and retrieved successfully",
		},
		404: {
			description: "DID not found with the specified ID",
		},
	},
});

app.openapi(getByIdRoute, async (c) => {
	const { id } = c.req.valid("param");
	const [did] = await db
		.select()
		.from(schema.dids)
		.where(eq(schema.dids.id, id));

	if (!did) {
		return c.json({ error: "DID not found" }, 404);
	}
	return c.json(did);
});

// Get all by entity ID with optional filters
const getByEntityIdRoute = createRoute({
	method: "get",
	path: "/entity/{entityId}",
	tags: ["DIDs"],
	summary: "Get DIDs by entity ID with optional filters",
	description: "Retrieve all Decentralized Identifiers (DIDs) associated with a specific trusted entity. Supports filtering by id, DID, and status.",
	request: {
		params: z.object({
			entityId: z
				.string()
				.uuid("Invalid entity ID format. Must be a valid UUID")
				.openapi({
					param: { name: "entityId", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: z.object({
			id: z.string().uuid().optional().openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
			did: z.string().optional().openapi({ example: "did:example:123456789abcdefghi" }),
			status: DidStatusSchema.optional(),
		}),
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(DidSchema),
				},
			},
			description: "List of DIDs for the entity retrieved successfully",
		},
	},
});

app.openapi(getByEntityIdRoute, async (c) => {
	const { entityId } = c.req.valid("param");
	const query = c.req.valid("query");

	// Build where conditions
	const conditions = [eq(schema.dids.entityId, entityId)];

	if (query.id) {
		conditions.push(eq(schema.dids.id, query.id));
	}

	if (query.did) {
		conditions.push(eq(schema.dids.did, query.did));
	}

	if (query.status) {
		conditions.push(eq(schema.dids.status, query.status));
	}

	const dids = await db
		.select()
		.from(schema.dids)
		.where(and(...conditions));

	return c.json(dids);
});

// Update
const updateRoute = createRoute({
	method: "put",
	path: "/{id}",
	tags: ["DIDs"],
	summary: "Update a DID",
	description: "Update an existing Decentralized Identifier (DID) by its ID. You can update the DID value or its status.",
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
					schema: UpdateDidSchema,
				},
			},
			description: "Updated DID details",
			required: true,
		},
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: DidSchema,
				},
			},
			description: "DID updated successfully",
		},
		400: {
			description: "Bad request - Invalid input data or DID format",
		},
		404: {
			description: "DID not found with the specified ID",
		},
	},
});

app.openapi(updateRoute, async (c) => {
	const { id } = c.req.valid("param");
	const body = c.req.valid("json");

	const [updatedDid] = await db
		.update(schema.dids)
		.set({ ...body, updatedAt: new Date() })
		.where(eq(schema.dids.id, id))
		.returning();

	if (!updatedDid) {
		return c.json({ error: "DID not found" }, 404);
	}
	return c.json(updatedDid);
});

// Delete
const deleteRoute = createRoute({
	method: "delete",
	path: "/{id}",
	tags: ["DIDs"],
	summary: "Delete a DID",
	description: "Permanently delete a Decentralized Identifier (DID) from the system by its ID.",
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
			description: "DID deleted successfully",
		},
		404: {
			description: "DID not found with the specified ID",
		},
	},
});

app.openapi(deleteRoute, async (c) => {
	const { id } = c.req.valid("param");
	const [deleted] = await db
		.delete(schema.dids)
		.where(eq(schema.dids.id, id))
		.returning();

	if (!deleted) {
		return c.json({ error: "DID not found" }, 404);
	}
	return c.body(null, 204);
});

export default app;
