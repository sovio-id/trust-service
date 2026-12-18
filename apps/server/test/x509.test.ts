// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { appFor, ECO_A, ECO_B, json, makeUser } from "./helpers/app";
import {
	dbEnabled,
	linkOrgToEcosystem,
	linkTenantToOrg,
	resetData,
	seedCert,
	seedEntity,
	setupDatabase,
} from "./helpers/db";
import { EXPIRED_CERT, toPem, VALID_CERT_1, VALID_CERT_2 } from "./fixtures/certs";
import x509Routes from "../src/routes/x509-certificates";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_ORG = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const TENANT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const lead = makeUser({ lead: [ECO_A], member: [ECO_A] });
const api = (user = lead) => appFor("/api/x509-certificates", x509Routes, user);
const base = "/api/x509-certificates";

describe.skipIf(!dbEnabled)("x509 certificate routes", () => {
	beforeAll(setupDatabase);
	beforeEach(resetData);

	describe("POST /", () => {
		test("creates a certificate and derives expiresAt from the cert", async () => {
			const e = await seedEntity(ECO_A);
			const res = await api().request(`${base}?ecosystemId=${ECO_A}`, json({ certificateData: VALID_CERT_1, entityId: e.id }));
			expect(res.status).toBe(201);
			const body = (await res.json()) as { expiresAt: string; status: string; createdBy: string };
			expect(new Date(body.expiresAt).getUTCFullYear()).toBe(2126);
			expect(body).toMatchObject({ status: "active", createdBy: "user-1" });
		});

		test("400 for data that is not a certificate", async () => {
			const e = await seedEntity(ECO_A);
			const res = await api().request(`${base}?ecosystemId=${ECO_A}`, json({ certificateData: "bm90IGEgY2VydA==", entityId: e.id }));
			expect(res.status).toBe(400);
			expect(((await res.json()) as { error: string }).error).toContain("Invalid X.509");
		});

		test("400 for an expired certificate", async () => {
			const e = await seedEntity(ECO_A);
			const res = await api().request(`${base}?ecosystemId=${ECO_A}`, json({ certificateData: EXPIRED_CERT, entityId: e.id }));
			expect(res.status).toBe(400);
			expect(((await res.json()) as { error: string }).error).toContain("expired");
		});

		test("404 when the entity belongs to another ecosystem", async () => {
			const other = await seedEntity(ECO_B);
			const res = await api().request(`${base}?ecosystemId=${ECO_A}`, json({ certificateData: VALID_CERT_1, entityId: other.id }));
			expect(res.status).toBe(404);
		});

		test("403 for a member who is not a lead", async () => {
			const e = await seedEntity(ECO_A);
			const res = await api(makeUser({ member: [ECO_A] })).request(
				`${base}?ecosystemId=${ECO_A}`,
				json({ certificateData: VALID_CERT_1, entityId: e.id }),
			);
			expect(res.status).toBe(403);
		});
	});

	describe("reads", () => {
		test("GET / is scoped to the ecosystem and ordered by expiry", async () => {
			const a = await seedEntity(ECO_A);
			const b = await seedEntity(ECO_B);
			await seedCert(a.id, VALID_CERT_1, { expiresAt: new Date("2127-01-01Z") });
			await seedCert(a.id, VALID_CERT_2, { expiresAt: new Date("2126-01-01Z") });
			await seedCert(b.id, VALID_CERT_1);
			const res = await api().request(`${base}?ecosystemId=${ECO_A}`);
			const rows = (await res.json()) as { certificateData: string }[];
			expect(rows.map((r) => r.certificateData)).toEqual([VALID_CERT_2, VALID_CERT_1]);
		});

		test("GET /{id} is 404 across ecosystems", async () => {
			const b = await seedEntity(ECO_B);
			const cert = await seedCert(b.id, VALID_CERT_1);
			const user = makeUser({ member: [ECO_A, ECO_B] });
			expect((await api(user).request(`${base}/${cert.id}?ecosystemId=${ECO_B}`)).status).toBe(200);
			expect((await api(user).request(`${base}/${cert.id}?ecosystemId=${ECO_A}`)).status).toBe(404);
		});

		test("GET /entity/{entityId} paginates", async () => {
			const e = await seedEntity(ECO_A);
			for (let i = 0; i < 3; i++) await seedCert(e.id, VALID_CERT_1, { expiresAt: new Date(`212${6 + i}-01-01Z`) });
			const res = await api().request(`${base}/entity/${e.id}?ecosystemId=${ECO_A}&page=2&limit=2`);
			const body = (await res.json()) as { data: unknown[]; pagination: object };
			expect(body.data).toHaveLength(1);
			expect(body.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
		});

		test("GET /entity/{entityId} is 404 for an entity in another ecosystem", async () => {
			const b = await seedEntity(ECO_B);
			expect((await api().request(`${base}/entity/${b.id}?ecosystemId=${ECO_A}`)).status).toBe(404);
		});

		test("GET /ecosystems uses explicit ids, else the token's ecosystems, else 400", async () => {
			const a = await seedEntity(ECO_A);
			const b = await seedEntity(ECO_B);
			await seedCert(a.id, VALID_CERT_1);
			await seedCert(b.id, VALID_CERT_2);
			const user = makeUser({ lead: [ECO_A] });
			const get = async (u: ReturnType<typeof makeUser>, qs = "") =>
				api(u).request(`${base}/ecosystems${qs}`);

			const fromToken = (await (await get(user)).json()) as { certificateData: string }[];
			expect(fromToken.map((c) => c.certificateData)).toEqual([VALID_CERT_1]);

			const own = (await (await get(user, `?ecosystemIds=${ECO_A}`)).json()) as { certificateData: string }[];
			expect(own.map((c) => c.certificateData)).toEqual([VALID_CERT_1]);

			// an ecosystem the caller is not a member of is refused, not silently returned
			expect((await get(user, `?ecosystemIds=${ECO_B}`)).status).toBe(403);
			expect((await get(user, `?ecosystemIds=${ECO_A},${ECO_B}`)).status).toBe(403);

			expect((await get(makeUser())).status).toBe(400);
		});
	});

	describe("GET /org/{orgId}", () => {
		test("returns certificates of the org's ecosystems for the org's own client", async () => {
			const a = await seedEntity(ECO_A);
			const b = await seedEntity(ECO_B);
			await seedCert(a.id, VALID_CERT_1);
			await seedCert(b.id, VALID_CERT_2);
			await linkOrgToEcosystem(ORG, ECO_A);
			const res = await api(makeUser({ clientId: ORG })).request(`${base}/org/${ORG}`);
			expect(res.status).toBe(200);
			expect(((await res.json()) as { certificateData: string }[]).map((c) => c.certificateData)).toEqual([VALID_CERT_1]);
		});

		test("user tokens need the org in resource_access", async () => {
			await linkOrgToEcosystem(ORG, ECO_A);
			expect((await api(makeUser({ orgs: [ORG] })).request(`${base}/org/${ORG}`)).status).toBe(200);
			expect((await api(makeUser({ orgs: [OTHER_ORG] })).request(`${base}/org/${ORG}`)).status).toBe(403);
		});

		test("403 for another org's client, 401 for trust-service tokens", async () => {
			expect((await api(makeUser({ clientId: OTHER_ORG })).request(`${base}/org/${ORG}`)).status).toBe(403);
			expect((await api(makeUser({ clientId: "trust-service" })).request(`${base}/org/${ORG}`)).status).toBe(401);
		});

		test("404 when the org is in no ecosystem", async () => {
			expect((await api(makeUser({ clientId: ORG })).request(`${base}/org/${ORG}`)).status).toBe(404);
		});

		test("400 for a non-UUID org id", async () => {
			expect((await api(makeUser({ clientId: "not-a-uuid" })).request(`${base}/org/not-a-uuid`)).status).toBe(400);
		});
	});

	describe("PUT and DELETE", () => {
		test("PUT updates the status", async () => {
			const e = await seedEntity(ECO_A);
			const cert = await seedCert(e.id, VALID_CERT_1);
			const res = await api().request(`${base}/${cert.id}?ecosystemId=${ECO_A}`, json({ status: "inactive" }, "PUT"));
			expect(res.status).toBe(200);
			expect(await res.json()).toMatchObject({ status: "inactive", updatedBy: "user-1" });
		});

		test("PUT replaces the certificate when given PEM (stored as bare base64)", async () => {
			const e = await seedEntity(ECO_A);
			const cert = await seedCert(e.id, VALID_CERT_1);
			const res = await api().request(
				`${base}/${cert.id}?ecosystemId=${ECO_A}`,
				json({ certificateData: toPem(VALID_CERT_2) }, "PUT"),
			);
			expect(res.status).toBe(200);
			expect(((await res.json()) as { certificateData: string }).certificateData).toBe(VALID_CERT_2);
		});

		test("PUT accepts the same base64 DER format that POST accepts", async () => {
			const e = await seedEntity(ECO_A);
			const cert = await seedCert(e.id, VALID_CERT_1, { expiresAt: new Date("2100-01-01Z") });
			const res = await api().request(
				`${base}/${cert.id}?ecosystemId=${ECO_A}`,
				json({ certificateData: VALID_CERT_2 }, "PUT"),
			);
			expect(res.status).toBe(200);
			const body = (await res.json()) as { certificateData: string; expiresAt: string };
			expect(body.certificateData).toBe(VALID_CERT_2);
			expect(new Date(body.expiresAt).getUTCFullYear()).toBe(2126);
		});

		test("PUT rejects an expired base64 certificate", async () => {
			const e = await seedEntity(ECO_A);
			const cert = await seedCert(e.id, VALID_CERT_1);
			const res = await api().request(
				`${base}/${cert.id}?ecosystemId=${ECO_A}`,
				json({ certificateData: EXPIRED_CERT }, "PUT"),
			);
			expect(res.status).toBe(400);
			expect(((await res.json()) as { error: string }).error).toContain("expired");
		});

		test("PUT rejects data that is not a certificate", async () => {
			const e = await seedEntity(ECO_A);
			const cert = await seedCert(e.id, VALID_CERT_1);
			const res = await api().request(
				`${base}/${cert.id}?ecosystemId=${ECO_A}`,
				json({ certificateData: "bm90IGEgY2VydA==" }, "PUT"),
			);
			expect(res.status).toBe(400);
			expect(((await res.json()) as { error: string }).error).toContain("Invalid X.509");
		});

		test("PUT rejects an expired certificate", async () => {
			const e = await seedEntity(ECO_A);
			const cert = await seedCert(e.id, VALID_CERT_1);
			const res = await api().request(
				`${base}/${cert.id}?ecosystemId=${ECO_A}`,
				json({ certificateData: toPem(EXPIRED_CERT) }, "PUT"),
			);
			expect(res.status).toBe(400);
		});

		test("PUT / DELETE are 404 across ecosystems", async () => {
			const b = await seedEntity(ECO_B);
			const cert = await seedCert(b.id, VALID_CERT_1);
			const url = `${base}/${cert.id}?ecosystemId=${ECO_A}`;
			expect((await api().request(url, json({ status: "inactive" }, "PUT"))).status).toBe(404);
			expect((await api().request(url, { method: "DELETE" })).status).toBe(404);
		});

		test("DELETE removes the certificate (204), then 404", async () => {
			const e = await seedEntity(ECO_A);
			const cert = await seedCert(e.id, VALID_CERT_1);
			const url = `${base}/${cert.id}?ecosystemId=${ECO_A}`;
			expect((await api().request(url, { method: "DELETE" })).status).toBe(204);
			expect((await api().request(url, { method: "DELETE" })).status).toBe(404);
		});
	});

	describe("POST /verify", () => {
		test("verifies a stored certificate, optionally within given ecosystems", async () => {
			const a = await seedEntity(ECO_A);
			await seedCert(a.id, VALID_CERT_1);
			const verify = async (body: object) =>
				(await (await api().request(`${base}/verify`, json(body))).json()) as { verified: boolean };
			expect(await verify({ certificateData: VALID_CERT_1 })).toEqual({ verified: true });
			expect(await verify({ certificateData: VALID_CERT_2 })).toEqual({ verified: false });
			expect(await verify({ certificateData: VALID_CERT_1, ecosystemIds: [ECO_A] })).toEqual({ verified: true });
			expect(await verify({ certificateData: VALID_CERT_1, ecosystemIds: [ECO_B] })).toEqual({ verified: false });
		});
	});

	describe("POST /validate (match leaf certificate)", () => {
		const match = (user: ReturnType<typeof makeUser>, body: object) => api(user).request(`${base}/validate`, json(body));

		test("401 for user tokens", async () => {
			expect((await match(makeUser(), { x509: [VALID_CERT_1] })).status).toBe(401);
		});

		test("trust-service token needs a tenantId and a known tenant", async () => {
			const ts = makeUser({ clientId: "trust-service" });
			expect((await match(ts, { x509: [VALID_CERT_1] })).status).toBe(400);
			expect((await match(ts, { x509: [VALID_CERT_1], tenantId: TENANT })).status).toBe(404);
		});

		test("matches the leaf certificate through tenant -> org -> ecosystem", async () => {
			const a = await seedEntity(ECO_A);
			await seedCert(a.id, VALID_CERT_1);
			await linkOrgToEcosystem(ORG, ECO_A);
			await linkTenantToOrg(TENANT, ORG);
			const ts = makeUser({ clientId: "trust-service" });
			expect(await (await match(ts, { x509: [VALID_CERT_1], tenantId: TENANT })).json()).toEqual({ matched: true });
			// only the first (leaf) certificate is compared
			expect(await (await match(ts, { x509: [VALID_CERT_2, VALID_CERT_1], tenantId: TENANT })).json()).toEqual({ matched: false });
		});

		test("client token uses client_id as the org; no ecosystems means no match", async () => {
			const a = await seedEntity(ECO_A);
			await seedCert(a.id, VALID_CERT_1);
			expect(await (await match(makeUser({ clientId: ORG }), { x509: [VALID_CERT_1] })).json()).toEqual({ matched: false });
			await linkOrgToEcosystem(ORG, ECO_A);
			expect(await (await match(makeUser({ clientId: ORG }), { x509: [VALID_CERT_1] })).json()).toEqual({ matched: true });
		});

		test("400 for an empty certificate list", async () => {
			expect((await match(makeUser({ clientId: ORG }), { x509: [] })).status).toBe(400);
		});
	});

	describe("GET /trust-list (public)", () => {
		const list = async (qs = "") => {
			const res = await api(undefined).request(`${base}/trust-list${qs}`);
			expect(res.status).toBe(200);
			return (await res.json()) as string[];
		};

		test("returns only active, unexpired certificates of active entities", async () => {
			const active = await seedEntity(ECO_A);
			const inactiveEntity = await seedEntity(ECO_A, { status: "inactive" });
			await seedCert(active.id, VALID_CERT_1);
			await seedCert(active.id, VALID_CERT_2, { status: "inactive" });
			await seedCert(active.id, EXPIRED_CERT, { expiresAt: new Date("2020-01-02Z") });
			await seedCert(inactiveEntity.id, "SUSPENDEDENTITYCERT");
			expect(await list()).toEqual([VALID_CERT_1]);
		});

		test("de-duplicates and strips whitespace", async () => {
			const e = await seedEntity(ECO_A);
			await seedCert(e.id, VALID_CERT_1);
			await seedCert(e.id, `${VALID_CERT_1.slice(0, 40)}\n ${VALID_CERT_1.slice(40)}\n`);
			expect(await list()).toEqual([VALID_CERT_1]);
		});

		test("filters by ecosystemId when given", async () => {
			const a = await seedEntity(ECO_A);
			const b = await seedEntity(ECO_B);
			await seedCert(a.id, VALID_CERT_1);
			await seedCert(b.id, VALID_CERT_2);
			expect(await list(`?ecosystemId=${ECO_B}`)).toEqual([VALID_CERT_2]);
			expect((await list()).sort()).toEqual([VALID_CERT_1, VALID_CERT_2].sort());
		});
	});
});
