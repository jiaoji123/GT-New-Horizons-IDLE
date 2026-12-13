import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = "src/factory/machines/construction";
const { outputFiles } = await build({
  absWorkingDir: root,
  stdin: {
    resolveDir: root,
    contents: `
      export { constructionParts, hasSteamStructureTier } from "./${directory}/construction";
      export { structureCells, roleOptions, spatialTierChoices, supportsSpatialBuild, spatialStructureLevels,
        CLEANROOM, NANO_FORGE, DISTILLATION_TOWER, BRICKED_FURNACE } from "./${directory}/spatial";
      export { EBF_ITEM } from "./src/factory/energy/model";
    `,
  },
  platform: "node",
  format: "esm",
  bundle: true,
  write: false,
  logLevel: "warning",
});
const runtime = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
const read = async path => JSON.parse(await readFile(new URL("../" + path, import.meta.url), "utf8"));
const [audit, inventory, faces, legacy] = await Promise.all([
  read(directory + "/multiblock-source-audit.json"),
  read("docs/multiblock-texture-inventory.json"),
  read(directory + "/structure-texture-faces.json"),
  read(directory + "/structure-textures.json"),
]);
const {
  constructionParts, hasSteamStructureTier, structureCells, roleOptions, spatialTierChoices,
  supportsSpatialBuild, spatialStructureLevels, CLEANROOM, NANO_FORGE, DISTILLATION_TOWER, BRICKED_FURNACE, EBF_ITEM,
} = runtime;

function previewVariants(id, parts) {
  if (id === NANO_FORGE) return Array.from({ length: 4 }, (_, i) => ({ nanoTier: i + 1 }));
  if (id === DISTILLATION_TOWER) return Array.from({ length: 10 }, (_, i) => ({ height: i + 3 }));
  if (id === EBF_ITEM) return parts[1].options.map(({ id: coil }) => ({ coil }));
  const tiers = spatialStructureLevels(id);
  // Room dimensions reuse the same material set. A larger room also includes ceiling filters.
  if (id === CLEANROOM) return [tiers[0], tiers[tiers.length - 1]].map(structureTier => ({ structureTier }));
  const shapes = tiers.length ? tiers.map(structureTier => ({ structureTier })) : [{}];
  return hasSteamStructureTier(id)
    ? shapes.flatMap(shape => [1, 2].map(steamTier => ({ ...shape, steamTier })))
    : shapes;
}

const textureErrors = new Map();
const checkedPngs = new Map();
function checkPng(path, art, imported) {
  if (!checkedPngs.has(path)) checkedPngs.set(path, (async () => {
    try {
      const data = await readFile(new URL("../public/structure-blocks/" + path, import.meta.url));
      if (data.length < 45 || data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
          data.toString("ascii", 12, 16) !== "IHDR" || !data.readUInt32BE(16) || !data.readUInt32BE(20)) {
        return "invalid PNG header or dimensions";
      }
      if (imported && !art.endsWith(createHash("sha256").update(data).digest("hex").slice(0, 20))) {
        return "PNG content does not match its file name";
      }
    } catch (error) {
      return error.code ?? error.message;
    }
  })());
  return checkedPngs.get(path);
}
const coordinates = [];
let checkedPositions = 0;
const unresolved = new Set();
const available = (status) => ["jar-faces", "existing-face", "runtime-machine-faces", "runtime-block-faces"].includes(status);
const unknown = new Set();
const used = new Set();
async function coverage(id) {
  used.add(id);
  const record = inventory[id];
  if (!record) unknown.add(id);
  const mapping = faces[id];
  if (mapping) {
    if (![3, 6].includes(mapping.length) ||
        !mapping.every(name => /^(block|glass)-[a-f0-9]{20}$/.test(name))) {
      textureErrors.set(id, "invalid imported face mapping");
    } else {
      const errors = await Promise.all(mapping.map(name => checkPng("imported/" + name + ".png", name, true)));
      const error = errors.find(Boolean);
      if (!error) return record?.status ?? "runtime-block-faces";
      textureErrors.set(id, error);
    }
  } else if (record?.status === "existing-face") {
    const coil = /^gregtech:gt\.blockcasings5(?:@(\d+))?$/.exec(id);
    const art = legacy.blocks[id] ?? (coil ? "coil" + (Number(coil[1]) ? "-" + coil[1] : "") : undefined);
    const error = art === record.art && art ? await checkPng(art + ".png", art, false) : "legacy art mapping differs";
    if (!error) return record.status;
    textureErrors.set(id, error);
  }
  unresolved.add(id);
  return textureErrors.has(id) ? "invalid-face-files" : record?.status ?? "not-in-texture-inventory";
}
const textureCoverage = new Map();
function statusFor(id) {
  if (!textureCoverage.has(id)) textureCoverage.set(id, coverage(id));
  return textureCoverage.get(id);
}

