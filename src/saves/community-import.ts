import { MAX_MACHINE_COPIES } from "../ae/crafting/machine-patterns";
import { activateImportedStack } from "../factory/machines/imported-stack";
import { sharedSlot } from "../factory/machines/shared-recipes";
import { parseBoardSave } from "../factory/board/persistence";
import { powerDeviceKind } from "../factory/energy/power-devices";
import type { BoardNode } from "../factory/board/node-types";
import { requiresConstruction } from "../factory/machines/construction/construction";
import { STEAM_PURIFIER_ITEM, type MachineCatalogEntry } from "../factory/machines/machine-catalog";
import { createMachineRecipe, DEFAULT_MACHINE_ITEM, machinePorts, machineSlotKey } from "../factory/machines/machine-recipes";
import { electricMachineDefinition, TIER_NAMES } from "../factory/energy/model";
import type { Inventory } from "../inventory/model";
import type { Recipe, ResourceAmount } from "../recipes/types";
import { normalizeConnection, portId, readPort, wireStillFits, type Wire } from "../factory/wires/model";
import type { FactoryPlan } from "./codec";
import { validAnnotation, validColorTag } from "../factory/board/annotations/annotation-save";
import type { FactoryAnnotation, FactoryNodeColorTag } from "../factory/board/annotations/annotation-types";
import { fitGroups, groupMinimum, type GroupNode } from "../factory/board/groups/group-model";

type Entry = {
  id: string; recipeId: string; machineCount: number; overclockTier?: string; hatchVoltageTier?: string;
  machineHandlerId?: string; enabled?: boolean; position: { x: number; y: number }; pocketId?: string; extraRecipes?: Array<{ recipeId: string }>;
};
type Drawer = { id: string; kind: string; resourceId: string; displayName?: string; position: Entry["position"]; pocketId?: string };
type Pocket = { id: string; name: string; position: Entry["position"]; parentPocketId?: string; expanded?: boolean;
  size?: { width: number; height: number }; colorTag?: FactoryNodeColorTag };
type Link = { source: string; target: string; resourceKind: string; resourceId: string; ratePerSecond?: number; sourceHandle?: string; targetHandle?: string };
export type CommunityPreview = { plan: FactoryPlan; unsupported: string[]; skippedWires: number };

export function submitImportedDevice(node: Extract<BoardNode, { type: "machine" }>, bag: Inventory) {
  if (!node.data.awaitingDevice) return { node, bag };
  const itemId = node.data.machineItemId;
  let missing = node.data.importedCopies ?? 1;
  const slots = bag.slots.map((stack) => {
    if (!missing || stack?.resource.kind !== "item" || stack.resource.id !== itemId) return stack;
    const taken = Math.min(missing, stack.count);
    missing -= taken;
    return taken === stack.count ? null : { ...stack, count: stack.count - taken };
  });
  if (missing) return { node, bag };
  const data = activateImportedStack({ ...node.data, awaitingDevice: undefined,
    paidDevices: itemId ? { [itemId]: node.data.importedCopies ?? 1 } : undefined });
  return { node: { ...node, data }, bag: { ...bag, slots } };
}

const PLAN_BYTES = 20 * 1024 * 1024;

async function readCommunityPlan(source: File | string): Promise<unknown> {
  if (typeof source !== "string" && source.size > PLAN_BYTES)
    throw new Error("方案文件不能超过 20 MB");
  const text = (typeof source === "string" ? source : await source.text()).trim();
  if (new TextEncoder().encode(text).length > PLAN_BYTES) throw new Error("方案内容不能超过 20 MB");
  if (text.startsWith("{")) {
    try { return JSON.parse(text); }
    catch { throw new Error("方案 JSON 不完整，请重新复制或导出"); }
  }
  const compact = text.replace(/\s+/g, "");
  const hashAt = compact.indexOf("#p=");
  const code = hashAt >= 0 ? compact.slice(hashAt + 3) : compact;
  if (!/^gtnh1\.[A-Za-z0-9_-]+$/.test(code))
    throw new Error("请粘贴方案 JSON、原规划器复制的方案链接或 gtnh1 方案码");
  let decoded: Uint8Array<ArrayBuffer>;
  try {
    const binary = atob(code.slice(6).replace(/-/g, "+").replace(/_/g, "/"));
    decoded = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) decoded[i] = binary.charCodeAt(i);
  } catch {
    throw new Error("方案码损坏，请重新复制完整内容");
  }
  const reader = new Blob([decoded]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > PLAN_BYTES) {
        await reader.cancel();
        throw new Error("方案解压后超过 20 MB");
      }
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } catch (error) {
    if (size > PLAN_BYTES) throw error;
    throw new Error("方案码损坏，请重新复制完整内容");
  } finally {
    reader.releaseLock();
  }
}

