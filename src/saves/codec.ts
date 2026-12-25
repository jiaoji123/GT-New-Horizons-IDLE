import { dimensionUnlocked, isSpaceDimension, switchDimension } from "../exploration/world/world";
import { replacementController } from "../factory/machines/construction/retired-controllers";
import { packStructure, unpackStructure } from "./structure-cells";
import { prepareSteamRecipe } from "../factory/machines/steam-machines";
import { isSmelteryDrawerKey } from "../factory/smeltery/ports";
import { startPerformance, finishPerformance, registerPerformanceGauge } from "../performance/metrics";
import { parseQuestProgress, type QuestProgress } from "../quests/progress";
import { pruneBoundVeins } from "../factory/resource-cards/veins/bound-vein";
import { parseBoardSave, type BoardSave } from "../factory/board/persistence";
import { bagDropResource } from "../inventory/loot-bag";
import { parseInventory, type Inventory } from "../inventory/model";
import type { InventoryPosition } from "../inventory/position-store";
import { wireStillFits } from "../factory/wires/model";
import { CROP_SEED_PREFIX, cropSeedResource } from "../factory/agriculture/breeding/core";
export const SAVE_FORMAT = "FZGTNH-BASE";
export const DATASET = "local-2.9.0-rc-2";
export type FactoryIcon = { resourceId: string; label: string; path?: string; color?: string };
type FactoryMetadata = { id: string; name: string; icon?: FactoryIcon };
export type FactoryPlan = FactoryMetadata & { board: BoardSave };

