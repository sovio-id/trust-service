// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import type { MiddlewareHandler } from "hono";

interface RateLimitEntry {
	count: number;
	resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

function getClientIp(c: any): string {
	return (
		c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
		c.req.header("x-real-ip") ??
		"unknown"
	);
}

export function ipRateLimit(options: { max: number; windowMs: number }): MiddlewareHandler {
	return async (c, next) => {
		const ip = getClientIp(c);
		const now = Date.now();
		const entry = store.get(ip);

		if (!entry || entry.resetAt <= now) {
			store.set(ip, { count: 1, resetAt: now + options.windowMs });
		} else {
			entry.count++;
			if (entry.count > options.max) {
				const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
				return c.json(
					{ error: "Too many requests. Please try again later." },
					429,
					{ "Retry-After": String(retryAfter) },
				);
			}
		}

		await next();
	};
}
