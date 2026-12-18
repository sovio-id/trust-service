// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { sqlClient } from "@trust-service/db";
import type { AuthUser } from "../auth/types";
import { isEcosystemMember } from "../auth/roles";

const app = new OpenAPIHono();

const EcosystemSchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	description: z.string().nullable(),
	logoUrl: z.string().nullable(),
	role: z.string().nullable(),
	status: z.string().nullable(),
});

const OrganisationSchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	description: z.string().nullable(),
	orgSlug: z.string().nullable(),
	logoUrl: z.string().nullable(),
	role: z.string().nullable(),
	ecosystems: z.array(EcosystemSchema),
});

const UserOrgEcosystemResponseSchema = z.object({
	user: z.object({
		id: z.string().uuid(),
		email: z.string().nullable(),
		firstName: z.string().nullable(),
		lastName: z.string().nullable(),
	}),
	organisations: z.array(OrganisationSchema),
});

const getUserOrgsEcosystemsRoute = createRoute({
	method: "get",
	path: "/orgs-ecosystems",
	tags: ["Users"],
	summary: "Get my organisations and ecosystems",
	description:
		"Retrieve all organisations and ecosystems for the authenticated user. Uses a VIEW over CREDEBL platform tables.",
	responses: {
		200: {
			content: {
				"application/json": {
					schema: UserOrgEcosystemResponseSchema,
				},
			},
			description: "User organisations and ecosystems retrieved successfully",
		},
		404: {
			description: "User not found",
		},
	},
});

interface ViewRow {
	keycloak_user_id: string;
	user_id: string;
	user_email: string | null;
	user_first_name: string | null;
	user_last_name: string | null;
	org_id: string | null;
	org_name: string | null;
	org_description: string | null;
	org_slug: string | null;
	org_logo_url: string | null;
	org_role: string | null;
	ecosystem_id: string | null;
	ecosystem_name: string | null;
	ecosystem_description: string | null;
	ecosystem_logo_url: string | null;
	ecosystem_role: string | null;
	ecosystem_org_status: string | null;
}

app.openapi(getUserOrgsEcosystemsRoute, async (c) => {
	const tokenUser = (c as any).get("user") as AuthUser;
	const keycloakUserId = tokenUser.id;

	const rows = await sqlClient<ViewRow[]>`
		SELECT * FROM trust_service.user_org_ecosystem_details
		WHERE keycloak_user_id = ${keycloakUserId}
	`;

	if (rows.length === 0) {
		return c.json({ error: "User not found" }, 404);
	}

	const first = rows[0]!;
	const user = {
		id: first.user_id,
		email: first.user_email,
		firstName: first.user_first_name,
		lastName: first.user_last_name,
	};

	const orgsMap = new Map<
		string,
		{
			id: string;
			name: string;
			description: string | null;
			orgSlug: string | null;
			logoUrl: string | null;
			role: string | null;
			ecosystems: Map<string, {
				id: string;
				name: string;
				description: string | null;
				logoUrl: string | null;
				role: string | null;
				status: string | null;
			}>;
		}
	>();

	for (const row of rows) {
		if (!row.org_id) continue;

		if (!orgsMap.has(row.org_id)) {
			orgsMap.set(row.org_id, {
				id: row.org_id,
				name: row.org_name!,
				description: row.org_description,
				orgSlug: row.org_slug,
				logoUrl: row.org_logo_url,
				role: row.org_role,
				ecosystems: new Map(),
			});
		}

		const org = orgsMap.get(row.org_id)!;

		if (row.ecosystem_id && !org.ecosystems.has(row.ecosystem_id)) {
			org.ecosystems.set(row.ecosystem_id, {
				id: row.ecosystem_id,
				name: row.ecosystem_name!,
				description: row.ecosystem_description,
				logoUrl: row.ecosystem_logo_url,
				role: row.ecosystem_role,
				status: row.ecosystem_org_status,
			});
		}
	}

	const organisations = Array.from(orgsMap.values())
		.filter((org) => org.ecosystems.size > 0)
		.map((org) => ({
			...org,
			ecosystems: Array.from(org.ecosystems.values()),
		}));

	return c.json({ user, organisations });
});

// GET /ecosystem/:ecosystemId/orgs - Fetch all organisations by ecosystem ID
const EcosystemOrgSchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	description: z.string().nullable(),
	orgSlug: z.string().nullable(),
	logoUrl: z.string().nullable(),
	role: z.string().nullable(),
});

const getOrgsByEcosystemRoute = createRoute({
	method: "get",
	path: "/ecosystem/{ecosystemId}/orgs",
	tags: ["Users"],
	summary: "Get organisations by ecosystem ID",
	description:
		"Retrieve all organisations that belong to a specific ecosystem from CREDEBL platform tables.",
	request: {
		params: z.object({
			ecosystemId: z
				.string()
				.min(1, "Ecosystem ID is required")
				.openapi({
					param: { name: "ecosystemId", in: "path" },
					example: "8daf616f-d795-49bd-b5c1-f6e400c406af",
				}),
		}),
	},
	responses: {
		200: {
			content: {
				"application/json": {
					schema: z.array(EcosystemOrgSchema),
				},
			},
			description: "Organisations retrieved successfully",
		},
		403: { description: "Caller is not a member of the ecosystem" },
	},
});

interface EcosystemOrgRow {
	org_id: string;
	org_name: string;
	org_description: string | null;
	org_slug: string | null;
	org_logo_url: string | null;
	ecosystem_role: string | null;
}

app.openapi(getOrgsByEcosystemRoute, async (c) => {
	const { ecosystemId } = c.req.valid("param");
	const user = (c as any).get("user") as AuthUser;
	if (!isEcosystemMember(user, ecosystemId)) {
		return c.json({ error: "Access denied", message: "You must be a member of this ecosystem" }, 403);
	}

	const rows = await sqlClient<EcosystemOrgRow[]>`
		SELECT
			o.id AS org_id,
			o.name AS org_name,
			o.description AS org_description,
			o."orgSlug" AS org_slug,
			o."logoUrl" AS org_logo_url,
			er.name AS ecosystem_role
		FROM public.ecosystem_orgs eo
		JOIN public.organisation o ON o.id = eo."orgId"
		JOIN public.ecosystem_roles er ON er.id = eo."ecosystemRoleId"
		WHERE eo."ecosystemId" = ${ecosystemId}
		  AND eo."deletedAt" IS NULL
		ORDER BY o.name
	`;

	const organisations = rows.map((row) => ({
		id: row.org_id,
		name: row.org_name,
		description: row.org_description,
		orgSlug: row.org_slug,
		logoUrl: row.org_logo_url,
		role: row.ecosystem_role,
	}));

	return c.json(organisations);
});

export default app;
