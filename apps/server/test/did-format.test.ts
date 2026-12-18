// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, test } from "bun:test";
import { AddDidSchema, CheckDidQuerySchema, DID_PATTERN, normalizeDid } from "../src/routes/dids/schemas";

describe("DID format (W3C DID Core ABNF)", () => {
	test.each([
		"did:example:123456789abcdefghi",
		"did:web:example.com",
		"did:web:example.com:user:alice",
		"did:web:localhost%3A8443",
		"did:web:localhost%3a8443:path",
		"did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK",
		"did:example:a::b",
		"did:example:under_score-dash.dot",
	])("accepts %s", (did) => {
		expect(DID_PATTERN.test(did)).toBe(true);
	});

	test.each([
		"not-a-did",
		"did:web:",
		"did:web:example.com:",
		"did:Web:example.com",
		"did::example.com",
		"did:web:100%",
		"did:web:host%3",
		"did:web:host%3G8443",
		"did:web:host%%3A",
		"did:web:host/path",
		"did:web:host?query",
		"did:web:host#fragment",
		"did:web:ex ample.com",
	])("rejects %s", (did) => {
		expect(DID_PATTERN.test(did)).toBe(false);
	});

	test("add and check schemas use the same rule", () => {
		const entityId = "550e8400-e29b-41d4-a716-446655440000";
		expect(AddDidSchema.safeParse({ did: "did:web:localhost%3A8443", entityId }).success).toBe(true);
		expect(AddDidSchema.safeParse({ did: "did:web:localhost%", entityId }).success).toBe(false);
		expect(CheckDidQuerySchema.safeParse({ did: "did:web:localhost%3A8443" }).success).toBe(true);
		expect(CheckDidQuerySchema.safeParse({ did: "did:web:localhost%zz" }).success).toBe(false);
	});

	test("normalizeDid upper-cases percent-encoded octets and decodes nothing", () => {
		expect(normalizeDid("did:web:localhost%3a8443")).toBe("did:web:localhost%3A8443");
		expect(normalizeDid("did:web:a%2fb%3Ac")).toBe("did:web:a%2Fb%3Ac");
		expect(normalizeDid("did:web:Example.com")).toBe("did:web:Example.com");
	});
});
