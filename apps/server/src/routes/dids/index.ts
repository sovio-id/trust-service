import { OpenAPIHono } from "@hono/zod-openapi";
import { requireEcosystemLead, requireEcosystemMember } from "../../auth";
import {
	addDidRoute,
	deleteRoute,
	getAllRoute,
	getByEntityIdRoute,
	getByIdRoute,
	updateRoute,
	verifyDidRoute,
} from "./routes";
import {
	addDidHandler,
	deleteHandler,
	getAllHandler,
	getByEntityIdHandler,
	getByIdHandler,
	updateHandler,
	verifyDidHandler,
} from "./handlers";

const app = new OpenAPIHono();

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
