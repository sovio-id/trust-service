import { createMiddleware } from "hono/factory";
import type { AuthUser, CredeblRole } from "../auth";

export const REGISTRY_OPERATOR: CredeblRole = "operator";
export const REGISTRY_AUTHORITY: CredeblRole = "ecosystem_authority";
export const REGISTRY_AUDITOR: CredeblRole = "auditor";

function currentUser(c: { get(key: "user"): AuthUser | undefined }): AuthUser | null {
	return c.get("user") ?? null;
}

function mfaRequired(): boolean {
	return (process.env.REGISTRY_REQUIRE_MFA ?? "false").toLowerCase() === "true";
}

/** All admin routes require authentication plus MFA when REGISTRY_REQUIRE_MFA=true. */
export const requireRegistryAuth = createMiddleware(async (c, next) => {
	const user = currentUser(c);
	if (!user) return c.json({ error: "Authentication required" }, 401);

	if (mfaRequired()) {
		const amr = user.rawPayload.amr ?? [];
		const hasMfa = amr.some((method) =>
			["mfa", "otp", "totp", "webauthn", "sms", "email"].includes(method.toLowerCase()),
		);
		if (!hasMfa) {
			return c.json(
				{ error: "MFA required", message: "Admin access requires a multi-factor authenticated session" },
				403,
			);
		}
	}
	await next();
});

export function requireRegistryRoles(allowed: CredeblRole[]) {
	return createMiddleware(async (c, next) => {
		const user = currentUser(c);
		if (!user) return c.json({ error: "Authentication required" }, 401);
		if (!user.roles.some((role) => allowed.includes(role))) {
			return c.json(
				{
					error: "Access denied",
					message: `Required roles: ${allowed.join(", ")}. Your roles: ${user.roles.join(", ") || "none"}`,
				},
				403,
			);
		}
		await next();
	});
}

export const requireOperator = requireRegistryRoles([REGISTRY_OPERATOR]);
export const requireWriter = requireRegistryRoles([REGISTRY_OPERATOR, REGISTRY_AUTHORITY]);
export const requireAuditor = requireRegistryRoles([REGISTRY_OPERATOR, REGISTRY_AUDITOR]);

/** Ecosystem scope for writes: operator may write anywhere; authority only in claimed slugs. */
export function assertEcosystemWriteAllowed(user: AuthUser, ecosystemSlug: string): boolean {
	if (user.roles.includes(REGISTRY_OPERATOR)) return true;
	if (!user.roles.includes(REGISTRY_AUTHORITY)) return false;
	const claimName = process.env.REGISTRY_ECOSYSTEM_CLAIM || "registry_ecosystems";
	const allowed = (user.rawPayload as unknown as Record<string, unknown>)[claimName];
	return Array.isArray(allowed) && allowed.includes(ecosystemSlug);
}

/** Ecosystem scope for reads (auditor/operator): authority can read only its own slugs. */
export function assertEcosystemReadAllowed(user: AuthUser, ecosystemSlug?: string | null): boolean {
	if (user.roles.includes(REGISTRY_OPERATOR) || user.roles.includes(REGISTRY_AUDITOR)) return true;
	if (!ecosystemSlug) return false;
	if (user.roles.includes(REGISTRY_AUTHORITY)) {
		return assertEcosystemWriteAllowed(user, ecosystemSlug);
	}
	return false;
}