function partOptions(part, replacement, fixed) {
  if (fixed) return [fixed];
  if (replacement) return [replacement];
  return [...new Set([part.id, ...(part.options ?? []).map(option => option.id)])];
}

const machines = {};
for (const [id, source] of Object.entries(audit)) {
  const parts = constructionParts(id) ?? [];
  const spatial = supportsSpatialBuild(id);
  const controllerTexture = await statusFor(id);
  const resourceCoverage = new Map([[id, controllerTexture]]);
  const register = async items => {
    const statuses = await Promise.all(items.map(statusFor));
    items.forEach((item, index) => resourceCoverage.set(item, statuses[index]));
  };
  const variants = [];
  for (const selection of spatial ? previewVariants(id, parts) : []) {
    const groups = new Map();
    const tierChoices = spatialTierChoices(id, selection);
    const cells = structureCells(id, { ...selection, cells: {} });
    const keys = new Set(cells.map(cell => cell.key));
    if (keys.size !== cells.length || cells.filter(cell => cell.part === -1).length !== 1 ||
        cells.some(cell => cell.key !== [cell.x, cell.y, cell.z].join(",") ||
          ![cell.x, cell.y, cell.z].every(Number.isInteger))) {
      coordinates.push({ id, selection });
    }
    checkedPositions += cells.length;
    for (const cell of cells) {
      const roles = [...new Set([cell.part, ...roleOptions(cell)])].sort((a, b) => a - b);
      const key = roles.join(",");
      if (!groups.has(key)) groups.set(key, { roles, positions: [] });
      groups.get(key).positions.push(cell.key);
    }
    const activeRoles = new Set([...groups.values()].flatMap(group => group.roles));
    const materials = {};
    for (const role of [...activeRoles].sort((a, b) => a - b)) {
      if (role === -1) continue;
      const part = parts[role];
      if (!part) throw new Error(`Missing construction role ${role} for ${id}`);
      const items = partOptions(part, tierChoices[part.id], id === EBF_ITEM && role === 1 ? selection.coil : undefined);
      await register(items);
      materials[role] = items;
    }
    const optionalLava = id === BRICKED_FURNACE ? ["1,1,1", "1,2,1"] : undefined;
    if (optionalLava) await register(["minecraft:lava"]);
    const missing = [...new Set([id, ...Object.values(materials).flat(), ...(optionalLava ? ["minecraft:lava"] : [])])]
      .filter(item => !available(resourceCoverage.get(item)));
    variants.push({
      selection, materials, missing, optionalLava,
      locations: [...groups.values()].map(group => ({ roles: group.roles, xyz: group.positions.join(";") })),
    });
  }
  const quantityParts = spatial ? undefined : await Promise.all(parts.map(async part => {
    const items = partOptions(part);
    await register(items);
    return { label: part.label, baselineCount: part.count, items };
  }));
  machines[id] = {
    name: source.name, mode: spatial ? "spatial" : source.mode, sourcePath: source.sourcePath,
    sourceShapeNames: source.shapeNames, sourceTierDeclarations: source.tierDeclarations,
    textureStatus: Object.fromEntries(resourceCoverage),
    variants, quantityParts,
  };
}
const entries = Object.values(machines);
const summary = {
  controllers: entries.length,
  spatialControllers: entries.filter(machine => machine.variants.length).length,
  quantityOrBaselineOnly: entries.filter(machine => !machine.variants.length).length,
  spatialVariants: entries.reduce((total, machine) => total + machine.variants.length, 0),
  inventoryCandidates: Object.keys(inventory).length,
  linkedInventoryCandidates: Object.keys(inventory).filter(id => used.has(id)).length,
  spatialVariantsWithNoKnownTextureGaps: entries.flatMap(machine => machine.variants).filter(variant => !variant.missing.length).length,
  resourcesOutsideInventory: [...unknown].sort(),
  resolvedTextureIds: used.size - unresolved.size,
  unresolvedTextureIds: unresolved.size,
};
const unassigned = Object.keys(inventory).filter(id => !used.has(id));
const unmappedInventoryCandidates = unassigned.filter(id => !id.startsWith("tconstruct:"));
const outsideControllerScope = unassigned.filter(id => id.startsWith("tconstruct:"));
const output = new URL("../docs/multiblock-texture-by-machine.json", import.meta.url);
await writeFile(output, JSON.stringify({ summary, machines, unmappedInventoryCandidates, outsideControllerScope }, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));

console.log(JSON.stringify({ checkedPositions, checkedPngs: checkedPngs.size }));
if (unresolved.size || coordinates.length || summary.quantityOrBaselineOnly ||
    summary.spatialVariantsWithNoKnownTextureGaps !== summary.spatialVariants) {
  console.error(JSON.stringify({ coordinates, textureErrors: Object.fromEntries(textureErrors) }, null, 2));
  process.exitCode = 1;
}
