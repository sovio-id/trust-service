// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { z } from "@hono/zod-openapi";

/**
 * A DID as defined by the W3C DID Core ABNF:
 *   did                = "did:" method-name ":" method-specific-id
 *   method-name        = 1*method-char            ; %x61-7A / DIGIT
 *   method-specific-id = *( *idchar ":" ) 1*idchar
 *   idchar             = ALPHA / DIGIT / "." / "-" / "_" / pct-encoded
 *   pct-encoded        = "%" HEXDIG HEXDIG
 * A "%" must be followed by two hex digits, and the identifier must not end with ":".
 */
const IDCHAR = "(?:[A-Za-z0-9._-]|%[0-9A-Fa-f]{2})";
export const DID_PATTERN = new RegExp(`^did:[a-z0-9]+:(?:${IDCHAR}*:)*${IDCHAR}+$`);
const DID_FORMAT_MESSAGE =
	"Invalid DID format. Must follow the pattern 'did:method:identifier' (W3C DID Core); '%' must start a percent-encoded octet such as '%3A'";

/**
 * Canonical form used for storage and matching: percent-encoded octets with upper-case hex digits
 * (RFC 3986 section 6.2.2.1), so "did:web:host%3a8443" and "did:web:host%3A8443" are the same DID.
 * Nothing is decoded: "%3A" and ":" stay different, as they are different DIDs.
 */
export function normalizeDid(did: string): string {
	return did.replace(/%[0-9a-fA-F]{2}/g, (octet) => octet.toUpperCase());
}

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
		.regex(DID_PATTERN, DID_FORMAT_MESSAGE)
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
		.regex(DID_PATTERN, DID_FORMAT_MESSAGE)
		.openapi({
			param: {
				name: "did",
				in: "query",
				description:
					"The DID, URL-encoded as a query value (encodeURIComponent): a DID that contains '%' must send it as '%25', " +
					"e.g. did:web:localhost%3A8443 is sent as did=did%3Aweb%3Alocalhost%253A8443 (or did=did:web:localhost%253A8443).",
			},
			example: "did:example:123456789abcdefghi",
		}),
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
		.regex(DID_PATTERN, DID_FORMAT_MESSAGE)
		.openapi({ example: "did:example:123456789abcdefghi" }),
	tenantId: z
		.string()
		.uuid("tenantId must be a valid UUID")
		.optional()
		.openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
});
