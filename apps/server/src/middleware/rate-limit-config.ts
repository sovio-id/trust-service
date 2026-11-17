export const RATE_LIMIT = {
	DID_CHECK: {
		max: 30,
		windowMs: 60_000, // 1 minute
	},
} as const;
