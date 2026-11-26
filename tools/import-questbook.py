"""Import the versioned Better Questing book bundled in the local GTNH release."""
import argparse
import base64
import collections
import gzip
import json
import re
import struct
import zipfile
from pathlib import Path


def encode(high, low):
    return base64.urlsafe_b64encode(struct.pack(">qq", high, low)).decode().rstrip("=")


def key(row, prefix="questID"):
    return encode(row.get(f"{prefix}High:4", 0), row[f"{prefix}Low:4"])


def entries(row):
    return sorted(row.values(), key=lambda item: item.get("index:3", 0))


def safe(value):
    if isinstance(value, dict):
        return {k: safe(v) for k, v in value.items()}
    if isinstance(value, list):
        return [safe(v) for v in value]
    if type(value) is int and abs(value) > 2**53 - 1:
        return str(value)
    return value


def clean(value):
    return re.sub(r"§.", "", value).replace("%n", "\n").replace("%%", "%")


def generate(archive, resource_index, output):
    with gzip.open(resource_index, "rt", encoding="utf8") as file:
        dataset = json.load(file)
    if dataset["datasetVersionId"] != "local-2.9.0-rc-2":
        raise ValueError("Expected local-2.9.0-rc-2 resource index")
    resources = {r["id"]: r for r in dataset["resources"] if r["kind"] == "item"}
    lower = {i.lower(): i for i in resources}
    missing = collections.Counter()
    task_types = collections.Counter()
    reward_types = collections.Counter()

    def item(raw):
        name = raw.get("id:8", "")
        damage = raw.get("Damage:2", 0)
        expected = f"{name}@{damage}" if damage else name
        actual = lower.get(expected.lower())
        if actual is None and name and name != "minecraft:air":
            missing[expected] += 1
        resource = resources.get(actual or "", {})
        return {
            "id": actual or expected,
            "count": raw.get("Count:3", 1),
            **({"name": resource["displayName"]} if resource.get("displayName") else {}),
            **({"icon": resource["iconPath"]} if resource.get("iconPath") else {}),
            **({"ore": raw["OreDict:8"]} if raw.get("OreDict:8") else {}),
            **({"nbt": safe(raw["tag:10"])} if raw.get("tag:10") else {}),
        }

    def properties(row, kind, id_):
        p = row["properties:10"]["betterquesting:10"]
        prefix = f"betterquesting.{kind}.{id_}"
        return {
            "title": clean(lang.get(prefix + ".name") or p.get("name:8", "")),
            "description": clean(lang.get(prefix + ".desc") or p.get("desc:8", "")),
            "icon": item(p.get("icon:10", {})),
        }

    with zipfile.ZipFile(archive) as zip_:
        names = zip_.namelist()
        order_path = next(n for n in names if n.endswith("/DefaultQuests/QuestLinesOrder.txt"))
        root = order_path.rsplit("/", 1)[0] + "/"
        lang_path = next(n for n in names if n.endswith("/forceload/betterquesting/lang/zh_CN.lang"))
        lang = dict(line.split("=", 1) for line in zip_.read(lang_path).decode("utf-8-sig").splitlines()
                    if line.startswith("betterquesting.") and "=" in line)
        order = [line.split(":", 1)[0].rstrip("=") for line in zip_.read(order_path).decode("utf-8-sig").splitlines() if ":" in line]
        quests, chapters, placements = {}, {}, collections.defaultdict(list)
        for path in names:
            if not path.startswith(root) or not path.endswith(".json"):
                continue
            name = path[len(root):]
            row = json.loads(zip_.read(path))
            if name.startswith("Quests/"):
                id_ = key(row)
                if id_ in quests:
                    raise ValueError(f"Duplicate quest ID {id_}")
                p = row["properties:10"]["betterquesting:10"]
                tasks = []
                for task in entries(row.get("tasks:9", {})):
                    type_ = task["taskID:8"].split(":")[-1]
                    task_types[type_] += 1
                    tasks.append({"type": type_, "items": [item(i) for i in entries(task.get("requiredItems:9", {}))],
                                  "data": safe(task)})
                rewards = []
                for reward in entries(row.get("rewards:9", {})):
                    type_ = reward["rewardID:8"].split(":")[-1]
                    reward_types[type_] += 1
                    rewards.append({"type": type_, "items": [item(i) for i in entries(reward.get("rewards:9", reward.get("choices:9", {})))],
                                    "data": safe(reward)})
                quests[id_] = {"id": id_, **properties(row, "quest", id_),
                               "parents": [key(x) for x in entries(row.get("preRequisites:9", {}))],
                               "main": bool(p.get("isMain:1")), "flags": safe(p),
                               "tasks": tasks, "rewards": rewards}
            elif name.startswith("QuestLines/"):
                folder = name.split("/")[1]
                # The folder title can contain dashes, as can a URL-safe ID.
                chapter = folder[-24:].rstrip("=")
                if name.endswith("/QuestLine.json"):
                    id_ = key(row, "questLineID")
                    if id_ != chapter:
                        raise ValueError(f"Chapter folder ID mismatch: {folder}")
                    chapters[id_] = {"id": id_, **properties(row, "questline", id_)}
                else:
                    placements[chapter].append({"id": key(row), "x": row["x:3"], "y": row["y:3"],
                                                "width": row["sizeX:3"], "height": row["sizeY:3"]})

    locations = collections.defaultdict(list)
    for id_, positions in placements.items():
        if id_ not in chapters:
            raise ValueError(f"Missing chapter {id_}")
        for pos in positions:
            if id_ not in locations[pos["id"]]:
                locations[pos["id"]].append(id_)
    unplaced = [i for i in quests if i not in locations]
    if unplaced:
        chapters["unplaced"] = {"id": "unplaced", "title": "未归类任务", "description": "", "icon": {"id": "", "count": 1}}
        placements["unplaced"] = [{"id": i, "x": (n % 8) * 36, "y": (n // 8) * 36, "width": 24, "height": 24}
                                  for n, i in enumerate(unplaced)]
        for i in unplaced:
            locations[i].append("unplaced")
    order = list(dict.fromkeys([*order, *sorted(chapters)]))
    output.mkdir(parents=True, exist_ok=True)

    def write(name, data):
        text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
        (output / f"{name}.json.gz").write_bytes(gzip.compress(text.encode("utf8"), mtime=0))

    write("index", {"dataset": dataset["datasetVersionId"],
                    "chapters": [chapters[i] for i in order if i in chapters],
                    "quests": {i: {"title": q["title"], "chapters": locations[i], "main": q["main"],
                                   "parents": q["parents"], "logic": q["flags"].get("questLogic:8")} for i, q in quests.items()}})
    for i in order:
        if i in chapters:
            write(i, {"placements": placements[i], "quests": {p["id"]: quests[p["id"]] for p in placements[i] if p["id"] in quests}})
    return {"quests": len(quests), "chapters": len(chapters) - bool(unplaced), "unplaced": len(unplaced),
            "tasks": task_types, "rewards": reward_types,
            "missingPrerequisites": sorted({parent for q in quests.values() for parent in q["parents"] if parent not in quests}),
            "missingPlacements": sorted(set(locations) - set(quests)), "missingItemIds": missing}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("resource_index", type=Path)
    parser.add_argument("--output", type=Path, default=Path("public/questbook"))
    args = parser.parse_args()
    print(json.dumps(generate(args.archive, args.resource_index, args.output), ensure_ascii=False, indent=2))
