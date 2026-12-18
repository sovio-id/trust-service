// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { OpenAPIHono } from "@hono/zod-openapi";
import type { AuthUser } from "../../src/auth/types";

export const ECO_A = "11111111-1111-4111-8111-111111111111";
export const ECO_B = "22222222-2222-4222-8222-222222222222";

interface UserOpts {
	id?: string;
	lead?: string[];
	member?: string[];
	/** Present only on service-account tokens (client credentials / trust-service). */
	clientId?: string;
	/** Org ids on user tokens, as `resource_access` keys. */
	orgs?: string[];
}

export function makeUser(o: UserOpts = {}): AuthUser {
	return {
		id: o.id ?? "user-1",
		roles: ["admin"],
		clientRoles: {},
		ecosystemAccess: { org: { ecosystem_role: { lead: o.lead ?? [], member: o.member ?? [] } } },
		rawPayload: {
			client_id: o.clientId,
			resource_access: Object.fromEntries((o.orgs ?? []).map((id) => [id, { roles: [] }])),
		},
	} as unknown as AuthUser;
}

/** Mount a router the way src/index.ts does, with `user` standing in for jwtAuth. */
export function appFor(path: string, router: OpenAPIHono, user?: AuthUser) {
	const app = new OpenAPIHono();
	app.use("*", async (c, next) => {
		if (user) c.set("user" as never, user as never);
		await next();
	});
	app.route(path, router);
	return app;
}

export function json(body: unknown, method = "POST"): RequestInit {
	return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}
