import { assembleRocket, NASA_WORKBENCH, transferRocketBlueprint, unlockRocketPage } from "../recipes/nasa/model";
import { LASER_TUNNEL, laserTunnelConflict, laserTunnelRate } from "../factory/power/laser-tunnel";
import { plannerSource } from "../factory/power/source-settings";
import { updateStationAccess } from "../factory/machines/crafting-station-access";
import { applyStructureStack } from "../factory/machines/construction/structure-stack";
import { commitSharedSiteEdits } from "../factory/machines/construction/shared-site-editor";
import { replacementController } from "../factory/machines/construction/retired-controllers";
import { trashData, trashKindForItem } from "../factory/containers/trash/model";
import { validWireFilter } from "../factory/wires/wire-filter";
import { fluidInContainer } from "../inventory/fluid-containers";
import { STEAM_INPUT, isSteamConsumer } from "../factory/machines/steam-buffer";
import { changeManagedTankUpgrade, DRAWER_MANAGER_ITEM, isDrawerManager, managedDrawer, managedResourceKey, managerLinks, transferManagedStock } from "../factory/wires/drawer-manager";
import { newRcTank, rcTankMaterial, buildRcTank, rcTankWireRate, setTankFluidLock } from "../factory/machines/rc-tank/model";
import { bindHatchRecipeLimits, hatchRecipeIssue, hatchRecipeIssueText } from "../factory/machines/construction/hatch-capacity";
import { isPortalItem, portalTitle } from "../factory/machines/nether-portal";
import { hatchTopology, ownsMaterialInput } from "../factory/machines/construction/hatch-topology";
import { getInventory, setInventory } from "../inventory/store";
import { boundMining } from "../factory/resource-cards/veins/bound-vein";
import { extractVein } from "../factory/resource-cards/veins/vein-core";
import { stopManualVein, toggleManualVein } from "../factory/resource-cards/veins/manual-vein";
import { fitGroups, groupMembers, groupUnder, isGroup } from "../factory/board/groups/group-model";
import { initializePlacedMachineMode, switchMachineRecipeMode } from "../factory/machines/switch-recipe-mode";
import { recipeVirtualCircuit, suppliesVirtualCircuit, validVirtualCircuit } from "../factory/machines/virtual-circuit";
import { automaticDrawerResource, supportsVirtualCircuit, toggleAutomaticLock, transferAutomaticSlot } from "../factory/machines/automatic";
import { EMPTY_VENDING_SLOTS, VENDING_ITEM, vendingDeposit, vendingEjectItems, vendingPurchase, vendingSlotAction, vendingWithdraw } from "../factory/machines/vending/vending";
import { isDryingRack, interactDryingRack } from "../factory/machines/drying-rack/drying-rack";
import { CAULDRON_ITEM, interactCauldron } from "../factory/containers/cauldron/cauldron";
import { acceptsPattern, linkedPartPatterns } from "../recipes/tinkers/pattern-chest";
import { addMachinePayment } from "../factory/machines/machine-payments";
import { refundRemovedCards } from "../factory/machines/machine-refund";
import { openHeldLootBag, takeAllLootPrizes, takeLootPrize, takeSelectedLoot, transferLootIntoChest, type LootNode } from "../factory/containers/loot/loot-card";
import { craftedItemKey } from "../items/fortune";
import { craftFromStation } from "../recipes/station/station";
import { clickBreedingPlot, debugCropSeed, discardBreedingSeeds, fillBreedingPlots, reclaimBreedingPlots, resizeBreedingField, tillBreedingField } from "../factory/agriculture/breeding/core";
import { harvestBreedingCard } from "../factory/agriculture/breeding/field-harvest";
import { cropFieldLocked, cropLinkAllowed, cropManagerDevice, createCropManager, isCropFieldWire, retierCropManager, setCropSupply, toggleCropManager } from "../factory/agriculture/breeding/crop-manager";
import { createPlant } from "../factory/agriculture/plant-core";
import { editIndustrialFarm } from "../factory/agriculture/breeding/industrial-farm";
import { loadPowerPlacementChoices, powerChoiceForItem, powerPlacementData } from "../factory/power/placement";
import { getPowerStructureArt } from "../factory/power/structure-art";
import { clearSourceSlot, configureSource, sourcePause, sourceSettingsFit, transferSourceSlot } from "../factory/power/source-buffers";
import { isDebugMode } from "../factory/board/debug-mode";
import { configureMaterialWire, removeMaterialWireTransport, installWireTransport, pruneDisconnectedWires, refundRemovedWirePipes, validWirePower, rcTankReconnectRate } from "../factory/wires/transport-devices";
import { installGiantOutputHatch } from "../factory/machines/giant-output-hatch";
import { installLiquidAirHatch } from "../factory/machines/liquid-air-hatch";
import { editMachineRecipes, allowedMachineRecipe, machineRecipeMaxTier } from "../factory/machines/edit-machine-recipes";
import { machineSection, moveSharedRecipe, patchMachineSection, setSharedRecipePriority, setSharedRecipeCopyLimit } from "../factory/machines/shared-recipes";
import { furnaceDrawerResource, AUTO_FURNACE_INPUT, transferFurnaceInput } from "../factory/machines/furnace/furnace-auto";
import { withdrawHarvest } from "../factory/wires/harvest-output";
import { boilerFlowFor, boilerFuelOptions } from "../factory/power/boiler";
import { packBoard, unpackBoard } from "../factory/packs/board-actions";
import { archiveCores } from "../ae/storage/recovery";
import { ASSEMBLER_ID, emptyAssemblyGroup, MAX_INTERFACE_GROUPS, ME_INTERFACE_ID, orderUses, supportedPattern } from "../ae/crafting/assembler";
import type { AENode } from "../ae/storage/model";
import { MAIN_BOARD } from "../factory/packs/pack-core";
import { transferDisk } from "../ae/storage/disk-transfer";
import { submitAssembly } from "../ae/crafting/assembly-orders";
import { aeItemKey, deposit, moveAEStockIntoBag, withdraw } from "../ae/storage/model";
import type { BoardNode } from "../factory/board/node-types";
import type { MachineNode } from "../factory/machines/MachineCard";
import { isSmelteryDrain, isSmelteryDrawerKey, smelteryDrawerAccepts } from "../factory/smeltery/ports";
import { fillEmptySmelteryDrawer, switchEmptyDrawer } from "../factory/smeltery/drawer-deposit";
import { interactSmeltery } from "../factory/smeltery/actions";
import { takePart } from "../recipes/tinkers/part-builder";
import { takeStencil } from "../recipes/tinkers/tinkers-stations";
import { takeAssembly } from "../recipes/tinkers/assembly";
import { createMachineRecipe, hasMachineBuffers, machinePorts, machineSlotKey, isManualWorkbench, machineProfile, recipeFitsMachine } from "../factory/machines/machine-recipes";
import { machineStackAmount, supportsBatchMachineStack, withdrawMachineCopies } from "../factory/machines/machine-stacking";
import { requiresConstruction } from "../factory/machines/construction/construction";
import { preserveSharedHatchWires, retainSharedMachineBuffers, sharedInputEditFits } from "../factory/machines/construction/hatch-runtime";
import { CLEANROOM, applyFarmSpatialAction, applySpatialAction, attachSpatialMachine } from "../factory/machines/construction/spatial";
import { buildMachine, swapBoardStructurePart } from "../factory/machines/construction/construction-actions";
import { loadItemResource } from "../factory/machines/useMachinePicture";
import { emptyMachinePatterns, isPatternMachine, MAX_MACHINE_COPIES, replaceMachinePattern } from "../ae/crafting/machine-patterns";
import { defaultPowerDevice, electricOutput, fuelDefinition, powerDeviceKind } from "../factory/energy/power-devices";
import { ENERGY_SLOT, validDebugPower, isElectricMachine } from "../factory/energy/model";
import { WATER_TANK_WALL_ITEM } from "../factory/resource-cards/water/water-core";
import { emptyFurnace, selectFurnaceFuel, transferFurnaceFuel } from "../factory/machines/furnace/furnace";
import { coalPlaceholder, FURNACE_FUEL_RESOURCE, FURNACE_FUEL_SLOT, isFurnace } from "../factory/machines/furnace/furnace-fuels";
import { validMachineSettingId } from "../factory/machines/machine-setting-pins";
import { productionEnergy } from "../factory/energy/production-power";
import { clearMachineSideCache, repeatsMachineInput, transferMachineSlot } from "../factory/machines/machine-transfer";
import { applyLaunchAction, isLaunchPad } from "../factory/machines/rocket-launch";
import { transferBoardFluid } from "../factory/wires/card-fluid-slots";
import { transferCardFluid } from "../factory/machines/card-fluid-transfer";
import { clickSlot, clickToolboxSlot, clickTrash, moveSlotToTrash, distribute, gather, returnHeldToBackpack, selectHotbarSlot, shiftSlot, sortBackpack, sortStorageSlots, type Inventory } from "../inventory/model";
import { configureOreFinder } from "../exploration/ore-finder";
import { changeEquipment } from "../exploration/character/equipment";
import { type IndexedResource } from "../items/types";
import type { Recipe } from "../recipes/types";
import { CHEST_PORT, isAccessWire, isPatternChestWire, normalizeConnection, portId, rateFactors, readPort, wireMaterialKind, wireRateLimit, wireStillFits, type RateUnit, type Wire } from "../factory/wires/model";
import { CHESTS, chestById, chestForItem } from "../factory/containers/chests/chests";
import { bufferCountAfterDeposit, bufferInputRoom, changeDrawerUpgrade, takeDrawerForPlacement } from "../factory/wires/buffer-upgrades";
import { gestureChestSlots, settleChestHand, transferChestSlot } from "../factory/containers/chests/chest-transfer";
import { hasWorkbenchMaterialCost } from "../recipes/crafting/craft";
import { batteryCharge, SMALL_LITHIUM_BATTERY } from "../factory/energy/battery-data";
import { transferPowerSlot } from "../factory/energy/power-transfer";
import { readBook } from "../quests/book-data";
import { addQuestCraft, type QuestProgress } from "../quests/progress";
import { planQuestCompletion, planQuestConfirmation, planQuestReward } from "../quests/runtime";
import type { Quest, QuestChapter } from "../quests/types";
import { placeSpecial, actOnSpecial, loadPowerChoice } from "./special-cards";
import type { LanCommand, LanWorld } from "./protocol";

type Board = { nodes: BoardNode[]; edges: Wire[]; quests: QuestProgress };

export function shareWorld({ nodes, edges, viewport, background, stationWiresHidden, hiddenWireKinds, quests }: Omit<LanWorld, "version">): LanWorld {
  return {
    version: 1, viewport, background, stationWiresHidden, hiddenWireKinds, quests,
    nodes: nodes.map(({ id, type, position, data, board, productionMeter }) => ({ id, type, position, data, board, productionMeter }) as BoardNode),
    edges: (edges ?? []).map(({ selected: _selected, ...edge }) => edge),
  };
}

