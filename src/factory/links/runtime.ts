import type { BoardNode } from "../board/node-types";
import type { FactoryPlan } from "../../saves/codec";
import { linkCapacity, type FactoryLinkNode } from "./model";
type LinkData = FactoryLinkNode["data"];
let active: { id: string; read: () => BoardNode[]; write: (patches: Map<string, LinkData>) => void } | undefined;
export function registerFactoryLinkWorld(id: string, access: { read: () => BoardNode[]; write: (patches: Map<string, LinkData>) => void }) {
  const entry = { id, ...access };
  active = entry;
  return () => { if (active === entry) active = undefined; };
}
export function hasLiveFactoryLinks() {
  return !!active?.read().some((node) => node.type === "factoryLink");
}
/** Both endpoints are updated in one tick, including the currently displayed factory. */
export function exchangeFactoryLinks(plans: readonly FactoryPlan[]): FactoryPlan[] {
  const live = active;
  const worlds = new Map(plans.map((plan) => [plan.id, live && plan.id === live.id ? live.read() : plan.board.nodes]));
  const patches = new Map<string, Map<string, LinkData>>();
  const dataOf = (factory: string, node: FactoryLinkNode) => patches.get(factory)?.get(node.id) ?? node.data;
  const put = (factory: string, id: string, data: LinkData) => {
    let list = patches.get(factory);
    if (!list) { list = new Map(); patches.set(factory, list); }
    list.set(id, data);
  };
  for (const [factory, nodes] of worlds) {
    for (const node of nodes) {
      if (node.type !== "factoryLink") continue;
      let source = dataOf(factory, node);
      const targetId = source.targetFactory;
      if (!targetId || targetId === factory) continue;
      const target = worlds.get(targetId)?.find((candidate) =>
        candidate.type === "factoryLink" && candidate.data.targetFactory === factory);
      if (target?.type !== "factoryLink") continue;
      for (const [key, slot] of Object.entries(source.inputs)) {
        const destination = dataOf(targetId, target);
        const output = destination.outputs[key] ?? { resource: slot.resource, count: 0 };
        const amount = Math.min(slot.count, Math.max(0, linkCapacity(slot.resource.kind) - output.count));
        if (destination.outputs[key] && amount === 0) continue;
        source = { ...source, inputs: { ...source.inputs, [key]: { ...slot, count: slot.count - amount } } };
        put(factory, node.id, source);
        put(targetId, target.id, { ...destination, outputs: { ...destination.outputs,
          [key]: { resource: slot.resource, count: output.count + amount },
        } });
      }
    }
  }
  if (!patches.size) return plans as FactoryPlan[];
  const livePatches = live && patches.get(live.id);
  if (livePatches) live.write(livePatches);
  return plans.map((plan) => {
    const changes = patches.get(plan.id);
    if (!changes) return plan;
    return { ...plan, board: { ...plan.board, nodes: worlds.get(plan.id)!.map((node) =>
      node.type === "factoryLink" && changes.has(node.id) ? { ...node, data: changes.get(node.id)! } : node) } };
  });
}
