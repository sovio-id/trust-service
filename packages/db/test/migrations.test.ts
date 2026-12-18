// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import {
	connect,
	createFreshDatabase,
	DB_DIR,
	dbEnabled,
	MIGRATIONS_DIR,
	runAppMigrations,
} from "./helpers";

interface JournalEntry {
	idx: number;
	when: number;
	tag: string;
}
const journal = JSON.parse(readFileSync(join(MIGRATIONS_DIR, "meta/_journal.json"), "utf8")).entries as JournalEntry[];

/** Await a query that must fail and return its error. (`expect(query).rejects` hangs on Bun 1.3.3.) */
async function failure(query: PromiseLike<unknown>): Promise<Record<string, unknown>> {
	try {
		await query;
	} catch (e) {
		return e as Record<string, unknown>;
	}
	throw new Error("expected the query to fail");
}

describe("migration files", () => {
	test("journal is sequential and strictly increasing in time", () => {
		expect(journal.map((e) => e.idx)).toEqual(journal.map((_, i) => i));
		// drizzle skips any migration whose `when` is not newer than the last applied one
		for (let i = 1; i < journal.length; i++) expect(journal[i]!.when).toBeGreaterThan(journal[i - 1]!.when);
	});

	test("every journal entry has its SQL and snapshot, and no SQL file is unlisted", () => {
		for (const e of journal) {
			expect(existsSync(join(MIGRATIONS_DIR, `${e.tag}.sql`))).toBe(true);
			expect(existsSync(join(MIGRATIONS_DIR, "meta", `${String(e.idx).padStart(4, "0")}_snapshot.json`))).toBe(true);
			expect(e.tag.startsWith(String(e.idx).padStart(4, "0"))).toBe(true);
		}
		const sqlFiles = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql"));
		expect(sqlFiles.sort()).toEqual(journal.map((e) => `${e.tag}.sql`).sort());
	});

	// If someone edits src/schema without running `bun run db:generate`, the app and the
	// migrations disagree. drizzle-kit reports no changes only when they match.
	test("the schema in src/schema has no changes missing from the migrations", async () => {
		const work = mkdtempSync(join(tmpdir(), "drift-"));
		try {
			cpSync(MIGRATIONS_DIR, join(work, "out"), { recursive: true });
			writeFileSync(
				join(work, "drizzle.config.json"),
				JSON.stringify({
					out: "./out",
					schema: join(DB_DIR, "src/schema/index.ts"),
					dialect: "postgresql",
					schemaFilter: ["trust_service"],
					migrations: { table: "trust_service_migrations", schema: "trust_service" },
				}),
			);
			const proc = Bun.spawn([join(DB_DIR, "node_modules/.bin/drizzle-kit"), "generate", "--config=drizzle.config.json"], {
				cwd: work,
				stdout: "pipe",
				stderr: "pipe",
			});
			const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
			await proc.exited;
			expect(out).toContain("No schema changes");
			expect(readdirSync(join(work, "out")).filter((f) => f.endsWith(".sql")).length).toBe(journal.length);
		} finally {
			rmSync(work, { recursive: true, force: true });
		}
	}, 60_000);
});

