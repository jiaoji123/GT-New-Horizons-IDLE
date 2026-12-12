import { build } from "esbuild";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = "src/factory/machines/construction";
const { outputFiles } = await build({
  absWorkingDir: root,
  stdin: {
    resolveDir: root,
    contents: `
      export { constructionParts, hasSteamStructureTier, steamStructureChoices } from "./${directory}/construction";
      export { structureCells, roleOptions, supportsSpatialBuild, spatialStructureLevels,
        NANO_FORGE, DISTILLATION_TOWER, BRICKED_FURNACE } from "./${directory}/spatial";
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
const [audit, inventory, faces, files] = await Promise.all([
  read(directory + "/multiblock-source-audit.json"),
  read("docs/multiblock-texture-inventory.json"),
  read(directory + "/structure-texture-faces.json"),
  readdir(new URL("../public/structure-blocks/imported", import.meta.url)),
]);
const {
  constructionParts, hasSteamStructureTier, steamStructureChoices, structureCells, roleOptions,
  supportsSpatialBuild, spatialStructureLevels, NANO_FORGE, DISTILLATION_TOWER, BRICKED_FURNACE, EBF_ITEM,
} = runtime;

function previewVariants(id, parts) {
  if (id === NANO_FORGE) return Array.from({ length: 4 }, (_, i) => ({ nanoTier: i + 1 }));
  if (id === DISTILLATION_TOWER) return Array.from({ length: 10 }, (_, i) => ({ height: i + 3 }));
  if (id === EBF_ITEM) return parts[1].options.map(({ id: coil }) => ({ coil }));
  const tiers = spatialStructureLevels(id);
  const shapes = tiers.length ? tiers.map(structureTier => ({ structureTier })) : [{}];
  return hasSteamStructureTier(id)
    ? shapes.flatMap(shape => [1, 2].map(steamTier => ({ ...shape, steamTier })))
    : shapes;
}

const importedFiles = new Set(files);
const unresolved = new Set();
const available = (status) => ["jar-faces", "existing-face", "runtime-machine-faces", "runtime-block-faces"].includes(status);
const unknown = new Set();
const used = new Set();
function coverage(id) {
  used.add(id);
  const record = inventory[id];
  if (!record) unknown.add(id);
  if (faces[id]?.every(name => importedFiles.has(name + ".png"))) return record?.status ?? "runtime-block-faces";
  if (record?.status === "existing-face") return record.status;
  unresolved.add(id);
  return record?.status === "jar-faces" || record?.status?.startsWith("runtime-") ? "missing-face-files" : record?.status ?? "not-in-texture-inventory";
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
  const controllerTexture = coverage(id);
  const resourceCoverage = new Map([[id, controllerTexture]]);
  const register = item => resourceCoverage.set(item, coverage(item));
  const variants = spatial ? previewVariants(id, parts).map(selection => {
    const groups = new Map();
    const tierChoices = selection.steamTier ? steamStructureChoices(id, selection.steamTier) : {};
    for (const cell of structureCells(id, { ...selection, cells: {} })) {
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
      for (const item of items) register(item);
      materials[role] = items;
    }
    const optionalLava = id === BRICKED_FURNACE ? ["1,1,1", "1,2,1"] : undefined;
    if (optionalLava) register("minecraft:lava");
    const missing = [...new Set([id, ...Object.values(materials).flat(), ...(optionalLava ? ["minecraft:lava"] : [])])]
      .filter(item => !available(resourceCoverage.get(item)));
    return {
      selection, materials, missing, optionalLava,
      locations: [...groups.values()].map(group => ({ roles: group.roles, xyz: group.positions.join(";") })),
    };
  }) : [];
  const quantityParts = spatial ? undefined : parts.map(part => {
    const items = partOptions(part);
    for (const item of items) register(item);
    return { label: part.label, baselineCount: part.count, items };
  });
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
