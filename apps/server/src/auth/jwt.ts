import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import * as jose from "jose";
import type { AuthUser, JwtPayload, CredeblRole } from "./types";

const jwksCache = new Map<string, jose.JWTVerifyGetKey>();

function getJwksKeySet(issuerUrl: string): jose.JWTVerifyGetKey {
	if (jwksCache.has(issuerUrl)) {
		return jwksCache.get(issuerUrl)!;
	}

	const jwksUrl = new URL(`${issuerUrl}/protocol/openid-connect/certs`);

	const keySet = jose.createRemoteJWKSet(jwksUrl, {
		cooldownDuration: 30000,
		cacheMaxAge: 600000,
	});

	jwksCache.set(issuerUrl, keySet);
	return keySet;
}

function extractRoles(payload: JwtPayload): CredeblRole[] {
	const roles = new Set<string>();

	if (payload.realm_access?.roles) {
		for (const role of payload.realm_access.roles) {
			roles.add(role);
		}
	}

	if (payload.resource_access) {
		for (const client of Object.values(payload.resource_access)) {
			if (client.roles) {
				for (const role of client.roles) {
					roles.add(role);
				}
			}
		}
	}

	const validRoles: CredeblRole[] = [
		"owner",
		"super_admin",
		"admin",
		"issuer",
		"verifier",
		"holder",
		"member",
		"platform_admin",
	];

	return Array.from(roles).filter((role): role is CredeblRole =>
		validRoles.includes(role as CredeblRole)
	);
}

export const jwtAuth = createMiddleware(async (c, next) => {
	const authHeader = c.req.header("Authorization");

	if (!authHeader) {
		throw new HTTPException(401, {
			message: "Authorization header is required",
		});
	}

	const parts = authHeader.split(" ");
	if (parts.length !== 2 || parts[0] !== "Bearer") {
		throw new HTTPException(401, {
			message: "Invalid authorization header format. Expected: Bearer <token>",
		});
	}

	const token = parts[1]!;

	const keycloakUrl = process.env.KEYCLOAK_URL;
	const keycloakRealm = process.env.KEYCLOAK_REALM;

	if (!keycloakUrl || !keycloakRealm) {
		throw new HTTPException(500, {
			message: "Server configuration error: Keycloak settings not configured",
		});
	}

	const expectedIssuer = `${keycloakUrl}/realms/${keycloakRealm}`;

	try {
		const unverified = jose.decodeJwt(token) as JwtPayload;

		if (unverified.iss !== expectedIssuer) {
			throw new HTTPException(401, {
				message: `Invalid token issuer. Expected: ${expectedIssuer}`,
			});
		}

		const jwks = getJwksKeySet(expectedIssuer);

		const { payload } = await jose.jwtVerify(token, jwks, {
			issuer: expectedIssuer,
			algorithms: ["RS256"],
		});

		const jwtPayload = payload as unknown as JwtPayload;

		const user: AuthUser = {
			id: jwtPayload.sub,
			email: jwtPayload.email,
			name: jwtPayload.name || jwtPayload.preferred_username,
			roles: extractRoles(jwtPayload),
			clientRoles: jwtPayload.resource_access || {},
			ecosystemAccess: jwtPayload.ecosystem_access || {},
			sessionId: jwtPayload.sid,
			rawPayload: jwtPayload,
		};

		c.set("user", user);

		await next();
	} catch (error) {
		if (error instanceof HTTPException) {
			throw error;
		}

		if (error instanceof jose.errors.JWTExpired) {
			throw new HTTPException(401, {
				message: "Token has expired",
			});
		}

		if (error instanceof jose.errors.JWTClaimValidationFailed) {
			throw new HTTPException(401, {
				message: `Token validation failed: ${error.message}`,
			});
		}

		if (error instanceof jose.errors.JWSSignatureVerificationFailed) {
			throw new HTTPException(401, {
				message: "Invalid token signature",
			});
		}

		console.error("JWT verification error:", error);
		throw new HTTPException(401, {
			message: "Invalid or malformed token",
		});
	}
});

export const optionalJwtAuth = createMiddleware(async (c, next) => {
	const authHeader = c.req.header("Authorization");

	if (!authHeader) {
		await next();
		return;
	}

	return jwtAuth(c, next);
});
