// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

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
	email?: string;
	name?: string;
	preferred_username?: string;
	client_id?: string;
	resource_access?: ResourceAccess;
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
