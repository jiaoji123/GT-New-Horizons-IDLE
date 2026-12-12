"""Import resolved block faces from a local GTNH installation and inventory the rest."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
MACHINES = ROOT / "src/factory/machines"
CONSTRUCTION = MACHINES / "construction"
OUTPUT = ROOT / "public/structure-blocks/imported"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, data):
    path.write_text(json.dumps(dict(sorted(data.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def requirements():
    expansion = load(MACHINES / "multiblock-expansion.json")
    layouts = load(MACHINES / "multiblock-layouts.json")
    construction = (CONSTRUCTION / "construction.ts").read_text(encoding="utf-8")
    electric = load(ROOT / "src/factory/energy/electric-machines.json")
    controllers = set(layouts) | set(expansion["machines"]) | {"gregtech:gt.blockmachines@1000"}
    def controller_ids(value):
        if isinstance(value, dict):
            if value.get("kind") == "multiblock" and isinstance(value.get("itemId"), str):
                controllers.add(value["itemId"])
            for member in value.values():
                controller_ids(member)
        elif isinstance(value, list):
            for member in value:
                controller_ids(member)
    controller_ids(electric)
    blocks = {part["id"] for machine in expansion["machines"].values() for part in machine["parts"]}
    blocks.update(part["id"] for group in expansion["variants"].values() for part in group)
    blocks.update(part[0] for layout in layouts.values() for part in layout["parts"])
    blocks.update(re.findall(r'"([\w.-]+:[\w.\-]+(?:@\d+)?)"', construction))
    for base, maximum in [
        ("gregtech:gt.blockcasings5", 13), ("bartworks:bw_tieredglass", 10),
        ("gregtech:gt.blockcasings11", 7), ("gregtech:gt.blockcasings.cyclotron_coils", 10),
    ]:
        blocks.update(base + (f"@{meta}" if meta else "") for meta in range(maximum + 1))
    hatch_data = load(CONSTRUCTION / "hatch-special-data.json")
    blocks.update(entry["id"] for entry in hatch_data if entry.get("operational") is not False)
    for start, count in [(40, 10), (50, 10), (60, 10), (70, 10), (80, 10), (90, 10),
                         (11300, 4), (12097, 6), (12103, 6), (30022, 9), (30032, 9),
                         (15100, 30), (2743, 8), (2751, 8)]:
        blocks.update(f"gregtech:gt.blockmachines@{meta}" for meta in range(start, start + count))
    return controllers, {block for block in blocks if ":" in block and "${" not in block}


def java_method(source, name):
    signature = re.search(r"\b" + name + r"\s*\(\s*(?:final\s+)?int\s+\w+\s*,\s*(?:final\s+)?int\s+\w+\s*\)\s*\{", source)
    if not signature:
        return ""
    start = signature.end()
    depth = 1
    for end in range(start, len(source)):
        if source[end] == "{":
            depth += 1
        elif source[end] == "}":
            depth -= 1
            if not depth:
                return source[start:end]
    return ""


def icon_cases(source):
    body = java_method(re.sub(r"//[^\n]*|/\*.*?\*/", "", source, flags=re.S), "getIcon")
    result = {}
    for part in re.split(r"(?=\bcase\s+\d+\b|\bdefault\s*(?:->|:))", body):
        case = re.match(r"case\s+(\d+)|default", part)
        if not case:
            continue
        names = re.findall(r"\b(BlockIcons|TexturesGtBlock)\.(\w+)\.getIcon\(\)", part)
        # Only take unambiguous returns. Side-specific arms need an explicit mapping.
        if len(set(names)) == 1 and not re.search(r"\bif\s*\(|\bswitch\s*\(", part):
            result[int(case[1]) if case[1] else None] = names[0]
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("mods", type=Path)
    parser.add_argument("--minecraft", type=Path)
    args = parser.parse_args()
    gt_jar = next(args.mods.glob("gregtech-*.jar"))
    archives = [ZipFile(gt_jar)]
    if args.minecraft:
        archives.append(ZipFile(args.minecraft))
    archive_index = {name.lower(): (jar, name) for jar in archives for name in jar.namelist()
                     if name.startswith("assets/") and name.endswith(".png")}
    source = args.source
    icon_source = (source / "gregtech/api/enums/Textures.java").read_text(encoding="utf-8")
    gtpp_source = (source / "gtPlusPlus/xmod/gregtech/common/blocks/textures/TexturesGtBlock.java").read_text(encoding="utf-8")
    gtpp = dict(re.findall(r'(\w+)\s*=\s*new\s+(?:TexturesGtBlock\.)?CustomIcon\(\s*"([^"]+)"\s*\)', gtpp_source))
    gt = dict(re.findall(r'\b(\w+)\s*=\s*create\(\s*"([^"]+)"\s*\)', icon_source))
    registered = {}
    for space, folder in [
        ("gregtech", "gregtech/common/blocks"),
        ("miscutils", "gtPlusPlus/xmod/gregtech/common/blocks"),
    ]:
        for path in (source / folder).glob("*.java"):
            java = path.read_text(encoding="utf-8")
            name = re.search(r'\bsuper\([^;]*?"((?:gt\.|gtplusplus\.|miscutils\.)[^"]+)"', java)
            if name and (cases := icon_cases(java)):
                registered[f"{space}:{name[1]}"] = cases
    controllers, blocks = requirements()
    legacy = load(CONSTRUCTION / "structure-textures.json")
    records = load(ROOT / "docs/multiblock-texture-inventory.json")
    manifest = load(CONSTRUCTION / "structure-texture-faces.json")
    OUTPUT.mkdir(parents=True, exist_ok=True)

    def texture(group, name):
        if group == "TexturesGtBlock":
            return f"assets/miscutils/textures/blocks/{gtpp[name]}.png" if name in gtpp else None
        return f"assets/gregtech/textures/blocks/iconsets/{gt.get(name, name)}.png"

    def put(path, transparent=False):
        entry = archive_index.get(path.lower()) if path else None
        if not entry:
            return None
        jar, filename = entry
        content = jar.read(filename)
        art = ("glass-" if transparent else "block-") + hashlib.sha256(content).hexdigest()[:20]
        target = OUTPUT / (art + ".png")
        if not target.exists():
            if len(content) < 24 or int.from_bytes(content[16:20], "big") != int.from_bytes(content[20:24], "big"):
                return None
            target.write_bytes(content)
        return art

    face_overrides = {
        "gregtech:gt.blockcasings10@5": (
            texture("BlockIcons", "COMPRESSOR_PIPE_CASING"),
            texture("BlockIcons", "COMPRESSOR_PIPE_CASING_TOP"),
            texture("BlockIcons", "COMPRESSOR_PIPE_CASING_TOP"),
        ),
    }
    for index in range(10):
        arrays = [re.search(r"MACHINECASINGS_" + face + r"\s*=\s*\{([^}]+)\}", icon_source)[1] for face in ("SIDE", "TOP", "BOTTOM")]
        face_overrides["gregtech:gt.blockcasings" + (f"@{index}" if index else "")] = tuple(
            texture("BlockIcons", re.findall(r"\bMACHINE_\w+", array)[index]) for array in arrays
        )
    for index in range(4):
        path = f"assets/goodgenerator/textures/blocks/preciseUnitCasing/{index}.png"
        face_overrides["goodgenerator:preciseunitcasing" + (f"@{index}" if index else "")] = (path,) * 3
    glass_registry = (source / "bartworks/common/loaders/ItemRegistry.java").read_text(encoding="utf-8")
    for block_name, textures in re.findall(
        r'new BWBlocksGlass2?\(\s*"([^"]+)"\s*,\s*new String\[\]\s*\{([^}]+)\}', glass_registry
    ):
        for meta, icon in enumerate(re.findall(r'MainMod\.MOD_ID \+ ":([^"]+)"', textures)):
            key = "bartworks:" + block_name.lower() + (f"@{meta}" if meta else "")
            face_overrides[key] = (f"assets/bartworks/textures/blocks/{icon}.png",) * 3
    vanilla = {"minecraft:iron_block": "iron_block", "minecraft:iron_bars": "iron_bars", "minecraft:water": "water_still"}
    for key, icon in vanilla.items():
        face_overrides[key] = (f"assets/minecraft/textures/blocks/{icon}.png",) * 3

    for block in sorted(blocks | controllers):
        if block in manifest and block in records and all(
            (OUTPUT / f"{art}.png").is_file() for art in manifest[block]
        ):
            continue
        manifest.pop(block, None)
        base, _, meta_text = block.partition("@")
        meta = int(meta_text or 0)
        paths = face_overrides.get(block)
        if not paths and (cases := registered.get(base)):
            icon = cases.get(meta)
            if not icon and meta == 0 and base == "gregtech:gt.blockcasings2":
                icon = cases.get(None)
            if icon and (path := texture(*icon)):
                paths = (path,) * 3
        if paths and (faces := [put(path, "glass" in base) for path in paths]) and all(faces):
            manifest[block] = faces
            records[block] = {"status": "jar-faces", "paths": paths}
        elif (art := legacy["blocks"].get(block)) and (OUTPUT.parent / f"{art}.png").is_file():
            records[block] = {"status": "existing-face", "art": art}
        elif base == "gregtech:gt.blockcasings5" and (OUTPUT.parent / ("coil" + (f"-{meta}" if meta else "") + ".png")).is_file():
            records[block] = {"status": "existing-face", "art": "coil" + (f"-{meta}" if meta else "")}
        else:
            records[block] = {"status": "needs-runtime-face", "role": "controller" if block in controllers else "material"}
    save(CONSTRUCTION / "structure-texture-faces.json", manifest)
    save(ROOT / "docs/multiblock-texture-inventory.json", records)
    print("controllers", len(controllers), "resources", len(records),
          "resolved", sum(v["status"] != "needs-runtime-face" for v in records.values()))
    for jar in archives:
        jar.close()


if __name__ == "__main__":
    main()
