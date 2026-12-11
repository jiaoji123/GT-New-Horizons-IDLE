import { MAX_MACHINE_COPIES } from "../../ae/crafting/machine-patterns";
import { machineProfile } from "./machine-recipes";
import { requiresConstruction } from "./construction/construction";
import { powerDeviceKind } from "../energy/power-devices";

/** The ordinary stacked recipe card supports a literal physical copy count.
 * Special cards and controllers keep their individual placement interactions. */
export function supportsBatchMachineStack(itemId: string, structureArt?: string) {
  const profile = machineProfile(itemId);
  return !!profile?.recipeMaps.length && !powerDeviceKind(itemId) &&
    !requiresConstruction(itemId, structureArt ?? profile.structureArt);
}

export function machineStackAmount(heldCount: number, currentCopies: number, bulk: boolean) {
  return Math.max(0, Math.min(bulk ? heldCount : 1, heldCount, MAX_MACHINE_COPIES - currentCopies));
}