describe.skipIf(!dbEnabled)("applying migrations to an empty database", () => {
	let fresh: Awaited<ReturnType<typeof createFreshDatabase>>;
	let sql: ReturnType<typeof connect>;

	beforeAll(async () => {
		fresh = await createFreshDatabase();
		await runAppMigrations(fresh.url);
		sql = connect(fresh.url);
	});
	afterAll(async () => {
		await sql?.end();
		await fresh?.drop();
	});

	const columns = async (table: string) => {
		const rows = await sql<{ column_name: string; is_nullable: string; data_type: string; column_default: string | null }[]>`
			SELECT column_name, is_nullable, data_type, column_default
			FROM information_schema.columns
			WHERE table_schema = 'trust_service' AND table_name = ${table}
		`;
		return new Map(rows.map((r) => [r.column_name, r]));
	};

	test("creates the three tables, the migrations table and the view", async () => {
		const rows = await sql<{ table_name: string; table_type: string }[]>`
			SELECT table_name, table_type FROM information_schema.tables
			WHERE table_schema = 'trust_service' ORDER BY table_name
		`;
		expect(rows.map((r) => `${r.table_name}:${r.table_type}`)).toEqual([
			"dids:BASE TABLE",
			"trust_service_migrations:BASE TABLE",
			"trusted_entities:BASE TABLE",
			"user_org_ecosystem_details:VIEW",
			"x509_certificates:BASE TABLE",
		]);
	});

	test("records one row per migration in trust_service.trust_service_migrations", async () => {
		const [row] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM trust_service.trust_service_migrations`;
		expect(row!.n).toBe(journal.length);
	});

	test("trusted_entities has its final shape", async () => {
		const cols = await columns("trusted_entities");
		expect([...cols.keys()].sort()).toEqual(
			[
				"id", "name", "roles", "created_at", "updated_at", "code", "service_endpoint", "status",
				"org_id", "ecosystem_id", "is_external", "created_by", "updated_by",
			].sort(),
		);
		expect(cols.has("consent_revocation_endpoint")).toBe(false); // dropped by 0002
		expect(cols.get("org_id")!.is_nullable).toBe("YES"); // 0003
		expect(cols.get("service_endpoint")!.is_nullable).toBe("YES"); // 0002
		expect(cols.get("ecosystem_id")!.is_nullable).toBe("NO");
		expect(cols.get("roles")!.data_type).toBe("jsonb");
	});

	test("every table has non-null created_by / updated_by columns", async () => {
		for (const table of ["trusted_entities", "dids", "x509_certificates"]) {
			const cols = await columns(table);
			for (const c of ["created_by", "updated_by"]) {
				expect(cols.get(c)?.is_nullable).toBe("NO");
			}
		}
	});

	test("rows get their defaults", async () => {
		const [e] = await sql<{ id: string; status: string; is_external: boolean; org_id: string | null }[]>`
			INSERT INTO trust_service.trusted_entities (name, roles, code, ecosystem_id, created_by, updated_by)
			VALUES ('E', '["issuer"]', 'code-defaults', 'eco', 'u', 'u') RETURNING id, status, is_external, org_id`;
		expect(e).toMatchObject({ status: "active", is_external: false, org_id: null });
		await sql`DELETE FROM trust_service.trusted_entities WHERE id = ${e!.id}`;
	});

	test("code and did are unique", async () => {
		await sql`INSERT INTO trust_service.trusted_entities (id, name, roles, code, ecosystem_id, created_by, updated_by)
			VALUES ('00000000-0000-4000-8000-000000000001', 'E', '[]', 'dup-code', 'eco', 'u', 'u')`;
		expect(await failure(sql`INSERT INTO trust_service.trusted_entities (name, roles, code, ecosystem_id, created_by, updated_by)
				VALUES ('E2', '[]', 'dup-code', 'eco', 'u', 'u')`)).toMatchObject({ constraint_name: "trusted_entities_code_unique" });

		await sql`INSERT INTO trust_service.dids (did, entity_id, created_by, updated_by)
			VALUES ('did:web:dup', '00000000-0000-4000-8000-000000000001', 'u', 'u')`;
		expect(await failure(sql`INSERT INTO trust_service.dids (did, entity_id, created_by, updated_by)
				VALUES ('did:web:dup', '00000000-0000-4000-8000-000000000001', 'u', 'u')`)).toMatchObject({ constraint_name: "dids_did_unique" });

		await sql`DELETE FROM trust_service.trusted_entities WHERE code = 'dup-code'`;
	});

	test("dids and certificates need an existing entity and are deleted with it", async () => {
		expect(await failure(sql`INSERT INTO trust_service.dids (did, entity_id, created_by, updated_by)
				VALUES ('did:web:orphan', '00000000-0000-4000-8000-0000000000ff', 'u', 'u')`)).toMatchObject({ code: "23503" });

		const [e] = await sql<{ id: string }[]>`INSERT INTO trust_service.trusted_entities (name, roles, code, ecosystem_id, created_by, updated_by)
			VALUES ('E', '[]', 'cascade-code', 'eco', 'u', 'u') RETURNING id`;
		await sql`INSERT INTO trust_service.dids (did, entity_id, created_by, updated_by) VALUES ('did:web:c', ${e!.id}, 'u', 'u')`;
		await sql`INSERT INTO trust_service.x509_certificates (certificate_data, expires_at, entity_id, created_by, updated_by)
			VALUES ('abc', now() + interval '1 day', ${e!.id}, 'u', 'u')`;

		await sql`DELETE FROM trust_service.trusted_entities WHERE id = ${e!.id}`;

		const [d] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM trust_service.dids WHERE entity_id = ${e!.id}`;
		const [c] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM trust_service.x509_certificates WHERE entity_id = ${e!.id}`;
		expect([d!.n, c!.n]).toEqual([0, 0]);
	});

	test("the view joins users, organisations and ecosystems (and keeps users without orgs)", async () => {
		const user = "10000000-0000-4000-8000-000000000001";
		const lonely = "10000000-0000-4000-8000-000000000002";
		const org = "20000000-0000-4000-8000-000000000001";
		const eco = "30000000-0000-4000-8000-000000000001";
		const orgRole = "40000000-0000-4000-8000-000000000001";
		const ecoRole = "50000000-0000-4000-8000-000000000001";
		await sql`INSERT INTO public."user" (id, "keycloakUserId", email, "firstName", "lastName") VALUES
			(${user}, 'kc-1', 'a@example.com', 'Ada', 'Lovelace'), (${lonely}, 'kc-2', 'b@example.com', 'No', 'Org')`;
		await sql`INSERT INTO public.organisation (id, name, description, "orgSlug", "logoUrl") VALUES (${org}, 'Org', 'desc', 'org', 'logo')`;
		await sql`INSERT INTO public.org_roles (id, name) VALUES (${orgRole}, 'owner')`;
		await sql`INSERT INTO public.user_org_roles (id, "userId", "orgId", "orgRoleId") VALUES (${crypto.randomUUID()}, ${user}, ${org}, ${orgRole})`;
		await sql`INSERT INTO public.ecosystem (id, name, description, "logoUrl") VALUES (${eco}, 'Eco', 'edesc', 'elogo')`;
		await sql`INSERT INTO public.ecosystem_roles (id, name) VALUES (${ecoRole}, 'lead')`;
		await sql`INSERT INTO public.ecosystem_orgs (id, "orgId", "ecosystemId", "ecosystemRoleId", status) VALUES (${crypto.randomUUID()}, ${org}, ${eco}, ${ecoRole}, 'ACTIVE')`;

		const rows = await sql`SELECT * FROM trust_service.user_org_ecosystem_details ORDER BY keycloak_user_id`;
		expect(rows).toHaveLength(2);
		expect(rows[0]).toMatchObject({
			keycloak_user_id: "kc-1", user_id: user, user_email: "a@example.com", user_first_name: "Ada", user_last_name: "Lovelace",
			org_id: org, org_name: "Org", org_slug: "org", org_role: "owner",
			ecosystem_id: eco, ecosystem_name: "Eco", ecosystem_role: "lead", ecosystem_org_status: "ACTIVE",
		});
		expect(rows[1]).toMatchObject({ keycloak_user_id: "kc-2", org_id: null, ecosystem_id: null });
	});

	test("running the migrations again changes nothing", async () => {
		await runAppMigrations(fresh.url);
		const [row] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM trust_service.trust_service_migrations`;
		expect(row!.n).toBe(journal.length);
	});
});

