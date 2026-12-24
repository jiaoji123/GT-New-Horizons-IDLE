"""Build exploration ore pools from the local GTNH NEI worldgen export."""
import gzip
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
WORLD = ROOT / "src/exploration/world"
DATA = ROOT / "src/recipes/browser/worldgen-data.json"

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def height(text):
    match = re.fullmatch(r"(-?\d+)-(-?\d+)", text.removesuffix("*"))
    if not match:
        raise ValueError(f"Unsupported ore height: {text}")
    return dict(zip(("minY", "maxY"), map(int, match.groups())))

def main():
    data = read(DATA)
    dictionary = read(ROOT / "src/factory/wires/wire-ore-index.json")
    with gzip.open(ROOT / "data/gtnh/local-2.9.0-rc-2/resource-index.json.gz", "rt", encoding="utf-8") as source:
        index = json.load(source)
    catalog = {r["id"]: r for r in index["resourceIndex"] if r["kind"] == "item"}
    raw = {tag.removeprefix("rawOre"): item for item, tags in dictionary.items()
           if item in catalog for tag in tags if tag.startswith("rawOre")}
    known = {}
    for dimension in ("overworld", "nether", "twilight"):
        source = read(WORLD / f"{dimension}-ores.json")
        for ore in [o for vein in source["veins"] for o in vein["ores"]] + [o["ore"] for o in source["smallOres"]]:
            known.setdefault(ore["id"], ore)
    def ore(face):
        block = face["id"]
        tags = dictionary.get(block, [])
        variants = [tag.removeprefix("variantOre") for tag in tags if tag.startswith("variantOre")]
        materials = variants + [tag.removeprefix("ore") for tag in tags if tag.startswith("ore")]
        item = next((raw[name] for name in materials if name in raw), block)
        if item in known:
            return known[item]
        name = re.sub(r"^[A-Za-z][A-Za-z .'-]* (?=[\u3400-\u9fff])", "", face["name"])
        name = re.sub(r" Ore$", "矿石", name)
        return {"id": item, "name": name, "tier": 2}

    dimensions = {}
    vein_records = []
    small_records = []
    for table, target in (("veins", vein_records), ("poorOres", small_records)):
        for row in data[table]:
            codes = []
            for icon in row["dimensionIcons"]:
                code = icon["id"].rsplit("_", 1)[-1]
                if code in {"ow", "ne", "tf", "ed", "eg"}:
                    continue
                codes.append(code)
                dimensions[code] = {"name": icon["name"], "color": icon.get("dominantColor", "#797b82")}
            if not codes:
                continue
            if table == "veins":
                target.append({"dimensions": codes, "key": row["id"], **height(row["height"]),
                    **{key: row[key] for key in ("weight", "density", "size")},
                    "ores": [ore(layer[0]) for layer in row["layers"]]})
            else:
                mineral = ore(row["ores"][0])
                target.append({"dimensions": codes, **height(row["height"]), "amount": row["amountPerChunk"],
                    "ore": mineral, "drops": sorted({drop["id"] for drop in row["drops"] if drop["id"] in catalog})})

    path = WORLD / "space-ores.json"
    header = '  "dimensions": ' + json.dumps(dimensions, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    arrays = ['  "' + key + '": [\n' + ',\n'.join(
        '    ' + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows) + '\n  ]'
        for key, rows in (("veins", vein_records), ("smallOres", small_records))]
    path.write_text("{\n" + ",\n".join([header, *arrays]) + "\n}\n", encoding="utf-8")
    print(f"Dimensions: {len(dimensions)}, vein rules: {len(vein_records)}, poor ore rules: {len(small_records)}")

if __name__ == "__main__":
    main()
