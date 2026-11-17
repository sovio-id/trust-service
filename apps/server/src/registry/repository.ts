import { sqlClient } from "@trust-service/db";
import type { MatchedEntry } from "./decision";

/** postgres.js returns timestamptz as Date on Node but as string on Bun. */
function toDate(value: Date | string): Date {
	if (value instanceof Date) return value;
	const normalized = value.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
	return new Date(normalized);
}

export type QueryInput = {
	ecosystem: string;
	identifierType: "did" | "x509_anchor";
	identifier: string;
	action: "issue" | "verify";
	format: "dc+sd-jwt" | "mso_mdoc";
	credentialType: string;
};

export async function ecosystemExists(slug: string): Promise<boolean> {
	const rows = await sqlClient<{ exists: boolean }[]>`
		SELECT EXISTS (SELECT 1 FROM trust_service.registry_ecosystems WHERE slug = ${slug}) AS exists
	`;
	return rows[0]?.exists === true;
}

export async function findCandidates(input: QueryInput): Promise<MatchedEntry[]> {
	const rows = await sqlClient<
		{
			id: string;
			version: number;
			entity_id: string;
			entity_kind: "issuer" | "verifier";
			entity_name: string;
			status: "active" | "suspended" | "revoked";
			valid_from: Date;
			valid_to: Date | null;
			constraints: Record<string, string> | null;
		}[]
	>`
		SELECT e.id, e.version, e.entity_id,
		       en.kind AS entity_kind, en.name AS entity_name,
		       e.status, e.valid_from, e.valid_to,
		       i.subject_constraints AS constraints
		FROM trust_service.registry_entries e
		JOIN trust_service.registry_entities en ON en.id = e.entity_id
		JOIN trust_service.registry_identifiers i ON i.entity_id = e.entity_id
		WHERE e.ecosystem_slug = ${input.ecosystem}
		  AND i.type = ${input.identifierType}
		  AND i.value = ${input.identifier}
		  AND e.action = ${input.action}
		  AND e.format = ${input.format}
		  AND e.credential_type = ${input.credentialType}
	`;
	return rows.map((row) => ({
		id: row.id,
		version: row.version,
		entityId: row.entity_id,
		entityKind: row.entity_kind,
		entityName: row.entity_name,
		status: row.status,
		validFrom: toDate(row.valid_from),
		validTo: row.valid_to ? toDate(row.valid_to) : null,
		constraints: row.constraints,
	}));
}

export async function listEcosystems() {
	return sqlClient`
		SELECT slug, name, description, created_at AS "createdAt"
		FROM trust_service.registry_ecosystems ORDER BY slug
	`;
}

export async function getEcosystem(slug: string) {
	const rows = await sqlClient`
		SELECT slug, name, description, created_at AS "createdAt"
		FROM trust_service.registry_ecosystems WHERE slug = ${slug}
	`;
	return rows[0] ?? null;
}

export async function listIssuers(slug: string) {
	return sqlClient`
		SELECT en.id, en.kind, en.name, en.contact,
		       COALESCE(json_agg(DISTINCT jsonb_build_object(
		         'type', i.type, 'value', i.value
		       )) FILTER (WHERE i.id IS NOT NULL), '[]'::json) AS identifiers,
		       COALESCE(json_agg(DISTINCT jsonb_build_object(
		         'action', e.action, 'format', e.format,
		         'credentialType', e.credential_type, 'status', e.status
		       )) FILTER (WHERE e.id IS NOT NULL), '[]'::json) AS entries
		FROM trust_service.registry_entities en
		LEFT JOIN trust_service.registry_identifiers i ON i.entity_id = en.id
		LEFT JOIN trust_service.registry_entries e ON e.entity_id = en.id
		WHERE en.ecosystem_slug = ${slug}
		GROUP BY en.id ORDER BY en.name
	`;
}

export type EntryFilter = {
	ecosystem?: string;
	entity?: string;
	status?: string;
	credentialType?: string;
	limit: number;
	offset: number;
};

export async function listEntries(filter: EntryFilter) {
	const conditions: string[] = ["1=1"];
	const values: (string | number)[] = [];
	const push = (fragment: string, value: string) => {
		values.push(value);
		conditions.push(fragment.replace("?", `$${values.length}`));
	};
	if (filter.ecosystem) push("e.ecosystem_slug = ?", filter.ecosystem);
	if (filter.entity) push("e.entity_id::text = ?", filter.entity);
	if (filter.status) push("e.status = ?", filter.status);
	if (filter.credentialType) push("e.credential_type = ?", filter.credentialType);
	values.push(filter.limit, filter.offset);
	const limitIdx = values.length - 1;
	const offsetIdx = values.length;

	const sql = `SELECT e.id, e.ecosystem_slug AS "ecosystemSlug", e.entity_id AS "entityId",
	       e.action, e.format, e.credential_type AS "credentialType",
	       e.valid_from AS "validFrom", e.valid_to AS "validTo",
	       e.status, e.version, e.updated_at AS "updatedAt"
	FROM trust_service.registry_entries e
	WHERE ${conditions.join(" AND ")}
	ORDER BY e.created_at, e.id
	LIMIT $${limitIdx} OFFSET $${offsetIdx}`;
	return sqlClient.unsafe(sql, values);
}

export async function getEntry(id: string) {
	const rows = await sqlClient`
		SELECT e.id, e.ecosystem_slug AS "ecosystemSlug", e.entity_id AS "entityId",
		       e.action, e.format, e.credential_type AS "credentialType",
		       e.valid_from AS "validFrom", e.valid_to AS "validTo",
		       e.status, e.version, e.updated_at AS "updatedAt"
		FROM trust_service.registry_entries e WHERE e.id = ${id}
	`;
	return rows[0] ?? null;
}
