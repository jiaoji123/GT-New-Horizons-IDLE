import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const esbuild = require.resolve("esbuild/bin/esbuild");
const output = join(root, "portable", "FZGTNH-Server");
mkdirSync(output, { recursive: true });
const bundled = join(output, "server.mjs");
const result = spawnSync(process.execPath, [esbuild, "server/lan/dedicated.ts", "--bundle", "--platform=node",
  "--format=esm", "--target=node22", "--log-level=warning", `--outfile=${bundled}`],
  { cwd: root, stdio: "inherit" });
if (result.error) throw result.error;
if (result.status !== 0 || !existsSync(bundled)) process.exit(result.status ?? 1);
copyFileSync(join(root, "docs", "dedicated-server.md"), join(output, "README.md"));
copyFileSync(join(root, "tools", "start-dedicated.sh"), join(output, "start.sh"));
console.log(bundled);
