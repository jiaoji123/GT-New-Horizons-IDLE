"""Match non-default Better Questing edge types to the installed book by both quest IDs."""
import argparse
import gzip
import json
from pathlib import Path

from importlib import import_module

book_importer = import_module("import-questbook")
entries, key = book_importer.entries, book_importer.key


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("quests", type=Path, help="Better Questing DefaultQuests/Quests directory")
    parser.add_argument("--book", type=Path, default=Path("public/questbook/index.json.gz"))
    parser.add_argument("--out", type=Path, default=Path("src/quests/requirement-types.json"))
    args = parser.parse_args()
    with gzip.open(args.book, "rt", encoding="utf8") as file:
        current = {quest: set(record["parents"]) for quest, record in json.load(file)["quests"].items()}

    types = {1: "implicit", 2: "hidden"}
    mapped = {}
    matched = 0
    unmatched = 0
    for path in sorted(args.quests.rglob("*.json")):
        row = json.loads(path.read_text(encoding="utf-8-sig"))
        quest = key(row)
        for requirement in entries(row.get("preRequisites:9", {})):
            kind = types.get(requirement.get("type:1"))
            if kind is None:
                continue
            parent = key(requirement)
            if parent in current.get(quest, ()):
                mapped.setdefault(quest, {})[parent] = kind
                matched += 1
            else:
                unmatched += 1
    if not mapped:
        parser.error("No typed relationships matched the current quest book")
    args.out.write_text(json.dumps(mapped, ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf8")
    print(f"{matched} typed links matched; {unmatched} typed links absent from the current quest book.")


if __name__ == "__main__":
    main()
