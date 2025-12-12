import "dotenv/config";
import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { runMigrations } from "@trust-service/db";

import trustedEntitiesRoutes from "./routes/trusted-entities";
import didsRoutes from "./routes/dids";
import x509CertificatesRoutes from "./routes/x509-certificates";

// Run migrations on startup
await runMigrations();

const app = new OpenAPIHono();

app.use(logger());
app.use(
	"/*",
	cors({
		origin: process.env.CORS_ORIGIN || "*",
		allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
	}),
);

app.get("/", (c) => {
	return c.text("Trust Service API - Visit /docs for API documentation");
});

// Mount routes
app.route("/api/trusted-entities", trustedEntitiesRoutes);
app.route("/api/dids", didsRoutes);
app.route("/api/x509-certificates", x509CertificatesRoutes);

// OpenAPI documentation
app.doc("/openapi.json", {
	openapi: "3.0.0",
	info: {
		version: "1.0.0",
		title: "Trust Service API",
		description: "API for managing trusted entities, DIDs, and X509 certificates",
	},
});

// Swagger UI
app.get("/docs", swaggerUI({ url: "/openapi.json" }));

export default app;
