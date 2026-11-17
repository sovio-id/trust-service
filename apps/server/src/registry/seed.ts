import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sqlClient } from "@trust-service/db";

type SeedIdentifier = {
	type: "did" | "x509_anchor";
	value: string;
	subjectConstraints?: { C?: string; O?: string; OU?: string; CN?: string } | null;
};

type SeedEntry = {
	action: "issue" | "verify";
	format: "dc+sd-jwt" | "mso_mdoc";
	credentialType: string;
	status?: "active" | "suspended" | "revoked";
	validFrom?: string;
	validTo?: string | null;
};

type SeedEntity = {
	ecosystemSlug: string;
	kind: "issuer" | "verifier";
	name: string;
	contact?: string;
	identifiers: SeedIdentifier[];
	entries: SeedEntry[];
};

type SeedFile = {
	ecosystems: { slug: string; name: string; description?: string }[];
	entities: SeedEntity[];
};

function defaultSeedPath(): string {
	return process.env.REGISTRY_SEED_FILE || resolve(process.cwd(), "seed", "dev.json");
}

/** Reset ONLY the registry_* tables. Legacy trust_service tables are never touched. */
export async function resetRegistry(): Promise<void> {
	await sqlClient`
		TRUNCATE TABLE
		  trust_service.registry_audit_log,
		  trust_service.registry_entries,
		  trust_service.registry_identifiers,
		  trust_service.registry_entities,
		  trust_service.registry_ecosystems
		RESTART IDENTITY CASCADE
	`;
}

async function upsertEcosystem(value: SeedFile["ecosystems"][number]): Promise<void> {
	await sqlClient`
		INSERT INTO trust_service.registry_ecosystems (slug, name, description)
		VALUES (${value.slug}, ${value.name}, ${value.description ?? null})
		ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description
	`;
}

async function findEntity(entity: SeedEntity): Promise<string | null> {
	const rows = await sqlClient<{ id: string }[]>`
		SELECT id FROM trust_service.registry_entities
		WHERE ecosystem_slug = ${entity.ecosystemSlug} AND kind = ${entity.kind} AND name = ${entity.name}
		LIMIT 1
	`;
	return rows[0]?.id ?? null;
}

export async function seedRegistry(filePath: string = defaultSeedPath()): Promise<{
	ecosystems: number;
	entities: number;
	identifiers: number;
	entries: number;
}> {
	const content = await readFile(filePath, "utf8");
	const seed = JSON.parse(content) as SeedFile;

	if ((process.env.REGISTRY_SEED_RESET ?? "false").toLowerCase() === "true") {
		await resetRegistry();
	}

	let entities = 0;
	let identifiers = 0;
	let entries = 0;

	for (const eco of seed.ecosystems) await upsertEcosystem(eco);

	for (const entity of seed.entities) {
		let id = await findEntity(entity);
		if (!id) {
			const rows = await sqlClient<{ id: string }[]>`
				INSERT INTO trust_service.registry_entities (ecosystem_slug, kind, name, contact)
				VALUES (${entity.ecosystemSlug}, ${entity.kind}, ${entity.name}, ${entity.contact ?? null})
				RETURNING id
			`;
			id = rows[0]!.id;
			entities++;
		}

		for (const identifier of entity.identifiers) {
			await sqlClient`
				INSERT INTO trust_service.registry_identifiers (entity_id, type, value, subject_constraints)
				VALUES (${id}, ${identifier.type}, ${identifier.value}, ${JSON.stringify(identifier.subjectConstraints ?? null)}::jsonb)
				ON CONFLICT (entity_id, type, value) DO UPDATE SET subject_constraints = EXCLUDED.subject_constraints
			`;
			identifiers++;
		}

		for (const entry of entity.entries) {
			await sqlClient`
				INSERT INTO trust_service.registry_entries
				  (ecosystem_slug, entity_id, action, format, credential_type, valid_from, valid_to, status)
				VALUES
				  (${entity.ecosystemSlug}, ${id}, ${entry.action}, ${entry.format}, ${entry.credentialType},
				   ${entry.validFrom ? new Date(entry.validFrom).toISOString() : new Date().toISOString()},
				   ${entry.validTo ? new Date(entry.validTo).toISOString() : null},
				   ${entry.status ?? "active"})
				ON CONFLICT (ecosystem_slug, entity_id, action, format, credential_type)
				DO UPDATE SET status = EXCLUDED.status, valid_from = EXCLUDED.valid_from,
				              valid_to = EXCLUDED.valid_to, updated_at = now()
			`;
			entries++;
		}
	}

	return { ecosystems: seed.ecosystems.length, entities, identifiers, entries };
}

// When this module is bundled into the server entry, import.meta.main is also
// true, which would fire the CLI block before migrations run. Only treat this
// as a CLI when the seed script itself was invoked (e.g. `bun run seed.ts`).
if (import.meta.main && (process.argv[1] ?? "").endsWith("seed.ts")) {
	const path = defaultSeedPath();
	seedRegistry(path)
		.then((counts) => {
			console.log(`[registry] seeded from ${path}:`, counts);
			process.exit(0);
		})
		.catch((error) => {
			console.error("[registry] seed failed:", error);
			process.exit(1);
		});
}