describe.skipIf(!dbEnabled)("upgrading a database that already has data", () => {
	test("rows written before the later migrations survive them", async () => {
		const fresh = await createFreshDatabase();
		const partial = mkdtempSync(join(tmpdir(), "partial-"));
		const sql = connect(fresh.url);
		try {
			// A database at migration 0000 only: copy the folder with the journal cut to its first entry.
			cpSync(MIGRATIONS_DIR, partial, { recursive: true });
			mkdirSync(join(partial, "meta"), { recursive: true });
			const j = JSON.parse(readFileSync(join(MIGRATIONS_DIR, "meta/_journal.json"), "utf8"));
			j.entries = j.entries.slice(0, 1);
			writeFileSync(join(partial, "meta/_journal.json"), JSON.stringify(j));

			const db = drizzle(connect(fresh.url));
			await migrate(db, {
				migrationsFolder: partial,
				migrationsTable: "trust_service_migrations",
				migrationsSchema: "trust_service",
			});
			expect((await sql`SELECT column_name FROM information_schema.columns
				WHERE table_schema='trust_service' AND table_name='trusted_entities' AND column_name='created_by'`).length).toBe(0);

			// Data as the first version of the service would have written it.
			const [e] = await sql<{ id: string }[]>`INSERT INTO trust_service.trusted_entities
				(name, roles, code, service_endpoint, consent_revocation_endpoint, org_id, ecosystem_id)
				VALUES ('Old', '["issuer"]', 'old-code', 'https://svc.example', 'https://revoke.example', 'org-1', 'eco-1') RETURNING id`;
			await sql`INSERT INTO trust_service.dids (did, entity_id) VALUES ('did:web:old', ${e!.id})`;
			await sql`INSERT INTO trust_service.x509_certificates (certificate_data, expires_at, entity_id)
				VALUES ('abc', '2126-01-01', ${e!.id})`;

			// Now the app applies everything that is missing.
			await runAppMigrations(fresh.url);

			const [entity] = await sql`SELECT * FROM trust_service.trusted_entities WHERE id = ${e!.id}`;
			expect(entity).toMatchObject({
				name: "Old", code: "old-code", service_endpoint: "https://svc.example", org_id: "org-1",
				ecosystem_id: "eco-1", created_by: "system", updated_by: "system",
			});
			expect("consent_revocation_endpoint" in entity!).toBe(false);
			const [did] = await sql`SELECT created_by, updated_by FROM trust_service.dids WHERE did = 'did:web:old'`;
			expect(did).toEqual({ created_by: "system", updated_by: "system" });
			const [cert] = await sql`SELECT created_by FROM trust_service.x509_certificates WHERE entity_id = ${e!.id}`;
			expect(cert).toEqual({ created_by: "system" });

			// 0003 relaxed org_id on the existing table
			await sql`UPDATE trust_service.trusted_entities SET org_id = NULL WHERE id = ${e!.id}`;
		} finally {
			await sql.end();
			rmSync(partial, { recursive: true, force: true });
			await fresh.drop();
		}
	}, 30_000);
});
