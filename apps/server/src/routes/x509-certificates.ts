import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import db, { schema } from "@trust-service/db";
import { eq, and, asc, count, inArray } from "drizzle-orm";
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

const CertificateStatusSchema = z.enum(["active", "inactive"]);

const X509CertificateSchema = z.object({
	id: z.string().uuid(),
	certificateData: z.string(),
	expiresAt: z.date(),
	status: CertificateStatusSchema,
	entityId: z.string().uuid(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

const CreateX509CertificateSchema = z.object({
	certificateData: z
		.string()
		.min(1, "Certificate data is required")
		.regex(
			/^-----BEGIN CERTIFICATE-----[\s\S]*-----END CERTIFICATE-----$/,
			"Invalid certificate format. Must be a valid PEM-encoded X.509 certificate"
		)
		.openapi({ example: "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----" }),
	expiresAt: z.coerce
		.date()
		.refine((date) => date > new Date(), {
			message: "Certificate expiration date must be in the future",
		})
		.openapi({ example: "2025-12-31T23:59:59.000Z" }),
	status: CertificateStatusSchema.optional().default("active").openapi({ example: "active" }),
	entityId: z
		.string()
		.uuid("Invalid entity ID format. Must be a valid UUID")
		.openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
});

const UpdateX509CertificateSchema = CreateX509CertificateSchema.partial().omit({
	entityId: true,
});

const createCertRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["X509 Certificates"],
	summary: "Create a new X.509 certificate",
	description: "Register a new X.509 certificate for a trusted entity. Requires ecosystem lead role.",
	request: {
		query: EcosystemIdQuerySchema,
		body: {
			content: {
				"application/json": {
					schema: CreateX509CertificateSchema,
				},
			},
			description: "X.509 certificate registration details",
			required: true,
		},
	},
	responses: {
		201: {
			content: {
				"application/json": {
					schema: X509CertificateSchema,
				},
			},
			description: "X.509 certificate created successfully",
		},
		400: {
			description: "Bad request - Invalid certificate format or validation error",
		},
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
	},
});

app.use(createCertRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(createCertRoute, async (c) => {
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

	const [newCert] = await db
		.insert(schema.x509Certificates)
		.values(body)
		.returning();
	return c.json(newCert, 201);
});

const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["X509 Certificates"],
	summary: "Get all X.509 certificates",
	description: "Retrieve all X.509 certificates for entities in the specified ecosystem. Requires ecosystem member role.",
	request: {
		query: EcosystemIdQuerySchema,
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(X509CertificateSchema),
				},
			},
			description: "List of all X.509 certificates retrieved successfully",
		},
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
	},
});

app.use(getAllRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getAllRoute, async (c) => {
	const { ecosystemId } = c.req.valid("query");

	const certificates = await db
		.select({
			id: schema.x509Certificates.id,
			certificateData: schema.x509Certificates.certificateData,
			expiresAt: schema.x509Certificates.expiresAt,
			status: schema.x509Certificates.status,
			entityId: schema.x509Certificates.entityId,
			createdAt: schema.x509Certificates.createdAt,
			updatedAt: schema.x509Certificates.updatedAt,
		})
		.from(schema.x509Certificates)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.x509Certificates.entityId, schema.trustedEntities.id)
		)
		.where(eq(schema.trustedEntities.ecosystemId, ecosystemId))
		.orderBy(asc(schema.x509Certificates.expiresAt));

	return c.json(certificates);
});

const getByIdRoute = createRoute({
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
					schema: X509CertificateSchema,
				},
			},
			description: "X.509 certificate found and retrieved successfully",
		},
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
		404: {
			description: "X.509 certificate not found with the specified ID",
		},
	},
});

