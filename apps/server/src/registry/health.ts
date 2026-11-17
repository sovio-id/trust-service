import { OpenAPIHono } from "@hono/zod-openapi";
import { sqlClient } from "@trust-service/db";
import { getSigner } from "./signer";

const app = new OpenAPIHono();

app.get("/live", (c) => c.json({ status: "ok", uptimeSeconds: Math.floor(process.uptime()) }));

app.get("/ready", async (c) => {
	const checks: Record<string, "ok" | "error"> = { database: "error", signing: "error" };
	try {
		await sqlClient`SELECT 1`;
		checks.database = "ok";
	} catch {
		// reported below
	}
	try {
		const signer = await getSigner();
		checks.signing = (await signer.isHealthy()) ? "ok" : "error";
	} catch {
		// reported below
	}
	const ready = Object.values(checks).every((value) => value === "ok");
	return c.json(
		{ status: ready ? "ready" : "unavailable", checks, backend: (await safeBackend()) },
		ready ? 200 : 503,
	);
});

async function safeBackend(): Promise<string> {
	try {
		return (await getSigner()).backend;
	} catch {
		return "unknown";
	}
}

export default app;
