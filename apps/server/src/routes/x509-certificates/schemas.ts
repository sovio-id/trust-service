// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { z } from "@hono/zod-openapi";

export const EcosystemIdsQuerySchema = z.object({
	ecosystemIds: z
		.string()
		.optional()
		.openapi({
			param: { name: "ecosystemIds", in: "query" },
			example: "8daf616f-d795-49bd-b5c1-f6e400c406af,36b23b03-ecce-4ac6-8360-a40098706442",
		}),
});

export const EcosystemIdQuerySchema = z.object({
	ecosystemId: z
		.string()
		.min(1, "Ecosystem ID is required")
		.openapi({
			param: { name: "ecosystemId", in: "query" },
			example: "8daf616f-d795-49bd-b5c1-f6e400c406af",
		}),
});

export const OrgIdParamSchema = z.object({
	orgId: z
		.string()
		.uuid("Organization ID must be a valid UUID")
		.openapi({
			param: { name: "orgId", in: "path" },
			example: "550e8400-e29b-41d4-a716-446655440000",
		}),
});

export const CertificateStatusSchema = z.enum(["active", "inactive"]);

export const X509CertificateSchema = z.object({
	id: z.string().uuid(),
	certificateData: z.string(),
	status: CertificateStatusSchema,
	entityId: z.string().uuid(),
	createdAt: z.date(),
	updatedAt: z.date(),
	createdBy: z.string(),
	updatedBy: z.string(),
});

export const PaginatedX509ResponseSchema = z.object({
	data: z.array(X509CertificateSchema),
	pagination: z.object({
		page: z.number(),
		limit: z.number(),
		total: z.number(),
		totalPages: z.number(),
	}),
});

export const AddX509CertificateSchema = z.object({
	certificateData: z
		.string()
		.min(1, "Certificate data is required")
		// .regex(
		// 	/^-----BEGIN CERTIFICATE-----[\s\S]*-----END CERTIFICATE-----$/,
		// 	"Invalid certificate format. Must be a valid PEM-encoded X.509 certificate"
		// )
		.openapi({ example: "MIICZjCCAgugAw.........J48UoOHqC6ey3Vmyarmy9B+Qtkls3bzYkvZ" }),
	status: CertificateStatusSchema.optional().default("active").openapi({ example: "active" }),
	entityId: z
		.string()
		.uuid("Invalid entity ID format. Must be a valid UUID")
		.openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
});

export const UpdateX509CertificateSchema = AddX509CertificateSchema.partial().omit({ entityId: true });

export const MatchCertsSchema = z.object({
	x509: z
		.array(z.string().min(1))
		.min(1, "At least one certificate is required")
		.openapi({ example: ["MIICiz..."] }),
	tenantId: z
		.string()
		.uuid("tenantId must be a valid UUID")
		.optional()
		.openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
});

export const VerifyCertificateSchema = z.object({
	certificateData: z
		.string()
		.min(1, "Certificate data is required")
		.openapi({ example: "MIICZjCCAgugAw.........J48UoOHqC6ey3Vmyarmy9B+Qtkls3bzYkvZ" }),
	ecosystemIds: z
		.array(z.string())
		.optional()
		.openapi({ example: ["8daf616f-d795-49bd-b5c1-f6e400c406af"] }),
});