export async function previewCommunityPlan(source: File | string): Promise<CommunityPreview> {
  const raw = await readCommunityPlan(source) as {
    name?: string; nodes?: unknown[]; recipes?: unknown[]; edges?: unknown[]; storages?: unknown[];
    pockets?: Pocket[]; annotations?: Array<FactoryAnnotation & { pocketId?: string }>;
  } | null;
  if (!raw || typeof raw.name !== "string" || !Array.isArray(raw.nodes) ||
    !Array.isArray(raw.recipes) || !Array.isArray(raw.edges) || raw.nodes.length > 2000)
    throw new Error("请选择原版规划器导出的方案 JSON");
  if (raw.edges.length > 10000 || raw.recipes.length > 10000) throw new Error("原版方案过大");
  const entries = (raw.nodes as Entry[]).filter((entry) => entry &&
    typeof entry.id === "string" && typeof entry.recipeId === "string" &&
    Number.isFinite(entry.position?.x) && Number.isFinite(entry.position?.y) &&
    (entry.extraRecipes === undefined || (Array.isArray(entry.extraRecipes) && entry.extraRecipes.length <= 63 &&
      entry.extraRecipes.every((section) => section && typeof section.recipeId === "string"))));
  if (entries.length !== raw.nodes.length || new Set(entries.map((entry) => entry.id)).size !== entries.length)
    throw new Error("原版方案包含无效或重复节点");
  const requested = [...new Set(entries.flatMap((entry) => [entry.recipeId, ...(entry.extraRecipes ?? []).map((section) => section.recipeId)]))];
  const [machineResponse, recipeResponse] = await Promise.all([
    fetch("/api/machines"),
    fetch("/api/save-data", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipes: requested, resources: [], allowMissingRecipes: true }),
    }),
  ]);
  if (!machineResponse.ok || !recipeResponse.ok) throw new Error("本地机器或配方查询失败");
  const machines = await machineResponse.json() as MachineCatalogEntry[];
  const found = await recipeResponse.json() as { recipes: Recipe[] };
  const recipes = new Map(found.recipes.map((recipe) => [recipe.id, recipe]));
  const exported = new Map<string, Recipe>((raw.recipes as Recipe[]).filter((r) => r && typeof r.name === "string")
    .map((r) => [r.id, r]));
  const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const nodes: BoardNode[] = [];
  const members = new Map<string, BoardNode[]>();
  const unsupported: string[] = [];
  const groups = new Map<string, GroupNode>();
  const pockets = Array.isArray(raw.pockets) ? raw.pockets : [];
  if (pockets.length + (raw.annotations?.length ?? 0) > 2000) throw new Error("方案分组和标记数量过多");
  const pending = new Map(pockets.filter((pocket) => pocket && typeof pocket.id === "string" &&
    typeof pocket.name === "string" && Number.isFinite(pocket.position?.x) && Number.isFinite(pocket.position?.y))
    .map((pocket) => [pocket.id, pocket]));
  function absolute(position: Entry["position"], parent?: GroupNode) {
    return { x: position.x + (parent?.position.x ?? 0), y: position.y + (parent?.position.y ?? 0) };
  }
  while (pending.size) {
    const count = pending.size;
    for (const [id, pocket] of pending) {
      if (pocket.parentPocketId && pending.has(pocket.parentPocketId)) continue;
      const parent = pocket.parentPocketId ? groups.get(pocket.parentPocketId) : undefined;
      const group: GroupNode & Pick<BoardNode, "groupId"> = { id: crypto.randomUUID(), type: "group-frame",
        position: absolute(pocket.position, parent), groupId: parent?.id,
        data: { title: pocket.name.slice(0, 40), color: validColorTag(pocket.colorTag) ? pocket.colorTag! : "light_blue",
          collapsed: pocket.expanded !== true,
          width: Math.max(groupMinimum.width, Number.isFinite(pocket.size?.width) ? pocket.size!.width : 160),
          height: Math.max(groupMinimum.height, Number.isFinite(pocket.size?.height) ? pocket.size!.height : 80) } };
      nodes.push(group);
      groups.set(id, group);
      pending.delete(id);
    }
    if (pending.size === count) throw new Error("原版方案的分组存在循环嵌套");
  }
  for (const entry of entries) {
    const recipe = recipes.get(entry.recipeId);
    const count = Number.isFinite(entry.machineCount) && entry.machineCount >= 0
      ? Math.max(1, Math.ceil(entry.machineCount)) : 0;
    const extras = (entry.extraRecipes ?? []).map(({ recipeId }) => recipes.get(recipeId));
    const candidates = recipe ? machines.filter((machine) =>
      [recipe, ...extras].every((section) => section &&
        machine.recipeMaps.includes(section.source?.recipeMap ?? section.machineType))) : [];
    const original = exported.get(entry.recipeId);
    const handler = (Array.isArray(original?.machineHandlers) ? original.machineHandlers : []).find((candidate) => candidate?.id === entry.machineHandlerId);
    const expected = [entry.machineHandlerId, (handler as { label?: string } | undefined)?.label]
      .filter((name): name is string => typeof name === "string")
      .map(normalize).filter(Boolean);
    const named = candidates.filter((machine) =>
      machine.itemId === entry.machineHandlerId || [machine.resource.displayName, machine.structureArt]
        .some((name) => name && expected.includes(normalize(name))));
    const tierMatches = candidates.filter((machine) => {
      const tier = electricMachineDefinition(machine.itemId)?.tier;
      return tier !== undefined && TIER_NAMES[tier] === entry.overclockTier;
    });
    const steamPurifier = expected.some((name) =>
      name === "steampurifier" || name === "steampurifiermultiblock");
    const pyrolyse = (recipe?.source?.recipeMap ?? recipe?.machineType) === "Pyrolyse Oven";
    const pyrolyseId = expected.some((name) => name.includes("legacy") || name === "gregtechgtblockmachines1159")
      ? "gregtech:gt.blockmachines@1159" : "gregtech:gt.blockmachines@15546";
    const machine = steamPurifier ? candidates.find((candidate) => candidate.itemId === STEAM_PURIFIER_ITEM)
      : pyrolyse ? candidates.find((candidate) => candidate.itemId === pyrolyseId)
      : named.length === 1 ? named[0]
      : named.length > 1 ? named.filter((candidate) => tierMatches.includes(candidate)).at(0)
        : candidates.length === 1 ? candidates[0] : tierMatches.length === 1 ? tierMatches[0] : undefined;
    const reason = entry.enabled === false ? "原方案已禁用"
      : extras.some((section) => !section) ? "本地缺少共享机器的部分配方"
        : extras.length && machine?.itemId === DEFAULT_MACHINE_ITEM ? "熔炉暂不支持共享配方"
        : !recipe ? "本地没有对应配方"
          : !machine ? "无法确定对应机器" : powerDeviceKind(machine.itemId) ? "发电设备需专用导入适配" : !count ? "机器数量无效" : undefined;
    if (reason || !recipe || !machine) {
      unsupported.push(`${original?.name ?? entry.recipeId} · ${reason ?? "无法适配"}`);
      continue;
    }
    const cardCount = Math.ceil(count / MAX_MACHINE_COPIES);
    if (nodes.length + cardCount > 2000) throw new Error("取整后的机器超过单工厂 2000 张卡片上限");
    const importedTier = TIER_NAMES.findIndex((tier) => tier === (entry.hatchVoltageTier ?? entry.overclockTier));
    const cards: BoardNode[] = [];
    for (let i = 0; i < cardCount; i++) {
      const copies = Math.min(MAX_MACHINE_COPIES, count - i * MAX_MACHINE_COPIES);
      const node: BoardNode = {
        id: crypto.randomUUID(), type: "machine",
        position: absolute({ x: entry.position.x, y: entry.position.y + i * 300 }, groups.get(entry.pocketId ?? "")),
        groupId: groups.get(entry.pocketId ?? "")?.id,
        data: {
          title: machine.label, machineItemId: machine.itemId,
          awaitingDevice: true,
          ...(copies > 1 ? { importedCopies: copies } : {}),
          importedTier: importedTier >= 0 ? importedTier : undefined,
          machineRecipe: createMachineRecipe(recipe, machine.itemId),
          ...(extras.length ? { sharedRecipes: { extra: extras.map((section) => createMachineRecipe(section!, machine.itemId)), next: 0 } } : {}),
          ...(requiresConstruction(machine.itemId, machine.structureArt) ? { pendingConstruction: true } : {}),
        },
      };
      cards.push(node);
    }
    if (!parseBoardSave({ version: 1, nodes: cards, edges: [], viewport: { x: 0, y: 0, zoom: 1 } })) {
      unsupported.push(`${original?.name ?? entry.recipeId} · 本地机器或配方状态不符合存档规则`);
      continue;
    }
    members.set(entry.id, cards);
    nodes.push(...cards);
  }
  const resources = new Map<string, ResourceAmount>();
  for (const recipe of recipes.values())
    for (const resource of [...recipe.inputs, ...recipe.outputs]) resources.set(`${resource.kind}:${resource.id}`, resource);
  for (const drawer of (Array.isArray(raw.storages) ? raw.storages : []) as Drawer[]) {
    if (!drawer || typeof drawer.id !== "string" || members.has(drawer.id) ||
      !Number.isFinite(drawer.position?.x) || !Number.isFinite(drawer.position?.y)) continue;
    const resource = resources.get(`${drawer.kind}:${drawer.resourceId}`);
    if (!resource || (resource.kind !== "item" && resource.kind !== "fluid")) continue;
    if (nodes.length >= 2000) throw new Error("机器和容器超过单工厂 2000 张卡片上限");
    const node: BoardNode = { id: crypto.randomUUID(), type: resource.kind === "item" ? "buffer" : "tank",
      position: absolute(drawer.position, groups.get(drawer.pocketId ?? "")), groupId: groups.get(drawer.pocketId ?? "")?.id,
      data: { title: resource.translatedName || resource.displayName || resource.id, resource, count: 0 } };
    nodes.push(node);
    members.set(drawer.id, [node]);
  }
  const annotations = Array.isArray(raw.annotations) ? raw.annotations : [];
  for (const annotation of annotations) {
    if (!annotation || !validAnnotation(annotation, annotation.id)) continue;
    const id = crypto.randomUUID();
    const parent = groups.get(annotation.pocketId ?? "");
    const position = absolute(annotation.position, parent);
    const title = { text: "便签", box: "方框", arrow: "箭头", zone: "区域", image: "图片" }[annotation.kind];
    nodes.push({ id, type: "annotation", position, groupId: parent?.id,
      data: { title, annotation: { ...annotation, id, position } } });
  }
  if (!nodes.length) throw new Error("这个方案没有可导入的卡片或标记");
  if (nodes.length > 2000) throw new Error("方案超过单工厂 2000 个画布元素上限");
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges: Wire[] = [];
  let skippedWires = 0;
  const findHandle = (node: BoardNode, side: "inputs" | "outputs", link: Link) => {
    if (node.type === "buffer" || node.type === "tank") {
      if (node.data.resource.kind === link.resourceKind && node.data.resource.id === link.resourceId)
        return portId(side === "inputs" ? "input" : "output", node.data.resource.id);
      return;
    }
    if (node.type !== "machine" || !node.data.machineRecipe) return;
    const states = [node.data.machineRecipe, ...(node.data.sharedRecipes?.extra ?? [])];
    const originalHandle = side === "inputs" ? link.targetHandle : link.sourceHandle;
    const section = typeof originalHandle === "string" ? /^r(\d+):/.exec(originalHandle) : null;
    const declared = section ? Number(section[1]) : typeof originalHandle === "string" ? 0 : undefined;
    const indices = declared === undefined ? states.map((_, index) => index) : [declared];
    for (const index of indices) {
      const state = states[index];
      if (!state) continue;
      const resource = machinePorts(state.recipe[side]).find((port) =>
        port.kind === link.resourceKind && port.id === link.resourceId);
      if (resource) return portId(side === "inputs" ? "input" : "output",
        sharedSlot(index, machineSlotKey(resource)));
    }
  };
  for (const link of raw.edges as Link[]) {
    if (!link || typeof link.source !== "string" || typeof link.target !== "string") {
      skippedWires++;
      continue;
    }
    const sources = members.get(link.source) ?? [];
    const targets = members.get(link.target) ?? [];
    const previous = edges.length;
    for (const source of sources) for (const target of targets) {
      const sourceHandle = findHandle(source, "outputs", link), targetHandle = findHandle(target, "inputs", link);
      if (!sourceHandle || !targetHandle) continue;
      const connection = normalizeConnection({ source: source.id, target: target.id, sourceHandle, targetHandle }, (id) => byId.get(id));
      if (!connection?.sourceHandle || !connection.targetHandle) continue;
      const from = readPort(source, connection.sourceHandle), to = readPort(target, connection.targetHandle);
      if (!from || !to) continue;
      const wire: Wire = { id: crypto.randomUUID(), type: "resource", source: source.id, target: target.id,
        sourceHandle: connection.sourceHandle, targetHandle: connection.targetHandle,
        data: { rate: 0, unit: "/s", sourceRecipe: from.recipe, targetRecipe: to.recipe } };
      if (wireStillFits(wire, (id) => byId.get(id))) edges.push(wire);
      if (edges.length > 10000) throw new Error("取整后的连线超过 10000 条");
    }
    if (edges.length === previous) skippedWires++;
  }
  const board = parseBoardSave({ version: 1, nodes: fitGroups(nodes), edges, viewport: { x: 0, y: 0, zoom: 1 } });
  if (!board) throw new Error("导入方案的画布或连线格式不符合工厂存档规则");
  return { unsupported, skippedWires, plan: {
    id: crypto.randomUUID(), name: raw.name.trim().slice(0, 60) || "社区方案", board,
  } };
}
