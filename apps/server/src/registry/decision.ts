/** Pure decision logic for the v0.2 registry query API. No I/O, no framework. */
import type { SubjectConstraints } from "@trust-service/db";

export type Decision =
	| "AUTHORIZED"
	| "NOT_FOUND"
	| "SUSPENDED"
	| "REVOKED"
	| "NOT_YET_VALID"
	| "EXPIRED"
	| "ECOSYSTEM_UNKNOWN";

export type MatchedEntry = {
	id: string;
	version: number;
	entityId: string;
	entityKind: "issuer" | "verifier";
	entityName: string;
	status: "active" | "suspended" | "revoked";
	validFrom: Date;
	validTo: Date | null;
	constraints: SubjectConstraints | null;
};

/** Higher number wins when several entries match (fail closed). */
const SEVERITY: Record<Decision, number> = {
	AUTHORIZED: 0,
	NOT_YET_VALID: 1,
	EXPIRED: 1,
	SUSPENDED: 2,
	REVOKED: 3,
	NOT_FOUND: 4,
	ECOSYSTEM_UNKNOWN: 5,
};

export function subjectMatches(
	supplied: Record<string, string | undefined>,
	constraints: SubjectConstraints | null,
): boolean {
	if (!constraints) return true;
	const keys = ["C", "O", "OU", "CN"] as const;
	for (const key of keys) {
		const want = supplied[key];
		if (want === undefined || want === "") continue;
		const have = constraints[key];
		if (have === undefined || have !== want) return false;
	}
	return true;
}

export function decideEntry(entry: MatchedEntry, at: Date): Decision {
	if (entry.status === "revoked") return "REVOKED";
	if (entry.status === "suspended") return "SUSPENDED";
	if (at < entry.validFrom) return "NOT_YET_VALID";
	if (entry.validTo !== null && at >= entry.validTo) return "EXPIRED";
	return "AUTHORIZED";
}

export type DecisionOutcome = {
	decision: Decision;
	entry: MatchedEntry | null;
};

/**
 * Evaluate a set of matching entries at a point in time.
 * `ecosystemExists` false short-circuits to ECOSYSTEM_UNKNOWN.
 * An empty candidate list yields NOT_FOUND.
 */
export function resolveDecision(
	ecosystemExists: boolean,
	candidates: MatchedEntry[],
	at: Date,
	suppliedSubject: Record<string, string | undefined> = {},
): DecisionOutcome {
	if (!ecosystemExists) return { decision: "ECOSYSTEM_UNKNOWN", entry: null };

	// Filter by subject constraints before deciding; a mismatch is NOT_FOUND.
	const eligible = candidates.filter((entry) =>
		subjectMatches(suppliedSubject, entry.constraints),
	);
	if (eligible.length === 0) return { decision: "NOT_FOUND", entry: null };

	let best: DecisionOutcome = { decision: "AUTHORIZED", entry: null };
	for (const candidate of eligible) {
		const decision = decideEntry(candidate, at);
		if (SEVERITY[decision] > SEVERITY[best.decision]) {
			best = { decision, entry: candidate };
		} else if (SEVERITY[decision] === SEVERITY[best.decision] && best.entry === null) {
			best = { decision, entry: candidate };
		}
	}
	return best;
}
