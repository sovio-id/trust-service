import type { Context } from "hono";

export const CREDEBL_ROLES = [
	"owner",
	"super_admin",
	"admin",
	"issuer",
	"verifier",
	"holder",
	"member",
	"platform_admin",
	// Trust-registry (CDPI A.2) roles.
	"operator",
	"ecosystem_authority",
	"auditor",
] as const;

export type CredeblRole = (typeof CREDEBL_ROLES)[number];

export const ECOSYSTEM_ROLES = ["lead", "member"] as const;
export type EcosystemRole = (typeof ECOSYSTEM_ROLES)[number];

export interface ResourceAccess {
	[clientId: string]: {
		roles: string[];
	};
}

export interface EcosystemRoleAccess {
	lead: string[];
	member: string[];
}

export interface EcosystemAccess {
	[orgId: string]: {
		ecosystem_role: EcosystemRoleAccess;
	};
}

export interface JwtPayload {
	iss: string;
	sub: string;
	aud: string | string[];
	azp?: string;
	sid?: string;
	exp: number;
	iat: number;
	scope?: string;
	/** Keycloak Authentication Method References, e.g. ["pwd", "otp"] when MFA is used. */
	amr?: string[];
	email?: string;
	name?: string;
	preferred_username?: string;
	client_id?: string;
	resource_access?: ResourceAccess;
	/** Slugs an ecosystem_authority is allowed to write to (PoC claim). */
	registry_ecosystems?: string[];
	realm_access?: {
		roles: string[];
	};
	ecosystem_access?: EcosystemAccess;
}

export interface AuthUser {
	id: string;
	email?: string;
	name?: string;
	roles: CredeblRole[];
	clientRoles: ResourceAccess;
	ecosystemAccess: EcosystemAccess;
	sessionId?: string;
	rawPayload: JwtPayload;
}

export interface AuthContext extends Context {
	get(key: "user"): AuthUser;
	set(key: "user", value: AuthUser): void;
}

export interface AuthEnv {
	KEYCLOAK_URL: string;
	KEYCLOAK_REALM: string;
	JWT_AUDIENCE?: string;
}
