// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import * as schema from "./schema";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export async function runMigrations() {
	const client = postgres(process.env.DATABASE_URL!, { max: 1 });

	const db = drizzle(client, { schema });
	const migrationsFolder = join(__dirname, "..", "migrations");

	console.log("Running migrations...");
	await migrate(db, {
		migrationsFolder,
		migrationsTable: "trust_service_migrations",
		migrationsSchema: "trust_service",
	});
	console.log("Migrations completed successfully");

	console.log("Creating views...");
	await client`
		CREATE OR REPLACE VIEW trust_service.user_org_ecosystem_details AS
		SELECT
			u."keycloakUserId" AS keycloak_user_id,
			u.id AS user_id,
			u.email AS user_email,
			u."firstName" AS user_first_name,
			u."lastName" AS user_last_name,
			o.id AS org_id,
			o.name AS org_name,
			o.description AS org_description,
			o."orgSlug" AS org_slug,
			o."logoUrl" AS org_logo_url,
			orl.name AS org_role,
			e.id AS ecosystem_id,
			e.name AS ecosystem_name,
			e.description AS ecosystem_description,
			e."logoUrl" AS ecosystem_logo_url,
			er.name AS ecosystem_role,
			eo.status AS ecosystem_org_status
		FROM public."user" u
		LEFT JOIN public.user_org_roles uor ON uor."userId" = u.id AND uor."orgId" IS NOT NULL
		LEFT JOIN public.organisation o ON o.id = uor."orgId"
		LEFT JOIN public.org_roles orl ON orl.id = uor."orgRoleId"
		LEFT JOIN public.ecosystem_orgs eo ON eo."orgId" = o.id
		LEFT JOIN public.ecosystem e ON e.id = eo."ecosystemId"
		LEFT JOIN public.ecosystem_roles er ON er.id = eo."ecosystemRoleId"
	`;
	console.log("Views created successfully");

	await client.end();
}
