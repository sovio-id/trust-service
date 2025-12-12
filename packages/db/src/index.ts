import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

const client = createClient({
	url: process.env.DATABASE_URL || "file:local.db",
});

const db = drizzle(client, { schema });

export default db;
export { schema };
export { runMigrations } from "./migrate";
