import type { RouteHandler } from "@hono/zod-openapi";
import {
	findCandidates,
	ecosystemExists,
	getEcosystem,
	listEcosystems,
	listEntries,
	listIssuers,
	type QueryInput,
} from "./repository";
import { resolveDecision } from "./decision";
import { getSigner, getJwks } from "./signer";
import {
	authorizationsRoute,
	getEcosystemRoute,
	jwksRoute,
	listEcosystemsRoute,
	listEntriesRoute,
} from "./routes";

const ISSUER = () => process.env.REGISTRY_ISSUER || "trust-registry";
const TTL_SECONDS = 300;

function subjectFromQuery(query: Record<string, unknown>): Record<string, string | undefined> {
	return {
		C: query["subject.C"] as string | undefined,
		O: query["subject.O"] as string | undefined,
		OU: query["subject.OU"] as string | undefined,
		CN: query["subject.CN"] as string | undefined,
	};
}

export const authorizationsHandler: RouteHandler<typeof authorizationsRoute> = async (c) => {
	const query = c.req.valid("query");
	const at = query.at ? new Date(query.at) : new Date();
	if (Number.isNaN(at.getTime())) {
		return c.json({ error: "Invalid 'at' timestamp" }, 400);
	}

	const input: QueryInput = {
		ecosystem: query.ecosystem,
		identifierType: query.identifier_type,
		identifier: query.identifier,
		action: query.action,
		format: query.format,
		credentialType: query.credential_type,
	};

	const [exists, candidates] = await Promise.all([
		ecosystemExists(input.ecosystem),
		findCandidates(input),
	]);
	const outcome = resolveDecision(exists, candidates, at, subjectFromQuery(query));
	const authorized = outcome.decision === "AUTHORIZED";
	const entry = authorized ? outcome.entry : null;

	const result = {
		authorized,
		decision: outcome.decision,
		entry_id: entry?.id ?? null,
		entry_version: entry?.version ?? null,
		entity: entry
			? { id: entry.entityId, kind: entry.entityKind, name: entry.entityName }
			: null,
		valid_from: entry ? entry.validFrom.toISOString() : null,
		valid_to: entry?.validTo ? entry.validTo.toISOString() : null,
	};

	const iat = Math.floor(Date.now() / 1000);
	const exp = iat + TTL_SECONDS;
	const normalizedQuery = {
		ecosystem: input.ecosystem,
		identifier_type: input.identifierType,
		identifier: input.identifier,
		action: input.action,
		format: input.format,
		credential_type: input.credentialType,
		at: at.toISOString(),
	};

	const signer = await getSigner();
	const jws = await signer.sign({
		iss: ISSUER(),
		iat,
		exp,
		query: normalizedQuery,
		result,
	});

	const accept = c.req.header("Accept") || "";
	if (accept.includes("application/jwt")) {
		return c.body(jws, 200, { "Content-Type": "application/jwt" });
	}

	return c.json({ query: normalizedQuery, result, iat, exp, jws }, 200);
};

export const jwksHandler: RouteHandler<typeof jwksRoute> = async (c) => {
	return c.json(await getJwks(), 200);
};

export const listEcosystemsHandler: RouteHandler<typeof listEcosystemsRoute> = async (c) => {
	const rows = (await listEcosystems()) as unknown as {
		slug: string;
		name: string;
		description: string | null;
	}[];
	return c.json(rows, 200);
};

export const getEcosystemHandler: RouteHandler<typeof getEcosystemRoute> = async (c) => {
	const { slug } = c.req.valid("param");
	const eco = await getEcosystem(slug);
	if (!eco) return c.json({ error: "Ecosystem not found" }, 404);
	const rows = (await listIssuers(slug)) as unknown as Record<string, unknown>[];
	return c.json(rows, 200);
};

export const listEntriesHandler: RouteHandler<typeof listEntriesRoute> = async (c) => {
	const q = c.req.valid("query");
	const rows = (await listEntries({
		ecosystem: q.ecosystem,
		entity: q.entity,
		status: q.status,
		credentialType: q.credentialType,
		limit: q.limit ?? 50,
		offset: q.offset ?? 0,
	})) as unknown as Record<string, unknown>[];
	return c.json(rows, 200);
};