app.use(getByIdRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getByIdRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	const [certificate] = await db
		.select({
			id: schema.x509Certificates.id,
			certificateData: schema.x509Certificates.certificateData,
			expiresAt: schema.x509Certificates.expiresAt,
			status: schema.x509Certificates.status,
			entityId: schema.x509Certificates.entityId,
			createdAt: schema.x509Certificates.createdAt,
			updatedAt: schema.x509Certificates.updatedAt,
		})
		.from(schema.x509Certificates)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.x509Certificates.entityId, schema.trustedEntities.id)
		)
		.where(
			and(
				eq(schema.x509Certificates.id, id),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!certificate) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}
	return c.json(certificate);
});

const PaginatedX509ResponseSchema = z.object({
	data: z.array(X509CertificateSchema),
	pagination: z.object({
		page: z.number(),
		limit: z.number(),
		total: z.number(),
		totalPages: z.number(),
	}),
});

const getByEntityIdRoute = createRoute({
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
				.openapi({
					param: { name: "entityId", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema.extend({
			page: z.coerce.number().int().min(1).optional().default(1).openapi({ example: 1 }),
			limit: z.coerce.number().int().min(1).max(100).optional().default(10).openapi({ example: 10 }),
		}),
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: PaginatedX509ResponseSchema,
				},
			},
			description: "Paginated list of X.509 certificates for the entity retrieved successfully",
		},
		403: {
			description: "Forbidden - User is not a member of the ecosystem",
		},
		404: {
			description: "Entity not found in this ecosystem",
		},
	},
});

app.use(getByEntityIdRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getByEntityIdRoute, async (c) => {
	const { entityId } = c.req.valid("param");
	const { ecosystemId, page, limit } = c.req.valid("query");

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

	const offset = (page - 1) * limit;

	const [totalResult] = await db
		.select({ count: count() })
		.from(schema.x509Certificates)
		.where(eq(schema.x509Certificates.entityId, entityId));

	const total = totalResult?.count || 0;

	const certificates = await db
		.select()
		.from(schema.x509Certificates)
		.where(eq(schema.x509Certificates.entityId, entityId))
		.orderBy(asc(schema.x509Certificates.expiresAt))
		.limit(limit)
		.offset(offset);

	return c.json({
		data: certificates,
		pagination: {
			page,
			limit,
			total,
			totalPages: Math.ceil(total / limit),
		},
	});
});

const updateRoute = createRoute({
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
				.openapi({
					param: { name: "id", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema,
		body: {
			content: {
				"application/json": {
					schema: UpdateX509CertificateSchema,
				},
			},
			description: "Updated X.509 certificate details",
			required: true,
		},
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: X509CertificateSchema,
				},
			},
			description: "X.509 certificate updated successfully",
		},
		400: {
			description: "Bad request - Invalid certificate format or validation error",
		},
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
		404: {
			description: "X.509 certificate not found with the specified ID",
		},
	},
});

app.use(updateRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(updateRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");
	const body = c.req.valid("json");

	// Verify certificate belongs to an entity in this ecosystem
	const [existingCert] = await db
		.select({
			id: schema.x509Certificates.id,
			entityId: schema.x509Certificates.entityId,
		})
		.from(schema.x509Certificates)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.x509Certificates.entityId, schema.trustedEntities.id)
		)
		.where(
			and(
				eq(schema.x509Certificates.id, id),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!existingCert) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}

	const [updatedCert] = await db
		.update(schema.x509Certificates)
		.set({ ...body, updatedAt: new Date() })
		.where(eq(schema.x509Certificates.id, id))
		.returning();

	return c.json(updatedCert);
});

const deleteRoute = createRoute({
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
				.openapi({
					param: { name: "id", in: "path" },
					example: "550e8400-e29b-41d4-a716-446655440000",
				}),
		}),
		query: EcosystemIdQuerySchema,
	},
	responses: {
		204: {
			description: "X.509 certificate deleted successfully",
		},
		403: {
			description: "Forbidden - User is not a lead of the ecosystem",
		},
		404: {
			description: "X.509 certificate not found with the specified ID",
		},
	},
});

