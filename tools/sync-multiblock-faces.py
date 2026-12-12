"""Extract verified static PNG faces or import a GTNH client's six-face dump."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "src/factory/machines/construction/structure-texture-faces.json"
ART = ROOT / "public/structure-blocks/imported"
INDEX = ROOT / "docs/multiblock-texture-by-machine.json"
INVENTORY = ROOT / "docs/multiblock-texture-inventory.json"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, contents):
    path.write_text(json.dumps(contents, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def paths_for_static_blocks():
    extra = {}

    def cube(item, namespace, texture):
        extra[item] = [f"assets/{namespace}/textures/blocks/{texture}.png"] * 3

    cube("gregtech:gt.blockreinforced@10", "gregtech", "iconsets/BLOCK_NAQUADAHPREIN")

    air_filter_icons = {
        0: "MACHINE_CASING_TURBINE_STEEL", 1: "MACHINE_CASING_PIPE_STEEL",
        3: "MACHINE_CASING_STABLE_TITANIUM", 4: "MACHINE_CASING_PIPE_TITANIUM",
        5: "MACHINE_CASING_ROBUST_TUNGSTENSTEEL", 6: "MACHINE_CASING_PIPE_TUNGSTENSTEEL",
    }
    for meta, icon in air_filter_icons.items():
        suffix = f"@{meta}" if meta else ""
        cube(f"gregtech:gt.blockcasingsnh{suffix}", "gregtech", f"iconsets/{icon}")

    glass = {
        "bw_extraglass@1": "NeutroniumReinforcedBoronSilicateGlassBlockTransparent",
        "bw_extraglass@2": "InfinityReinforcedBoronSilicateGlassBlockTransparent",
        "bw_tieredglass@7": "InfinityReinforcedBoronSilicateGlassBlock",
        "bw_tieredglass@9": "HexaniteReinforcedBoronSilicateGlassBlock",
        "bw_tieredglass@10": "UniversiumReinforcedBoronSilicateGlassBlock",
    }
    for item, texture in glass.items():
        cube(f"bartworks:{item}", "bartworks", texture)

    for meta in range(14):
        suffix = f"@{meta}" if meta else ""
        cube("goodgenerator:componentassemblylinecasing" + suffix, "goodgenerator", f"compAsslineCasing/{meta}")
    for tier in range(1, 5):
        cube(f"goodgenerator:frf_coil_{tier}", "goodgenerator", f"FRF_Coils/{tier}")
    for texture in ("fieldRestrictingGlass", "pressureResistantWalls", "radiationProtectionSteelFrame",
                    "supercriticalFluidTurbineCasing"):
        cube("goodgenerator:" + texture.lower(), "goodgenerator", texture)

    for block in ("electrode", "focus_holder", "focus_manipulator", "shielded_accelerator",
                  "target_holder", "target_receptacle", "shielded_accelerator_glass"):
        texture = "casing." + block
        prefix = "tile." if block.endswith("_glass") else ""
        cube(f"gtnhlanth:{prefix}{texture}", "gtnhlanth", texture)
    cube("tectech:tile.spatiallytranscendentgravitationallens", "tectech", "blockSpatiallyTranscendentGravitationalLens")
    for meta, texture in enumerate(("BEC_CONDUIT", "BEC_CASING", "BEC_MANIPULATOR", "BEC_CONFLICTCASING",
                                    "BEC_PEACECASING", "BEC_PRIMARYCOIL", "BEC_SECONDARYCOIL")):
        suffix = f"@{meta}" if meta else ""
        cube("gregtech:gt.blockcasings.bec" + suffix, "gregtech", f"iconsets/{texture}")
    for meta, texture in enumerate(("GODFORGE_TRIM", "GODFORGE_INNER", "GODFORGE_SUPPORT",
                                    "GRAVITON_TOP_BOTTOM", "GODFORGE_ENERGY", "GRAVITON_CASING_2",
                                    "GRAVITON_CASING_1", "GRAVITON_CASING_0", "PHONON_CONDUIT")):
        suffix = f"@{meta}" if meta else ""
        item = "tectech:gt.godforgecasing" + suffix
        cube(item, "gregtech", f"iconsets/{texture}")
        if 5 <= meta <= 7:
            extra[item][1:] = ["assets/gregtech/textures/blocks/iconsets/GRAVITON_TOP_BOTTOM.png"] * 2
    return extra


def read_static_pngs(jar, paths):
    entries = set(jar.namelist())
    raw = {name: jar.read(name) for name in sorted(paths & entries)}
    strips = {}
    for name, png in raw.items():
        width, height = struct.unpack(">II", png[16:24])
        if width > 0 and height > width and height % width == 0:
            metadata = name + ".mcmeta"
            if metadata not in entries:
                continue
            animation = json.loads(jar.read(metadata)).get("animation")
            if animation is None:
                continue
            first = (animation.get("frames") or [0])[0]
            strips[name] = first["index"] if isinstance(first, dict) else first
    if not strips:
        return raw
    with tempfile.TemporaryDirectory(prefix="fzgtnh-texture-frames-") as work:
        folder = Path(work)
        arguments = []
        for index, (name, frame) in enumerate(strips.items()):
            filename = f"{index}.png"
            (folder / filename).write_bytes(raw[name])
            arguments.extend([filename, str(frame)])
        subprocess.run(["java", str(ROOT / "tools/structure-face-exporter/CropTextureFrames.java"), work, *arguments], check=True)
        for index, name in enumerate(strips):
            raw[name] = (folder / f"{index}.png").read_bytes()
    return raw


def used_ids():
    return {item for machine in read(INDEX)["machines"].values() for item in machine["textureStatus"]}


def graphic_name(item, content):
    if content[:8] != b"\x89PNG\r\n\x1a\n" or len(content) < 33 or content[12:16] != b"IHDR":
        raise ValueError(f"{item}: invalid PNG")
    width, height = struct.unpack(">II", content[16:24])
    if width != height or not 1 <= width <= 1024 or not content.endswith(b"IEND\xaeB`\x82"):
        raise ValueError(f"{item}: invalid square texture ({width}×{height})")
    glass = "glass" in item or "gravitationallens" in item
    return ("glass-" if glass else "block-") + hashlib.sha256(content).hexdigest()[:20]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    choice = parser.add_mutually_exclusive_group(required=True)
    choice.add_argument("--gt-jar", type=Path)
    choice.add_argument("--dump", type=Path, help="Directory containing manifest.json and the PNGs")
    choice.add_argument("--requests", type=Path, help="Write the remaining IDs for the client-side mod")
    args = parser.parse_args()
    current = read(TARGET)
    inventory = read(INVENTORY)
    ids = used_ids()
    if args.requests:
        missing = sorted(item for item in ids if item not in current and inventory.get(item, {}).get("status") != "existing-face")
        write(args.requests, missing)
        print(f"{len(missing)} runtime requests")
        return

    updates = {}
    textures = {}
    rejected = {}
    def stage(item, status, values, paths=None):
        if len(values) not in (3, 6):
            raise ValueError("Expected three shared or six directional faces")
        names = [graphic_name(item, content) for content in values]
        textures.update(zip(names, values))
        updates[item] = names
        inventory[item] = {"status": status, **({"paths": paths} if paths else {})}

    if args.gt_jar:
        paths = {item: row["paths"] for item, row in inventory.items() if row.get("status") == "jar-faces"}
        paths.update(paths_for_static_blocks())
        selected = sorted((ids & paths.keys()) - current.keys())
        with zipfile.ZipFile(args.gt_jar) as jar:
            pngs = read_static_pngs(jar, {name for item in selected for name in paths[item]})
            for item in selected:
                try:
                    stage(item, "jar-faces", [pngs[name] for name in paths[item]], paths[item])
                except (KeyError, ValueError) as error:
                    rejected[item] = str(error)
    else:
        manifest = read(args.dump / "manifest.json")
        if manifest.get("schemaVersion") != 1:
            parser.error("Unsupported manifest schema")
        for record in manifest["items"]:
            item = record["id"]
            status = record["status"]
            if item not in ids or item in current:
                continue
            try:
                if status not in ("runtime-machine-faces", "runtime-block-faces"):
                    raise ValueError(record.get("reason", status))
                names = record["faces"]
                if len(names) != 6 or any(not re.fullmatch(r"\d{4,}-[0-5]\.png", name) for name in names):
                    raise ValueError("Invalid face list")
                stage(item, status, [(args.dump / name).read_bytes() for name in names])
            except (KeyError, ValueError, OSError) as error:
                rejected[item] = str(error)

    ART.mkdir(parents=True, exist_ok=True)
    for name, image in textures.items():
        output = ART / (name + ".png")
        if not output.exists():
            output.write_bytes(image)
    if updates:
        write(TARGET, dict(sorted((current | updates).items())))
        write(INVENTORY, dict(sorted(inventory.items())))
    print(f"Added {len(updates)} mappings ({len(textures)} distinct PNGs); unresolved in this import: {len(rejected)}")
    for item, reason in rejected.items():
        print(f"  {item} {reason}")


if __name__ == "__main__":
    main()
