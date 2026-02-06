import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import db, { schema } from "@trust-service/db";
import { eq, and } from "drizzle-orm";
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

const createDidRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["DIDs"],
	summary: "Create a new DID",
	description: "Register a new Decentralized Identifier (DID) for a trusted entity. Requires ecosystem lead role.",
	request: {
		query: EcosystemIdQuerySchema,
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
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
	},
});

app.use(createDidRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(createDidRoute, async (c) => {
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");

	// Verify entity belongs to the ecosystem
	const [entity] = await db
		.select()
		.from(schema.trustedEntities)
		.where(
			and(
				eq(schema.trustedEntities.id, body.entityId),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!entity) {
		return c.json({ error: "Entity not found in this ecosystem" }, 404);
	}

	const [newDid] = await db.insert(schema.dids).values(body).returning();
	return c.json(newDid, 201);
});

const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["DIDs"],
	summary: "Get all DIDs",
	description: "Retrieve all DIDs for entities in the specified ecosystem. Requires ecosystem member role.",
	request: {
		query: EcosystemIdQuerySchema,
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(DidSchema),
				},
			},
			description: "List of all DIDs retrieved successfully",
		},
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
	},
});

app.use(getAllRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getAllRoute, async (c) => {
	const { ecosystemId } = c.req.valid("query");

	const dids = await db
		.select({
			id: schema.dids.id,
			did: schema.dids.did,
			status: schema.dids.status,
			entityId: schema.dids.entityId,
			createdAt: schema.dids.createdAt,
			updatedAt: schema.dids.updatedAt,
		})
		.from(schema.dids)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.dids.entityId, schema.trustedEntities.id)
		)
		.where(eq(schema.trustedEntities.ecosystemId, ecosystemId));

	return c.json(dids);
});

const getByIdRoute = createRoute({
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
				.openapi({
					param: { name: "id", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema,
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
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
		404: {
			description: "DID not found with the specified ID",
		},
	},
});

app.use(getByIdRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getByIdRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const [did] = await db
		.select({
			id: schema.dids.id,
			did: schema.dids.did,
			status: schema.dids.status,
			entityId: schema.dids.entityId,
			createdAt: schema.dids.createdAt,
			updatedAt: schema.dids.updatedAt,
		})
		.from(schema.dids)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.dids.entityId, schema.trustedEntities.id)
		)
		.where(
			and(
				eq(schema.dids.id, id),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!did) {
		return c.json({ error: "DID not found" }, 404);
	}
	return c.json(did);
});

const getByEntityIdRoute = createRoute({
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
				.openapi({
					param: { name: "entityId", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema.extend({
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
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
	},
});

app.use(getByEntityIdRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getByEntityIdRoute, async (c) => {
	const { entityId } = c.req.valid("param");
	const { ecosystemId, id, did, status } = c.req.valid("query");

	// First verify entity belongs to ecosystem
	const [entity] = await db
		.select()
		.from(schema.trustedEntities)
		.where(
			and(
				eq(schema.trustedEntities.id, entityId),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!entity) {
		return c.json({ error: "Entity not found in this ecosystem" }, 404);
	}

	const conditions = [eq(schema.dids.entityId, entityId)];

	if (id) {
		conditions.push(eq(schema.dids.id, id));
	}

	if (did) {
		conditions.push(eq(schema.dids.did, did));
	}

	if (status) {
		conditions.push(eq(schema.dids.status, status));
	}

	const dids = await db
		.select()
		.from(schema.dids)
		.where(and(...conditions));

	return c.json(dids);
});

const updateRoute = createRoute({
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
				.openapi({
					param: { name: "id", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema,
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
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
		404: {
			description: "DID not found with the specified ID",
		},
	},
});

app.use(updateRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(updateRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");

	// Verify DID belongs to an entity in this ecosystem
	const [existingDid] = await db
		.select({
			id: schema.dids.id,
			entityId: schema.dids.entityId,
		})
		.from(schema.dids)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.dids.entityId, schema.trustedEntities.id)
		)
		.where(
			and(
				eq(schema.dids.id, id),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!existingDid) {
		return c.json({ error: "DID not found" }, 404);
	}

	const [updatedDid] = await db
		.update(schema.dids)
		.set({ ...body, updatedAt: new Date() })
		.where(eq(schema.dids.id, id))
		.returning();

	return c.json(updatedDid);
});

const deleteRoute = createRoute({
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
				.openapi({
					param: { name: "id", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema,
	},
	responses: {
		204: {
			description: "DID deleted successfully",
		},
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
		404: {
			description: "DID not found with the specified ID",
		},
	},
});

app.use(deleteRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(deleteRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	// Verify DID belongs to an entity in this ecosystem
	const [existingDid] = await db
		.select({ id: schema.dids.id })
		.from(schema.dids)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.dids.entityId, schema.trustedEntities.id)
		)
		.where(
			and(
				eq(schema.dids.id, id),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!existingDid) {
		return c.json({ error: "DID not found" }, 404);
	}

	await db.delete(schema.dids).where(eq(schema.dids.id, id));
	return c.body(null, 204);
});

export default app;
