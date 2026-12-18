// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import {
	hasAllRoles,
	hasAnyRole,
	hasEcosystemRole,
	hasRole,
	isEcosystemLead,
	isEcosystemMember,
	requireEcosystemLead,
	requirePlatformAdmin,
	requireTrustServiceAccess,
} from "../src/auth/roles";
import type { AuthUser, CredeblRole } from "../src/auth/types";

function makeUser(
	roles: CredeblRole[],
	ecosystemRole: Record<string, string[]> = {},
): AuthUser {
	return {
		roles,
		ecosystemAccess: { org1: { ecosystem_role: ecosystemRole } },
	} as unknown as AuthUser;
}

function appWith(user: AuthUser | undefined, mw: any) {
	const app = new Hono();
	app.use("*", async (c, next) => {
		if (user) c.set("user" as never, user as never);
		await next();
	});
	app.get("/", mw, (c) => c.text("ok"));
	return app;
}

describe("role helpers", () => {
	const user = makeUser(["admin", "member"]);

	test("hasRole / hasAnyRole / hasAllRoles", () => {
		expect(hasRole(user, "admin")).toBe(true);
		expect(hasRole(user, "owner")).toBe(false);
		expect(hasAnyRole(user, ["owner", "member"])).toBe(true);
		expect(hasAnyRole(user, ["owner"])).toBe(false);
		expect(hasAllRoles(user, ["admin", "member"])).toBe(true);
		expect(hasAllRoles(user, ["admin", "owner"])).toBe(false);
	});

	test("ecosystem roles", () => {
		const u = makeUser([], { lead: ["eco1"], member: ["eco2"] });
		expect(hasEcosystemRole(u, "eco1", "lead")).toBe(true);
		expect(isEcosystemLead(u, "eco2")).toBe(false);
		expect(isEcosystemMember(u, "eco1")).toBe(true);
		expect(isEcosystemMember(u, "eco2")).toBe(true);
		expect(isEcosystemMember(u, "eco3")).toBe(false);
	});
});

describe("role middleware", () => {
	test("401 without a user", async () => {
		const res = await appWith(undefined, requireTrustServiceAccess).request("/");
		expect(res.status).toBe(401);
	});

	test("403 without an allowed role", async () => {
		const res = await appWith(makeUser(["member"]), requireTrustServiceAccess).request("/");
		expect(res.status).toBe(403);
	});

	test("allows admin, but only platform_admin passes requirePlatformAdmin", async () => {
		const admin = makeUser(["admin"]);
		expect((await appWith(admin, requireTrustServiceAccess).request("/")).status).toBe(200);
		expect((await appWith(admin, requirePlatformAdmin).request("/")).status).toBe(403);
		expect(
			(await appWith(makeUser(["platform_admin"]), requirePlatformAdmin).request("/")).status,
		).toBe(200);
	});

	test("requireEcosystemLead validates the query param and membership", async () => {
		const app = appWith(makeUser([], { lead: ["eco1"] }), requireEcosystemLead);
		expect((await app.request("/")).status).toBe(400);
		expect((await app.request("/?ecosystemId=other")).status).toBe(403);
		expect((await app.request("/?ecosystemId=eco1")).status).toBe(200);
	});
});
