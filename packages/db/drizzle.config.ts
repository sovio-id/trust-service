import { defineConfig } from "drizzle-kit";

export default defineConfig({
	out: "./migrations",
	schema: "./src/schema/index.ts",
	dialect: "sqlite",
	dbCredentials: {
		url: process.env.DATABASE_URL || "file:local.db",
	},
});
