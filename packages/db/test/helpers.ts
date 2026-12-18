// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

const url = process.env.TEST_DATABASE_URL;
export const dbEnabled = Boolean(url);

if (url) {
	const host = new URL(url).hostname;
	if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
		throw new Error(`Refusing to run DB tests against non-local host '${host}'`);
	}
}

export const DB_DIR = resolve(import.meta.dir, "..");
export const MIGRATIONS_DIR = resolve(DB_DIR, "migrations");
const STUB_SQL = resolve(DB_DIR, "../../.github/ci/platform-stub.sql");

/** Create a throwaway database next to TEST_DATABASE_URL's; returns its URL and a cleanup. */
export async function createFreshDatabase(withPlatformStub = true) {
	const base = new URL(url!);
	const name = `mig_${crypto.randomUUID().replace(/-/g, "")}`;
	const admin = postgres(url!, { max: 1 });
	await admin.unsafe(`CREATE DATABASE ${name}`);

	const fresh = new URL(base);
	fresh.pathname = `/${name}`;
	const freshUrl = fresh.toString();

	if (withPlatformStub) {
		const sql = postgres(freshUrl, { max: 1, onnotice: () => {} });
		await sql.unsafe(readFileSync(STUB_SQL, "utf8"));
		await sql.end();
	}

	return {
		url: freshUrl,
		async drop() {
			await admin.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
			await admin.end();
		},
	};
}

/** runMigrations() reads DATABASE_URL when called, so point it at `databaseUrl` for the call. */
export async function runAppMigrations(databaseUrl: string) {
	const { runMigrations } = await import("../src/migrate");
	const previous = process.env.DATABASE_URL;
	process.env.DATABASE_URL = databaseUrl;
	const log = console.log;
	console.log = () => {};
	try {
		await runMigrations();
	} finally {
		console.log = log;
		if (previous === undefined) delete process.env.DATABASE_URL;
		else process.env.DATABASE_URL = previous;
	}
}

export function connect(databaseUrl: string) {
	return postgres(databaseUrl, { max: 1, onnotice: () => {} });
}
