import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
	out: "./migrations",
	schema: "./src/schema/index.ts",
	dialect: "postgresql",
	dbCredentials: {
		url: process.env.DATABASE_URL!,
	},
	schemaFilter: ["trust_service"],
	migrations: {
		table: "trust_service_migrations",
		schema: "trust_service",
	},
});
