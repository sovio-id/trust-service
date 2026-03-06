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

export const RoleSchema = z.enum(["issuer", "verifier", "holder", "endorser"]);
export const StatusSchema = z.enum(["active", "inactive", "suspended"]);

export const TrustedEntitySchema = z.object({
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
	createdBy: z.string(),
	updatedBy: z.string(),
});

export const TrustedEntityByCodeSchema = z.object({
	name: z.string(),
	serviceEndpoint: z.string(),
	consentRevocationEndpoint: z.string().nullable(),
});

export const AddTrustedEntitySchema = z.object({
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
		.uuid("Organization ID must be a valid UUID")
		.optional()
		.openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
	isExternal: z
		.boolean()
		.optional()
		.default(false)
		.openapi({ example: false }),
});

export const UpdateTrustedEntitySchema = AddTrustedEntitySchema.partial();
