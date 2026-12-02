"""Extract GregTech basic-machine item/fluid slot counts from the installed JAR."""
import argparse
import json
import re
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("jar", type=Path)
args = parser.parse_args()

def disassemble(name):
    return subprocess.check_output(["javap", "-p", "-c", "-classpath", str(args.jar), name], text=True, encoding="utf8", errors="replace")

def push_values(lines):
    pattern = r"\b(?:iconst_([0-5])|(?:bi|si)push\s+(\d+))\s*$"
    return [int(m[1] or m[2]) for line in lines for m in [re.search(pattern, line)] if m]

ids = {}
lines = disassemble("gregtech.api.enums.MetaTileEntityIDs").splitlines()
for i, line in enumerate(lines):
    if "Method \"<init>\":(Ljava/lang/String;II)V" in line:
        match = re.search(r"// String (\w+)", lines[i - 3])
        values = push_values(lines[i - 2:i])
        if match and len(values) == 2:
            ids[match[1]] = values[1]

registered = {}
text = disassemble("gregtech.loaders.preload.LoaderMetaTileEntities")
for match in re.finditer(r"MetaTileEntityIDs\.(\w+):[^\n]*\n[^\n]*\n[^\n]*MTEBasicMachineWithRecipeBuilder\.builder:", text):
    block = text[match.end():].split('$OptionalStep.build:', 1)[0]
    if 'MTEBasicMachineWithRecipeBuilder.builder:' in block or match[1] not in ids:
        continue
    lines = block.splitlines()
    counts = next((push_values(lines[i-2:i]) for i, line in enumerate(lines) if ".setSlotsCount:" in line), [])
    fluids = next((push_values(lines[i-(3 if "(ZZI)" in line else 2):i])[:2]
                   for i, line in enumerate(lines) if ".setFluidSlots:" in line), [0, 0])
    if len(counts) == len(fluids) == 2:
        registered[ids[match[1]]] = [counts[0], fluids[0], counts[1], fluids[1]]

output = Path(__file__).resolve().parents[1] / "src/factory/machines/basic-slot-layouts.json"
output.write_text(json.dumps(dict(sorted(registered.items())), separators=(",", ":")) + "\n", encoding="utf8")
print(f"{len(registered)} registrations")
