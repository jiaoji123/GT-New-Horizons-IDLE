"""Stage GTNH NEI structures and import explicitly reviewed rule records."""

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MACHINES = ROOT / "src/factory/machines"
CONSTRUCTION = MACHINES / "construction"
EXPANSION = MACHINES / "multiblock-expansion.json"
SPATIAL = CONSTRUCTION / "spatial-rule-data.json"
AUDIT = CONSTRUCTION / "multiblock-source-audit.json"
TOKEN = re.compile(r'//[^\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'')
STRING = r'"(?:\\.|[^"\\])*"'
ROW = rf'\{{\s*{STRING}(?:\s*,\s*{STRING})*\s*,?\s*\}}'
ARRAY = rf'\{{\s*{ROW}(?:\s*,\s*{ROW})*\s*,?\s*\}}'
CALL = re.compile(
    r'\.(addShape|addElement|addCasingInfo|addStructureInfo|addHatchInfo|atLeast|checkPiece)\s*\('
)


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def mask(source, comments_only=False):
    return TOKEN.sub(
        lambda match: re.sub(r"[^\n]", " ", match[0])
        if not comments_only or match[0].startswith("/") else match[0],
        source,
    )


def closing_paren(code, start):
    depth = 1
    for index in range(start, len(code)):
        char = code[index]
        depth += (char == "(") - (char == ")")
        if depth == 0:
            return index
    return len(code)


def layout(expression, source, code):
    transpose = re.fullmatch(r"transpose\s*\(([\s\S]*)\)", expression)
    value = transpose[1].strip() if transpose else expression
    if re.fullmatch(r"[A-Za-z_]\w*", value):
        matches = list(re.finditer(rf"\bString\s*\[\s*\]\s*\[\s*\]\s*{value}\s*=", code))
        if len(matches) != 1:
            return None
        value = source[matches[0].end():].split(";", 1)[0].strip()
    value = re.sub(r"^new\s+String\s*\[\s*\]\s*\[\s*\]\s*", "", value)
    if not re.fullmatch(ARRAY, value):
        return None
    rows = [re.findall(STRING, row) for row in re.findall(ROW, value)]
    rows = [[json.loads(cell) for cell in row] for row in rows]
    if transpose:
        return rows[::-1]
    if len({len(section) for section in rows}) != 1:
        return None
    return [list(layer) for layer in reversed(list(zip(*rows)))]


def extract(path):
    source = mask(path.read_text(encoding="utf-8-sig"), comments_only=True)
    code = mask(source)
    shapes, declarations = [], []
    for match in CALL.finditer(source):
        if not code[match.start():].startswith("."):
            continue
        start = match.end()
        end = closing_paren(code, start)
        line = source.count("\n", 0, match.start()) + 1
        expression = source[start:end].strip()
        if match[1] == "addShape":
            separator = code.find(",", start, end)
            if separator == -1:
                continue
            name = source[start:separator].strip()
            expression = source[separator + 1:end].strip().removesuffix(",").rstrip()
            shapes.append({
                "name": json.loads(name) if re.fullmatch(STRING, name) else name, "line": line,
                "expression": expression, "layers": layout(expression, source, code),
            })
        else:
            declarations.append({"kind": match[1], "line": line, "expression": expression})
    return shapes, declarations


def stage(args):
    entries = {row["id"]: row for row in read(args.nei)["items"]}
    candidates = read(CONSTRUCTION / "nei-controller-catalog.json")["additional"]
    spatial = read(SPATIAL)
    rows = {}
    for controller in candidates:
        if controller in spatial:
            continue
        entry = entries.get(controller, {})
        class_name = entry.get("className", "")
        path = class_name.split("$", 1)[0].replace(".", "/") + ".java"
        source = args.source / path
        shapes, declarations = extract(source) if source.is_file() else ([], [])
        rows[controller] = {
            "name": entry.get("displayName", controller), "className": class_name,
            "page": entry.get("page"), "sourcePath": path if source.is_file() else None,
            "shapeDrafts": shapes, "declarations": declarations,
            "approved": False, "machine": None, "structures": {}, "variants": {}, "audit": None,
        }
    write(args.output, {"schemaVersion": 1, "controllers": rows})
    counts = (
        sum(bool(row["sourcePath"]) for row in rows.values()),
        sum(any(shape["layers"] for shape in row["shapeDrafts"]) for row in rows.values()),
    )
    print(f"Staged {len(rows)} controllers; {counts[0]} source files found; "
          f"{counts[1]} controllers with literal layouts.")


def validate(controller, row):
    machine, structures, audit = (row.get(key) for key in ("machine", "structures", "audit"))
    if (not isinstance(machine, dict)
            or not {"name", "source", "sourcePath", "baseline", "parts"} <= machine.keys()
            or not machine["sourcePath"] or not isinstance(machine["baseline"], str)
            or not isinstance(machine["parts"], list)
            or not all(isinstance(part, dict) and {"id", "label", "count"} <= part.keys()
                       for part in machine["parts"])):
        raise ValueError(f"{controller}: incomplete machine record")
    if (not isinstance(audit, dict)
            or not {"name", "class", "sourcePath", "materials", "hatches", "checks",
                    "shapeNames", "tierDeclarations", "mode", "baseline"} <= audit.keys()
            or audit["sourcePath"] != machine["sourcePath"] or audit["mode"] != "spatial"):
        raise ValueError(f"{controller}: incomplete or inconsistent source audit")
    if not isinstance(structures, dict) or "base" not in structures:
        raise ValueError(f"{controller}: missing base structure")
    for level, structure in structures.items():
        if (level != "base" and not re.fullmatch(r"#[2-9]|#[1-9][0-9]+", level)
                or not isinstance(structure, dict)
                or not {"layers", "zones", "fixed", "default", "constraints", "shareable"}
                <= structure.keys()):
            raise ValueError(f"{controller} {level}: incomplete structure")
        layers = structure["layers"]
        if (not isinstance(layers, list) or not layers
                or not all(isinstance(layer, list) and all(isinstance(line, str) for line in layer)
                           for layer in layers)
                or sum(line.count("~") for layer in layers for line in layer) != 1):
            raise ValueError(f"{controller} {level}: expected one controller in the layout")
    return machine, structures, audit


def apply_batch(args):
    data = read(args.batch)
    if data.get("schemaVersion") != 1:
        raise ValueError("Unsupported batch schema")
    expansion, spatial, audit = map(read, (EXPANSION, SPATIAL, AUDIT))
    known = read(CONSTRUCTION / "nei-controller-catalog.json")["additional"]
    count = 0
    for controller, row in data["controllers"].items():
        if row.get("approved") is not True:
            continue
        if controller not in known or any(
            key == controller or key.startswith(f"{controller}#") for key in spatial
        ):
            raise ValueError(f"{controller}: unknown controller or spatial rules already exist")
        machine, structures, record = validate(controller, row)
        for name, options in row.get("variants", {}).items():
            if (not isinstance(options, list) or not options
                    or not all(isinstance(option, dict) and {"id", "label"} <= option.keys()
                               for option in options)):
                raise ValueError(f"{controller}: invalid material variant {name}")
            if name in expansion["variants"] and expansion["variants"][name] != options:
                raise ValueError(f"{controller}: conflicting material variant {name}")
            expansion["variants"][name] = options
        expansion["machines"][controller] = machine
        spatial.update({
            controller if level == "base" else controller + level: structure
            for level, structure in structures.items()
        })
        audit[controller] = record
        count += 1
    if args.mode == "apply" and count:
        for path, updated in ((EXPANSION, expansion), (SPATIAL, spatial), (AUDIT, audit)):
            write(path, updated)
    print(f"{count} approved controllers {'imported' if args.mode == 'apply' else 'validated'}. "
          f"{len(data['controllers']) - count} pending.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="mode", required=True)
    draft = commands.add_parser("stage")
    for option in ("source", "nei", "output"):
        draft.add_argument("--" + option, type=Path, required=True)
    for command in ("check", "apply"):
        commands.add_parser(command).add_argument("batch", type=Path)
    args = parser.parse_args()
    try:
        if args.mode == "stage":
            if not args.source.is_dir():
                raise ValueError(f"Source directory does not exist: {args.source}")
            if args.output.exists():
                raise ValueError(f"Output already exists: {args.output}")
            stage(args)
        else:
            apply_batch(args)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.exit(1, f"Import failed: {exc}\n")


if __name__ == "__main__":
    main()
