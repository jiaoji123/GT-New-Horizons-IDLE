// Generate definitions from upstream OreMixes and the shared local resource index.
const fs = require("node:fs");
const zlib = require("node:zlib");
const path = require("node:path");
const { createHash } = require("node:crypto");
const [source, index, language] = process.argv.slice(2);
if (!source || !index || !language)
  throw new Error(
    "Usage: node tools/generate-veins.cjs OreMixes.java resource-index.json.gz zh_CN.lang",
  );
const text = fs.readFileSync(source, "utf8");
const resources = JSON.parse(zlib.gunzipSync(fs.readFileSync(index))).resourceIndex;
const translations = Object.fromEntries(
  fs
    .readFileSync(language, "utf8")
    .split(/\r?\n/)
    .filter((x) => x.startsWith("ore.mix."))
    .map((x) => {
      const i = x.indexOf("=");
      return [x.slice(0, i), x.slice(i + 1).trim()];
    }),
);
const chinese = require("../src/localization/generated/resources.json");
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const raw = new Map();
for (const r of resources.filter((r) => /^Raw .* Ore$/.test(r.displayName))) {
  const key = norm(r.displayName.slice(4, -4));
  if (!raw.has(key) || r.id.startsWith("gregtech:gt.metaitem.03")) raw.set(key, r);
}
const aliases = {
  NaquadahEnriched: "Enriched Naquadah",
  Lignite: "Lignite Coal",
  Cooperite: "Sheldonite",
  Uranium: "Uranium 238",
  Plutonium: "Plutonium 239",
  InfusedWater: "Water Infused Stone",
  InfusedFire: "Fire Infused Stone",
  InfusedEarth: "Earth Infused Stone",
  InfusedAir: "Air Infused Stone",
  InfusedEntropy: "Entropy Infused Stone",
  InfusedOrder: "Order Infused Stone",
  GarnetRed: "Red Garnet",
  GarnetYellow: "Yellow Garnet",
  CertusQuartzCharged: "Charged Certus Quartz",
  DraconiumAwakened: "Awakened Draconium",
  TengamRaw: "Raw Tengam",
  ZIRCONILITE: "Zirconolite",
  CROCROITE: "Crocoite",
  FLUORITE: "Fluorite (F)",
  RADIOBARITE: "Barite (Ra)",
  Thorianit: "Thorianite",
  Bismuthinit: "Bismuthinite",
  Olenit: "Olenite",
  FluorBuergerit: "Fluor-Buergerite",
  ChromoAluminoPovondrait: "Chromo-Alumino-Povondraite",
  VanadioOxyDravit: "Vanadio-Oxy-Dravite",
  Loellingit: "Loellingite",
  Roquesit: "Roquesite",
  Huebnerit: "Huebnerite",
  Djurleit: "Djurleite",
  Wittichenit: "Wittichenite",
  Forsterit: "Forsterite",
  Fayalit: "Fayalite",
  DescloiziteCUVO4: "Red Descloizite",
  DescloiziteZNVO4: "Orange Descloizite",
  Hedenbergit: "Hedenbergite",
  FuchsitAL: "Red Fuchsite",
  FuchsitCR: "Green Fuchsite",
};
const definitions = [],
  unavailable = [];
const pattern =
  /(\w+)\(new OreMixBuilder\(\)\.name\("([^"]+)"\)([\s\S]*?)(?=\n    \w+\(new OreMixBuilder|;\s*\n)/g;
for (const m of text.matchAll(pattern)) {
  const roles = [...m[3].matchAll(/\.(primary|secondary|inBetween|sporadic)\(([^)]+)\)/g)];
  const ores = new Map(),
    missing = [];
  for (const r of roles) {
    const material = r[2].split(".").pop(),
      item = raw.get(norm(aliases[material] || material));
    if (!item) {
      missing.push(material);
      continue;
    }
    const weight = r[1] === "sporadic" ? 1 : 2;
    const previous = ores.get(item.id);
    ores.set(item.id, {
      id: item.id,
      name: chinese["item:" + item.id] || item.displayName,
      weight: (previous?.weight || 0) + weight,
    });
  }
  const label = (translations[m[2]] || m[1]) + "矿脉";
  if (roles.length !== 4 || missing.length) {
    unavailable.push({ id: m[2].slice(8), label, missing: [...new Set(missing)] });
    continue;
  }
  const list = [...ores.values()];
  const id = m[2].slice(8);
  definitions.push({
    id,
    label,
    total: 100000,
    coverId: id === "magnetite" ? "gregtech:gt.metaitem.03@5032" : list[0].id,
    ores: list,
  });
}
const provenance = {
  url: "https://github.com/GTNewHorizons/GT5-Unofficial/blob/cec0f968ed521d4c9d8631667fa7f4f72b836941/src/main/java/gregtech/api/enums/OreMixes.java",
  sha256: createHash("sha256").update(text).digest("hex"),
};
fs.writeFileSync(
  path.join(__dirname, "../src/factory/resource-cards/veins/catalog.json"),
  JSON.stringify({ provenance, definitions, unavailable }, null, 2) + "\n",
);
console.log(
  `Generated ${definitions.length} available, ${unavailable.length} unavailable ore mixes`,
);
console.log(unavailable);
