// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { OpenAPIHono } from "@hono/zod-openapi";
import { requireEcosystemLead, requireEcosystemMember } from "../../auth";
import {
	addEntityRoute,
	deleteRoute,
	getAllRoute,
	getByCodeRoute,
	getByIdRoute,
	updateRoute,
} from "./routes";
import {
	addEntityHandler,
	deleteHandler,
	getAllHandler,
	getByCodeHandler,
	getByIdHandler,
	updateHandler,
} from "./handlers";

const app = new OpenAPIHono();

app.use(addEntityRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "POST") return requireEcosystemLead(c, next);
	await next();
});
app.openapi(addEntityRoute, addEntityHandler);

app.use(getAllRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "GET") return requireEcosystemMember(c, next);
	await next();
});
app.openapi(getAllRoute, getAllHandler);

app.use(getByCodeRoute.getRoutingPath(), requireEcosystemMember);
app.openapi(getByCodeRoute, getByCodeHandler);

app.use(getByIdRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "GET") return requireEcosystemMember(c, next);
	await next();
});
app.openapi(getByIdRoute, getByIdHandler);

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
