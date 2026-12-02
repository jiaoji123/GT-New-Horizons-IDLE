import type { IndexedResource } from "../../items/types";

export const CIRCUIT_ID = "gregtech:gt.integrated_circuit";
export const MAX_CIRCUIT = 24;
export const isConfigurationCircuit = (resource: IndexedResource) =>
  resource.kind === "item" && resource.id.split("@")[0] === CIRCUIT_ID;
export const validVirtualCircuit = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_CIRCUIT;
export const virtualCircuitResource = (value: number): IndexedResource => ({
  kind: "item", id: CIRCUIT_ID + "@" + value, recipeCount: 0,
});
export function suppliesVirtualCircuit(value: number | undefined, resource: IndexedResource & { consumed?: boolean }): boolean {
  if (!value || resource.consumed !== false) return false;
  return (isConfigurationCircuit(resource) && !resource.nbt &&
    (resource.id === virtualCircuitResource(value).id || resource.wildcardMetadata === true || resource.id.endsWith("@32767"))) ||
    !!resource.alternatives?.some((face) => suppliesVirtualCircuit(value, { ...face, consumed: false }));
}
