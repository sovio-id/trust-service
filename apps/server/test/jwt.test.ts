// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "bun:test";
import { Hono } from "hono";
import { jwtAuth } from "../src/auth/jwt";

const app = new Hono();
app.use("*", jwtAuth);
app.get("/", (c) => c.text("ok"));

test("rejects a missing Authorization header", async () => {
	expect((await app.request("/")).status).toBe(401);
});

test("rejects a non-Bearer Authorization header", async () => {
	const res = await app.request("/", { headers: { Authorization: "Basic abc" } });
	expect(res.status).toBe(401);
});
