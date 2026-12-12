import { readFile, writeFile } from "node:fs/promises";

const [sourceRoot] = process.argv.slice(2);
if (!sourceRoot) throw new Error("Usage: node tools/generate-poor-ore-drops.mjs <GT5U src/main/java>");
const world = new URL("../src/exploration/world/", import.meta.url);
const read = async path => JSON.parse(await readFile(path, "utf8"));
const oreDictionary = await read(new URL("../src/factory/wires/wire-ore-index.json", import.meta.url));
const adapters = await readFile(sourceRoot + "/gregtech/common/ores/SmallOreDrops.java", "utf8");
const materials = await readFile(sourceRoot + "/gregtech/loaders/materials/MaterialsInit.java", "utf8");
const rules = [...adapters.matchAll(/\w+\(OrePrefixes\.(\w+), (?:OrePrefixes\.(\w+)|null), (\d+)\)/g)];
if (rules.length !== 7) throw new Error("Could not resolve all SmallOreDrops rules");
const counts = new Map();
for (const declaration of materials.split(/(?=private static Materials load)/)) {
  const name = declaration.match(/\.setName\("([^"]+)"\)/)?.[1];
  const count = declaration.match(/\.setOreMultiplier\((\d+)\)/)?.[1];
  if (name && count) counts.set(name.toLowerCase(), Number(count));
}

const preferred = new Map();
for (const [id, tags] of Object.entries(oreDictionary)) {
  for (const tag of tags) {
    const current = preferred.get(tag);
    if (!current || (id.startsWith("gregtech:") && !current.startsWith("gregtech:"))) preferred.set(tag, id);
  }
}

const ores = new Set();
for (const dimension of ["overworld", "nether", "twilight"]) {
  const data = await read(new URL(dimension + "-ores.json", world));
  for (const vein of data.veins) for (const ore of vein.ores) ores.add(ore.id);
  for (const { ore } of data.smallOres) ores.add(ore.id);
}

const result = {};
for (const id of [...ores].sort()) {
  const material = oreDictionary[id]?.find(tag => tag.startsWith("rawOre"))?.slice(6);
  if (!material) throw new Error("Missing raw ore dictionary registration for " + id);
  const weights = new Map();
  for (const [, primary, fallback, weight] of rules) {
    const item = preferred.get(primary + material) ?? (fallback && preferred.get(fallback + material));
    if (item) weights.set(item, (weights.get(item) ?? 0) + Number(weight));
  }
  if (!weights.size) throw new Error("Empty poor ore drop pool for " + id);
  result[id] = { count: counts.get(material.toLowerCase()) ?? 1, items: [...weights] };
}

await writeFile(new URL("poor-ore-drops.json", world), JSON.stringify(result, null, 2) + "\n");
console.log(`Resolved ${ores.size} poor ore drop pools.`);