app.use(deleteRoute.getRoutingPath(), requireEcosystemLead);
app.openapi(deleteRoute, async (c) => {
	const { id } = c.req.valid("param");
	const { ecosystemId } = c.req.valid("query");

	// Verify certificate belongs to an entity in this ecosystem
	const [existingCert] = await db
		.select({ id: schema.x509Certificates.id })
		.from(schema.x509Certificates)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.x509Certificates.entityId, schema.trustedEntities.id)
		)
		.where(
			and(
				eq(schema.x509Certificates.id, id),
				eq(schema.trustedEntities.ecosystemId, ecosystemId)
			)
		);

	if (!existingCert) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}

	await db.delete(schema.x509Certificates).where(eq(schema.x509Certificates.id, id));
	return c.body(null, 204);
});

// GET /ecosystems - Fetch certificates by multiple ecosystem IDs
const getByEcosystemIdsRoute = createRoute({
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
			content: {
				"application/json": {
					schema: z.array(X509CertificateSchema),
				},
			},
			description: "List of X.509 certificates across specified ecosystems",
		},
		400: {
			description: "Bad request - ecosystemIds is required",
		},
	},
});

app.openapi(getByEcosystemIdsRoute, async (c) => {
	const { ecosystemIds } = c.req.valid("query");
	const ids = ecosystemIds.split(",").map((id) => id.trim());

	const certificates = await db
		.select({
			id: schema.x509Certificates.id,
			certificateData: schema.x509Certificates.certificateData,
			expiresAt: schema.x509Certificates.expiresAt,
			status: schema.x509Certificates.status,
			entityId: schema.x509Certificates.entityId,
			createdAt: schema.x509Certificates.createdAt,
			updatedAt: schema.x509Certificates.updatedAt,
		})
		.from(schema.x509Certificates)
		.innerJoin(
			schema.trustedEntities,
			eq(schema.x509Certificates.entityId, schema.trustedEntities.id)
		)
		.where(inArray(schema.trustedEntities.ecosystemId, ids))
		.orderBy(asc(schema.x509Certificates.expiresAt));

	return c.json(certificates);
});

// POST /verify - Verify if an X.509 certificate exists
const verifyCertRoute = createRoute({
	method: "post",
	path: "/verify",
	tags: ["X509 Certificates"],
	summary: "Verify an X.509 certificate",
	description: "Check if an X.509 certificate exists in the specified ecosystems. If ecosystemIds is not provided, checks against all certificates in the system.",
	request: {
		body: {
			content: {
				"application/json": {
					schema: z.object({
						certificateData: z
							.string()
							.min(1, "Certificate data is required")
							.openapi({ example: "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----" }),
						ecosystemIds: z
							.array(z.string())
							.optional()
							.openapi({ example: ["8daf616f-d795-49bd-b5c1-f6e400c406af"] }),
					}),
				},
			},
			description: "Certificate data and optional ecosystem IDs to verify against",
			required: true,
		},
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.object({
						verified: z.boolean(),
					}),
				},
			},
			description: "Verification result",
		},
	},
});

app.openapi(verifyCertRoute, async (c) => {
	const { certificateData, ecosystemIds } = c.req.valid("json");

	let certificates;

	if (ecosystemIds && ecosystemIds.length > 0) {
		// Check within specified ecosystems
		certificates = await db
			.select({ id: schema.x509Certificates.id })
			.from(schema.x509Certificates)
			.innerJoin(
				schema.trustedEntities,
				eq(schema.x509Certificates.entityId, schema.trustedEntities.id)
			)
			.where(
				and(
					eq(schema.x509Certificates.certificateData, certificateData),
					inArray(schema.trustedEntities.ecosystemId, ecosystemIds)
				)
			)
			.limit(1);
	} else {
		// Check against all certificates
		certificates = await db
			.select({ id: schema.x509Certificates.id })
			.from(schema.x509Certificates)
			.where(eq(schema.x509Certificates.certificateData, certificateData))
			.limit(1);
	}

	return c.json({ verified: certificates.length > 0 });
});

export default app;
