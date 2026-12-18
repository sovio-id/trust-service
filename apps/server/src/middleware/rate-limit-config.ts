// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

export const RATE_LIMIT = {
	DID_CHECK: {
		max: 30,
		windowMs: 60_000, // 1 minute
	},
	TRUST_LIST: {
		max: 60,
		windowMs: 60_000, // 1 minute
	},
} as const;
