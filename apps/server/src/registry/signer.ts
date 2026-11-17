import {
	createPrivateKey,
	createPublicKey,
	generateKeyPairSync,
	sign as cryptoSign,
} from "node:crypto";
import { sqlClient } from "@trust-service/db";
import { b64url, derToP1363, jwkThumbprint, jwsSigningInput } from "./jws";

export type ResponseSigner = {
	readonly kid: string;
	readonly alg: "ES256";
	readonly backend: "openbao" | "local-dev";
	sign(payload: Record<string, unknown>): Promise<string>;
	publicJwk(): Record<string, unknown>;
	isHealthy(): Promise<boolean>;
};

function compactJws(
	signingInput: string,
	signature: Uint8Array,
): string {
	return `${signingInput}.${b64url(signature)}`;
}

type OpenBaoKeyResponse = {
	data?: {
		keys?: Record<string, { public_key?: string }>;
		latest_version?: number;
	};
};

class OpenBaoSigner implements ResponseSigner {
	readonly alg = "ES256" as const;
	readonly backend = "openbao" as const;
	readonly kid: string;
	private readonly address: string;
	private readonly token: string;
	private readonly mount: string;
	private readonly keyName: string;
	private publicKeyJwk: Record<string, unknown>;

	private constructor(
		address: string,
		token: string,
		mount: string,
		keyName: string,
		version: number,
		publicKeyJwk: Record<string, unknown>,
	) {
		this.address = address.replace(/\/$/, "");
		this.token = token;
		this.mount = mount;
		this.keyName = keyName;
		this.kid = `${keyName}-v${version}`;
		this.publicKeyJwk = publicKeyJwk;
	}

	static async create(): Promise<OpenBaoSigner> {
		const address = process.env.OPENBAO_ADDR;
		const token = process.env.OPENBAO_TOKEN;
		if (!address || !token) throw new Error("OPENBAO_ADDR and OPENBAO_TOKEN are required");
		const mount = process.env.OPENBAO_TRANSIT_MOUNT || "transit";
		const keyName = process.env.OPENBAO_SIGNING_KEY || "trust-registry";

		const response = await fetch(`${address}/v1/${mount}/keys/${keyName}`, {
			headers: { "X-Vault-Token": token },
		});
		if (!response.ok) {
			throw new Error(`OpenBao key lookup failed: ${response.status} ${await response.text()}`);
		}
		const body = (await response.json()) as OpenBaoKeyResponse;
		const version = body.data?.latest_version ?? 1;
		const pem = body.data?.keys?.[String(version)]?.public_key;
		if (!pem) throw new Error(`OpenBao key ${keyName} has no public key for v${version}`);
		const jwk = createPublicKey(pem).export({ format: "jwk" }) as Record<string, unknown>;
		return new OpenBaoSigner(address, token, mount, keyName, version, jwk);
	}

	async sign(payload: Record<string, unknown>): Promise<string> {
		const signingInput = jwsSigningInput(payload, this.kid);
		const response = await fetch(
			`${this.address}/v1/${this.mount}/sign/${this.keyName}`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Vault-Token": this.token,
				},
				body: JSON.stringify({ input: Buffer.from(signingInput, "ascii").toString("base64") }),
			},
		);
		if (!response.ok) {
			throw new Error(`OpenBao sign failed: ${response.status} ${await response.text()}`);
		}
		const body = (await response.json()) as { data?: { signature?: string } };
		const encoded = body.data?.signature;
		if (!encoded) throw new Error("OpenBao sign returned no signature");
		const raw = encoded.replace(/^vault:v\d+:/, "");
		const der = Buffer.from(raw, "base64");
		const p1363 = derToP1363(der, 32);
		return compactJws(signingInput, p1363);
	}

	publicJwk(): Record<string, unknown> {
		return { ...this.publicKeyJwk, kid: this.kid, alg: "ES256", use: "sig" };
	}

	async isHealthy(): Promise<boolean> {
		try {
			const response = await fetch(`${this.address}/v1/sys/health`, {
				headers: { "X-Vault-Token": this.token },
			});
			// 200 = initialized/unsealed/standby, 429 = standby, 501 = not initialized,
			// 503 = sealed. Only 200/429 indicate a usable backend.
			return response.ok || response.status === 429;
		} catch {
			return false;
		}
	}
}

export class LocalDevSigner implements ResponseSigner {
	readonly alg = "ES256" as const;
	readonly backend = "local-dev" as const;
	readonly kid: string;
	private readonly privateKey: ReturnType<typeof createPrivateKey>;
	private readonly jwk: Record<string, unknown>;

	constructor() {
		const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
		this.privateKey = privateKey;
		const exported = publicKey.export({ format: "jwk" }) as Record<string, unknown>;
		this.jwk = exported;
		this.kid = `dev-${jwkThumbprint(exported).slice(0, 16)}`;
	}

	async sign(payload: Record<string, unknown>): Promise<string> {
		const signingInput = jwsSigningInput(payload, this.kid);
		const signature = cryptoSign("sha256", Buffer.from(signingInput, "ascii"), {
			key: this.privateKey,
			dsaEncoding: "ieee-p1363",
		});
		return compactJws(signingInput, signature);
	}

	publicJwk(): Record<string, unknown> {
		return { ...this.jwk, kid: this.kid, alg: "ES256", use: "sig" };
	}

	async isHealthy(): Promise<boolean> {
		return true;
	}
}

let instance: ResponseSigner | null = null;

export async function getSigner(): Promise<ResponseSigner> {
	if (instance) return instance;
	if (process.env.OPENBAO_ADDR && process.env.OPENBAO_TOKEN) {
		instance = await OpenBaoSigner.create();
	} else {
		console.warn(
			"[registry] OPENBAO_ADDR/OPENBAO_TOKEN not set — using ephemeral local signing key. " +
				"Do NOT use this in production; signed answers will not survive a restart.",
		);
		instance = new LocalDevSigner();
	}
	await registerSigningKey(instance);
	return instance;
}

async function registerSigningKey(signer: ResponseSigner): Promise<void> {
	try {
		// Retire any previous active key before publishing the current one, so
		// rotation keeps both public keys available in JWKS for the overlap window.
		await sqlClient`
			UPDATE trust_service.registry_signing_keys
			SET status = 'retired', retired_at = now()
			WHERE status = 'active' AND kid <> ${signer.kid}
		`;
		await sqlClient`
			INSERT INTO trust_service.registry_signing_keys (kid, alg, public_jwk, status)
			VALUES (${signer.kid}, ${signer.alg}, ${JSON.stringify(signer.publicJwk())}::jsonb, 'active')
			ON CONFLICT (kid) DO UPDATE SET public_jwk = EXCLUDED.public_jwk, status = 'active'
		`;
	} catch (error) {
		// Non-fatal: JWKS can still be served from the in-memory signer.
		console.error("[registry] failed to persist signing key:", error);
	}
}

export async function getJwks(): Promise<{ keys: Record<string, unknown>[] }> {
	const signer = await getSigner();
	const keys: Record<string, unknown>[] = [signer.publicJwk()];
	try {
		const rows = await sqlClient<{ public_jwk: Record<string, unknown> }[]>`
			SELECT public_jwk FROM trust_service.registry_signing_keys
			WHERE status = 'retired' OR kid <> ${signer.kid}
			ORDER BY created_at DESC LIMIT 8
		`;
		for (const row of rows) keys.push(row.public_jwk);
	} catch {
		// ignore
	}
	return { keys };
}