export async function loadCommandData(command: LanCommand, request = fetch,
  loadChapter: (id: string) => Promise<QuestChapter> = readBook<QuestChapter>,
  loadItem = loadItemResource) {
  let resource: IndexedResource | undefined;
  let recipe: Recipe | undefined;
  let quest: Quest | undefined;
  let powerChoice: Awaited<ReturnType<typeof loadPowerChoice>> = undefined;
  const powerChoices = command.type === "place" && !command.itemId
    ? await loadPowerPlacementChoices(request).catch(() => undefined) : undefined;
  if (command.type === "special-place" && command.card === "non-recipe") {
    powerChoice = await loadPowerChoice(command.choice, command.tier, request);
  } else if (command.type === "quest") {
    const validId = /^[A-Za-z0-9_-]{22}$/;
    if (typeof command.id !== "string" || !validId.test(command.id) ||
      typeof command.chapterId !== "string" ||
      (command.chapterId !== "unplaced" && !validId.test(command.chapterId)))
      throw new Error("任务或章节 ID 无效");
    const chapter = await loadChapter(command.chapterId);
    quest = chapter.quests[command.id];
    if (quest?.id !== command.id) throw new Error("找不到这项任务");
  } else if (command.type === "harvest-output") {
    if (typeof command.resourceId !== "string" || command.resourceId.length > 150) throw new Error("无效物品");
    resource = await loadItem(command.resourceId);
  } else if (command.type === "smeltery-drawer-select") {
    if ((command.kind !== "item" && command.kind !== "fluid") ||
        typeof command.resourceId !== "string" || command.resourceId.length > 150) throw new Error("资源 ID 无效");
    const response = await request(`/api/resource?kind=${command.kind}&id=${encodeURIComponent(command.resourceId)}`);
    if (!response.ok) throw new Error("找不到这个资源");
    resource = await response.json();
  } else if (command.type === "debug") {
    if (typeof command.id !== "string" || command.id.length > 150) throw new Error("物品 ID 无效");
    const response = await request(`/api/resource?kind=item&id=${encodeURIComponent(command.id)}`);
    if (!response.ok) throw new Error("找不到这个物品 ID");
    resource = await response.json();
  } else if (command.type === "power-device-slot" && command.slot === "battery") {
    resource = await loadItem(SMALL_LITHIUM_BATTERY);
  } else if (command.type === "structure") {
    if (typeof command.oldId !== "string" || command.oldId.length > 150) throw new Error("旧部件 ID 无效");
    resource = await loadItem(command.oldId);
  } else if (command.type === "recipe" || command.type === "craft" || (command.type === "ae-pattern" && command.recipeId !== null)) {
    if (typeof command.recipeId !== "string" || command.recipeId.length > 150) throw new Error("配方 ID 无效");
    const response = await request("/api/save-data", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipes: [command.recipeId], resources: [] }) });
    if (!response.ok) throw new Error("本地配方不可用");
    recipe = (await response.json()).recipes[0];
  }
  return { resource, recipe, quest, powerChoice, powerChoices };
}

