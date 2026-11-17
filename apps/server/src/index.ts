import "dotenv/config";
import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { runMigrations } from "@trust-service/db";

import { jwtAuth } from "./auth";
import trustedEntitiesRoutes from "./routes/trusted-entities";
import didsRoutes from "./routes/dids";
import x509CertificatesRoutes from "./routes/x509-certificates";
import usersRoutes from "./routes/users";
import { except } from "hono/combine";
import registryRoutes from "./registry";
import healthRoutes from "./registry/health";
import { seedRegistry } from "./registry/seed";
import { getJwks } from "./registry/signer";

await runMigrations();

// Optional first-boot fixtures (used by the local Docker stack). Seeding runs
// after migrations so the registry_* tables exist; REGISTRY_SEED_RESET=true
// resets only those tables before applying the checked-in fixtures.
if (process.env.REGISTRY_SEED_FILE) {
	await seedRegistry();
}

const app = new OpenAPIHono();

app.use(except(["/", "/docs", "/docs/", "/openapi.json"], logger()));
app.use(
	"/*",
	cors({
		origin: process.env.CORS_ORIGIN || "*",
		allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
	}),
);

app.use("/api/*", except(["/api/dids/check"], jwtAuth));

app.get("/", (c) => {
	return c.text("Trust Service API - Visit /docs for API documentation");
});

app.route("/api/trusted-entities", trustedEntitiesRoutes);
app.route("/api/dids", didsRoutes);
app.route("/api/x509-certificates", x509CertificatesRoutes);
app.route("/api/users", usersRoutes);

// --- CDPI PoC trust registry (vericred#2, contract v0.2) ---
app.route("/v1", registryRoutes);
app.route("/health", healthRoutes);
app.get("/.well-known/jwks.json", async (c) => c.json(await getJwks(), 200));

app.doc("/openapi.json", {
	openapi: "3.1.0",
	info: {
		version: "1.1.0",
		title: "Trust Service API",
		description:
			"Legacy administration API for trusted entities, DIDs and X.509 certificates under /api/*, " +
			"plus the CDPI PoC trust-registry v0.2 public API under /v1/* (`GET /v1/authorizations`, " +
			"JWKS at /.well-known/jwks.json) and health endpoints under /health/*.",
	},
});

app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", {
	type: "http",
	scheme: "bearer",
	bearerFormat: "JWT",
	description: "JWT token from CREDEBL Platform (Keycloak)",
});

app.get("/docs", swaggerUI({ url: "/openapi.json" }));
app.get("/docs/", swaggerUI({ url: "/openapi.json" }));

const BASE_PORT = Number(process.env.PORT) || 3000;
const MAX_PORT = BASE_PORT + 10;

let port = BASE_PORT;
while (port <= MAX_PORT) {
	try {
		const server = Bun.serve({
			port,
			fetch: app.fetch,
		});
		console.log(`Server started on http://localhost:${server.port}`);
		break;
	} catch (err: unknown) {
		if (err instanceof Error && "code" in err && err.code === "EADDRINUSE") {
			console.log(`Port ${port} is busy, trying ${port + 1}...`);
			port++;
		} else {
			throw err;
		}
	}
}
