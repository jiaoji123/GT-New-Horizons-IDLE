"""Import the three GTNH NEI world generation tables and resolve local resource icons."""

import argparse
import gzip
import json
from pathlib import Path
import re


ORE_ID = re.compile(r"(gregtech:gt\.blockores\d*)@(\d+)$", re.I)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path)
    parser.add_argument("index", type=Path)
    parser.add_argument("--output", type=Path, default=Path("src/recipes/browser/worldgen-data.json"))
    args = parser.parse_args()

    data = json.loads(args.export.read_text(encoding="utf-8"))
    tables = ("veins", "poorOres", "fluids")
    if data.get("schemaVersion") != 1 or not all(isinstance(data.get(key), list) and data[key] for key in tables):
        parser.error("expected a complete schema 1 world generation export")
    for vein in data["veins"]:
        if len(vein["layers"]) != 4:
            parser.error(f"vein {vein['id']} does not have four layers")

    with gzip.open(args.index, "rt", encoding="utf-8") as source:
        resources = json.load(source)
    catalog = {(row["kind"], row["id"].lower().removesuffix("@0")): row
               for table in ("resources", "resourceIndex") for row in resources[table]}
    missing_art = set()
    fallback_art = set()
    ore_art = {}
    for (kind, item_id), row in catalog.items():
        match = ORE_ID.fullmatch(item_id)
        if kind == "item" and match and row.get("iconPath"):
            block, meta = match[1], int(match[2])
            # Each host-stone group occupies 1,000 metadata values.
            ore_art.setdefault((meta >= 16000, meta % 1000), row["iconPath"])

    def add_art(face, kind="item"):
        key = (kind, face["id"].lower().removesuffix("@0"))
        resource = catalog.get(key)
        if resource:
            face["id"] = resource["id"]
            for field in ("iconPath", "dominantColor"):
                if resource.get(field):
                    face[field] = resource[field]
        match = ORE_ID.fullmatch(face["id"])
        if kind == "item" and match and not face.get("iconPath"):
            block, meta = match[1], int(match[2])
            same_stone = catalog.get(("item", f"{block}@{meta - 16000}")) if meta >= 16000 else None
            image = (same_stone or {}).get("iconPath") or ore_art.get((meta >= 16000, meta % 1000))
            image = image or ore_art.get((False, meta % 1000))
            if image:
                face["iconPath"] = image
                fallback_art.add(face["id"])
        if kind == "item" and not face.get("iconPath"):
            missing_art.add(face["id"])

    for row in data["veins"]:
        for layer in row["layers"]:
            for face in layer:
                add_art(face)
        for face in row["dimensionIcons"]:
            add_art(face)
    for row in data["poorOres"]:
        for face in (*row["ores"], *row["drops"], *row["dimensionIcons"]):
            add_art(face)
    for row in data["fluids"]:
        add_art(row, "fluid")

    # Keep each generated entry on one line so review diffs can identify the changed deposit.
    sections = [f'  "schemaVersion": {data["schemaVersion"]}',
                '  "gregtechVersion": ' + json.dumps(data["gregtechVersion"])]
    for key in tables:
        entries = ",\n".join("    " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in data[key])
        sections.append(f'  "{key}": [\n{entries}\n  ]')
    args.output.write_text("{\n" + ",\n".join(sections) + "\n}\n", encoding="utf-8")
    for key in tables:
        print(f"{key}={len(data[key])}")
    print(f"item_ids_without_icons={len(missing_art)}")
    print(f"item_ids_with_fallback_icons={len(fallback_art)}")
    for item_id in sorted(missing_art)[:20]:
        print(f"  {item_id}")


if __name__ == "__main__":
    main()