export function applyLanCommand(board: Board, bag: Inventory, command: LanCommand,
  data: Awaited<ReturnType<typeof loadCommandData>>, player: string, saveId: string, archive = archiveCores) {
  const find = (id?: string) => board.nodes.find((node) => node.id === id);
  const replace = (node: BoardNode, inventory = bag) => ({ ...board, inventory,
    nodes: board.nodes.map((entry) => entry.id === node.id ? node : entry) });
  const prune = (next: Board & { inventory: Inventory }, stillFits: (wire: Wire) => boolean) => {
    const drops: BoardNode[] = [];
    const result = pruneDisconnectedWires(next.edges, next.inventory, stillFits, (edge, stack) => {
      const existing = drops.find((drop) => drop.type === "loot" && drop.board === edge.board && drop.data.prizes.length < 4096);
      if (existing?.type === "loot") { existing.data.prizes.push(stack); return true; }
      if (next.nodes.length + drops.length >= 2000) return false;
      const anchor = find(edge.source) ?? find(edge.target);
      drops.push({ id: crypto.randomUUID(), type: "loot", board: edge.board, dragHandle: ".card-drag",
        position: { x: (anchor?.position.x ?? 0) + 32, y: (anchor?.position.y ?? 0) + 32 },
        data: { title: "返还管道", prizes: [stack], expiresAt: Number.MAX_SAFE_INTEGER } });
      return true;
    });
    if (result.cableBlocked) throw new Error("背包和画布空间不足，无法返还断开的管道");
    return { ...next, nodes: drops.length ? [...next.nodes, ...drops] : next.nodes,
      edges: result.edges, inventory: result.inventory };
  };
  const consumeHeld = () => ({ ...bag, held: bag.held && bag.held.count > 1
    ? { ...bag.held, count: bag.held.count - 1 } : null });
  const setFuel = (node: MachineNode, fuelId: string) => {
    const state = node.data.powerDevice ?? defaultPowerDevice(node.data.machineItemId!);
    if (state.fuelId === fuelId) return { ...board, inventory: bag };
    if (state.fuelCount || state.emptyCount || state.fuelRemaining)
      throw new Error("请先清空燃料、返还物和燃料余能");
    return replace({ ...node, data: { ...node.data, powerDevice: { ...state, fuelId, fuelTotal: 0 } } });
  };
  switch (command.type) {
    case "quest": {
      if (!data.quest || !command.action) break;
      const action = command.action;
      switch (action.kind) {
        case "confirm":
        case "complete":
        case "claim": {
          if (action.kind === "claim" &&
            (!action.choices || typeof action.choices !== "object" || Array.isArray(action.choices))) break;
          const result = action.kind === "confirm"
            ? planQuestConfirmation(data.quest, action.index, board.quests)
            : action.kind === "complete"
              ? planQuestCompletion(data.quest, board.quests, bag)
              : planQuestReward(data.quest, board.quests, bag, action.choices, player);
          if (typeof result === "string") throw new Error(result);
          return { ...board, quests: result.progress, inventory: result.inventory ?? bag };
        }
      }
      break;
    }
    case "bag-return-held": {
      const inventory = returnHeldToBackpack(bag, command.preferred);
      if (!inventory) throw new Error("背包空间不足，手持物品仍保留");
      return { ...board, inventory };
    }
    case "bag-hotbar": {
      const inventory = selectHotbarSlot(bag, command.slot, command.previous);
      if (!inventory) throw new Error("快捷栏无法切换，请先放回手持物品");
      return { ...board, inventory };
    }
    case "bag": {
      if (!Number.isInteger(command.slot) || command.slot < 0 || command.slot >= bag.slots.length) break;
      const inventory = command.mode === "shift" ? shiftSlot(bag, command.slot)
        : command.mode === "gather" ? gather(bag.held ? bag : clickSlot(bag, command.slot, false))
          : clickSlot(bag, command.slot, command.right === true);
      return { ...board, inventory };
    }
    case "toolbox-slot":
      return { ...board, inventory: clickToolboxSlot(bag, command.slot, command.right === true) };
    case "trash-filter": {
      const node = find(command.id);
      if (node?.type !== "trash" || !validWireFilter(command.filter)) break;
      return replace({ ...node, data: { ...node.data, filter: command.filter } });
    }
    case "bag-sort":
      return { ...board, inventory: sortBackpack(bag) };
    case "ore-finder-sample": {
      if (command.slot !== null && (!Number.isInteger(command.slot) || command.slot < 0 || command.slot >= bag.slots.length)) break;
      const inventory = configureOreFinder(bag, command.slot);
      if (inventory) return { ...board, inventory };
      break;
    }
    case "equipment-slot": {
      const inventory = changeEquipment(bag, command.slot, command.source);
      if (inventory && !("error" in inventory)) return { ...board, inventory };
      break;
    }
    case "bag-distribute": {
      if (!Array.isArray(command.slots) || !command.slots.length || command.slots.length > bag.slots.length ||
        new Set(command.slots).size !== command.slots.length ||
        command.slots.some((slot) => !Number.isInteger(slot) || slot < 0 || slot >= bag.slots.length)) break;
      return { ...board, inventory: distribute(bag, command.slots, command.right === true) };
    }
    case "bag-trash-slot":
      if (typeof command.toolbox !== "boolean") break;
      return { ...board, inventory: moveSlotToTrash(bag, command.slot, command.toolbox) };
    case "bag-trash":
      return { ...board, inventory: command.heldOnly && !bag.held ? bag : clickTrash(bag, command.right === true) };
    case "special-place": {
      const boardId = command.board ?? MAIN_BOARD;
      if (!Number.isFinite(command.x) || !Number.isFinite(command.y) ||
        Math.abs(command.x) > 1_000_000 || Math.abs(command.y) > 1_000_000 || board.nodes.length >= 2000 ||
        (boardId !== MAIN_BOARD && !board.nodes.some((node) => node.type === "pack" && node.data.pack.boardId === boardId))) break;
      if (command.card === "empty-drawer") {
        const placed = takeDrawerForPlacement(bag, command.choice === "held");
        if (!placed) throw new Error("需要一个全尺寸 1×1 物品抽屉");
        return { ...board, inventory: placed.inventory, nodes: [...board.nodes, {
          id: crypto.randomUUID(), type: "buffer", position: { x: command.x, y: command.y },
          ...(boardId !== MAIN_BOARD ? { board: boardId } : {}), data: placed.data,
        }] };
      }
      const node = placeSpecial(command, boardId, data.powerChoice);
      if (!node) break;
      return { ...board, nodes: [...board.nodes, node], inventory: bag };
    }
    case "breeding-plot": {
      const node = find(command.id);
      if (node?.type !== "plant" || !node.data.breeding || cropFieldLocked(node.id, board.edges, find)) break;
      const next = clickBreedingPlot(node.data.breeding, command.index, bag, command.remove === true, command.layer);
      if (!next) break;
      return replace({ ...node, data: { ...node.data, breeding: next.field } }, next.inventory);
    }
    case "breeding-fill":
    case "breeding-reclaim": {
      const node = find(command.id);
      if (node?.type !== "plant" || !node.data.breeding || cropFieldLocked(node.id, board.edges, find) ||
        !Array.isArray(command.indexes) || typeof command.itemId !== "string") break;
      const edit = command.type === "breeding-fill" ? fillBreedingPlots : reclaimBreedingPlots;
      const result = edit(node.data.breeding, command.indexes, bag, command.layer, command.itemId);
      if (!result) break;
      return replace({ ...node, data: { ...node.data, breeding: result.field } }, result.inventory);
    }
    case "breeding-collapse": {
      const node = find(command.id);
      if (node?.type !== "plant" || !node.data.breeding || typeof command.collapsed !== "boolean") break;
      return replace({ ...node, data: { ...node.data, breeding: { ...node.data.breeding, collapsed: command.collapsed } } });
    }
    case "breeding-discard": {
      const node = find(command.id);
      if (node?.type !== "plant" || !node.data.breeding || cropFieldLocked(node.id, board.edges, find) ||
        !Array.isArray(command.indexes)) break;
      const breeding = discardBreedingSeeds(node.data.breeding, command.indexes);
      if (!breeding) break;
      return replace({ ...node, data: { ...node.data, breeding } });
    }
    case "breeding-harvest": {
      const node = find(command.id);
      if (!node || cropFieldLocked(node.id, board.edges, find)) break;
      const result = harvestBreedingCard(node, bag, board.nodes.length);
      if (typeof result === "string") throw new Error(result);
      if (!result) break;
      const updated = replace(result.node, result.inventory);
      return result.drop ? { ...updated, nodes: [...updated.nodes, result.drop] } : updated;
    }
    case "breeding-till":
    case "breeding-resize": {
      const node = find(command.id);
      if (node?.type !== "plant" || !node.data.breeding || cropFieldLocked(node.id, board.edges, find)) break;
      const breeding = command.type === "breeding-till" ? tillBreedingField(node.data.breeding) :
        resizeBreedingField(node.data.breeding, command.width, command.height);
      if (!breeding) break;
      return replace({ ...node, data: { ...node.data, breeding } });
    }
    case "industrial-farm": {
      const node = find(command.id);
      if (node?.type !== "plant" || !node.data.industrialFarm || !command.edit || command.edit.action === "tune-power") break;
      const next = editIndustrialFarm(node.data.industrialFarm, bag, command.edit);
      if (!next) break;
      const updated = { ...node, data: { ...node.data, industrialFarm: next.farm } };
      const result = replace(updated, next.inventory);
      if (next.farm.outputs === node.data.industrialFarm.outputs) return result;
      return prune(result, (edge) =>
        edge.source !== node.id || wireStillFits(edge, (id) => id === node.id ? updated : find(id)));
    }
    case "crop-manager-toggle": {
      const node = find(command.id);
      if (node?.type !== "plant" || !node.data.cropManager) break;
      const manager = toggleCropManager(node, board.edges, find);
      if (typeof manager === "string") throw new Error(manager);
      return replace({ ...node, data: { ...node.data, cropManager: manager } });
    }
    case "crop-manager-tier": {
      const node = find(command.id);
      if (!isDebugMode() || node?.type !== "plant") break;
      const manager = retierCropManager(node, command.tier, board.edges, find);
      if (!manager) break;
      const title = node.data.title === cropManagerDevice(node.data.cropManager?.itemId ?? "")?.label
        ? cropManagerDevice(manager.itemId)!.label : node.data.title;
      return replace({ ...node, data: { ...node.data, cropManager: manager, title } });
    }
    case "crop-manager-supply": {
      const node = find(command.id);
      if (node?.type !== "plant" || !node.data.cropManager ||
        (command.key !== "water" && command.key !== "fertilizer") || typeof command.enabled !== "boolean") break;
      const cropManager = setCropSupply(node.data.cropManager, command.key, command.enabled);
      const updated = { ...node, data: { ...node.data, cropManager } };
      return prune(replace(updated), (edge) => edge.target !== node.id ||
        wireStillFits(edge, (id) => id === node.id ? updated : find(id)));
    }
    case "special-action": {
      const node = find(command.id);
      if (node?.type === "oil" && node.data.oil.field && command.action === "produce") {
        const inventory = getInventory();
        const stock = boundMining(inventory.expedition);
        const oil = stock.applyFluid(node.data.oil);
        if (stock.world !== inventory.expedition) setInventory({ ...inventory, expedition: stock.world });
        return replace({ ...node, data: { ...node.data, oil } });
      }
      if (node?.type === "vein") {
        const vein = node.data.vein;
        if (command.action === "manualMode") stopManualVein(node.id);
        if (command.action === "manualVein" && vein.continuousMining) {
          toggleManualVein(node.id, bag.expedition ?? null);
          return { ...board, inventory: bag };
        }
        if (command.action === "produce" && !vein.continuousMining) {
          stopManualVein();
          const inventory = getInventory();
          const stock = boundMining(inventory.expedition);
          const next = vein.binding ? stock.apply(vein) : extractVein(vein, Math.random()).vein;
          if (stock.world !== inventory.expedition) setInventory({ ...inventory, expedition: stock.world });
          return replace({ ...node, data: { ...node.data, vein: next } });
        }
      }
      const next = node && actOnSpecial(node, command, bag.held);
      if (!next) break;
      return replace(next, command.action === "upgrade" ? consumeHeld() : bag);
    }
    case "debug": {
      if (!data.resource || data.resource.kind !== "item") break;
      const obtained = command.fromResourceIndex === true && isDebugMode() ? debugCropSeed(data.resource) : data.resource;
      const index = command.slot ?? bag.slots.indexOf(null);
      if (index === bag.slots.length)
        return { ...board, inventory: { ...bag, trash: { resource: obtained, count: 64 } } };
      if (!Number.isInteger(index) || index < 0 || index >= bag.slots.length) throw new Error("背包没有可用空格");
      const old = bag.slots[index];
      if (old && (old.resource.id !== obtained.id || old.chargeEU))
        throw new Error("该格已有其他物品");
      const slots = bag.slots.slice();
      slots[index] = { resource: obtained, count: 64 };
      return { ...board, inventory: { ...bag, slots } };
    }
    case "pack": {
      if (!Array.isArray(command.ids) || !command.ids.length || command.ids.length > board.nodes.length ||
        command.ids.some((id) => typeof id !== "string") || board.nodes.length >= 2000) break;
      return { ...board, ...packBoard(board.nodes, board.edges, command.ids), inventory: bag };
    }
    case "unpack":
      return { ...board, ...unpackBoard(board.nodes, board.edges, command.id), inventory: bag };
    case "pack-rename": {
      const node = find(command.id);
      if (node?.type !== "pack" || typeof command.title !== "string" || command.title.length > 80) break;
      return replace({ ...node, data: { ...node.data, title: command.title,
        pack: { ...node.data.pack, title: command.title } } });
    }
    case "delete-nodes": {
      if (!Array.isArray(command.ids) || !command.ids.length || command.ids.length > board.nodes.length ||
        command.ids.some((id) => typeof id !== "string")) break;
      const ids = groupMembers(board.nodes, command.ids);
      const pending = board.nodes.filter((node) => ids.has(node.id));
      if (pending.length !== ids.size) break;
      for (let i = 0; i < pending.length; i++) {
        const node = pending[i];
        if (node.type !== "pack") continue;
        const innerIds = groupMembers(board.nodes, board.nodes.filter((entry) => entry.board === node.data.pack.boardId).map((entry) => entry.id));
        for (const inner of board.nodes) {
          if (!innerIds.has(inner.id) || ids.has(inner.id)) continue;
          ids.add(inner.id);
          pending.push(inner);
        }
      }
      if (board.nodes.some((node) => node.type === "ae" && node.data.ae.orders?.some(
        (order) => ids.has(node.id) || [...ids].some((id) => orderUses(order, id)),
      ))) throw new Error("请等相关自动合成订单完成后再删除");
      if (command.wireIds !== undefined && (!Array.isArray(command.wireIds) ||
          command.wireIds.length > board.edges.length || command.wireIds.some((id) => typeof id !== "string"))) break;
      const selectedWires = new Set(command.wireIds);
      const { nodes: retainedStock, blocked } = retainSharedMachineBuffers(board.nodes, ids);
      if (blocked) throw new Error("请先取出无法移交的共用仓流体，再拆除机器");
      const preservedWires = preserveSharedHatchWires(board.nodes, board.edges, ids, selectedWires, retainedStock);
      const removedWires = board.edges.filter((wire) => !preservedWires.has(wire.id) &&
        (selectedWires.has(wire.id) || ids.has(wire.source) || ids.has(wire.target)));
      const removedWireIds = new Set(removedWires.map((wire) => wire.id));
      const refund = refundRemovedCards(retainedStock.filter((node) => ids.has(node.id)), bag, retainedStock, removedWires);
      if (typeof refund === "string") throw new Error(refund);
      archive(saveId, pending.filter((node): node is AENode => node.type === "ae"));
      const nodes = retainedStock.filter((node) => !ids.has(node.id)).map((node) => {
        if (node.type !== "ae" || !node.data.ae.links.some((link) => ids.has(link.target))) return node;
        return { ...node, data: { ...node.data, ae: { ...node.data.ae,
          links: node.data.ae.links.filter((link) => !ids.has(link.target)) } } };
      });
      return { ...board, nodes: [...nodes, ...refund.drops], edges: board.edges.flatMap((wire) =>
        removedWireIds.has(wire.id) ? [] : [preservedWires.get(wire.id) ?? wire]), inventory: refund.inventory };
    }
    case "loot-take-selected": {
      if (!Array.isArray(command.ids) || command.ids.length > board.nodes.length ||
        command.ids.some((id) => typeof id !== "string")) break;
      const ids = new Set(command.ids);
      const result = takeSelectedLoot(board.nodes.filter((node): node is LootNode => node.type === "loot" && ids.has(node.id)), bag);
      if (!result?.received) break;
      const nodes = board.nodes.flatMap<BoardNode>((node) => {
        if (node.type !== "loot") return [node];
        const prizes = result.updates.get(node.id);
        if (!prizes) return [node];
        return prizes.length ? [{ ...node, data: { ...node.data, prizes } }] : [];
      });
      return { ...board, nodes, inventory: result.inventory };
    }
    case "loot-take-all":
    case "loot-take": {
      const node = find(command.id);
      if (node?.type !== "loot") break;
      const result = command.type === "loot-take-all" ? takeAllLootPrizes(node, bag) : takeLootPrize(node, bag, command.slot);
      if (!result) break;
      return result.prizes.length
        ? replace({ ...node, data: { ...node.data, prizes: result.prizes } }, result.inventory)
        : { ...board, nodes: board.nodes.filter((card) => card.id !== node.id), inventory: result.inventory };
    }
    case "move":
    case "loot-open":
    case "place-chest":
    case "place": {
      if (!Number.isFinite(command.x) || !Number.isFinite(command.y) ||
          Math.abs(command.x) > 1_000_000 || Math.abs(command.y) > 1_000_000) break;
      const position = { x: command.x, y: command.y };
      if (command.type === "move") {
        const node = find(command.id);
        if (node && !isGroup(node) && node.type !== "annotation") {
          const groupId = groupUnder(node, position, board.nodes);
          const moved = board.nodes.map((entry) => entry.id === node.id ? { ...node, position, groupId } : entry);
          const nodes = command.lootChestId ? transferLootIntoChest(moved, node.id, command.lootChestId) : moved;
          return { ...board, nodes: fitGroups(nodes) };
        }
        break;
      }
      const boardId = command.board ?? MAIN_BOARD;
      if (boardId !== MAIN_BOARD &&
        !board.nodes.some((node) => node.type === "pack" && node.data.pack.boardId === boardId)) break;
      const boardField = boardId === MAIN_BOARD ? {} : { board: boardId };
      if (command.type === "loot-open") {
        if (board.nodes.length >= 2000) break;
        const opened = openHeldLootBag(bag, position, boardField.board);
        if (!opened) break;
        return { ...board, nodes: [...board.nodes, opened.node], inventory: opened.inventory };
      }
      if (command.type === "place-chest") {
        const chest = CHESTS.find((choice) => choice.id === command.chestId);
        if (!chest || board.nodes.length >= 2000) break;
        if (command.fromHand && (bag.held?.resource.kind !== "item" ||
          chestForItem(bag.held.resource.id)?.id !== chest.id)) break;
        const node: BoardNode = { id: crypto.randomUUID(), type: "chest", position, ...boardField,
          data: { title: chest.label, chestId: chest.id, slots: Array(chest.slots).fill(null),
            paidDevices: command.fromHand ? { [chest.itemId]: 1 } : undefined } };
        return { ...board, nodes: [...board.nodes, node], inventory: command.fromHand ? consumeHeld() : bag };
      }
      const index = command.itemId ? bag.slots.findIndex((slot) => slot?.resource.id === command.itemId) : -1;
      const held = command.itemId ? bag.slots[index] : bag.held;
      const free = command.free === true && typeof command.itemId === "string";
      const itemId = free ? command.itemId : held?.resource.id;
      if (replacementController(itemId)) break;
      const source = itemId ? powerChoiceForItem(itemId, data.powerChoices) : undefined;
      const profile = itemId && (itemId === DRAWER_MANAGER_ITEM ? { itemId, label: "抽屉管理器", structureArt: undefined } : isPortalItem(itemId) ? { itemId, label: portalTitle(itemId), structureArt: undefined } : itemId === WATER_TANK_WALL_ITEM
        ? { itemId: WATER_TANK_WALL_ITEM, label: "集水器", structureArt: undefined }
        : machineProfile(itemId));
      const manager = cropManagerDevice(itemId || undefined);
      const trashKind = trashKindForItem(itemId);
      if (!itemId || (!profile && !source && !manager && !trashKind) || board.nodes.length >= 2000) break;
      const base = { id: crypto.randomUUID(), position, ...boardField };
      const amount = !isLaunchPad(itemId) && !free && !command.itemId && !command.adjacentTo && held?.resource.kind === "item" &&
        command.bulk === true && supportsBatchMachineStack(itemId, source ? getPowerStructureArt(source.id) : profile?.structureArt, source?.id)
        ? machineStackAmount(held.count, 0, true) : 1;
      const paidDevices = free ? undefined : { [itemId]: amount };
      const newNode: BoardNode = trashKind ? { ...base, type: "trash", data: trashData(trashKind, paidDevices) } : manager ? { ...base, type: "plant", data: {
        title: manager.label, paidDevices, plant: createPlant(), cropManager: createCropManager(manager.id),
      } } : { ...base, type: "machine", data: {
        ...(source ? powerPlacementData(source) : { title: profile!.label, machineItemId: itemId }),
        paidDevices,
        ...(amount > 1 ? { aePatterns: { ...emptyMachinePatterns(), copies: amount } } : {}),
        ...(rcTankMaterial(itemId) ? { rcTank: newRcTank() } : {}),
        ...(isPortalItem(itemId) ? { netherPortal: "pending" as const } : {}),
        ...(!rcTankMaterial(itemId) && requiresConstruction(itemId, source ? getPowerStructureArt(source.id) : profile?.structureArt) ? { pendingConstruction: true } : {}),
      } };
      const node = initializePlacedMachineMode(newNode, command.defaultAutoRecipe !== false);
      if (command.adjacentTo !== undefined) {
        if (free || command.itemId || held?.resource.kind !== "item" || node.type !== "machine") break;
        const result = attachSpatialMachine(node, find(command.adjacentTo), board.nodes);
        if (!result) break;
        return { ...board, nodes: [...board.nodes.map((entry) => entry.id === result.peer.id ? result.peer : entry),
          result.node], inventory: consumeHeld() };
      }
      if (free) return { ...board, nodes: [...board.nodes, node], inventory: bag };
      if (!held) break;
      const remaining = held.count > amount ? { ...held, count: held.count - amount } : null;
      const slots = bag.slots.slice();
      if (index >= 0) slots[index] = remaining;
      return { ...board, nodes: [...board.nodes, node],
        inventory: { ...bag, slots, held: index < 0 ? remaining : bag.held } };
    }
    case "machine-rename": {
      const node = find(command.id);
      const title = typeof command.title === "string" ? command.title.trim().slice(0, 40) : "";
      if (!node || !title || ["buffer", "tank", "power", "loot"].includes(node.type ?? "")) break;
      return replace({ ...node, data: { ...node.data, title,
        ...(node.type === "pack" ? { pack: { ...node.data.pack, title } } : {}),
      } } as BoardNode);
    }
    case "nonrecipe-toggle": {
      const node = find(command.id);
      if (typeof command.paused !== "boolean") break;
      if (node?.type === "water")
        return replace({ ...node, data: { ...node.data, water: { ...node.data.water, paused: command.paused } } });
      if (node?.type !== "machine" || (!node.data.nonRecipe && node.data.machineItemId !== CLEANROOM && !isElectricMachine(node.data.machineItemId))) break;
      if (node.data.sharedStructureError && !command.paused) break;
      return replace({ ...node, data: { ...node.data, ...sourcePause(node.data, command.paused),
        ...(command.paused && node.data.machineItemId === CLEANROOM ? { cleanroom: undefined } : {}) } });
    }
    case "nonrecipe-clear-slot": {
      const node = find(command.id);
      if (node?.type !== "machine" || bag.held || !node.data.nonRecipe ||
          (command.side !== "inputs" && command.side !== "outputs") || typeof command.key !== "string") break;
      const boiler = clearSourceSlot(node.data, command.side, command.key);
      if (!boiler) break;
      return replace({ ...node, data: { ...node.data, boiler } });
    }
    case "nonrecipe-setting": {
      const node = find(command.id);
      if (typeof command.key !== "string" || typeof command.value !== "string") break;
      if (node?.type !== "machine" || !node.data.nonRecipe) break;
      const next = configureSource(node.data, command.key, command.value);
      if (!next) break;
      const updated = { ...node, data: next };
      return prune(replace(updated), (edge) =>
        (edge.source !== node.id && edge.target !== node.id) || wireStillFits(edge, (id) => id === node.id ? updated : find(id)));
    }
    case "giant-output-hatch": {
      const node = find(command.id);
      if (node?.type !== "machine" || typeof command.key !== "string") break;
      const result = installGiantOutputHatch(node, bag.held, command.key);
      if (!result) break;
      return replace(result.node, { ...bag, held: result.held });
    }
    case "liquid-air-hatch": {
      const node = find(command.id);
      if (node?.type !== "machine") break;
      const result = installLiquidAirHatch(node, bag.held);
      if (!result) break;
      return replace(result.node, { ...bag, held: result.held });
    }
    case "shared-recipe-remove": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.awaitingDevice || node.data.pendingConstruction) break;
      const result = editMachineRecipes(node, { mode: "remove", section: command.section }, undefined, board.edges, board.nodes);
      if (typeof result === "string") throw new Error(result);
      return { ...replace(result.node), edges: result.edges,
        nodes: [...board.nodes.map(entry => entry.id === node.id ? result.node : entry), ...result.drops] };
    }
    case "shared-recipe-copy-limit": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.awaitingDevice || node.data.pendingConstruction ||
          typeof command.expectedRecipe !== "string") break;
      const data = setSharedRecipeCopyLimit(node.data, command.section, command.limit, command.expectedRecipe);
      if (!data) break;
      return replace({ ...node, data });
    }
    case "shared-recipe-priority": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.awaitingDevice || node.data.pendingConstruction ||
          typeof command.expectedRecipe !== "string") break;
      const data = setSharedRecipePriority(node.data, command.section, command.priority, command.expectedRecipe);
      if (!data) break;
      return replace({ ...node, data });
    }
    case "shared-recipe-move": {
      const node = find(command.id);
      if (node?.type !== "machine" || !node.data.sharedRecipes ||
        node.data.awaitingDevice || node.data.pendingConstruction) break;
      const sharedRecipes = moveSharedRecipe(node.data.sharedRecipes, command.section, command.direction);
      if (!sharedRecipes) break;
      return replace({ ...node, data: { ...node.data, sharedRecipes } });
    }
    case "machine-pin-setting": {
      const node = find(command.id);
      const setting = command.setting;
      if (node?.type !== "machine" || !validMachineSettingId(setting) || node.data.pendingConstruction ||
        node.data.awaitingDevice || isManualWorkbench(node.data.machineItemId)) break;
      if (setting.startsWith("source:") &&
          (!node.data.nonRecipe || !plannerSource(node.data.nonRecipe)?.settings.some(({ id }) => `source:${id}` === setting))) break;
      if (node.data.nonRecipe && setting !== "power" && !setting.startsWith("source:")) break;
      if (setting === "power" || setting === "energy") {
        if (!isElectricMachine(node.data.machineItemId) &&
          !(setting === "power" && (node.data.nonRecipe || node.data.machineItemId === CLEANROOM))) break;
      } else if ((setting === "automatic" || setting === "fuel") && !isFurnace(node.data.machineItemId) &&
        !(setting === "fuel" && isLaunchPad(node.data.machineItemId))) break;
      if (node.data.aePatterns?.mode === "ae" && (setting === "inputs" || setting === "outputs" || setting === "automatic")) break;
      const pins = node.data.pinnedSettings ?? [];
      return replace({ ...node, data: { ...node.data, pinnedSettings: pins.includes(setting)
        ? pins.filter((id) => id !== setting) : [...pins, setting] } });
    }
    case "machine-clear-energy": {
      const node = find(command.id);
      if (node?.type !== "machine" || !isElectricMachine(node.data.machineItemId) || node.data.pendingConstruction ||
        node.data.awaitingDevice) break;
      const energy = productionEnergy(node.data);
      return energy.stored > 0 ? replace({ ...node, data: { ...node.data, energy: { ...energy, stored: 0, hatchStored: undefined } } })
        : { ...board, inventory: bag };
    }
    case "machine-virtual-circuit": {
      const node = find(command.id);
      if (node?.type !== "machine" || !validVirtualCircuit(command.value) || node.data.aePatterns?.mode === "ae" ||
          !supportsVirtualCircuit(node.data.machineItemId, node.data.machineRecipe?.recipe) ||
          node.data.pendingConstruction || node.data.awaitingDevice) break;
      if (!node.data.automatic && node.data.machineRecipe &&
          recipeVirtualCircuit(node.data.machineItemId ?? "", node.data.machineRecipe.recipe)) break;
      return replace({ ...node, data: { ...node.data, virtualCircuit: command.value } });
    }
    case "machine-unique-inputs": {
      const node = find(command.id);
      if (node?.type !== "machine" || typeof command.enabled !== "boolean" || node.data.aePatterns?.mode === "ae" ||
          node.data.pendingConstruction || node.data.awaitingDevice) break;
      return replace({ ...node, data: { ...node.data, uniqueItemInputs: command.enabled } });
    }
    case "machine-clear-cache": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.pendingConstruction || node.data.awaitingDevice ||
        (command.side !== "inputs" && command.side !== "outputs")) break;
      const data = clearMachineSideCache(node.data, command.side);
      return data ? replace({ ...node, data }) : { ...board, inventory: bag };
    }
    case "machine-automatic":
    case "furnace-mode": {
      const node = find(command.id);
      const furnace = command.type === "furnace-mode";
      const enabled = command.type === "furnace-mode" ? command.automatic : command.enabled;
      if (node?.type !== "machine" || typeof enabled !== "boolean" || isFurnace(node.data.machineItemId) !== furnace) break;
      const next = switchMachineRecipeMode(node, enabled, board.edges, board.nodes.length);
      if (!next) break;
      return { ...replace(next.node), edges: next.edges,
        nodes: [...board.nodes.map((entry) => entry.id === node.id ? next.node : entry), ...next.drops] };
    }
    case "machine-auto-lock-slot": {
      const node = find(command.id);
      if (node?.type !== "machine" || !node.data.automatic) break;
      const automatic = toggleAutomaticLock(node.data.automatic, command.index, bag.held);
      if (automatic) return replace({ ...node, data: { ...node.data, automatic } });
      break;
    }
    case "furnace-fuel": {
      const node = find(command.id);
      if (node?.type !== "machine" || !isFurnace(node.data.machineItemId) || typeof command.fuelId !== "string") break;
      const furnace = selectFurnaceFuel(node.data.furnace ?? emptyFurnace(), command.fuelId);
      if (!furnace) throw new Error("无法选择燃料，请先取出槽内原燃料");
      const updated = { ...node, data: { ...node.data, furnace } };
      return { ...replace(updated), edges: board.edges.filter((edge) => edge.target !== node.id ||
        edge.targetHandle !== portId("input", FURNACE_FUEL_SLOT) ||
        wireStillFits(edge, (key) => key === node.id ? updated : find(key))) };
    }
    case "harvest-output": {
      if (!data.resource || data.resource.id !== command.resourceId) break;
      const result = withdrawHarvest(find(command.id), data.resource, bag, command.right === true);
      if (!result) break;
      return replace(result.node, result.inventory);
    }
    case "slot": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.pendingConstruction || node.data.aePatterns?.mode === "ae") break;
      if (command.side === "fuel" && isFurnace(node.data.machineItemId)) {
        const result = transferFurnaceFuel(node.data.furnace ?? emptyFurnace(), bag.held, command.right === true);
        if (result) return replace({ ...node, data: { ...node.data, furnace: result.furnace } }, { ...bag, held: result.held });
      }
      if (command.side === "inputs" && command.key === AUTO_FURNACE_INPUT && isFurnace(node.data.machineItemId)) {
        const result = transferFurnaceInput(node.data.machineRecipe, node.data.furnace ?? emptyFurnace(), bag.held, command.right === true);
        if (!result) break;
        return replace({ ...node, data: { ...node.data, furnace: result.furnace, machineRecipe: result.state } }, { ...bag, held: result.held });
      }
      const acceptsShared = (patch: Partial<MachineNode["data"]>) =>
        command.side !== "inputs" || sharedInputEditFits(node, patch, board.nodes);
      if (command.side === "inputs" || command.side === "outputs") {
        if (command.side === "inputs" && command.key === STEAM_INPUT) {
          const result = transferCardFluid(node.data, command.side, command.key, bag, command.right);
          if (result) return replace({ ...node, data: { ...node.data, ...result.patch } }, result.inventory);
          break;
        }
        if (node.data.automatic) {
          if (command.side === "inputs" && isSteamConsumer(node.data.machineItemId) && bag.held &&
              fluidInContainer(bag.held.resource)?.id === "steam") break;
          const result = transferAutomaticSlot(node.data.automatic, command.side, command.key, bag, command.right === true, node.data.uniqueItemInputs, typeof command.outputLimit==="number" && Number.isFinite(command.outputLimit) && command.outputLimit>=0 ? command.outputLimit : undefined);
          if (result && acceptsShared({ automatic: result.state }))
            return replace({ ...node, data: { ...node.data, automatic: result.state } }, result.inventory);
          break;
        }
        const fluid = transferCardFluid(node.data, command.side, command.key, bag, command.right);
        if (fluid && acceptsShared(fluid.patch))
          return replace({ ...node, data: { ...node.data, ...fluid.patch } }, fluid.inventory);
        if (fluid) break;
      }
      if (node.data.nonRecipe && (command.side === "inputs" || command.side === "outputs")) {
        const result = transferSourceSlot(node.data, command.side, command.key, bag.held, command.right === true);
        if (result) return replace({ ...node, data: { ...node.data, boiler: result.state } }, { ...bag, held: result.held });
        break;
      }
      if (command.side === "inputs" && bag.held && repeatsMachineInput(node.data, command.key, bag.held.resource)) break;
      const section = machineSection(node.data, command.key);
      if (section.state && (command.side === "inputs" || command.side === "outputs")) {
        const result = transferMachineSlot(section.state, command.side, section.key, bag.held, command.right === true);
        if (result) {
          const patch = patchMachineSection(node.data, section.index, result.state);
          if (acceptsShared(patch)) return replace({ ...node, data: patch }, { ...bag, held: result.held });
        }
      }
      break;
    }
    case "recipe": {
      const node = find(command.id);
      if (node?.type !== "machine" || !node.data.machineItemId || node.data.pendingConstruction ||
          node.data.aePatterns?.mode === "ae" || !data.recipe) break;
      if (command.recipeEdit) {
        const edit = command.recipeEdit;
        if (edit.mode !== "add" && edit.mode !== "replace") throw new Error("配方编辑操作无效");
        const result = editMachineRecipes(node, edit, data.recipe, board.edges, board.nodes);
        if (typeof result === "string") throw new Error(result);
        return { ...replace(result.node), edges: result.edges,
          nodes: [...board.nodes.map(entry => entry.id === node.id ? result.node : entry), ...result.drops] };
      }
      if (!node.data.nonRecipe && powerDeviceKind(node.data.machineItemId) === "generator") {
        const fuel = data.recipe.inputs.map((item) => fuelDefinition(item.id)).find(Boolean);
        if (!fuel) throw new Error("该发电配方尚未接入");
        return setFuel(node, fuel.inputId);
      }
      const hatchIssue = hatchRecipeIssue({ ...node.data, automatic: undefined }, data.recipe);
      if (hatchIssue) throw new Error(hatchRecipeIssueText(hatchIssue));
      if (node.data.furnace?.autoRecipe) throw new Error("请先切换为手动配方");
      if (!recipeFitsMachine(data.recipe, node.data.machineItemId)) break;
      if (machineRecipeMaxTier(node) && !allowedMachineRecipe(node, data.recipe)) throw new Error("配方超过当前机器电压");
      if (node.data.automatic) break;
      const virtualCircuit = recipeVirtualCircuit(node.data.machineItemId, data.recipe, node.data.virtualCircuit) ?? node.data.virtualCircuit;
      if (node.data.machineRecipe?.recipe.id === data.recipe.id)
        return replace({ ...node, data: { ...node.data, virtualCircuit } });
      if (hasMachineBuffers(node.data.machineRecipe)) throw new Error("请先完成加工并取出机器缓存");
      const machineRecipe = bindHatchRecipeLimits(node.data,createMachineRecipe(data.recipe, node.data.machineItemId));
      const next = replace({ ...node, data: { ...node.data, machineRecipe, virtualCircuit } });
      const lookup = (id: string) => next.nodes.find((item) => item.id === id);
      const pruned = prune(next, (edge) => (edge.source !== node.id && edge.target !== node.id) || wireStillFits(edge, lookup));
      const pending = command.pendingWire;
      if (pending) {
        const origin = find(pending.nodeId);
        const from = typeof pending.handleId === "string" ? readPort(origin, pending.handleId) : undefined;
        if (!origin || origin.id === node.id || (origin.board ?? MAIN_BOARD) !== (node.board ?? MAIN_BOARD) ||
          node.data.machineRecipe || !from || from.resource.kind === "power" || from.recipe !== pending.recipe ||
          (pending.side !== "input" && pending.side !== "output") || pruned.edges.length >= 10000)
          throw new Error("连线起点或机器已改变，请重新拖动连线");
        const ports = machinePorts(machineRecipe.recipe[pending.side === "input" ? "inputs" : "outputs"]);
        for (const port of ports) {
          if (pending.side === "input" && suppliesVirtualCircuit(virtualCircuit, port)) continue;
          const connection = normalizeConnection({
            source: origin.id, sourceHandle: pending.handleId, target: node.id,
            targetHandle: portId(pending.side, machineSlotKey(port)),
          }, lookup);
          if (!connection) continue;
          const output = readPort(lookup(connection.source), connection.sourceHandle)!;
          const input = readPort(lookup(connection.target), connection.targetHandle)!;
          const edge: Wire = { ...connection, id: crypto.randomUUID(), type: "resource", board: node.board,
            data: { sourceRecipe: output.recipe, targetRecipe: input.recipe,
              rate: 0, unit: "/s" } };
          return { ...pruned, edges: [...pruned.edges, edge] };
        }
        throw new Error("该配方没有匹配的连线槽位");
      }
      return pruned;
    }
    case "vending-slot":
    case "vending-deposit":
    case "vending-withdraw":
    case "vending-eject-items":
    case "vending-buy": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.machineItemId !== VENDING_ITEM ||
          node.data.pendingConstruction || node.data.awaitingDevice) break;
      const slots = node.data.vendingSlots ?? EMPTY_VENDING_SLOTS;
      if (command.type === "vending-buy" || command.type === "vending-slot") {
        const result = command.type === "vending-buy" ? vendingPurchase(slots, bag, command.trade, board.quests.completed)
          : vendingSlotAction(slots, bag, command.area, command.indices, command.mode, command.right === true);
        if (typeof result === "string") throw new Error(result);
        if (result) return replace({ ...node, data: { ...node.data, vendingSlots: result.state } }, result.inventory);
        break;
      }
      if (command.type === "vending-deposit") {
        const inventory = vendingDeposit(bag, command.slot);
        if (inventory) return { ...board, inventory };
        break;
      }
      const result = command.type === "vending-eject-items" ? vendingEjectItems(slots, bag)
        : vendingWithdraw(slots, bag, command.currency);
      if (result) return replace({ ...node, data: { ...node.data, vendingSlots: result.state } }, result.inventory);
      break;
    }
    case "drying-rack": {
      const node = find(command.id);
      if (node?.type !== "machine" || !isDryingRack(node.data.machineItemId) ||
          node.data.pendingConstruction || node.data.awaitingDevice) break;
      if (!Array.isArray(command.indices) || typeof command.shift !== "boolean") break;
      const result = interactDryingRack(node.data, bag, command.indices, command.shift, command.collect === true);
      if (!result) break;
      const updated = replace({ ...node, data: { ...node.data, ...result.data } }, result.inventory);
      return result.crafted
        ? { ...updated, quests: addQuestCraft(updated.quests, result.crafted.resource.id, result.crafted.count) }
        : updated;
    }
    case "rocket-launch": {
      const node = find(command.id);
      if (node?.type !== "machine") break;
      const result = applyLaunchAction(node, bag, command.action);
      if (result) return replace(result.node, result.inventory);
      break;
    }
    case "card-fluid": {
      if ((command.side !== "inputs" && command.side !== "outputs") ||
          typeof command.key !== "string" || typeof command.right !== "boolean") break;
      const result = transferBoardFluid(find(command.id), command.side, command.key, bag, command.right);
      if (result) return replace(result.node, result.inventory);
      break;
    }
    case "cauldron": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.machineItemId !== CAULDRON_ITEM ||
          node.data.pendingConstruction || node.data.awaitingDevice) break;
      const result = interactCauldron(node.data.cauldron, bag, command.action);
      if (!result) break;
      const updated = replace({ ...node, data: { ...node.data, cauldron: result.fill } }, result.inventory);
      return result.crafted ?
        { ...updated, quests: addQuestCraft(updated.quests, result.crafted.id, result.crafted.count) } : updated;
    }
    case "tinkers-smeltery": {
      const node = find(command.id);
      if (node?.type !== "machine" || !command.action) break;
      const result = interactSmeltery(node, bag, command.action);
      if (!result) break;
      const updated = replace({ ...node, data: result.data }, result.inventory);
      const output = command.action.target === "output" ? result.inventory.held : undefined;
      return output ? { ...updated, quests: addQuestCraft(updated.quests, output.resource.id, output.count) } : updated;
    }
    case "tinkers-part": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.pendingConstruction || node.data.awaitingDevice) break;
      const pattern = typeof command.patternId === "string"
        ? linkedPartPatterns(node.id, board.edges, find).get(command.patternId) : typeof command.patternSlot === "number" ? command.patternSlot : undefined;
      if (pattern === undefined) break;
      const inventory = takePart(bag, node.data.machineItemId, pattern, command.materialSlot);
      if (!inventory?.held) break;
      return { ...board, inventory, quests: addQuestCraft(board.quests, inventory.held.resource.id, 1) };
    }
    case "tinkers-stencil": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.pendingConstruction || node.data.awaitingDevice) break;
      const inventory = takeStencil(bag, node.data.machineItemId, command.output, command.slot);
      if (!inventory) break;
      return { ...board, inventory, quests: addQuestCraft(board.quests, command.output, 1) };
    }
    case "nasa-blueprint-slot":
    case "nasa-unlock":
    case "nasa-assemble": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.machineItemId !== NASA_WORKBENCH ||
          node.data.pendingConstruction || node.data.awaitingDevice) break;
      if (command.type === "nasa-unlock" || command.type === "nasa-blueprint-slot") {
        const inventory = command.type === "nasa-unlock"
          ? unlockRocketPage(bag, command.pageId) : transferRocketBlueprint(bag, command.pageId);
        if (!inventory) break;
        return { ...board, inventory };
      }
      const inventory = assembleRocket(bag, command.pageId, command.variant);
      const output = inventory?.held;
      if (!inventory || !output) break;
      return { ...board, inventory, quests: addQuestCraft(board.quests, output.resource.id, output.count) };
    }
    case "tinkers-assemble": {
      const node = find(command.id);
      if (node?.type !== "machine" || node.data.pendingConstruction || node.data.awaitingDevice) break;
      const inventory = takeAssembly(bag, node.data.machineItemId, command.tool, command.parts);
      if (!inventory) break;
      return { ...board, inventory, quests: addQuestCraft(board.quests, command.tool, 1) };
    }
    case "station-access": {
      const nodes = updateStationAccess(board.nodes, command.id, command.access);
      if (typeof nodes === "string") throw new Error(nodes);
      return { ...board, nodes };
    }
    case "craft": {
      if (!data.recipe) break;
      const result = craftFromStation(data.recipe, bag, command.target, command.station, board.nodes, board.edges);
      if (!result.ok) throw new Error(result.message);
      const output = data.recipe.outputs[0];
      return { ...board, nodes: result.nodes, inventory: result.inventory, quests: addQuestCraft(board.quests, craftedItemKey(output), result.count) };
    }
    case "structure-stack": {
      const node = find(command.id);
      if (node?.type !== "machine" || !command.action) break;
      const next = applyStructureStack(node, board.nodes, bag, command.action);
      if (typeof next === "string") throw new Error(next);
      return { ...board, ...next };
    }
    case "spatial-construction": {
      const node = find(command.id);
      if (!node || (node.type !== "machine" && node.type !== "plant")) break;
      if (command.action?.kind === "shared-site-edits") {
        if (node.type !== "machine") break;
        const result = commitSharedSiteEdits(node, board.nodes, board.edges, bag, command.action.edits);
        if (typeof result === "string") throw new Error(result);
        return { ...board, ...result };
      }
      const next = node.type === "plant"
        ? applyFarmSpatialAction(node, board.nodes, bag, command.action)
        : applySpatialAction(node, board.nodes, bag, command.action);
      if (typeof next === "string") throw new Error(next);
      return { ...board, nodes: board.nodes.map((entry) => next.nodes.find(({ id }) => id === entry.id) ?? entry),
        inventory: next.inventory };
    }
    case "rc-tank-lock-fluid": {
      const node = find(command.id);
      if (node?.type !== "machine" || !node.data.rcTank?.built || typeof command.locked !== "boolean") break;
      const rcTank = setTankFluidLock(node.data.rcTank, command.locked);
      return rcTank === node.data.rcTank ? board : replace({ ...node, data: { ...node.data, rcTank } });
    }
    case "rc-tank-clear": {
      const node = find(command.id);
      if (node?.type !== "machine" || !node.data.rcTank || node.data.pendingConstruction) break;
      return replace({ ...node, data: { ...node.data, rcTank: { ...node.data.rcTank, resource: undefined, count: 0 } } });
    }
    case "rc-tank-build": {
      const node = find(command.id);
      if (node?.type !== "machine" || !command.draft) break;
      const next = buildRcTank(node, bag, command.draft);
      if (typeof next === "string") throw new Error(next);
      return replace(next.node, next.inventory);
    }
    case "construction": {
      const node = find(command.id);
      if (node?.type !== "machine" || !command.choices || typeof command.choices !== "object" ||
        Array.isArray(command.choices)) break;
      const next = buildMachine(node, bag, command.choices);
      if (typeof next === "string") throw new Error(next);
      return replace(next.node, next.inventory);
    }
    case "structure": {
      const node = find(command.id);
      if ((node?.type !== "machine" && node?.type !== "plant") || !data.resource || data.resource.id !== command.oldId) break;
      const next = swapBoardStructurePart(node, bag, board.nodes, command.key, command.replacementId, data.resource);
      if (typeof next === "string") throw new Error(next);
      return replace(next.node, next.inventory);
    }
    case "buffer-upgrade": {
      const node = find(command.id);
      if (node?.type !== "buffer") break;
      const result = changeDrawerUpgrade(node.data, bag, command.shift === true, command.remove, command.install);
      if (typeof result === "string") throw new Error(result);
      if (result) return replace({ ...node, data: { ...node.data, ...result.patch } }, result.inventory);
      break;
    }
    case "machine-withdraw": {
      const result = withdrawMachineCopies(find(command.id), bag, command.amount, board.nodes);
      if (typeof result === "string") throw new Error(result);
      const updated = replace(result.node, result.inventory);
      return { ...updated, nodes: [...updated.nodes, ...result.drops] };
    }
    case "machine-stack": {
      const node = find(command.id);
      const itemId = node?.type === "machine" ? node.data.machineItemId : undefined;
      const profile = itemId ? machineProfile(itemId) : undefined;
      if (node?.type !== "machine" || !itemId || !bag.held) break;
      const sourceStack = !!node.data.nonRecipe &&
        supportsBatchMachineStack(itemId, getPowerStructureArt(node.data.nonRecipe.sourceId), node.data.nonRecipe.sourceId);
      if (sourceStack || powerDeviceKind(itemId) === "generator" ? bag.held.resource.kind !== "item" || bag.held.resource.id !== itemId
        : !profile || !isPatternMachine(node)) break;
      const settings = node.data.aePatterns ?? emptyMachinePatterns();
      if (bag.held.resource.id === ME_INTERFACE_ID) {
        if (node.data.automatic) throw new Error("请退出自动配方后安装 ME 接口");
        if (node.data.sharedRecipes) throw new Error("共享多配方机器暂不支持安装 ME 接口");
        if (settings.installed) throw new Error("已经安装 ME 接口");
        return replace({ ...node, data: { ...node.data, aePatterns: { ...settings, installed: true } } }, consumeHeld());
      }
      if (bag.held.resource.id !== itemId || (!sourceStack && requiresConstruction(itemId, profile?.structureArt))) break;
      if (settings.copies >= MAX_MACHINE_COPIES) throw new Error("机器堆叠已达上限");
      const amount = machineStackAmount(bag.held.count, settings.copies, command.bulk === true && (sourceStack || supportsBatchMachineStack(itemId, profile?.structureArt)));
      return replace({ ...node, data: { ...node.data, paidDevices: addMachinePayment(node.data.paidDevices, itemId, amount),
        aePatterns: { ...settings, copies: settings.copies + amount } } },
        { ...bag, held: bag.held.count > amount ? { ...bag.held, count: bag.held.count - amount } : null });
    }
    case "debug-power": {
      const node = find(command.id);
      if (node?.type !== "machine" || !node.data.debugPower || !command.patch || typeof command.patch !== "object") break;
      const { tier, amps, enabled, globalSupply } = command.patch;
      const debugPower = { ...node.data.debugPower };
      if (tier !== undefined) debugPower.tier = tier;
      if (amps !== undefined) debugPower.amps = amps;
      if (enabled !== undefined) debugPower.enabled = enabled;
      if (globalSupply !== undefined) debugPower.globalSupply = globalSupply;
      if (!validDebugPower(debugPower)) break;
      return replace({ ...node, data: { ...node.data, debugPower } });
    }
    case "boiler-fuel": {
      const node = find(command.id);
      if (node?.type !== "machine" || typeof command.fuel !== "string" || command.fuel.length > 150) break;
      const id = node.data.nonRecipe?.sourceId;
      const previous = boilerFlowFor(id, node.data.boilerFuel);
      if (!previous) break;
      const separator = command.fuel.indexOf(":");
      const kind = command.fuel.slice(0, separator);
      const key = command.fuel.slice(separator + 1);
      let boilerFuel: typeof node.data.boilerFuel = undefined;
      if (command.fuel) {
        if ((kind !== "solid" && kind !== "liquid") || !boilerFuelOptions(id)[kind].some((option) => option.settings.key === key)) break;
        boilerFuel = { kind, key };
      }
      const boiler = node.data.boiler;
      const updated = { ...node, data: { ...node.data, boilerFuel,
        boiler: boiler && { ...boiler, fuelRemaining: 0, fuelTotal: 0 } } };
      if (!sourceSettingsFit(updated.data)) break;
      const next = replace(updated);
      return prune(next, (wire) => (wire.source !== node.id && wire.target !== node.id) ||
        wireStillFits(wire, (id) => id === node.id ? updated : find(id)));
    }
    case "power-device-toggle":
    case "power-device-slot":
    case "power-device-clear-slot":
    case "power-device-fuel": {
      const node = find(command.id);
      const itemId = node?.type === "machine" ? node.data.machineItemId : undefined;
      if (node?.type !== "machine" || !itemId || node.data.nonRecipe || node.data.pendingConstruction || !powerDeviceKind(itemId)) break;
      const state = node.data.powerDevice ?? defaultPowerDevice(itemId);
      if (command.type === "power-device-clear-slot") {
        if (bag.held || state.kind !== "generator" || (command.slot !== "fuel" && command.slot !== "empty")) break;
        const key = command.slot === "fuel" ? "fuelCount" : "emptyCount";
        return replace({ ...node, data: { ...node.data, powerDevice: { ...state, [key]: 0 } } });
      }
      if (command.type === "power-device-slot") {
        if (command.slot !== "fuel" && command.slot !== "empty" && command.slot !== "battery") break;
        const next = transferPowerSlot(state, bag.held, command.slot, command.right === true, { batteryArt: data.resource }, node.data.aePatterns?.copies);
        if (!next) break;
        return replace({ ...node, data: { ...node.data, powerDevice: next.state } }, { ...bag, held: next.held });
      }
      if (command.type === "power-device-fuel") {
        if (state.kind !== "generator" || typeof command.fuelId !== "string" || !fuelDefinition(command.fuelId)) break;
        return setFuel(node, command.fuelId);
      }
      const setting = command.setting;
      if (setting !== "enabled" && (setting !== "stepUp" || state.kind !== "transformer")) break;
      return replace({ ...node, data: { ...node.data, powerDevice: { ...state, [setting]: !state[setting] } } });
    }
    case "chest-sort": {
      const node = find(command.id);
      if (node?.type !== "chest") break;
      const slots = sortStorageSlots(node.data.slots);
      return slots === node.data.slots ? board : replace({ ...node, data: { ...node.data, slots } });
    }
    case "chest-gesture":
    case "chest-slot":
    case "chest-close": {
      const node = find(command.id);
      if (node?.type !== "chest") break;
      if (command.type === "chest-slot" && command.area !== "bag" && command.area !== "chest") break;
      if (command.type === "chest-gesture" && !Array.isArray(command.slots)) break;
      const accepts = chestById(node.data.chestId).patternOnly ? acceptsPattern : undefined;
      const next = command.type === "chest-close" ? settleChestHand(node.data.slots, bag, accepts)
        : command.type === "chest-gesture" ? gestureChestSlots(node.data.slots, bag, command.slots, command.right === true, command.collect === true, accepts)
        : transferChestSlot(node.data.slots, bag, command.area, command.slot, command.right === true, command.shift === true, accepts);
      return next.slots === node.data.slots ? { ...board, inventory: next.inventory }
        : replace({ ...node, data: { ...node.data, slots: next.slots } }, next.inventory);
    }
    case "ae-lines": {
      const node = find(command.id);
      if (node?.type !== "ae") break;
      return replace({ ...node, data: { ...node.data, ae: { ...node.data.ae, showLines: !node.data.ae.showLines } } });
    }
    case "ae-disk": {
      const node = find(command.id);
      if (node?.type !== "ae" || !Number.isInteger(command.row) || command.row < 0) break;
      const result = transferDisk(node.data.ae, bag, command.row, command.cell, command.fromBag);
      if (typeof result === "string") throw new Error(result);
      if (!result) break;
      return replace({ ...node, data: { ...node.data, ae: result.ae } }, result.inventory);
    }
    case "ae-link-add":
    case "ae-link-remove":
    case "ae-link-edit": {
      const node = find(command.id);
      if (node?.type !== "ae") break;
      const state = node.data.ae;
      const target = find(command.target);
      const links = state.links.slice();
      const index = links.findIndex((link) => link.target === command.target);
      if (command.type === "ae-link-add") {
        if (!target || !["machine", "pack", "buffer", "chest", "power", "assembler"].includes(target.type) ||
          (target.type === "chest" && chestById(target.data.chestId).patternOnly) ||
          (target.board ?? MAIN_BOARD) !== (node.board ?? MAIN_BOARD) ||
          (target.type === "machine" && (target.data.pendingConstruction || target.data.sharedRecipes || isManualWorkbench(target.data.machineItemId)))) break;
        if (board.nodes.some((core) => core.type === "ae" && core.data.ae.links.some((link) => link.target === target.id)))
          throw new Error("设备已连接AE网络，请先在接口终端断开");
        links.push({ target: target.id, supply: false, receive: false, power: "off", batches: 5, rate: 64, whitelist: [] });
      } else if (index < 0) break;
      else if (command.type === "ae-link-remove") {
        if (state.orders?.some((order) => orderUses(order, command.target)))
          throw new Error("请等相关自动合成订单完成后再断开");
        links.splice(index, 1);
      } else if (command.type === "ae-link-edit") {
        const edit = command.edit;
        if (!edit || typeof edit !== "object") break;
        const { supply, receive, batches, rate, whitelist } = edit;
        if ((supply !== undefined && typeof supply !== "boolean") || (receive !== undefined && typeof receive !== "boolean") ||
          (batches !== undefined && (!Number.isInteger(batches) || batches < 1 || batches > 64)) ||
          (rate !== undefined && (!Number.isInteger(rate) || rate < 1 || rate > 10000)) ||
          (whitelist !== undefined && (!Array.isArray(whitelist) || whitelist.length > 128 ||
            whitelist.some((id) => typeof id !== "string" || id.length > 150)))) break;
        const link = links[index];
        links[index] = { ...link, supply: supply ?? link.supply, receive: receive ?? link.receive,
          batches: batches ?? link.batches, rate: rate ?? link.rate, whitelist: whitelist ?? link.whitelist };
      }
      return replace({ ...node, data: { ...node.data, ae: { ...state, links } } });
    }
    case "ae-machine-mode": {
      const node = find(command.id);
      if (node?.type !== "machine" || !node.data.aePatterns?.installed ||
        (command.mode !== "ae" && command.mode !== "fixed")) break;
      if (node.data.aePatterns.mode === command.mode) return { ...board, inventory: bag };
      if (board.nodes.some((core) => core.type === "ae" && core.data.ae.orders?.some((order) => orderUses(order, node.id))))
        throw new Error("请等这台机器的订单完成后再切换模式");
      if (command.mode === "ae" && node.data.furnace?.autoRecipe) throw new Error("请先关闭熔炉自动配方");
      if (command.mode === "ae" && (node.data.sharedRecipes || hasMachineBuffers(node.data.machineRecipe) || board.edges.some((wire) =>
        (wire.source === node.id && wire.sourceHandle !== portId("output", ENERGY_SLOT)) ||
        (wire.target === node.id && wire.targetHandle !== portId("input", ENERGY_SLOT) && wire.targetHandle !== portId("input", FURNACE_FUEL_SLOT)))))
        throw new Error("请先取空固定配方缓存并断开材料连线");
      return replace({ ...node, data: { ...node.data, aePatterns: { ...node.data.aePatterns, mode: command.mode } } });
    }
    case "ae-pattern": {
      const node = find(command.id);
      const recipe = command.recipeId === null ? null : data.recipe;
      if (!node || recipe === undefined || !Number.isInteger(command.slot) || command.slot < 0) break;
      if (node.type === "machine") {
        if (command.core) {
          const core = find(command.core);
          if (core?.type !== "ae" || !core.data.ae.links.some((link) => link.target === node.id)) break;
        }
        const result = replaceMachinePattern(node, command.slot, recipe);
        if (typeof result === "string") throw new Error(result);
        return replace({ ...node, data: { ...node.data, aePatterns: result } });
      }
      if (node.type !== "assembler" || !Number.isInteger(command.group) || command.group === undefined) break;
      const index = command.group;
      const groups = node.data.assembler.groups.slice(), group = groups[index];
      if (!group?.host || command.slot >= group.patterns.length || (recipe && (!supportedPattern(recipe) || !hasWorkbenchMaterialCost(recipe)))) break;
      const patterns = group.patterns.slice();
      patterns[command.slot] = recipe;
      groups[index] = { ...group, patterns };
      return replace({ ...node, data: { ...node.data, assembler: { groups } } });
    }
    case "ae-assembler-slot": {
      const node = find(command.id);
      if (node?.type !== "assembler" || !Number.isInteger(command.group)) break;
      const groups = node.data.assembler.groups.slice(), group = groups[command.group], slot = command.slot;
      if (!group || (slot !== null && (!group.host || !Number.isInteger(slot) || slot < 0 || slot >= group.machines.length))) break;
      const old = slot === null ? group.host : group.machines[slot], held = bag.held;
      if ((!old && !held) || (held && held.resource.id !== (slot === null ? ME_INTERFACE_ID : ASSEMBLER_ID)) ||
        (old && held && held.count > 1)) break;
      if (old && board.nodes.some((core) => core.type === "ae" &&
        core.data.ae.orders?.some((order) => orderUses(order, node.id, command.group))))
        throw new Error("请等本组订单完成后再取出设备");
      if (slot === null && old && !held && (group.patterns.some(Boolean) || group.machines.some(Boolean)))
        throw new Error("请先移除本组样板和分子装配室");
      const installed = held ? { ...held, count: 1 } : null;
      if (slot === null) groups[command.group] = { ...group, host: installed };
      else {
        const machines = group.machines.slice();
        machines[slot] = installed;
        groups[command.group] = { ...group, machines };
      }
      if (groups.at(-1)?.host && groups.length < MAX_INTERFACE_GROUPS) groups.push(emptyAssemblyGroup());
      return replace({ ...node, data: { ...node.data, assembler: { groups } } },
        { ...bag, held: old ?? consumeHeld().held });
    }
    case "ae-order": {
      const node = find(command.id);
      if (node?.type !== "ae" || !command.offer || typeof command.preview !== "string" ||
        command.preview.length > 40) break;
      const next = submitAssembly(node.data.ae, command.offer, command.quantity, command.preview, find);
      if (!next) throw new Error("AE 订单未提交，请重新核对库存、样板和队列");
      return replace({ ...node, data: { ...node.data, ae: next } });
    }
    case "ae-deposit":
    case "ae-withdraw": {
      const node = find(command.id);
      if (node?.type !== "ae") break;
      const state = node.data.ae;
      if (command.type === "ae-deposit") {
        const index = command.fromBag;
        if (index !== undefined &&
          (!Number.isInteger(index) || index < 0 || index >= bag.slots.length || bag.held)) break;
        const item = index === undefined ? bag.held : bag.slots[index];
        if (!item) break;
        const result = deposit(state, item, command.right === true ? 1 : item.count);
        if (!result.moved) throw new Error("AE 存储空间不足");
        const rest = result.moved === item.count ? null : { ...item, count: item.count - result.moved };
        const slots = bag.slots.slice();
        if (index !== undefined) slots[index] = rest;
        return replace({ ...node, data: { ...node.data, ae: result.state } },
          { ...bag, slots, held: index === undefined ? rest : bag.held });
      }
      const index = state.items.findIndex((item) => aeItemKey(item) === command.itemKey);
      const item = state.items[index];
      if (!item || (bag.held && aeItemKey(bag.held) !== command.itemKey)) break;
      if (command.shift === true) {
        const { slots, moved } = moveAEStockIntoBag(bag.slots, item);
        if (!moved) throw new Error("背包空间不足");
        return replace({ ...node, data: { ...node.data, ae: withdraw(state, index, moved) } }, { ...bag, slots });
      }
      const amount = Math.min(item.count, 64);
      const held = bag.held?.count ?? 0;
      const moved = Math.min(command.right === true ? Math.ceil(amount / 2) : amount, 64 - held);
      if (!moved) break;
      return replace({ ...node, data: { ...node.data, ae: withdraw(state, index, moved) } },
        { ...bag, held: { ...item, count: held + moved } });
    }
    case "drawer-switch-kind": {
      const next = switchEmptyDrawer(find(command.id), board.edges);
      if (!next) break;
      return replace(next);
    }
    case "buffer-overflow": {
      const node = find(command.id);
      if (node?.type !== "tank" || typeof command.enabled !== "boolean") break;
      return replace({ ...node, data: { ...node.data, voidOverflow: command.enabled } });
    }
    case "drawer-manager-tank-upgrade": {
      const node = find(command.id);
      if (node?.type !== "tank") break;
      const result = changeManagedTankUpgrade(node, bag, command.index, command.shift === true);
      if (result) return replace(result.node, result.inventory);
      break;
    }
    case "drawer-manager-take": {
      const manager = find(command.id);
      if (!manager || !isDrawerManager(manager) || !Array.isArray(command.drawers) ||
        command.drawers.length > 2000 || !command.drawers.length) break;
      const ids = new Set(command.drawers);
      const drawers = board.nodes.filter(managedDrawer).filter((node) => ids.has(node.id) && managerLinks(manager, node));
      if (drawers.length !== ids.size || !drawers.every((node) =>
        managedResourceKey(node.data.resource) === managedResourceKey(drawers[0].data.resource))) break;
      const result = transferManagedStock(drawers, bag, command.shift === true, command.right === true);
      if (result) return { ...board, nodes: board.nodes.map((node) => result.updates.get(node.id) ?? node), inventory: result.inventory };
      break;
    }
    case "drawer-manager-toggle": {
      const node = find(command.id), drawer = find(command.drawer);
      if (!node || !drawer || !isDrawerManager(node) || !managedDrawer(drawer) || node.board !== drawer.board) break;
      const previous = node.data.drawerExclusions ?? [];
      const drawerExclusions = previous.includes(drawer.id)
        ? previous.filter((id) => id !== drawer.id) : [...previous, drawer.id];
      return replace({ ...node, data: { ...node.data, drawerExclusions } });
    }
    case "buffer-slot": {
      const node = find(command.id);
      if (node?.type !== "buffer") break;
      const { resource, count } = node.data;
      const held = bag.held;
      if (command.right && !held) break;
      if (held && (held.resource.id !== resource.id || held.resource.kind !== resource.kind || batteryCharge(held) > 0)) break;
      const amount = held
        ? Math.min(command.right === true ? 1 : held.count, bufferInputRoom(node.data))
        : node.data.debugUnlimited ? 64 : Math.min(count, 64);
      if (amount <= 0) break;
      return replace({ ...node, data: { ...node.data, count: held ? bufferCountAfterDeposit(node.data, amount) : node.data.debugUnlimited ? count : count - amount } },
        { ...bag, held: held ? held.count > amount ? { ...held, count: held.count - amount } : null : { resource, count: amount } });
    }
    case "wire-insert": {
      const wire = board.edges.find((edge) => edge.id === command.id);
      const port = wire && readPort(find(wire.source), wire.sourceHandle);
      if (!wire?.data || !port || !find(wire.target) || board.nodes.length >= 2000 || board.edges.length >= 10000 ||
        !Number.isFinite(command.x) || !Number.isFinite(command.y) ||
        Math.abs(command.x) > 1_000_000 || Math.abs(command.y) > 1_000_000) break;
      const resource = port.resource;
      const drawer = resource.kind === "item" ? takeDrawerForPlacement(bag) : undefined;
      if (resource.kind === "item" && !drawer) throw new Error("需要一个全尺寸 1×1 物品抽屉");
      const base = { id: crypto.randomUUID(), board: wire.board, position: { x: command.x, y: command.y } };
      let node: BoardNode;
      if (resource.kind === "power") node = { ...base, type: "power", data: { title: "电量容器", tier: 1, stored: 0 } };
      else if (resource.kind === "fluid") node = { ...base, type: "tank", data: { title: "流体容器", resource, count: 0 } };
      else if (resource.kind === "item") node = { ...base, type: "buffer", data: { ...drawer!.data, title: "容器", resource } };
      else break;
      const key = resource.kind === "power" ? ENERGY_SLOT : resource.id;
      const input = portId("input", key), output = portId("output", key);
      const recipe = readPort(node, output)?.recipe;
      if (!recipe) break;
      const first: Wire = { ...wire, id: crypto.randomUUID(), target: node.id, targetHandle: input,
        data: { ...wire.data, targetRecipe: recipe, waypoints: [] } };
      const second: Wire = { ...wire, id: crypto.randomUUID(), source: node.id, sourceHandle: output,
        data: { ...wire.data, rate: 0, transport: undefined, powerLimit: undefined, sourceRecipe: recipe, waypoints: [] } };
      const lookup = (id: string) => id === node.id ? node : find(id);
      if (!wireStillFits(first, lookup) || !wireStillFits(second, lookup)) break;
      return { ...board, nodes: [...board.nodes, node],
        edges: board.edges.flatMap((edge) => edge.id === wire.id ? [first, second] : [edge]), inventory: drawer?.inventory ?? bag };
    }
    case "wire-material-settings":
    case "wire-remove-pipe": {
      const edge = board.edges.find(wire => wire.id === command.id);
      const kind = edge && wireMaterialKind(edge, find);
      if (!edge || !kind) break;
      const result = command.type === "wire-remove-pipe"
        ? removeMaterialWireTransport(edge, bag, kind)
        : { wire: configureMaterialWire(edge, kind, command.limit, command.filter), inventory: bag };
      return { ...board, edges: board.edges.map(wire => wire.id === edge.id ? result.wire : wire), inventory: result.inventory };
    }
    case "wire-install": {
      const edge = board.edges.find((wire) => wire.id === command.id);
      if (!edge || isCropFieldWire(edge) || isAccessWire(edge)) break;
      const kind = wireMaterialKind(edge, find) ?? readPort(find(edge.source), edge.sourceHandle)?.resource.kind;
      const result = installWireTransport(edge, bag, kind, command.fromBag);
      return { ...board, edges: board.edges.map((wire) => wire.id === edge.id ? result.wire : wire), inventory: result.inventory };
    }
    case "wire-delete":
    case "wire-delete-many": {
      const ids = command.type === "wire-delete" ? [command.id] : command.ids;
      if (!Array.isArray(ids) || ids.length > board.edges.length || ids.some((id) => typeof id !== "string")) break;
      const selected = new Set(ids);
      const refund = refundRemovedWirePipes(board.edges.filter((wire) => selected.has(wire.id)), bag);
      if (typeof refund === "string") throw new Error(refund);
      return { ...board, edges: board.edges.filter((edge) => !selected.has(edge.id)), inventory: refund };
    }
    case "wire-points":
    case "wire-rate":
    case "wire-hide":
    case "wire-pause":
    case "wire-clear-path": {
      const wire = board.edges.find((edge) => edge.id === command.id && find(edge.source) && find(edge.target));
      if (!wire?.data) break;
      let updated: NonNullable<Wire["data"]> = { ...wire.data, waypoints: [] };
      if (command.type === "wire-points") {
        if (!Array.isArray(command.points) || command.points.length > 100 ||
          command.points.some((point) => !point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
            Math.abs(point.x) > 1_000_000 || Math.abs(point.y) > 1_000_000)) break;
        updated.waypoints = command.points.map(({ x, y }) => ({ x, y }));
      }
      if (command.type === "wire-hide") {
        if (typeof command.hidden !== "boolean") break;
        updated = { ...wire.data, hidden: command.hidden };
      }
      if (command.type === "wire-pause") {
        if (typeof command.paused !== "boolean" || !wireMaterialKind(wire, find) && !wire.data.sourceRecipe.startsWith(LASER_TUNNEL)) break;
        updated = { ...wire.data, paused: command.paused };
      }
      if (command.type === "wire-rate") {
        if (!isDebugMode() || isCropFieldWire(wire) || isAccessWire(wire) || wire.data.sourceRecipe.startsWith(LASER_TUNNEL)) break;
        const kind = readPort(find(wire.source), wire.sourceHandle)?.resource.kind;
        if (kind === "power" && !validWirePower(command.powerLimit)) break;
        if (!Object.hasOwn(rateFactors, command.unit) || !Number.isFinite(command.rate) ||
          command.rate < 0 || command.rate > wireRateLimit(wire, kind)) break;
        updated = { ...wire.data, rate: kind === "power" ? command.powerLimit!.voltage * command.powerLimit!.amps * 20 : command.rate, unit: command.unit as RateUnit, powerLimit: kind === "power" ? command.powerLimit : undefined };
      }
      return { ...board, edges: board.edges.map((edge) => edge.id === wire.id ? { ...wire, data: updated } : edge), inventory: bag };
    }
    case "smeltery-drawer-deposit": {
      const node = find(command.id);
      if (node?.type !== "buffer" && node?.type !== "tank") break;
      const result = fillEmptySmelteryDrawer(node, bag);
      if (!result) break;
      return replace({ ...node, data: { ...node.data, ...result.patch } }, result.inventory);
    }
    case "smeltery-drawer-select": {
      const node = find(command.id);
      if ((node?.type !== "buffer" && node?.type !== "tank") || node.data.count || !data.resource) break;
      const key = node.data.resource.id;
      if (!isSmelteryDrawerKey(key) || !smelteryDrawerAccepts(key, data.resource)) break;
      return replace({ ...node, data: { ...node.data,
        resource: { ...data.resource, amount: 1 }, smelteryDrawerKey: key } });
    }
    case "wire-container": {
      const source = find(command.id);
      const port = typeof command.handle === "string" ? readPort(source, command.handle) : undefined;
      if (port?.resource.id === CHEST_PORT || (source && port?.side === "inputs" &&
          !ownsMaterialInput(hatchTopology(board.nodes), source.id, port.resource.kind))) break;
      if (!source || !port || !Number.isFinite(command.x) || !Number.isFinite(command.y) ||
        Math.abs(command.x) > 1_000_000 || Math.abs(command.y) > 1_000_000 ||
        board.nodes.length >= 2000 || board.edges.length >= 10000) break;
      if (isSmelteryDrain(command.handle) &&
          board.edges.some((edge) => edge.source === source.id && edge.sourceHandle === command.handle)) break;
      const resource = port.resource.id === FURNACE_FUEL_RESOURCE ? coalPlaceholder
        : automaticDrawerResource({ ...port, resource: furnaceDrawerResource(port, source.type === "machine" ? source.data : undefined) });
      if (resource.kind !== "item" && resource.kind !== "fluid" && resource.kind !== "power") break;
      const drawer = resource.kind === "item" ? takeDrawerForPlacement(bag) : undefined;
      if (resource.kind === "item" && !drawer) throw new Error("需要一个全尺寸 1×1 物品抽屉");
      const fluid = resource.kind === "fluid";
      const id = crypto.randomUUID();
      const base = { id, board: source.board, position: { x: command.x, y: command.y } };
      const power = resource.kind === "power";
      const key = power ? ENERGY_SLOT : resource.id;
      const node: BoardNode = power
        ? { ...base, type: "power", data: { title: "电量容器", tier: 1, stored: 0 } }
        : fluid ? { ...base, type: "tank", data: { title: "流体容器", resource, count: 0 } }
        : { ...base, type: "buffer", data: { ...drawer!.data, title: "容器", resource } };
      const output = port.side === "outputs";
      const edge: Wire = { id: crypto.randomUUID(), board: source.board, type: "resource",
        source: output ? source.id : id, sourceHandle: output ? command.handle : portId("output", key),
        target: output ? id : source.id, targetHandle: output ? portId("input", key) : command.handle,
        data: { sourceRecipe: port.recipe, targetRecipe: port.recipe, rate: 0, unit: power ? "/t" : "/s" } };
      const container = readPort(node, output ? edge.targetHandle : edge.sourceHandle);
      if (!container || !normalizeConnection({
        source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle ?? null, targetHandle: edge.targetHandle ?? null,
      }, (key) => key === id ? node : find(key))) break;
      if (output) edge.data!.targetRecipe = container.recipe;
      else edge.data!.sourceRecipe = container.recipe;
      return { ...board, nodes: [...board.nodes, node], edges: [...board.edges, edge], inventory: drawer?.inventory ?? bag };
    }
    case "wire": {
      if (![command.source, command.target, command.sourceHandle, command.targetHandle].every((value) => typeof value === "string")) break;
      const connection = normalizeConnection(command, find, hatchTopology(board.nodes));
      if (!connection || (connection.source === connection.target && find(connection.source)?.type !== "machine")) break;
      const old = command.replaceId ? board.edges.find((edge) => edge.id === command.replaceId) : undefined;
      if (command.replaceId ? !old : board.edges.length >= 10000) break;
      if (isSmelteryDrain(connection.sourceHandle) && board.edges.some((edge) => edge.id !== old?.id &&
        edge.source === connection.source && edge.sourceHandle === connection.sourceHandle)) break;
      if ((old && (isCropFieldWire(old) || isAccessWire(old) || isAccessWire(connection))) || (isCropFieldWire(connection) &&
        (old || !cropLinkAllowed(connection.source, connection.target, board.edges, find)))) break;
      const source = find(connection.source), target = find(connection.target);
      const from = readPort(source, connection.sourceHandle), to = readPort(target, connection.targetHandle);
      if (!source || !target || !from || (!to && target.type !== "trash") ||
        (source.board ?? MAIN_BOARD) !== (target.board ?? MAIN_BOARD) ||
        (old && (old.board ?? MAIN_BOARD) !== (source.board ?? MAIN_BOARD))) break;
      const laser = from.recipe.startsWith(LASER_TUNNEL);
      if ((old && !!old.data?.sourceRecipe.startsWith(LASER_TUNNEL) !== laser) ||
          (laser && laserTunnelConflict(connection, board.edges, old?.id))) break;
      const kind = from.resource.kind;
      if (kind !== "power" && kind !== "fluid" && kind !== "item") break;
      const output = source.type === "machine" && kind === "power" ? electricOutput(source) : undefined;
      if (kind === "power" && !output && source.type !== "power" && source.type !== "pack") break;
      const duplicate = board.edges.find((edge) => edge.id !== command.replaceId && edge.source === connection.source &&
        edge.target === connection.target && edge.sourceHandle === connection.sourceHandle && edge.targetHandle === connection.targetHandle);
      if (duplicate) {
        if (isPatternChestWire(duplicate)) break;
        const removed = old ?? duplicate;
        const refund = refundRemovedWirePipes([removed], bag);
        if (typeof refund === "string") throw new Error(refund);
        return { ...board, edges: board.edges.filter((edge) => edge.id !== removed.id), inventory: refund };
      }
      const targetRecipe = target.type === "trash" ? `trash:${target.id}` : to!.recipe;
      const edge: Wire = { ...connection, id: old ? old.id : crypto.randomUUID(), board: source.board, type: "resource", data: {
        sourceRecipe: from.recipe, targetRecipe,
        rate: Math.max(old?.data?.rate ?? 0, rcTankWireRate(from.recipe)),
        transport: old?.data?.transport, powerLimit: old?.data?.powerLimit, paused: old?.data?.paused, hidden: old?.data?.hidden,
        unit: old?.data?.unit ?? (kind === "power" || rcTankWireRate(from.recipe) ? "/t" : "/s"),
        ...rcTankReconnectRate(old, from.recipe),
      } };
      edge.data!.rate = laser ? laserTunnelRate(source) : Math.min(edge.data!.rate, wireRateLimit(edge, kind));
      const edges = old ? board.edges.map((entry) => entry.id === old.id ? edge : entry) : [...board.edges, edge];
      return { ...board, edges, inventory: bag };
    }
  }
  throw new Error("操作不适用，或材料不足");
}
