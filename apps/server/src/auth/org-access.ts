// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { createMiddleware } from "hono/factory";
import type { AuthUser } from "./types";

export const TOKEN_TYPE = {
	USER: "user",
	TRUST_SERVICE: "trust-service",
	CLIENT: "client",
} as const;

export type TokenType = (typeof TOKEN_TYPE)[keyof typeof TOKEN_TYPE];

//Detects the type of token presented.
// client_id is only present in service-account (client credentials) tokens, not user tokens.
export function detectTokenType(user: AuthUser): TokenType {
	const trustServiceClientId = process.env.TRUST_SERVICE_CLIENT_ID || "trust-service";
	const clientId = user.rawPayload.client_id;

	if (!clientId) return TOKEN_TYPE.USER;
	if (clientId === trustServiceClientId) return TOKEN_TYPE.TRUST_SERVICE;
	return TOKEN_TYPE.CLIENT;
}

//Middleware: authorise access to an org-scoped route.
export const requireOrgAccess = createMiddleware(async (c, next) => {
	const user = (c as any).get("user") as AuthUser | undefined;

	if (!user) {
		return c.json({ error: "Authentication required" }, 401);
	}
	const orgId = c.req.param("orgId");
	if (!orgId) {
		return c.json({ error: "orgId path parameter is required" }, 400);
	}

	const tokenType = detectTokenType(user);

	if (tokenType === TOKEN_TYPE.TRUST_SERVICE) {
		return c.json({ error: "trust-service tokens are not authorized for this endpoint" }, 401);
	}

	if (tokenType === TOKEN_TYPE.USER) {
		const orgIds = Object.keys(user.rawPayload.resource_access || {}).filter(
			(key) => key !== "account"
		);

		if (!orgIds.includes(orgId)) {
			return c.json(
				{ error: `Access denied: you do not have access to organization '${orgId}'` },
				403
			);
		}
		return next();
	}
	
	const clientId = user.rawPayload.client_id;
	if (!clientId) {
		return c.json({ error: "Invalid token: missing client_id claim" }, 401);
	}

	if (clientId !== orgId) {
		return c.json(
			{ error: `Access denied: client '${clientId}' is not authorized for organization '${orgId}'` },
			403
		);
	}

	return next();
});
