import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { appFor, ECO_A, ECO_B, json, makeUser } from "./helpers/app";
import {
	dbEnabled,
	linkOrgToEcosystem,
	linkTenantToOrg,
	resetData,
	seedDid,
	seedEntity,
	setupDatabase,
} from "./helpers/db";
import didRoutes from "../src/routes/dids";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const lead = makeUser({ lead: [ECO_A], member: [ECO_A] });
const memberOnly = makeUser({ member: [ECO_A] });
const api = (user = lead) => appFor("/api/dids", didRoutes, user);

describe.skipIf(!dbEnabled)("DID routes", () => {
	beforeAll(setupDatabase);
	beforeEach(resetData);

	describe("POST /", () => {
		test("creates a DID and records the caller", async () => {
			const entity = await seedEntity(ECO_A);
			const res = await api().request(
				`/api/dids?ecosystemId=${ECO_A}`,
				json({ did: "did:web:example.com", entityId: entity.id }),
			);
			expect(res.status).toBe(201);
			const body = await res.json();
			expect(body).toMatchObject({ did: "did:web:example.com", status: "active", createdBy: "user-1" });
		});

		test("404 when the entity belongs to another ecosystem", async () => {
			const other = await seedEntity(ECO_B);
			const res = await api().request(
				`/api/dids?ecosystemId=${ECO_A}`,
				json({ did: "did:web:example.com", entityId: other.id }),
			);
			expect(res.status).toBe(404);
		});

		test("400 for a malformed DID", async () => {
			const entity = await seedEntity(ECO_A);
			const res = await api().request(`/api/dids?ecosystemId=${ECO_A}`, json({ did: "not-a-did", entityId: entity.id }));
			expect(res.status).toBe(400);
		});

		test("403 for a member who is not an ecosystem lead", async () => {
			const entity = await seedEntity(ECO_A);
			const res = await api(memberOnly).request(
				`/api/dids?ecosystemId=${ECO_A}`,
				json({ did: "did:web:example.com", entityId: entity.id }),
			);
			expect(res.status).toBe(403);
		});
	});

	describe("reads", () => {
		test("GET / lists only DIDs of the requested ecosystem", async () => {
			const a = await seedEntity(ECO_A);
			const b = await seedEntity(ECO_B);
			await seedDid(a.id, "did:web:a.example");
			await seedDid(b.id, "did:web:b.example");
			const res = await api().request(`/api/dids?ecosystemId=${ECO_A}`);
			expect(res.status).toBe(200);
			const rows = (await res.json()) as { did: string }[];
			expect(rows.map((r) => r.did)).toEqual(["did:web:a.example"]);
		});

		test("GET /{id} returns the DID, 404 for another ecosystem", async () => {
			const b = await seedEntity(ECO_B);
			const did = await seedDid(b.id, "did:web:b.example");
			expect((await api(makeUser({ member: [ECO_B] })).request(`/api/dids/${did.id}?ecosystemId=${ECO_B}`)).status).toBe(200);
			expect((await api(makeUser({ member: [ECO_A, ECO_B] })).request(`/api/dids/${did.id}?ecosystemId=${ECO_A}`)).status).toBe(404);
		});

		test("GET /entity/{entityId} filters by did and status", async () => {
			const e = await seedEntity(ECO_A);
			await seedDid(e.id, "did:web:one.example");
			await seedDid(e.id, "did:web:two.example", { status: "inactive" });
			const get = async (qs: string) =>
				(await (await api().request(`/api/dids/entity/${e.id}?ecosystemId=${ECO_A}${qs}`)).json()) as { did: string }[];
			expect(await get("")).toHaveLength(2);
			expect((await get("&status=inactive")).map((d) => d.did)).toEqual(["did:web:two.example"]);
			expect((await get("&did=did:web:one.example")).map((d) => d.did)).toEqual(["did:web:one.example"]);
		});

		test("GET /entity/{entityId} is 404 for an entity in another ecosystem", async () => {
			const b = await seedEntity(ECO_B);
			const res = await api().request(`/api/dids/entity/${b.id}?ecosystemId=${ECO_A}`);
			expect(res.status).toBe(404);
		});

		test("GET / requires ecosystem membership", async () => {
			const res = await api(makeUser({ member: [ECO_B] })).request(`/api/dids?ecosystemId=${ECO_A}`);
			expect(res.status).toBe(403);
		});
	});

	describe("PUT and DELETE", () => {
		test("PUT updates status and bumps updatedBy", async () => {
			const e = await seedEntity(ECO_A);
			const did = await seedDid(e.id, "did:web:a.example");
			const res = await api(makeUser({ id: "editor", lead: [ECO_A] })).request(
				`/api/dids/${did.id}?ecosystemId=${ECO_A}`,
				json({ status: "inactive" }, "PUT"),
			);
			expect(res.status).toBe(200);
			expect(await res.json()).toMatchObject({ status: "inactive", updatedBy: "editor", did: "did:web:a.example" });
		});

		test("PUT is 404 for a DID in another ecosystem", async () => {
			const b = await seedEntity(ECO_B);
			const did = await seedDid(b.id, "did:web:b.example");
			const res = await api().request(`/api/dids/${did.id}?ecosystemId=${ECO_A}`, json({ status: "inactive" }, "PUT"));
			expect(res.status).toBe(404);
		});

		test("DELETE removes the DID (204), then 404", async () => {
			const e = await seedEntity(ECO_A);
			const did = await seedDid(e.id, "did:web:a.example");
			const url = `/api/dids/${did.id}?ecosystemId=${ECO_A}`;
			expect((await api().request(url, { method: "DELETE" })).status).toBe(204);
			expect((await api().request(url, { method: "DELETE" })).status).toBe(404);
		});
	});

	describe("GET /check (public)", () => {
		test("reports whether a DID exists, optionally scoped to an ecosystem", async () => {
			const e = await seedEntity(ECO_A);
			await seedDid(e.id, "did:web:a.example");
			const check = async (qs: string) => (await (await api(undefined).request(`/api/dids/check?${qs}`)).json()) as { exists: boolean };
			expect(await check("did=did:web:a.example")).toEqual({ exists: true });
			expect(await check("did=did:web:missing.example")).toEqual({ exists: false });
			expect(await check(`did=did:web:a.example&ecosystemId=${ECO_A}`)).toEqual({ exists: true });
			expect(await check(`did=did:web:a.example&ecosystemId=${ECO_B}`)).toEqual({ exists: false });
		});

		test("400 for a malformed DID", async () => {
			expect((await api(undefined).request("/api/dids/check?did=nope")).status).toBe(400);
		});
	});

	describe("POST /verify", () => {
		const verify = (user: ReturnType<typeof makeUser>, body: object) => api(user).request("/api/dids/verify", json(body));

		test("401 for user tokens (no client_id)", async () => {
			expect((await verify(makeUser(), { did: "did:web:a.example" })).status).toBe(401);
		});

		test("trust-service token needs a tenantId and a known tenant", async () => {
			const ts = makeUser({ clientId: "trust-service" });
			expect((await verify(ts, { did: "did:web:a.example" })).status).toBe(400);
			expect((await verify(ts, { did: "did:web:a.example", tenantId: TENANT })).status).toBe(404);
		});

		test("trust-service token resolves tenant -> org -> ecosystems", async () => {
			const e = await seedEntity(ECO_A);
			await seedDid(e.id, "did:web:a.example");
			await linkOrgToEcosystem(ORG, ECO_A);
			await linkTenantToOrg(TENANT, ORG);
			const ts = makeUser({ clientId: "trust-service" });
			const res = await verify(ts, { did: "did:web:a.example", tenantId: TENANT });
			expect(await res.json()).toEqual({ verified: true });
		});

		test("client token uses its client_id as the org", async () => {
			const e = await seedEntity(ECO_A);
			await seedDid(e.id, "did:web:a.example");
			await linkOrgToEcosystem(ORG, ECO_A);
			const client = makeUser({ clientId: ORG });
			expect(await (await verify(client, { did: "did:web:a.example" })).json()).toEqual({ verified: true });
		});

		test("not verified when the DID is in an ecosystem the org does not belong to", async () => {
			const e = await seedEntity(ECO_B);
			await seedDid(e.id, "did:web:b.example");
			await linkOrgToEcosystem(ORG, ECO_A);
			const client = makeUser({ clientId: ORG });
			expect(await (await verify(client, { did: "did:web:b.example" })).json()).toEqual({ verified: false });
		});

		test("not verified when the org belongs to no ecosystem", async () => {
			const client = makeUser({ clientId: ORG });
			expect(await (await verify(client, { did: "did:web:a.example" })).json()).toEqual({ verified: false });
		});
	});
});
