import type { Node } from "@xyflow/react";
import type { IndexedResource } from "../../items/types";
export const LINK_ADD = "__factory_link_add__";
export const linkKey = (resource: Pick<IndexedResource, "kind" | "id">) => resource.kind + ":" + resource.id;
export const linkCapacity = (kind: string) => kind === "fluid" ? 64000 : 640;
export type LinkSlot = { resource: IndexedResource; count: number };
export type FactoryLinkNode = Node<{
  title: string;
  targetFactory?: string;
  inputs: Record<string, LinkSlot>;
  outputs: Record<string, LinkSlot>;
}, "factoryLink">;
export function validFactoryLink(data: FactoryLinkNode["data"]) {
  return (data.targetFactory === undefined || typeof data.targetFactory === "string") &&
    [data.inputs, data.outputs].every((slots) => !!slots && typeof slots === "object" &&
      Object.entries(slots).length <= 256 && Object.entries(slots).every(([key, slot]) =>
        !!slot && ["item", "fluid"].includes(slot.resource?.kind) && typeof slot.resource.id === "string" &&
        key === linkKey(slot.resource) && Number.isFinite(slot.count) && slot.count >= 0 &&
        // Keep legacy stock readable after reducing capacity; deposits still use the new limit.
        slot.count <= (slot.resource.kind === "fluid" ? 1000000 : 4096) &&
        (slot.resource.kind === "fluid" || Number.isInteger(slot.count))));
}
