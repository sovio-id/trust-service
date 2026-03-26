import { OpenAPIHono } from "@hono/zod-openapi";
import { requireEcosystemLead, requireEcosystemMember, requireOrgAccess } from "../../auth";
import {
	addCertRoute,
	deleteRoute,
	getAllRoute,
	getByEcosystemIdsRoute,
	getByEntityIdRoute,
	getByIdRoute,
	getByOrgIdRoute,
	matchCertsRoute,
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
	getByOrgIdHandler,
	matchCertsHandler,
	updateHandler,
	verifyCertHandler,
} from "./handlers";

const app = new OpenAPIHono();

// Register specific static paths BEFORE dynamic /{id} routes to prevent pattern conflicts
app.openapi(getByEcosystemIdsRoute, getByEcosystemIdsHandler);

app.use(getByOrgIdRoute.getRoutingPath(), requireOrgAccess);
app.openapi(getByOrgIdRoute, getByOrgIdHandler);

app.openapi(verifyCertRoute, verifyCertHandler);

app.openapi(matchCertsRoute, matchCertsHandler);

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

app.use(getByEntityIdRoute.getRoutingPath(), async (c, next) => {
	if (c.req.method === "GET") return requireEcosystemMember(c, next);
	await next();
});
app.openapi(getByEntityIdRoute, getByEntityIdHandler);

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
