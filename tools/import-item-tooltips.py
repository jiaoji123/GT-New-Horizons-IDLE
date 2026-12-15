"""Fill missing resource tooltips from a GTNH client export."""

import argparse
from collections import defaultdict
import gzip
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path)
    parser.add_argument("index", type=Path)
    args = parser.parse_args()

    with args.export.open(encoding="utf-8") as source:
        dump = json.load(source)
    if dump.get("schemaVersion") != 1 or dump.get("locale") != "zh_CN" or dump.get("modifiers") != "none":
        parser.error("expected a schema 1 zh_CN export without key modifiers")

    variants = defaultdict(set)
    nbt_count = 0
    for item in dump["items"]:
        if "exportError" in item:
            continue
        if item.get("nbt"):
            nbt_count += 1
            continue
        item_id = item["id"]
        meta = item["meta"]
        # The tooltip renderer supplies the name and mod label separately.
        lines = tuple(item["tooltip"][1:])
        variants[f"{item_id}@{meta}"].add(lines)
        if meta == 0:
            variants[item_id].add(lines)

    usable = {key: next(iter(lines)) for key, lines in variants.items() if len(lines) == 1}
    with gzip.open(args.index, "rt", encoding="utf-8") as packed:
        index = json.load(packed)

    changed = 0
    for table in ("resources", "resourceIndex"):
        matched = filled = name_only = existing = remaining = 0
        for item in index[table]:
            if item["kind"] != "item":
                continue
            lines = usable.get(item["id"])
            if lines is not None:
                matched += 1
            if any(line.strip() for line in item.get("tooltip") or ()):
                existing += 1
            elif lines and any(line.strip() for line in lines):
                item["tooltip"] = lines
                filled += 1
            else:
                remaining += 1
                if lines is not None:
                    name_only += 1
        changed += filled
        print(f"{table}: matched={matched} filled={filled} existing={existing} "
              f"without_details={remaining} matched_without_details={name_only}")

    print(f"skipped_nbt_rows={nbt_count} conflicting_keys={len(variants) - len(usable)} "
          f"export_errors={dump['errorCount']}")
    if not changed:
        return
    with NamedTemporaryFile(dir=args.index.parent, delete=False) as temporary:
        path = Path(temporary.name)
    try:
        with gzip.open(path, "wt", encoding="utf-8", compresslevel=6) as packed:
            json.dump(index, packed, ensure_ascii=False, separators=(",", ":"))
        os.replace(path, args.index)
    finally:
        path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
