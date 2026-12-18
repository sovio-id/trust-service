// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "bun:test";
import { Hono } from "hono";
import { ipRateLimit } from "../src/middleware/rate-limit";

test("blocks requests over the limit per IP with Retry-After", async () => {
	const app = new Hono();
	app.use("*", ipRateLimit({ max: 2, windowMs: 60_000 }));
	app.get("/", (c) => c.text("ok"));

	const hit = (ip: string) => app.request("/", { headers: { "x-forwarded-for": ip } });

	expect((await hit("10.0.0.1")).status).toBe(200);
	expect((await hit("10.0.0.1")).status).toBe(200);
	const blocked = await hit("10.0.0.1");
	expect(blocked.status).toBe(429);
	expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
	expect((await hit("10.0.0.2")).status).toBe(200);
});