function normalizeFactoryIcon(icon?: FactoryIcon): FactoryIcon | undefined {
  if (!icon || typeof icon.resourceId !== "string" || typeof icon.label !== "string") return undefined;
  return {
    resourceId: icon.resourceId,
    label: icon.label,
    ...(typeof icon.path === "string" && /^\/(?!\/)/.test(icon.path) && !icon.path.includes("\\") ? { path: icon.path } : {}),
    ...(typeof icon.color === "string" && /^#[0-9a-f]{6}$/i.test(icon.color) ? { color: icon.color } : {}),
  };
}
export type WorldSnapshot = {
  plans?: FactoryPlan[];
  primaryFactory?: FactoryMetadata;
  board: BoardSave;
  inventory: Inventory;
  inventoryPosition: InventoryPosition;
  quests?: QuestProgress;
  lanInventories?: Record<string, Inventory>;
};
export type PackedWorld = {
  plans?: unknown;
  primaryFactory?: unknown;
  board: unknown;
  inventory: unknown;
  inventoryPosition: InventoryPosition;
  quests?: QuestProgress;
  lanInventories?: unknown;
};
type Obj = Record<string, unknown>;
const object = (value: unknown): value is Obj =>
  !!value && typeof value === "object" && !Array.isArray(value);
function normalizeBoard(value: BoardSave, inventory: Inventory, removeInvalidEntries: boolean, reuseCompletedStructures: boolean): BoardSave {
  let invalidCards = "";
  const parsedBoard = parseBoardSave(value, removeInvalidEntries, reuseCompletedStructures, (nodes) => {
    invalidCards = nodes.slice(0, 3).map((node) => String(node?.data?.title || node?.id || "未知卡片")).join("、");
    if (nodes.length > 3) invalidCards += "等";
  });
  if (!parsedBoard) throw new Error(invalidCards ? "画布状态无效 · " + invalidCards : "画布状态无效");
  const board = pruneBoundVeins(parsedBoard, inventory.expedition?.miningId, inventory.expedition);
  const ids = new Set(board.nodes.map((node) => node.id)),
    edges = board.edges || [];
  if (
    ids.size !== board.nodes.length ||
    new Set(edges.map((edge) => edge.id)).size !== edges.length
  )
    throw new Error("存档包含重复节点或连线");
  const byId = new Map(board.nodes.map((node) => [node.id, node]));
  // Older device layouts can leave wires pointing to removed slots. Keep the cards and their inventories.
  const connectedEdges = edges.filter((edge) => edge.data?.transport || wireStillFits(edge, (id) => byId.get(id)));
  return {
    version: 1,
    viewport: { ...board.viewport },
    ...(board.background ? { background: { ...board.background } } : {}),
    ...(board.stationWiresHidden ? { stationWiresHidden: true } : {}),
    ...(board.hiddenWireKinds?.length ? { hiddenWireKinds: [...board.hiddenWireKinds] } : {}),
    nodes: board.nodes.map((node) => {
      // A card's board puts it in a pack card's sub-canvas; the main board stores no field at all.
      const base = {
        id: node.id,
        type: node.type,
        position: { ...node.position },
        ...(node.board ? { board: node.board } : {}),
        ...(node.groupId ? { groupId: node.groupId } : {}),
      };
      if (node.type === "annotation" || node.type === "group-frame") return { ...base, data: node.data };
      if (node.type === "machine")
        return {
          ...base,
          data: {
            title: node.data.title,
            machineItemId: node.data.machineItemId,
            stationWiresHidden: node.data.stationWiresHidden,
            drawerExclusions: node.data.drawerExclusions,
            stationAccess: node.data.stationAccess,
            machineRecipe: node.data.machineRecipe,
            automatic: node.data.automatic,
            steamBuffer: node.data.steamBuffer,
            hatchContents: node.data.hatchContents,
            uniqueItemInputs: node.data.uniqueItemInputs,
            virtualCircuit: node.data.virtualCircuit,
            sharedRecipes: node.data.sharedRecipes,
            awaitingDevice: node.data.awaitingDevice,
            importedTier: node.data.importedTier,
            importedCopies: node.data.importedCopies,
            pendingConstruction: node.data.pendingConstruction,
            blastCoilId: node.data.blastCoilId,
            installedStructure: node.data.installedStructure,
            constructionQuantities: node.data.constructionQuantities,
            spatialBuild: node.data.spatialBuild,
            sharedStructureError: node.data.sharedStructureError,
            structureStack: node.data.structureStack,
            paidStructureCopies: node.data.paidStructureCopies,
            paidDevices: node.data.paidDevices,
            paidParts: node.data.paidParts,
            rcTank: node.data.rcTank,
            netherPortal: node.data.netherPortal,
            aePatterns: node.data.aePatterns,
            furnace: node.data.furnace,
            smeltery: node.data.smeltery && { ...node.data.smeltery, drains: undefined },
            caster: node.data.caster,
            dryingRack: node.data.dryingRack,
            vendingSlots: node.data.vendingSlots,
            cauldron: node.data.cauldron,
            energy: node.data.energy,
            debugTuning: node.data.debugTuning,
            liquidAirHatch: node.data.liquidAirHatch,
            debugPower: node.data.debugPower,
            powerDevice: node.data.powerDevice,
            nonRecipe: node.data.nonRecipe,
            nonRecipePaused: node.data.nonRecipePaused,
            pinnedSettings: node.data.pinnedSettings,
            powerShutdown: node.data.powerShutdown,
            boiler: node.data.boiler,
            boilerFuel: node.data.boilerFuel,
            cleanroom: node.data.cleanroom,
            launchRocket: node.data.launchRocket,
            launchFuel: node.data.launchFuel,
          },
        };
      if (node.type === "vein")
        return { ...base, data: { title: node.data.title, vein: node.data.vein } };
      if (node.type === "plant")
        return { ...base, data: { title: node.data.title, paidDevices: node.data.paidDevices, plant: node.data.plant, breeding: node.data.breeding,
          cropManager: node.data.cropManager, industrialFarm: node.data.industrialFarm } };
      if (node.type === "oil")
        return { ...base, data: { title: node.data.title, oil: node.data.oil } };
      if (node.type === "water")
        return { ...base, data: { title: node.data.title, water: node.data.water, paidDevices: node.data.paidDevices } };
      if (node.type === "factoryLink") return { ...base, data: node.data };
      if (node.type === "pack")
        return { ...base, data: { title: node.data.title, pack: node.data.pack } };
      if (node.type === "trash")
        return {
          ...base,
          data: {
            title: node.data.title,
            kind: node.data.kind,
            filter: node.data.filter,
            paidDevices: node.data.paidDevices,
            destroyed: node.data.destroyed,
            destroyedEu: node.data.destroyedEu,
            resources: node.data.resources,
          },
        };
      if (node.type === "power")
        return {
          ...base,
          data: { title: node.data.title, tier: node.data.tier, stored: node.data.stored },
        };
      if (node.type === "loot")
        return { ...base, type: "loot", dragHandle: ".card-drag", data: node.data };
      if (node.type === "chest")
        return {
          ...base,
          data: { title: node.data.title, chestId: node.data.chestId, slots: node.data.slots, paidDevices: node.data.paidDevices },
        };
      if (node.type === "assembler")
        return { ...base, data: { title: node.data.title, assembler: node.data.assembler } };
      if (node.type === "ae")
        return { ...base, data: { title: node.data.title, ae: node.data.ae } };
      if (node.type === "tank")
        return {
          ...base,
          data: {
            title: node.data.title,
            resource: node.data.resource,
            smelteryDrawerKey: node.data.smelteryDrawerKey,
            count: node.data.count,
            debugUnlimited: node.data.debugUnlimited,
            voidOverflow: node.data.voidOverflow,
            upgrade: node.data.upgrade,
            upgradeSlots: node.data.upgradeSlots,
          },
        };
      return {
        ...base,
        data: {
          title: node.data.title,
          resource: node.data.resource,
          smelteryDrawerKey: node.data.smelteryDrawerKey,
          count: node.data.count,
          debugUnlimited: node.data.debugUnlimited,
          voidOverflow: node.data.voidOverflow,
          upgrade: node.data.upgrade,
          drawerItem: node.data.drawerItem,
          drawerUpgrades: node.data.drawerUpgrades,
        },
      };
    }),
    edges: connectedEdges.map((edge) => ({
      id: edge.id,
      type: "resource",
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
      data: edge.data,
      ...(edge.board ? { board: edge.board } : {}),
    })),
  };
}
export function normalizeSnapshot(value: WorldSnapshot, removeInvalidEntries = false, reuseCompletedStructures = false): WorldSnapshot {
  const inventory = parseInventory(value?.inventory),
    position = value?.inventoryPosition;
  if (!inventory) throw new Error("玩家背包或探索仓库状态无效");
  if (position !== null &&
    (!object(position) || !Number.isFinite(position.x) || !Number.isFinite(position.y)))
    throw new Error("背包窗口位置无效");
  let board: BoardSave;
  try {
    board = normalizeBoard(value.board, inventory, removeInvalidEntries, reuseCompletedStructures);
  } catch (error) {
    throw new Error("工厂「" + (value.primaryFactory?.name ?? "主工厂") + "」：" +
      (error instanceof Error ? error.message : String(error)));
  }
  const quests = parseQuestProgress(value.quests);
  const guests = Object.entries(value.lanInventories ?? {});
  if ((value.lanInventories !== undefined && !object(value.lanInventories)) ||
    guests.length > 64 || guests.some(([id, bag]) => !/^[a-f0-9]{32}$/.test(id) || !parseInventory(bag)))
    throw new Error("联机背包存档无效");
  const plans = value.plans;
  const primary = value.primaryFactory;
  if (primary !== undefined && (!object(primary) || typeof primary.id !== "string" || !primary.id ||
    typeof primary.name !== "string" || !primary.name.trim()))
    throw new Error("主工厂信息无效");
  if (plans !== undefined && (!Array.isArray(plans) || new Set(plans.map((plan) => plan?.id)).size !== plans.length ||
    plans.some((plan) => !plan || typeof plan.id !== "string" || !plan.id || plan.id === (primary?.id ?? "main") || plan.id === "main" ||
      typeof plan.name !== "string" || !plan.name.trim())))
    throw new Error("工厂方案存档无效");
  const normalizedPlans = plans?.map(({ id, name, icon, board: planBoard }) => {
    try {
      return { id, name, icon: normalizeFactoryIcon(icon),
        board: normalizeBoard(planBoard, inventory, removeInvalidEntries, reuseCompletedStructures) };
    } catch (error) {
      throw new Error(`工厂「${name}」：${error instanceof Error ? error.message : String(error)}`);
    }
  });
  return {
    ...(primary ? { primaryFactory: { id: primary.id, name: primary.name, icon: normalizeFactoryIcon(primary.icon) } } : {}),
    ...(normalizedPlans?.length ? { plans: normalizedPlans } : {}),
    ...(value.lanInventories !== undefined ? { lanInventories: Object.fromEntries(guests) } : {}),
    ...(quests && (quests.completed.length || quests.claimed.length || Object.keys(quests.crafted).length || Object.keys(quests.confirmed ?? {}).length) ? { quests } : {}),
    board,
    inventory: {
      ...(inventory.toolbox?.some(Boolean) ? { toolbox: inventory.toolbox } : {}),
      ...(inventory.nasaBlueprint ? { nasaBlueprint: inventory.nasaBlueprint } : {}),
      ...(inventory.nasaPages?.length ? { nasaPages: inventory.nasaPages } : {}),
      ...(inventory.timeVial ? { timeVial: inventory.timeVial } : {}),
      ...(inventory.vendingWallet ? { vendingWallet: inventory.vendingWallet } : {}),
      ...(inventory.lootClaims ? { lootClaims: inventory.lootClaims } : {}),
      ...(inventory.exploration ? { exploration: inventory.exploration } : {}),
      ...(inventory.expedition ? { expedition: isSpaceDimension(inventory.expedition.dimension) && !dimensionUnlocked(inventory.expedition, inventory.expedition.dimension)
        ? switchDimension(inventory.expedition, "overworld") : inventory.expedition } : {}),
      slots: inventory.slots.map((slot) => (slot ? { ...slot } : null)),
      held: inventory.held ? { ...inventory.held } : null,
      trash: inventory.trash ? { ...inventory.trash } : null,
    },
    inventoryPosition: position ? { ...position } : null,
  };
}
export function packWorld(snapshot: WorldSnapshot): PackedWorld {
  const performanceStart = startPerformance();
  const clean = normalizeSnapshot(snapshot, false, true);
  const memo = new WeakMap<object, unknown>();
  const compact = (value: unknown): unknown => {
    if (!value || typeof value !== "object") return value;
    if (memo.has(value)) return memo.get(value);
    const packed = compactObject(value);
    memo.set(value, packed);
    return packed;
  };
  const compactObject = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(compact);
    if (!object(value)) return value;
    if (
      typeof value.id === "string" &&
      typeof value.machineType === "string" &&
      Array.isArray(value.inputs) &&
      Array.isArray(value.outputs)
    )
      return { $recipe: value.id, ...(object(value.metadata) && typeof value.metadata.steamMachineItem === "string"
        ? { steamMachineItem: value.metadata.steamMachineItem } : {}) };
    if (
      typeof value.id === "string" &&
      typeof value.kind === "string" &&
      ["item", "fluid", "power"].includes(value.kind) && !isSmelteryDrawerKey(value.id)
    )
      return {
        ...(value.kind === "item" && value.id.startsWith(CROP_SEED_PREFIX) && cropSeedResource(value.id)
          ? { $cropSeed: value.id }
          : { $resource: { kind: value.kind, id: value.id } }),
        ...(typeof value.nbt === "string" ? { nbt: value.nbt } : {}),
        ...(typeof value.amount === "number" ? { amount: value.amount } : {}),
        ...(value.consumed === false ? { consumed: false } : {}),
        ...(typeof value.chance === "number" ? { chance: value.chance } : {}),
      };
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([key, v]) => [key, compact(key === "spatialBuild" && !value.sharedStructureError
          ? packStructure(v, typeof value.machineItemId === "string" ? value.machineItemId : undefined,
            value.pendingConstruction === undefined)
          : v)]),
    );
  };
  const packed = compact(clean) as PackedWorld;
  finishPerformance("save", performanceStart);
  return packed;
}
let lastPackedBytes = 0;
registerPerformanceGauge("最近校验存档紧凑字节数", () => lastPackedBytes);
export async function worldChecksum(data: PackedWorld) {
  const started = startPerformance();
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  lastPackedBytes = bytes.byteLength;
  finishPerformance("save", started);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
export async function unpackWorld(data: PackedWorld, request = fetch): Promise<WorldSnapshot> {
  const isUnresolvedSeed = (ref: Obj) =>
    ref.kind === "item" && typeof ref.id === "string" &&
    (ref.id.startsWith(CROP_SEED_PREFIX) || /^cropsnh:genericseed(?:@\d+)?$/.test(ref.id));
  const recipes = new Set<string>(),
    resources = new Map<string, { kind: string; id: string }>();
  let count = 0;
  const inspect = (value: unknown, depth = 0) => {
    if (depth > 40 || ++count > 300000) throw new Error("存档结构过大");
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("存档数字无效");
    if (typeof value === "string" && value.length > 100000) throw new Error("存档文字过长");
    if (Array.isArray(value)) {
      if (value.length > 20000) throw new Error("存档列表过长");
      value.forEach((item) => inspect(item, depth + 1));
    } else if (object(value)) {
      if (Object.keys(value).some((key) => ["__proto__", "prototype", "constructor"].includes(key)))
        throw new Error("存档字段无效");
      if ("$recipe" in value) {
        if (typeof value.$recipe !== "string") throw new Error("配方引用无效");
        recipes.add(value.$recipe);
      }
      if ("$resource" in value) {
        const r = value.$resource;
        if (!object(r) || typeof r.kind !== "string" || typeof r.id !== "string")
          throw new Error("物品引用无效");
        if (!isUnresolvedSeed(r) && !isSmelteryDrawerKey(r.id)) resources.set(`${r.kind}:${r.id}`, { kind: r.kind, id: r.id });
      }
      if ("$cropSeed" in value && typeof value.$cropSeed !== "string")
        throw new Error("育种种子引用无效");
      Object.values(value).forEach((item) => inspect(item, depth + 1));
    }
  };
  inspect(data);
  let answer: { recipes: Array<Obj>; resources: Array<Obj> } = { recipes: [], resources: [] };
  if (recipes.size || resources.size) {
    const response = await request("/api/save-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipes: [...recipes], resources: [...resources.values()],
        allowMissingRecipes: true, allowMissingResources: true }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "本地存档引用读取失败");
    answer = body;
  }
  const recipeById = new Map(answer.recipes.map((recipe) => [recipe.id, recipe])),
    resourceById = new Map(
      answer.resources.map((resource) => [`${resource.kind}:${resource.id}`, resource]),
    );
  // A missing reference removes its owner without shifting fixed inventory slots.
  const removed = Symbol();
  const hydrate = (value: unknown, field?: string): unknown => {
    if (Array.isArray(value)) {
      const items = value.map((item) => hydrate(item));
      return field === "slots" || field === "upgradeSlots" || field === "cells" || field === "components"
        ? items.map((item) => item === removed ? null : item)
        : items.filter((item) => item !== removed);
    }
    if (!object(value)) return value;
    if (typeof value.$recipe === "string") {
      const recipe = recipeById.get(value.$recipe);
      return recipe ? prepareSteamRecipe(structuredClone(recipe),
        typeof value.steamMachineItem === "string" ? value.steamMachineItem : undefined) : removed;
    }
    if (typeof value.$cropSeed === "string") {
      const { $cropSeed, ...extra } = value;
      const seed = cropSeedResource($cropSeed);
      return seed ? { ...seed, ...extra } : removed;
    }
    if (object(value.$resource)) {
      const r = value.$resource,
        resource = (typeof r.id === "string" && isSmelteryDrawerKey(r.id) ? { kind: r.kind, id: r.id, recipeCount: 0 } : undefined) ??
          resourceById.get(`${r.kind}:${r.id}`) ??
          (r.kind === "item" && typeof r.id === "string" ? bagDropResource(r.id) : undefined);
      if (isUnresolvedSeed(r) || !resource) return removed;
      const { $resource, ...extra } = value;
      return { ...structuredClone(resource), ...extra };
    }
    const entries: [string, unknown][] = [];
    for (const [key, item] of Object.entries(value)) {
      if (key === "spatialBuild" && typeof value.machineItemId === "string" &&
          replacementController(value.machineItemId)) continue;
      const next = key === "spatialBuild" && object(item) && !value.sharedStructureError
        ? unpackStructure(item, typeof value.machineItemId === "string" ? value.machineItemId : undefined, value.pendingConstruction)
        : hydrate(item, key);
      if (next !== removed) entries.push([key, next]);
      else if (key === "resource" || key === "recipe" || key === "machineRecipe" || key === "data") return removed;
      else if (key === "held" || key === "trash" || key === "drive" || key === "fuel") entries.push([key, null]);
    }
    return Object.fromEntries(entries);
  };
  return normalizeSnapshot(hydrate(data) as WorldSnapshot, true);
}
