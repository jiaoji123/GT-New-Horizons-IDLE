import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const data = fileURLToPath(new URL("../data", import.meta.url));
const manifest = JSON.parse(await readFile(resolve(data, "manifest.json"), "utf8"));
for (const [name, expected] of Object.entries(manifest.files)) {
  const file = resolve(data, name);
  if (!file.startsWith(data + sep)) throw new Error(`无效数据路径：${name}`);
  if ((await stat(file)).size !== expected.bytes) throw new Error(`文件大小有误：${name}`);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  if (hash.digest("hex") !== expected.sha256) throw new Error(`文件校验失败：${name}`);
}
console.log(`${manifest.dataset}：已校验 ${Object.keys(manifest.files).length} 个数据文件。`);
