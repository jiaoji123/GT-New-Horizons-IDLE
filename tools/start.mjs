import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const runtime = resolve(root, ".runtime");
await mkdir(runtime, { recursive: true });
const server = resolve(runtime, "server.mjs");
await build({ absWorkingDir: root, entryPoints: ["server/standalone.ts"], outfile: server, bundle: true,
  platform: "node", format: "esm", target: "node22", packages: "external" });
process.env.FZGTNH_DIST ??= resolve(root, "dist");
await import(new URL("../.runtime/server.mjs", import.meta.url).href);
