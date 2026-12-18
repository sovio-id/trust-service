// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Source files must carry an SPDX licence identifier near the top (CONTRIBUTING.md, "Licence").
// Generated migrations are left out: they are applied as written and must not change.
const root = resolve(import.meta.dir, "../../..");
const needsHeader = (path: string) =>
	(path.endsWith(".ts") ||
		(path.endsWith(".sql") && !path.startsWith("packages/db/migrations/")) ||
		path === "Dockerfile" ||
		path === "Jenkinsfile" ||
		/^\.github\/(workflows\/.*|dependabot)\.ya?ml$/.test(path));

test("source files carry an SPDX-License-Identifier header", () => {
	const listed = Bun.spawnSync(["git", "ls-files"], { cwd: root });
	if (listed.exitCode !== 0) return; // not a git checkout (e.g. a source archive)
	const missing = listed.stdout
		.toString()
		.split("\n")
		.filter(needsHeader)
		.filter((path) => {
			const head = readFileSync(resolve(root, path), "utf8").split("\n", 6).join("\n");
			return !head.includes("SPDX-License-Identifier: Apache-2.0");
		});
	expect(missing).toEqual([]);
});
