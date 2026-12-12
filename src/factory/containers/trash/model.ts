import { wireResourceAllowed, type WireFilter } from "../../wires/wire-filter";

export const trashVariants = {
  item: { itemId: "extrautilities:trashcan", title: "物品垃圾桶" },
  fluid: { itemId: "extrautilities:trashcan@1", title: "流体垃圾桶" },
  power: { itemId: "extrautilities:trashcan@2", title: "电力垃圾桶" },
} as const;

export type TrashKind = keyof typeof trashVariants;

export function trashKindForItem(id: string | undefined): TrashKind | undefined {
  return (Object.keys(trashVariants) as TrashKind[]).find(kind => trashVariants[kind].itemId === id);
}

export function trashAccepts(trash: { kind?: TrashKind }, kind: string) {
  return (kind === "item" || kind === "fluid" || kind === "power") && (!trash.kind || trash.kind === kind);
}

export function trashAllows(trash: { kind?: TrashKind; filter?: WireFilter }, resource: { id: string; kind: string }) {
  return trashAccepts(trash, resource.kind) && wireResourceAllowed(trash.filter, resource.id, resource.kind, true);
}

export function trashData(kind: TrashKind, paidDevices?: Record<string, number>) {
  return { kind, title: trashVariants[kind].title, destroyed: 0, destroyedEu: 0, resources: {}, paidDevices };
}
