// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, test } from "bun:test";
import { normaliseCertificate, parseCertificate } from "../src/routes/x509-certificates/certificate";

// self-signed P-256 certificate (CN=Trust Service Unit Test), valid for 100 years
const CERT =
	"MIIBNjCB3AIJANbfJ/ljs/SgMAoGCCqGSM49BAMCMCIxIDAeBgNVBAMMF1RydXN0IFNlcnZpY2UgVW5pdCBUZXN0MCAXDTI2MTIwOTA5Mzk0N1oYDzIxMjYxMTE1MDkzOTQ3WjAiMSAwHgYDVQQDDBdUcnVzdCBTZXJ2aWNlIFVuaXQgVGVzdDBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABPtXnSkB53irDK9cID/qhu3rNy4EPGIYq4S0no6j3afZrTkFbgGwAmlfr0Te5GaxF7LPWpwsTchTRVcgEjkwWQYwCgYIKoZIzj0EAwIDSQAwRgIhAK0CW6ViiAvaNPn5ilJqw/gblUefMfKcmviMmhIH467sAiEAj5DDR1vtp67lRa0YVQ9VZ8ho02nrBXs/gpVUCimGyxI=";

describe("normaliseCertificate", () => {
	test("removes spaces, tabs and line breaks", () => {
		expect(normaliseCertificate(" AB\nCD\t EF\r\n")).toBe("ABCDEF");
	});
});

describe("parseCertificate", () => {
	test("decodes a base64 DER certificate and returns its expiry", () => {
		const parsed = parseCertificate(CERT);
		expect(parsed).not.toBeNull();
		expect(parsed?.certificateData).toBe(CERT);
		expect(parsed!.expiresAt.getTime()).toBeGreaterThan(Date.now());
	});

	test("accepts the same certificate wrapped over several lines", () => {
		const wrapped = CERT.match(/.{1,64}/g)!.join("\n");
		expect(parseCertificate(wrapped)?.certificateData).toBe(CERT);
	});

	test("returns null for garbage and for an empty string", () => {
		expect(parseCertificate("AAAA")).toBeNull();
		expect(parseCertificate("not a certificate")).toBeNull();
		expect(parseCertificate("   ")).toBeNull();
	});
});

describe("parseCertificate with PEM", () => {
	test("accepts a PEM block and stores the bare base64 body", () => {
		const pem = `-----BEGIN CERTIFICATE-----\n${CERT.match(/.{1,64}/g)!.join("\n")}\n-----END CERTIFICATE-----`;
		expect(parseCertificate(pem)?.certificateData).toBe(CERT);
	});
});
