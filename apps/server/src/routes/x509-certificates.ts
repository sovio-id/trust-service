import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import db, { schema } from "@trust-service/db";
import { eq, asc, count } from "drizzle-orm";

const app = new OpenAPIHono();

// Schemas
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

// Create
const createCertRoute = createRoute({
	method: "post",
	path: "/",
	tags: ["X509 Certificates"],
	summary: "Create a new X.509 certificate",
	description: "Register a new X.509 certificate for a trusted entity. The certificate must be in PEM format and have a valid expiration date in the future.",
	request: {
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
	},
});

app.openapi(createCertRoute, async (c) => {
	const body = c.req.valid("json");
	const [newCert] = await db
		.insert(schema.x509Certificates)
		.values(body)
		.returning();
	return c.json(newCert, 201);
});

// Get all
const getAllRoute = createRoute({
	method: "get",
	path: "/",
	tags: ["X509 Certificates"],
	summary: "Get all X.509 certificates",
	description: "Retrieve a complete list of all registered X.509 certificates in the system.",
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(X509CertificateSchema),
				},
			},
			description: "List of all X.509 certificates retrieved successfully",
		},
	},
});

app.openapi(getAllRoute, async (c) => {
	const certificates = await db
		.select()
		.from(schema.x509Certificates)
		.orderBy(asc(schema.x509Certificates.expiresAt));
	return c.json(certificates);
});

// Get by ID
const getByIdRoute = createRoute({
	method: "get",
	path: "/{id}",
	tags: ["X509 Certificates"],
	summary: "Get X.509 certificate by ID",
	description: "Retrieve a specific X.509 certificate by its unique identifier.",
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
					schema: X509CertificateSchema,
				},
			},
			description: "X.509 certificate found and retrieved successfully",
		},
		404: {
			description: "X.509 certificate not found with the specified ID",
		},
	},
});

app.openapi(getByIdRoute, async (c) => {
	const { id } = c.req.valid("param");
	const [certificate] = await db
		.select()
		.from(schema.x509Certificates)
		.where(eq(schema.x509Certificates.id, id));

	if (!certificate) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}
	return c.json(certificate);
});

// Get all by entity ID with pagination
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
	description: "Retrieve all X.509 certificates associated with a specific trusted entity. Supports pagination with page and limit query parameters, and sorted by expiration date.",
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
	},
});

app.openapi(getByEntityIdRoute, async (c) => {
	const { entityId } = c.req.valid("param");
	const { page, limit } = c.req.valid("query");

	const offset = (page - 1) * limit;

	// Get total count
	const [totalResult] = await db
		.select({ count: count() })
		.from(schema.x509Certificates)
		.where(eq(schema.x509Certificates.entityId, entityId));

	const total = totalResult?.count || 0;

	// Get paginated data sorted by expiresAt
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

// Update
const updateRoute = createRoute({
	method: "put",
	path: "/{id}",
	tags: ["X509 Certificates"],
	summary: "Update an X.509 certificate",
	description: "Update an existing X.509 certificate by its ID. You can update the certificate data, expiration date, or status.",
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
		404: {
			description: "X.509 certificate not found with the specified ID",
		},
	},
});

app.openapi(updateRoute, async (c) => {
	const { id } = c.req.valid("param");
	const body = c.req.valid("json");

	const [updatedCert] = await db
		.update(schema.x509Certificates)
		.set({ ...body, updatedAt: new Date() })
		.where(eq(schema.x509Certificates.id, id))
		.returning();

	if (!updatedCert) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}
	return c.json(updatedCert);
});

// Delete
const deleteRoute = createRoute({
	method: "delete",
	path: "/{id}",
	tags: ["X509 Certificates"],
	summary: "Delete an X.509 certificate",
	description: "Permanently delete an X.509 certificate from the system by its ID.",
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
			description: "X.509 certificate deleted successfully",
		},
		404: {
			description: "X.509 certificate not found with the specified ID",
		},
	},
});

app.openapi(deleteRoute, async (c) => {
	const { id } = c.req.valid("param");
	const [deleted] = await db
		.delete(schema.x509Certificates)
		.where(eq(schema.x509Certificates.id, id))
		.returning();

	if (!deleted) {
		return c.json({ error: "X509 certificate not found" }, 404);
	}
	return c.body(null, 204);
});

export default app;
