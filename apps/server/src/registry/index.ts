import { OpenAPIHono } from "@hono/zod-openapi";
import { ipRateLimit } from "../middleware/rate-limit";
import adminApp from "./admin";
import {
	authorizationsHandler,
	getEcosystemHandler,
	jwksHandler,
	listEcosystemsHandler,
	listEntriesHandler,
} from "./handlers";
import {
	authorizationsRoute,
	getEcosystemRoute,
	jwksRoute,
	listEcosystemsRoute,
	listEntriesRoute,
} from "./routes";

const app = new OpenAPIHono();

const max = Number(process.env.RATE_LIMIT_PER_MINUTE) || 300;
const allowList = new Set(
	(process.env.RATE_LIMIT_ALLOWLIST || "")
		.split(",")
		.map((value) => value.trim())
		.filter(Boolean),
);
const limiter = ipRateLimit({ max, windowMs: 60_000 });

// Public read routes are rate limited; trusted callers can be allow-listed.
app.use("/authorizations", async (c, next) => {
	const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? c.req.header("x-real-ip") ?? "unknown";
	if (allowList.has(ip)) return next();
	return limiter(c, next);
});
app.use("/entries", limiter);

app.openapi(authorizationsRoute, authorizationsHandler);
app.openapi(jwksRoute, jwksHandler);
app.openapi(listEcosystemsRoute, listEcosystemsHandler);
app.openapi(getEcosystemRoute, getEcosystemHandler);
app.openapi(listEntriesRoute, listEntriesHandler);

// Admin API lives under /v1/admin and applies jwtAuth + role/MFA checks itself.
app.route("/", adminApp);

export default app;
