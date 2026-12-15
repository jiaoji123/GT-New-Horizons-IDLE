"""Fill missing resource tooltips from a GTNH client export."""

import argparse
from collections import defaultdict
import gzip
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from tinkers_snbt import convert_snbt


def key_for_tag(tag):
    try:
        value = json.loads(tag)
    except ValueError:
        value = convert_snbt(tag, legacy_lists=True)
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def export_rows(dump):
    for item in dump["items"]:
        if "exportError" in item:
            continue
        item_id = item["id"].lower()
        meta = item["meta"]
        ids = (f"{item_id}@{meta}", item_id) if meta == 0 else (f"{item_id}@{meta}",)
        yield item, ids


def translations(root):
    pairs = defaultdict(set)
    if root:
        for path in root.rglob("zh_CN.lang"):
            english = path.with_name("en_US.lang")
            if not english.is_file():
                continue
            def entries(file):
                return dict(line.split("=", 1) for line in file.read_text(encoding="utf-8-sig", errors="replace").splitlines()
                            if "=" in line and not line.lstrip().startswith("#"))
            originals = entries(english)
            for key, value in entries(path).items():
                text = originals.get(key)
                if text and text != value and re.search(r"[\u3400-\u9fff]", value):
                    pairs[text].add(value)
    return {text: next(iter(values)) for text, values in pairs.items() if len(values) == 1}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path)
    parser.add_argument("index", type=Path)
    parser.add_argument("--shift-export", type=Path)
    parser.add_argument("--translations", type=Path, help="tree containing paired en_US and zh_CN .lang files")
    args = parser.parse_args()

    with args.export.open(encoding="utf-8") as source:
        dump = json.load(source)
    if dump.get("schemaVersion") != 1 or dump.get("locale") != "zh_CN" or dump.get("modifiers") != "none":
        parser.error("expected a schema 1 zh_CN export without key modifiers")

    variants = defaultdict(set)
    names = defaultdict(set)
    nbt_variants = defaultdict(lambda: defaultdict(set))
    raw_only_tags = 0
    localized = translations(args.translations)
    translated_lines = set()

    def translate(line):
        # Translate exact text only. Preserve initial formatting and final reset.
        match = re.fullmatch(r"((?:§[0-9a-fk-or])*)(.*?)((?:§r)*)", line, re.I)
        if match and match[2] in localized:
            translated_lines.add(match[2])
            return match[1] + localized[match[2]] + match[3]
        return line

    for item, ids in export_rows(dump):
        lines = tuple(map(translate, item["tooltip"][1:]))
        if item.get("nbt"):
            tag = item["nbt"]
            try:
                keys = {tag, key_for_tag(tag)}
            except (ValueError, TypeError):
                raw_only_tags += 1
                keys = {tag}
            if any(line.strip() for line in lines):
                for key in ids:
                    for variant in keys:
                        nbt_variants[key][variant].add(lines)
            continue
        for key in ids:
            variants[key].add(lines)
            name = translate(item.get("displayName", ""))
            if re.search(r"[\u3400-\u9fff]", name):
                names[key].add(name)

    usable = {key: next(iter(lines)) for key, lines in variants.items() if len(lines) == 1}
    shift_variants = defaultdict(set)
    if args.shift_export:
        with args.shift_export.open(encoding="utf-8") as source:
            shift_dump = json.load(source)
        if (shift_dump.get("schemaVersion"), shift_dump.get("locale"), shift_dump.get("modifiers")) != (1, "zh_CN", "shift"):
            parser.error("expected a schema 1 zh_CN Shift export")
        for item, ids in export_rows(shift_dump):
            if item.get("nbt"):
                continue
            for key in ids:
                if key in usable:
                    extra = tuple(line for line in map(translate, item["tooltip"][1:])
                                  if line.strip() and line not in usable[key])
                    if extra:
                        shift_variants[key].add(extra)
    with gzip.open(args.index, "rt", encoding="utf-8") as packed:
        index = json.load(packed)

    changed = 0
    for table in ("resources", "resourceIndex"):
        matched = filled = name_only = existing = remaining = 0
        for item in index[table]:
            if item["kind"] != "item":
                continue
            key = item["id"].lower()
            fields = {}
            if len(names.get(key, ())) == 1:
                fields["exportedName"] = next(iter(names[key]))
            if key in nbt_variants:
                fields["nbtTooltips"] = {tag: list(next(iter(lines))) for tag, lines in nbt_variants[key].items()
                                         if len(lines) == 1}
            if len(shift_variants.get(key, ())) == 1:
                fields["shiftTooltip"] = list(next(iter(shift_variants[key])))
            for field, value in fields.items():
                if value and item.get(field) != value:
                    item[field] = value
                    changed += 1
            lines = usable.get(key)
            if lines is not None:
                matched += 1
            if any(line.strip() for line in item.get("tooltip") or ()):
                existing += 1
                if lines is not None:
                    localized_tooltip = [translate(line) for line in item["tooltip"]]
                    if localized_tooltip != item["tooltip"]:
                        item["tooltip"] = localized_tooltip
                        changed += 1
            elif lines and any(line.strip() for line in lines):
                item["tooltip"] = list(lines)
                filled += 1
            else:
                remaining += 1
                if lines is not None:
                    name_only += 1
        changed += filled
        print(f"{table}: matched={matched} filled={filled} existing={existing} "
              f"without_details={remaining} matched_without_details={name_only}")

    print(f"nbt_item_keys={len(nbt_variants)} raw_only_tags={raw_only_tags} shift_item_keys={len(shift_variants)} "
          f"translation_matches={len(translated_lines)} "
          f"conflicting_keys={len(variants) - len(usable)} "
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
