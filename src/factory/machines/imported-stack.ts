import { emptyMachinePatterns } from "../../ae/crafting/machine-patterns";
import type { MachineNode } from "./MachineCard";

export function activateImportedStack(data: MachineNode["data"]): MachineNode["data"] {
  if (data.awaitingDevice || data.pendingConstruction || data.importedCopies === undefined) return data;
  return {
    ...data,
    importedCopies: undefined,
    aePatterns: { ...emptyMachinePatterns(), copies: data.importedCopies },
  };
}
