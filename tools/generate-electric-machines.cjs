// Read shared normalized exports without copying recipe shards or texture files.
const fs = require("node:fs"),
  path = require("node:path"),
  zlib = require("node:zlib");
const root = process.argv[2];
if (!root) throw new Error("Pass the local dataset directory");
const read = (file) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, file))));
const index = read("resource-index.json.gz"),
  families = new Map(),
  maps = new Map();
const tiers = [
  "ULV",
  "LV",
  "MV",
  "HV",
  "EV",
  "IV",
  "LuV",
  "ZPM",
  "UV",
  "UHV",
  "UEV",
  "UIV",
  "UMV",
  "UXV",
  "MAX",
];
for (const filename of fs
  .readdirSync(path.join(root, "recipes-shards"))
  .filter((n) => n.endsWith(".json.gz"))) {
  for (const r of read(path.join("recipes-shards", filename)).recipes) {
    const map = r.source?.recipeMap ?? r.machineType;
    if (r.eut > 0) maps.set(map, true);
    for (const h of r.machineHandlers || []) {
      let f = families.get(h.id);
      if (!f)
        families.set(
          h.id,
          (f = { id: h.id, kind: h.kind, positive: false, maps: new Set(), tier: null }),
        );
      f.maps.add(map);
      if (r.eut > 0 || h.eut > 0) f.positive = true;
      const tier = tiers.indexOf(h.minimumTier);
      if (tier >= 0) f.tier = Math.min(f.tier ?? tier, tier);
    }
  }
}
const denied = new Set(["furnace", "windmill", "bricked-blast-furnace", "coke-oven"]);
const nonElectric = (family) =>
  denied.has(family) || family.startsWith("steam-") || family.startsWith("high-pressure-steam-");
const definitions = new Map(),
  excluded = [];
const byId = new Map(index.machineHandlerIcons.map((h) => [h.resource.id, h]));
const add = (resource, family, explicitTier, recipeMaps, kind) => {
  if (!resource || nonElectric(family)) return;
  const tooltip = (resource.tooltip || []).join("\n").replace(/§./g, "");
  if (/Voltage OUT:/i.test(tooltip) && !/Voltage IN:/i.test(tooltip)) return;
  const inTier = tooltip.match(/Voltage IN:\s*[\d,]+\s*\((\w+)\)/i)?.[1];
  const tier = tiers.indexOf(explicitTier || inTier);
  const facts = families.get(family),
    old = definitions.get(resource.id);
  const hasInput = /Voltage IN:/i.test(tooltip);
  const positive = facts?.positive || recipeMaps.some((map) => maps.has(map));
  if (!hasInput && !positive && family !== "multi-smelter") return;
  definitions.set(resource.id, {
    itemId: resource.id,
    familyId: old?.familyId || family,
    kind: old?.kind || kind || facts?.kind || (hasInput ? "single" : "multiblock"),
    tier: tier >= 0 ? tier : (old?.tier ?? (facts?.tier != null ? Math.max(1, facts.tier) : 2)),
    recipeMaps: [...new Set([...(old?.recipeMaps || []), ...recipeMaps])],
  });
};
for (const h of index.machineHandlerIcons) {
  const f = families.get(h.familyId);
  if (nonElectric(h.familyId)) {
    excluded.push(h.familyId);
    continue;
  }
  const recipeMaps = [...(f?.maps || [])];
  if (!recipeMaps.length)
    for (const m of index.recipeMapIcons)
      if (m.resource.id === h.resource.id) recipeMaps.push(m.recipeMap);
  add(h.resource, h.familyId, undefined, recipeMaps, f?.kind);
  for (const t of h.tiers || []) add(t.resource, h.familyId, t.tier, recipeMaps, "single");
}
for (const m of index.recipeMapIcons) {
  const h = byId.get(m.resource.id);
  add(
    m.resource,
    h?.familyId || `map:${m.recipeMap}`,
    undefined,
    [m.recipeMap],
    h ? families.get(h.familyId)?.kind : undefined,
  );
}
const output = {
  dataset: "local-2.9.0-rc-2",
  machines: [...definitions.values()]
    .filter((d) => d.recipeMaps.length)
    .sort((a, b) => a.itemId.localeCompare(b.itemId)),
  excluded,
};
fs.writeFileSync(
  path.join(__dirname, "../src/factory/energy/electric-machines.json"),
  JSON.stringify(output, null, 2) + "\n",
);
console.log(`Generated ${output.machines.length} electrical machine IDs`);
