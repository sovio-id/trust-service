// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const client = postgres(process.env.DATABASE_URL!);

const db = drizzle(client, { schema });

export default db;
export { client as sqlClient };
export { schema };
export { runMigrations } from "./migrate";
