"""Extract eligible Et Futurum recipes from local Furnace shards and a GTNH NEI oredict.csv."""
import argparse
import csv
import gzip
import json
import re
from collections import defaultdict
from pathlib import Path


def item_key(item_id):
    return item_id.lower().removesuffix("@0")


def read_ore_groups(csv_path):
    inputs, outputs = defaultdict(set), set()
    with csv_path.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            name = row["Ore Name"]
            meta = row["ItemStack"].rsplit("@", 1)[-1]
            if not meta.isdecimal():
                continue
            base = row["Item ID"].lower()
            key = item_key(f"{base}@{meta}")
            if name.startswith(("ore", "cluster", "crushed")) or re.fullmatch(r"raw[A-Z].*", name):
                inputs[base].add(key)
            if name.startswith(("ingot", "chunkGt", "nugget")) or name.lower() == "quicksilver":
                outputs.add(key)
    return inputs, outputs


def export_recipes(dataset, ore_csv):
    inputs, outputs = read_ore_groups(ore_csv)
    result = []
    for shard in sorted((dataset / "recipes-shards").glob("shard-*.json.gz")):
        raw = gzip.decompress(shard.read_bytes())
        if b'"Furnace"' not in raw:
            continue
        for recipe in json.loads(raw)["recipes"]:
            if recipe["machineType"] != "Furnace" or len(recipe["inputs"]) != 1 or len(recipe["outputs"]) != 1:
                continue
            item, output = recipe["inputs"][0], recipe["outputs"][0]
            if item["kind"] != "item" or output["kind"] != "item":
                continue
            key, product = item_key(item["id"]), item_key(output["id"])
            base = key.split("@")[0]
            valid = inputs.get(base, set())
            row = [recipe["id"], item["id"], item["amount"], output["id"], output["amount"], recipe["durationTicks"]]
            if (product in outputs or product.split("@")[0] + "@32767" in outputs or
                    key in valid or base + "@32767" in valid):
                result.append(row)
            elif key.endswith("@32767"):
                # A wildcard furnace entry does not make unregistered metadata eligible.
                result.extend([row[0], variant, *row[2:]] for variant in sorted(valid))
    unique = {}
    for row in result:
        unique.setdefault(tuple(row[1:]), row)
    return list(unique.values())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path)
    parser.add_argument("ore_csv", type=Path)
    args = parser.parse_args()
    rows = export_recipes(args.dataset, args.ore_csv)
    if not rows:
        parser.error("未找到适用的高炉配方")
    output = Path(__file__).resolve().parents[1] / "server/recipes/etf-blast-furnace-selection.json"
    output.write_text("[\n" + ",\n".join("  " + json.dumps(row) for row in rows) + "\n]\n", encoding="utf-8")
    print(f"{len(rows)} recipes")
