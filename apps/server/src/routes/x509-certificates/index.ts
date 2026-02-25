import { OpenAPIHono } from "@hono/zod-openapi";
import { requireEcosystemLead, requireEcosystemMember } from "../../auth";
import {
	addCertRoute,
	deleteRoute,
	getAllRoute,
	getByEcosystemIdsRoute,
	getByEntityIdRoute,
	getByIdRoute,
	updateRoute,
	verifyCertRoute,
} from "./routes";
import {
	addCertHandler,
	deleteHandler,
	getAllHandler,
	getByEcosystemIdsHandler,
	getByEntityIdHandler,
	getByIdHandler,
	updateHandler,
	verifyCertHandler,
} from "./handlers";

const app = new OpenAPIHono();

app.use(addCertRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "POST") return requireEcosystemLead(c, next);
	await next();
});
app.openapi(addCertRoute, addCertHandler);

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

app.openapi(getByEcosystemIdsRoute, getByEcosystemIdsHandler);
app.openapi(verifyCertRoute, verifyCertHandler);

export default app;
