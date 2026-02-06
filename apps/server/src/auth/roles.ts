import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import type { AuthUser, CredeblRole, EcosystemRole } from "./types";

export const ALLOWED_ROLES: CredeblRole[] = ["platform_admin", "admin"];

export function requireRoles(allowedRoles: CredeblRole[]) {
	return createMiddleware(async (c, next) => {
		const user = c.get("user") as AuthUser | undefined;

		if (!user) {
			throw new HTTPException(401, {
				message: "Authentication required",
			});
		}

		const hasRequiredRole = user.roles.some((role) =>
			allowedRoles.includes(role)
		);

		if (!hasRequiredRole) {
			throw new HTTPException(403, {
				message: `Access denied. Required roles: ${allowedRoles.join(", ")}. Your roles: ${user.roles.join(", ") || "none"}`,
			});
		}

		await next();
	});
}

export const requireTrustServiceAccess = requireRoles(ALLOWED_ROLES);

export const requirePlatformAdmin = requireRoles(["platform_admin"]);

export const requireAdminAccess = requireRoles(["platform_admin", "admin"]);

export function hasRole(user: AuthUser, role: CredeblRole): boolean {
	return user.roles.includes(role);
}

export function hasAnyRole(user: AuthUser, roles: CredeblRole[]): boolean {
	return user.roles.some((role) => roles.includes(role));
}

export function hasAllRoles(user: AuthUser, roles: CredeblRole[]): boolean {
	return roles.every((role) => user.roles.includes(role));
}

/**
 * Check if user has a specific ecosystem role for a given ecosystem
 */
export function hasEcosystemRole(
	user: AuthUser,
	ecosystemId: string,
	role: EcosystemRole
): boolean {
	const ecosystemAccess = user.ecosystemAccess;

	for (const orgAccess of Object.values(ecosystemAccess)) {
		const ecosystemRole = orgAccess.ecosystem_role;
		if (ecosystemRole[role]?.includes(ecosystemId)) {
			return true;
		}
	}

	return false;
}

/**
 * Check if user is a lead of the ecosystem
 */
export function isEcosystemLead(user: AuthUser, ecosystemId: string): boolean {
	return hasEcosystemRole(user, ecosystemId, "lead");
}

/**
 * Check if user is a member of the ecosystem (lead or member)
 */
export function isEcosystemMember(user: AuthUser, ecosystemId: string): boolean {
	return (
		hasEcosystemRole(user, ecosystemId, "lead") ||
		hasEcosystemRole(user, ecosystemId, "member")
	);
}

/**
 * Middleware to require ecosystem lead role for create/update/delete operations
 * Expects ecosystemId in query params
 */
export const requireEcosystemLead = createMiddleware(async (c, next) => {
	const user = c.get("user") as AuthUser | undefined;

	if (!user) {
		throw new HTTPException(401, {
			message: "Authentication required",
		});
	}

	const ecosystemId = c.req.query("ecosystemId");

	if (!ecosystemId) {
		throw new HTTPException(400, {
			message: "ecosystemId query parameter is required",
		});
	}

	if (!isEcosystemLead(user, ecosystemId)) {
		throw new HTTPException(403, {
			message: `Access denied. You must be a lead of ecosystem '${ecosystemId}' to perform this action`,
		});
	}

	await next();
});

/**
 * Middleware to require ecosystem member role for read operations
 * Expects ecosystemId in query params
 */
export const requireEcosystemMember = createMiddleware(async (c, next) => {
	const user = c.get("user") as AuthUser | undefined;

	if (!user) {
		throw new HTTPException(401, {
			message: "Authentication required",
		});
	}

	const ecosystemId = c.req.query("ecosystemId");

	if (!ecosystemId) {
		throw new HTTPException(400, {
			message: "ecosystemId query parameter is required",
		});
	}

	if (!isEcosystemMember(user, ecosystemId)) {
		throw new HTTPException(403, {
			message: `Access denied. You must be a member of ecosystem '${ecosystemId}' to perform this action`,
		});
	}

	await next();
});
