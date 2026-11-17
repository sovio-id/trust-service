import { z } from "@hono/zod-openapi";

/** v0.2 registry query parameters (vericred docs/specs/trust-registry.md). */
export const AuthorizationQuerySchema = z.object({
	ecosystem: z.string().min(1).openapi({
		param: { name: "ecosystem", in: "query" },
		example: "edu",
		description: "Ecosystem slug",
	}),
	identifier_type: z.enum(["did", "x509_anchor"]).openapi({
		param: { name: "identifier_type", in: "query" },
		example: "did",
	}),
	identifier: z.string().min(1).openapi({
		param: { name: "identifier", in: "query" },
		example: "did:web:issuer-a.example.edu",
	}),
	action: z.enum(["issue", "verify"]).openapi({
		param: { name: "action", in: "query" },
		example: "issue",
	}),
	format: z.enum(["dc+sd-jwt", "mso_mdoc"]).openapi({
		param: { name: "format", in: "query" },
		example: "dc+sd-jwt",
	}),
	credential_type: z.string().min(1).openapi({
		param: { name: "credential_type", in: "query" },
		example: "DiplomaCredential",
	}),
	at: z.string().datetime({ offset: true }).optional().openapi({
		param: { name: "at", in: "query" },
		example: "2026-11-17T00:00:00Z",
		description: "Evaluation time (RFC 3339). Defaults to now.",
	}),
	"subject.C": z.string().optional().openapi({ param: { name: "subject.C", in: "query" }, example: "US" }),
	"subject.O": z.string().optional().openapi({ param: { name: "subject.O", in: "query" }, example: "Example University" }),
	"subject.OU": z.string().optional().openapi({ param: { name: "subject.OU", in: "query" }, example: "Registrar" }),
	"subject.CN": z.string().optional().openapi({ param: { name: "subject.CN", in: "query" }, example: "issuer.example.edu" }),
});

export const DecisionSchema = z.enum([
	"AUTHORIZED",
	"NOT_FOUND",
	"SUSPENDED",
	"REVOKED",
	"NOT_YET_VALID",
	"EXPIRED",
	"ECOSYSTEM_UNKNOWN",
]);

export const RegistryResultSchema = z.object({
	authorized: z.boolean(),
	decision: DecisionSchema,
	entry_id: z.string().uuid().nullable(),
	entry_version: z.number().int().nullable(),
	entity: z
		.object({
			id: z.string().uuid(),
			kind: z.enum(["issuer", "verifier"]),
			name: z.string(),
		})
		.nullable(),
	valid_from: z.string().datetime().nullable(),
	valid_to: z.string().datetime().nullable(),
});

export const SignedAnswerSchema = z.object({
	query: z.object({
		ecosystem: z.string(),
		identifier_type: z.enum(["did", "x509_anchor"]),
		identifier: z.string(),
		action: z.enum(["issue", "verify"]),
		format: z.enum(["dc+sd-jwt", "mso_mdoc"]),
		credential_type: z.string(),
		at: z.string(),
	}),
	result: RegistryResultSchema,
	iat: z.number().int(),
	exp: z.number().int(),
	jws: z.string(),
});

export const ErrorSchema = z.object({
	error: z.string(),
	message: z.string().optional(),
});

// --- Admin schemas ---

export const CreateEcosystemSchema = z.object({
	slug: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase slug"),
	name: z.string().min(1),
	description: z.string().optional(),
});

export const CreateEntitySchema = z.object({
	ecosystemSlug: z.string().min(1),
	kind: z.enum(["issuer", "verifier"]),
	name: z.string().min(1),
	contact: z.string().optional(),
});

export const CreateIdentifierSchema = z.object({
	entityId: z.string().uuid(),
	type: z.enum(["did", "x509_anchor"]),
	value: z.string().min(1),
	subjectConstraints: z
		.object({
			C: z.string().optional(),
			O: z.string().optional(),
			OU: z.string().optional(),
			CN: z.string().optional(),
		})
		.optional(),
});

export const CreateEntrySchema = z.object({
	entityId: z.string().uuid(),
	ecosystemSlug: z.string().min(1),
	action: z.enum(["issue", "verify"]),
	format: z.enum(["dc+sd-jwt", "mso_mdoc"]),
	credentialType: z.string().min(1),
	validFrom: z.string().datetime().optional(),
	validTo: z.string().datetime().nullable().optional(),
	status: z.enum(["active", "suspended", "revoked"]).optional(),
});

export const UpdateEntryStatusSchema = z.object({
	status: z.enum(["active", "suspended", "revoked"]),
	reason: z.string().optional(),
});

export const AuditQuerySchema = z.object({
	ecosystem: z.string().optional(),
	limit: z.coerce.number().int().min(1).max(200).default(50).optional(),
});
