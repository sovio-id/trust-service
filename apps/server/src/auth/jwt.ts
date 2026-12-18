// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { createMiddleware } from "hono/factory";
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
		return c.json({ error: "Authorization header is required" }, 401);
	}

	const parts = authHeader.split(" ");
	if (parts.length !== 2 || parts[0] !== "Bearer") {
		return c.json({ error: "Invalid authorization header format. Expected: Bearer <token>" }, 401);
	}

	const token = parts[1]!;

	const keycloakUrl = process.env.KEYCLOAK_URL;
	const keycloakRealm = process.env.KEYCLOAK_REALM;

	if (!keycloakUrl || !keycloakRealm) {
		return c.json({ error: "Server configuration error: Keycloak settings not configured" }, 500);
	}

	const expectedIssuer = `${keycloakUrl}/realms/${keycloakRealm}`;

	try {
		const unverified = jose.decodeJwt(token) as JwtPayload;

		if (unverified.iss !== expectedIssuer) {
			return c.json({ error: `Invalid token issuer. Expected: ${expectedIssuer}` }, 401);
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
		if (error instanceof jose.errors.JWTExpired) {
			return c.json({ error: "Token has expired" }, 401);
		}

		if (error instanceof jose.errors.JWTClaimValidationFailed) {
			return c.json({ error: `Token validation failed: ${error.message}` }, 401);
		}

		if (error instanceof jose.errors.JWSSignatureVerificationFailed) {
			return c.json({ error: "Invalid token signature" }, 401);
		}

		console.error("JWT verification error:", error);
		return c.json({ error: "Invalid or malformed token" }, 401);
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
