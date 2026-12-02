"""Summarize physical material layouts without copying recipe shards."""
import argparse
import gzip
import json
from collections import defaultdict
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("dataset", type=Path)
args = parser.parse_args()
layouts = defaultdict(lambda: [0, 0, 0, 0, 0])
for shard in (args.dataset / "recipes-shards").glob("*.json.gz"):
    with gzip.open(shard, "rt", encoding="utf-8") as stream:
        for recipe in json.load(stream)["recipes"]:
            name = (recipe.get("source") or {}).get("recipeMap") or recipe["machineType"]
            inputs = recipe.get("inputs") or []
            is_circuit = lambda r: r["id"].split("@")[0] == "gregtech:gt.integrated_circuit"
            if any(is_circuit(r) for r in inputs):
                layouts[name][2] = 1
            for index, kind in enumerate(("item", "fluid")):
                keys = {(r["id"], r.get("consumed", True), r.get("chance", 1))
                        for r in inputs if r["kind"] == kind and not is_circuit(r)}
                layouts[name][index] = max(layouts[name][index], len(keys))
                outputs = {(r["id"], r.get("nbt") or "") for r in recipe.get("outputs") or [] if r["kind"] == kind}
                layouts[name][index + 3] = max(layouts[name][index + 3], len(outputs))

output = Path(__file__).resolve().parents[1] / "src/factory/machines/automatic-slot-layouts.json"
output.write_text(json.dumps(dict(sorted(layouts.items())), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
