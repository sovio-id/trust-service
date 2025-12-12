import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import { migrate } from "drizzle-orm/libsql/migrator";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import * as schema from "./schema";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export async function runMigrations() {
	try {
		const client = createClient({
			url: process.env.DATABASE_URL || "file:local.db",
		});

		const db = drizzle(client, { schema });

		const migrationsFolder = join(__dirname, "..", "migrations");

		console.log("Running migrations...");
		await migrate(db, { migrationsFolder });
		console.log("Migrations completed successfully");
	} catch (error) {
		console.error("Migration failed:", error);
		throw error;
	}
}
