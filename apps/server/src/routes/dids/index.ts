// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { OpenAPIHono } from "@hono/zod-openapi";
import { requireEcosystemLead, requireEcosystemMember } from "../../auth";
import { ipRateLimit } from "../../middleware/rate-limit";
import { RATE_LIMIT } from "../../middleware/rate-limit-config";
import {
	addDidRoute,
	checkDidRoute,
	deleteRoute,
	getAllRoute,
	getByEntityIdRoute,
	getByIdRoute,
	trustListRoute,
	updateRoute,
	verifyDidRoute,
} from "./routes";
import {
	addDidHandler,
	checkDidHandler,
	deleteHandler,
	getAllHandler,
	getByEntityIdHandler,
	getByIdHandler,
	trustListHandler,
	updateHandler,
	verifyDidHandler,
} from "./handlers";

const app = new OpenAPIHono();

// Register static paths BEFORE dynamic /{id} routes to prevent pattern conflicts
// Public endpoint (no JWT, see index.ts) — rate limited by IP like the certificate trust list
app.use(trustListRoute.getRoutingPath(), ipRateLimit(RATE_LIMIT.TRUST_LIST));
app.openapi(trustListRoute, trustListHandler);

// Public endpoint — rate limited by IP (30 requests per minute)
app.use(checkDidRoute.getRoutingPath(), ipRateLimit(RATE_LIMIT.DID_CHECK));
app.openapi(checkDidRoute, checkDidHandler);

// No middleware — auth is handled inline in the handler
app.openapi(verifyDidRoute, verifyDidHandler);

app.use(addDidRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "POST") return requireEcosystemLead(c, next);
	await next();
});
app.openapi(addDidRoute, addDidHandler);

app.use(getAllRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "GET") return requireEcosystemMember(c, next);
	await next();
});
app.openapi(getAllRoute, getAllHandler);

app.use(getByIdRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "GET") return requireEcosystemMember(c, next);
	await next();
});
app.openapi(getByIdRoute, getByIdHandler);

app.use(getByEntityIdRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "GET") return requireEcosystemMember(c, next);
	await next();
});
app.openapi(getByEntityIdRoute, getByEntityIdHandler);

app.use(updateRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "PUT") return requireEcosystemLead(c, next);
	await next();
});
app.openapi(updateRoute, updateHandler);

app.use(deleteRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "DELETE") return requireEcosystemLead(c, next);
	await next();
});
app.openapi(deleteRoute, deleteHandler);

export default app;
