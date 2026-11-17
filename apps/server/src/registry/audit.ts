import { createHash } from "node:crypto";
import { sqlClient } from "@trust-service/db";

export type AuditInput = {
	actorSubject: string;
	actorRole: string;
	ecosystemSlug?: string | null;
	action: string;
	targetId: string;
	before?: unknown;
	after?: unknown;
};

function canonical(value: unknown): string {
	if (value === undefined || value === null) return "";
	const sorted = (input: unknown): unknown => {
		if (Array.isArray(input)) return input.map(sorted);
		if (input && typeof input === "object") {
			return Object.fromEntries(
				Object.entries(input as Record<string, unknown>)
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([key, val]) => [key, sorted(val)]),
			);
		}
		return input;
	};
	return JSON.stringify(sorted(value));
}

/** Serialize per-ecosystem so the hash chain has no gaps under concurrency. */
export async function appendAudit(input: AuditInput): Promise<void> {
	await sqlClient.begin(async (tx) => {
		const key = input.ecosystemSlug ?? "_global";
		await tx`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
		const rows = await tx<{ hash: string }[]>`
			SELECT hash FROM trust_service.registry_audit_log
			ORDER BY seq DESC LIMIT 1
		`;
		const prevHash = rows[0]?.hash ?? null;
		const body = canonical({
			actorSubject: input.actorSubject,
			actorRole: input.actorRole,
			ecosystemSlug: input.ecosystemSlug ?? null,
			action: input.action,
			targetId: input.targetId,
			before: input.before ?? null,
			after: input.after ?? null,
		});
		const hash = createHash("sha256")
			.update(prevHash ?? "")
			.update(body)
			.digest("hex");
		await tx`
			INSERT INTO trust_service.registry_audit_log
			  (actor_subject, actor_role, ecosystem_slug, action, target_id, before, after, prev_hash, hash)
			VALUES
			  (${input.actorSubject}, ${input.actorRole}, ${input.ecosystemSlug ?? null},
			   ${input.action}, ${input.targetId},
			   ${JSON.stringify(input.before ?? null)}::jsonb, ${JSON.stringify(input.after ?? null)}::jsonb,
			   ${prevHash}, ${hash})
		`;
	});
}

export async function verifyAuditChain(): Promise<{ ok: boolean; checked: number; brokenAt?: number }> {
	const rows = await sqlClient<
		{
			seq: number;
			actor_subject: string;
			actor_role: string;
			ecosystem_slug: string | null;
			action: string;
			target_id: string;
			before: unknown;
			after: unknown;
			prev_hash: string | null;
			hash: string;
		}[]
	>`SELECT * FROM trust_service.registry_audit_log ORDER BY seq`;
	let previous: string | null = null;
	for (const row of rows) {
		const body = canonical({
			actorSubject: row.actor_subject,
			actorRole: row.actor_role,
			ecosystemSlug: row.ecosystem_slug,
			action: row.action,
			targetId: row.target_id,
			before: row.before ?? null,
			after: row.after ?? null,
		});
		const expected: string = createHash("sha256")
			.update(previous ?? "")
			.update(body)
			.digest("hex");
		if (row.hash !== expected || row.prev_hash !== previous) {
			return { ok: false, checked: rows.length, brokenAt: row.seq };
		}
		previous = row.hash;
	}
	return { ok: true, checked: rows.length };
}
