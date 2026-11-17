import { createHash } from "node:crypto";

export function b64url(input: Uint8Array | string): string {
	const bytes = typeof input === "string" ? Buffer.from(input, "utf8") : Buffer.from(input);
	return bytes.toString("base64url");
}

/** JWS signing input: base64url(header) || "." || base64url(payload). */
export function jwsSigningInput(payload: Record<string, unknown>, kid: string): string {
	const header = b64url(JSON.stringify({ alg: "ES256", kid, typ: "JWT" }));
	return `${header}.${b64url(JSON.stringify(payload))}`;
}

/** Convert a DER-encoded ECDSA signature (SEQUENCE{r,s}) to raw r||s (P1363). */
export function derToP1363(der: Uint8Array, coordinateLength = 32): Uint8Array {
	let offset = 0;
	if (der[offset] !== 0x30) throw new Error("Invalid DER signature: expected SEQUENCE");
	offset += 1;
	// Length (support short and one-byte long form, sufficient for P-256/P-384).
	let length = der[offset++]!;
	if (length & 0x80) {
		const extra = length & 0x7f;
		length = 0;
		for (let i = 0; i < extra; i++) length = (length << 8) | der[offset++]!;
	}
	const end = offset + length;
	if (end > der.length) throw new Error("Invalid DER signature: truncated SEQUENCE");

	const readInt = (): Buffer => {
		if (der[offset] !== 0x02) throw new Error("Invalid DER signature: expected INTEGER");
		offset += 1;
		let len = der[offset++]!;
		if (len & 0x80) {
			const extra = len & 0x7f;
			len = 0;
			for (let i = 0; i < extra; i++) len = (len << 8) | der[offset++]!;
		}
		const value = Buffer.from(der.slice(offset, offset + len));
		offset += len;
		return value;
	};

	const r = readInt();
	const s = readInt();
	const pad = (value: Buffer): Buffer => {
		let bytes = value;
		while (bytes.length > 1 && bytes[0] === 0) bytes = bytes.subarray(1);
		if (bytes.length > coordinateLength) {
			throw new Error("Invalid DER signature: integer too large");
		}
		const out = Buffer.alloc(coordinateLength);
		bytes.copy(out, coordinateLength - bytes.length);
		return out;
	};

	return Buffer.concat([pad(r), pad(s)]);
}

/** RFC 7638 JWK thumbprint — used as a stable kid for locally generated keys. */
export function jwkThumbprint(jwk: Record<string, unknown>): string {
	const canonical = JSON.stringify({
		crv: jwk.crv,
		kty: jwk.kty,
		x: jwk.x,
		y: jwk.y,
	});
	return createHash("sha256").update(canonical).digest("base64url");
}
