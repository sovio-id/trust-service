import { z } from "@hono/zod-openapi";

export const EcosystemIdQuerySchema = z.object({
	ecosystemId: z
		.string()
		.min(1, "Ecosystem ID is required")
		.openapi({
			param: { name: "ecosystemId", in: "query" },
			example: "8daf616f-d795-49bd-b5c1-f6e400c406af",
		}),
});

export const DidStatusSchema = z.enum(["active", "inactive"]);

export const DidSchema = z.object({
	id: z.string().uuid(),
	did: z.string(),
	status: DidStatusSchema,
	entityId: z.string().uuid(),
	createdAt: z.date(),
	updatedAt: z.date(),
	createdBy: z.string(),
	updatedBy: z.string(),
});

export const AddDidSchema = z.object({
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

export const UpdateDidSchema = AddDidSchema.partial().omit({ entityId: true });

export const CheckDidQuerySchema = z.object({
	did: z
		.string()
		.min(1, "DID is required")
		.regex(/^did:[a-z0-9]+:[a-zA-Z0-9.\-:_]+$/, "Invalid DID format. Must follow the pattern 'did:method:identifier'")
		.openapi({ param: { name: "did", in: "query" }, example: "did:example:123456789abcdefghi" }),
	ecosystemId: z
		.string()
		.uuid("ecosystemId must be a valid UUID")
		.optional()
		.openapi({ param: { name: "ecosystemId", in: "query" }, example: "8daf616f-d795-49bd-b5c1-f6e400c406af" }),
});

export const VerifyDidSchema = z.object({
	did: z
		.string()
		.min(1, "DID is required")
		.regex(/^did:[a-z0-9]+:[a-zA-Z0-9.\-:_]+$/, "Invalid DID format. Must follow the pattern 'did:method:identifier'")
		.openapi({ example: "did:example:123456789abcdefghi" }),
	tenantId: z
		.string()
		.uuid("tenantId must be a valid UUID")
		.optional()
		.openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
});
