import type { Stack } from "../../inventory/model";
import { batteryCharge } from "../energy/battery-data";
import type { IndexedResource } from "../../items/types";
import { machinePorts, machineSlotKey, type MachineRecipeState } from "./machine-recipes";
const same = (a: IndexedResource, b: IndexedResource) => a.kind === b.kind && a.id === b.id;
function accepts(slot: IndexedResource, item: IndexedResource, depth = 0): boolean {
  return (
    same(slot, item) ||
    (depth < 2 && !!slot.alternatives?.some((face) => accepts(face, item, depth + 1)))
  );
}
// A transfer conserves items between the hand and one physical buffer. Outputs are take-only.
export function transferMachineSlot(
  state: MachineRecipeState,
  side: "inputs" | "outputs",
  key: string,
  held: Stack | null,
  right: boolean,
) {
  const slot = machinePorts(state.recipe[side]).find(
    (resource) => machineSlotKey(resource) === key,
  );
  if (!slot || slot.kind !== "item") return null;
  const count = state[side][key] ?? 0;
  const actual = side === "inputs" ? (state.inputItems?.[key] ?? slot) : slot;
  if (side === "inputs" && held) {
    if (batteryCharge(held) > 0) return null;
    if (!accepts(slot, held.resource) || (count > 0 && !same(actual, held.resource))) return null;
    const moved = Math.min(right ? 1 : held.count, Math.max(0, 64 - count));
    if (!moved) return null;
    return {
      state: {
        ...state,
        inputs: { ...state.inputs, [key]: count + moved },
        inputItems: { ...state.inputItems, [key]: held.resource },
      },
      held: moved < held.count ? { ...held, count: held.count - moved } : null,
    };
  }
  if (!count || (held && !same(actual, held.resource))) return null;
  const moved = Math.min(right ? Math.ceil(count / 2) : count, 64 - (held?.count ?? 0));
  if (!moved || !Number.isInteger(moved)) return null;
  return {
    state: { ...state, [side]: { ...state[side], [key]: count - moved } },
    held: { resource: actual, count: (held?.count ?? 0) + moved } as Stack,
  };
}
