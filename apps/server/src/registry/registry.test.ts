import { describe, expect, it } from "bun:test";
import { createHash, generateKeyPairSync, sign, verify } from "node:crypto";
import { compactVerify, importJWK } from "jose";
import { decideEntry, resolveDecision, subjectMatches, type MatchedEntry } from "./decision";
import { derToP1363 } from "./jws";
import { LocalDevSigner } from "./signer";

function entry(overrides: Partial<MatchedEntry> = {}): MatchedEntry {
	return {
		id: "11111111-1111-4111-8111-111111111111",
		version: 1,
		entityId: "22222222-2222-4222-8222-222222222222",
		entityKind: "issuer",
		entityName: "Issuer A",
		status: "active",
		validFrom: new Date("2020-01-01T00:00:00Z"),
		validTo: null,
		constraints: null,
		...overrides,
	};
}

const at = new Date("2026-11-17T00:00:00Z");

describe("v0.2 decision logic", () => {
	it("authorizes an active, in-date entry", () => {
		expect(decideEntry(entry(), at)).toBe("AUTHORIZED");
		expect(resolveDecision(true, [entry()], at).decision).toBe("AUTHORIZED");
	});

	it("returns NOT_FOUND for no matching entries", () => {
		expect(resolveDecision(true, [], at).decision).toBe("NOT_FOUND");
	});

	it("returns ECOSYSTEM_UNKNOWN for unknown ecosystem", () => {
		expect(resolveDecision(false, [entry()], at).decision).toBe("ECOSYSTEM_UNKNOWN");
	});

	it("maps suspended, revoked, expired and not-yet-valid entries", () => {
		expect(decideEntry(entry({ status: "suspended" }), at)).toBe("SUSPENDED");
		expect(decideEntry(entry({ status: "revoked" }), at)).toBe("REVOKED");
		expect(decideEntry(entry({ validTo: new Date("2024-01-01T00:00:00Z") }), at)).toBe("EXPIRED");
		expect(decideEntry(entry({ validFrom: new Date("2099-01-01T00:00:00Z") }), at)).toBe("NOT_YET_VALID");
	});

	it("fails closed: revoked beats suspended beats authorized", () => {
		const outcome = resolveDecision(
			true,
			[entry(), entry({ status: "suspended", id: "s" }), entry({ status: "revoked", id: "r" })],
			at,
		);
		expect(outcome.decision).toBe("REVOKED");
		expect(outcome.entry?.id).toBe("r");
	});

	it("matches subject constraints and rejects a mismatch", () => {
		const constrained = entry({ constraints: { C: "US", O: "Example University" } });
		expect(subjectMatches({ C: "US", O: "Example University" }, constrained.constraints)).toBe(true);
		expect(subjectMatches({ C: "GB", O: "Example University" }, constrained.constraints)).toBe(false);
		expect(resolveDecision(true, [constrained], at, { C: "GB" }).decision).toBe("NOT_FOUND");
	});
});

describe("ES256 signing", () => {
	it("converts DER signatures to P1363 correctly", () => {
		const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
		const payload = Buffer.from("hello");
		const der = sign("sha256", payload, { key: privateKey, dsaEncoding: "der" });
		const converted = derToP1363(der);
		expect(converted.length).toBe(64);
		// ECDSA signatures are randomized: verify rather than compare bytes.
		expect(verify("sha256", payload, { key: publicKey, dsaEncoding: "ieee-p1363" }, converted)).toBe(true);
	});

	it("produces a verifiable compact JWS with the expected payload", async () => {
		const signer = new LocalDevSigner();
		const payload = {
			iss: "trust-registry",
			iat: 1_800_000_000,
			exp: 1_800_000_300,
			query: { ecosystem: "edu" },
			result: { authorized: true, decision: "AUTHORIZED" },
		};
		const jws = await signer.sign(payload);
		const key = await importJWK(signer.publicJwk(), "ES256");
		const { payload: verified, protectedHeader } = await compactVerify(jws, key);
		expect(protectedHeader.alg).toBe("ES256");
		expect(protectedHeader.kid).toBe(signer.kid);
		expect(JSON.parse(new TextDecoder().decode(verified))).toEqual(payload);
	});

	it("stable kid is derived from the JWK thumbprint", () => {
		const signer = new LocalDevSigner();
		const expected = createHash("sha256")
			.update(
				JSON.stringify({
					crv: signer.publicJwk().crv,
					kty: signer.publicJwk().kty,
					x: signer.publicJwk().x,
					y: signer.publicJwk().y,
				}),
			)
			.digest("base64url")
			.slice(0, 16);
		expect(signer.kid).toBe(`dev-${expected}`);
	});
});
