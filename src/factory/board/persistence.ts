import type { CleanroomState } from "../machines/cleanroom";
import { validLaunchFuel, isLaunchPad, mountedRocketTier } from "../machines/rocket-launch";
import { validEngineCycle } from "../power/boiler";
import { DRAWER_MANAGER_ITEM } from "../wires/drawer-manager";
import { validStationAccess } from "../machines/crafting-station-access";
import { replacementController } from "../machines/construction/retired-controllers";
import { validWireFilter } from "../wires/wire-filter";
import { STEAM_INPUT, STEAM_RESOURCE, isSteamConsumer, steamPortRecipe } from "../machines/steam-buffer";
import { isPortalItem, restoreNetherPortal } from "../machines/nether-portal";
import { validAnnotation, validColorTag } from "./annotations/annotation-save";
import { boardId, groupMinimum, groupParents, isGroup } from "./groups/group-model";
import { validVirtualCircuit } from "../machines/virtual-circuit";
import { bindHatchRecipeLimits } from "../machines/construction/hatch-capacity";
import { validAutomaticMachine, resizeAutomatic, automaticLayout, AUTO_FLUID } from "../machines/automatic";
import { adaptSavedSteamRecipe, isCraftingStation } from "../machines/machine-recipes";
import { validMachineSettingPins } from "../machines/machine-setting-pins";
import { validBreedingField } from "../agriculture/breeding/core";
import { validCropManager } from "../agriculture/breeding/crop-manager";
import { INDUSTRIAL_FARM_ITEM, validIndustrialFarm } from "../agriculture/breeding/industrial-farm";
import { validProductionMeter } from "../overview/production-meter";
import { validFactoryLink } from "../links/model";
import { validMachineTuning } from "../energy/machine-tuning";
import { validSharedRecipes } from "../machines/shared-recipes";
import { aeCanvasTarget, factoryOwners } from "../../ae/networks/factory-links";
import { uiScaleFactor, UI_SCALE_MAX_PERCENT, UI_SCALE_BASE } from "../../original/ui-scale";
import type { Viewport } from "@xyflow/react";
import type { BoardNode } from "./node-types";
import { validFurnace } from "../machines/furnace/furnace";
import { CAULDRON_ITEM, validCauldronFill } from "../containers/cauldron/cauldron";
import { VENDING_ITEM, validVendingSlots } from "../machines/vending/vending";
import { isDryingRack, validDryingRack } from "../machines/drying-rack/drying-rack";
import { validRcTank, RC_TANK_INPUT, RC_TANK_OUTPUT, tankPortRecipe, rcTankWireRate } from "../machines/rc-tank/model";
import { CASTING_BASIN_NAME, DRAIN, TANK, newSmeltery, smelteryChoices, smelteryKind, smelteryLayout, validCastingState, validSmelteryState } from "../smeltery/model";
import { validConstruction, validInstalledStructure, validQuantities } from "../machines/construction/construction";
import { CLEANROOM, activateSpatialFarm, migrateBrickSpatialLayout, validSpatialBuild, validSpatialProgress } from "../machines/construction/spatial";
import { isMachineRecipeState } from "../machines/machine-recipes";
import { portId, readPort, validWire, type Wire } from "../wires/model";
import { isVeinState } from "../resource-cards/veins/vein-core";
import { isPlantState, repairPlantState, type PlantState } from "../agriculture/plant-core";
import { isOilState } from "../resource-cards/oil/oil-core";
import { isWaterState } from "../resource-cards/water/water-core";
import { isPackState, repairPackState, type PackState } from "../packs/pack-core";
import { validChestRouting } from "../containers/chests/chest-routing";
import { AUTO_FURNACE_INPUT, FURNACE_OUTPUT } from "../machines/furnace/furnace-auto";
import { isFurnace } from "../machines/furnace/furnace-fuels";
import { machinePorts, machineSlotKey } from "../machines/machine-recipes";
import { TRASH_INPUT } from "../wires/model";
import { tankCapacity, validTankUpgrade } from "../containers/fluids/tank-upgrades";
import { bufferCapacity, validBufferUpgrade, validDrawerUpgrades } from "../wires/buffer-upgrades";
import { isBlastCoil } from "../energy/blast-heat";
import { EBF_ITEM, ENERGY_SLOT, validEnergy, validDebugPower, validTier, isElectricMachine } from "../energy/model";
import { validPowerDevice, powerDeviceKind } from "../energy/power-devices";
import { validTimeVialBoost } from "../machines/time-vial";
import { migratePowerDevices } from "../energy/migrate-power";
import { chestById } from "../containers/chests/chests";
import { MAX_MACHINE_COPIES, validMachinePatterns } from "../../ae/crafting/machine-patterns";
import { validAssembler } from "../../ae/crafting/assembler";
import { validAE } from "../../ae/storage/model";
import { LOOT_CARD_LIFETIME_MS, validLootPrizes } from "../containers/loot/loot-card";
import { validMachinePayments } from "../machines/machine-payments";
const KEY = "fzgtnh-base.board.v1";
const validChest = (chestId: unknown, slots: unknown) => {
  if (typeof chestId !== "string" || !Array.isArray(slots)) return false;
  const definition = chestById(chestId);
  return (
    slots.length === definition.slots &&
    slots.every(
      (stack) =>
        stack === null ||
        (stack &&
          stack.resource?.kind === "item" &&
          typeof stack.resource.id === "string" &&
          Number.isInteger(stack.count) &&
          stack.count > 0 &&
          stack.count <= 64),
    )
  );
};
/** A card placed from the non-recipe picker: its source, group and optional tier. */
const validNonRecipe = (value: unknown) => {
  if (!value || typeof value !== "object") return false;
  const entry = value as { sourceId?: unknown; group?: unknown; tier?: unknown; name?: unknown; settings?: unknown };
  return (
    typeof entry.sourceId === "string" &&
    typeof entry.group === "string" &&
    typeof entry.name === "string" &&
    (entry.tier === undefined || typeof entry.tier === "string") &&
    (entry.settings === undefined || (!!entry.settings && typeof entry.settings === "object" &&
      !Array.isArray(entry.settings) && Object.entries(entry.settings).length <= 64 &&
      Object.entries(entry.settings).every(([key, value]) => key.length <= 64 && typeof value === "string" && value.length <= 256)))
  );
};
const validCounts = (value: unknown) => !!value && typeof value === "object" && !Array.isArray(value) &&
  Object.values(value).every((count) => typeof count === "number" && Number.isFinite(count) && count >= 0);
const validCleanroom = (value: CleanroomState) => !!value && typeof value.running === "boolean" &&
  Number.isInteger(value.ticks) && value.ticks >= 0 && value.ticks <= 630 &&
  Number.isInteger(value.cleanness) && value.cleanness >= 0 && value.cleanness <= 10000;
const validBoiler = (value: unknown) => {
  if (!value || typeof value !== "object") return false;
  const entry = value as {
    fuelRemaining?: unknown;
    fuelTotal?: unknown;
    waterDebt?: unknown;
    steamBurnSeconds?: unknown;
    fluidBurnSeconds?: unknown;
    airIntakeSeconds?: unknown;
    magicAbsorbSeconds?: unknown;
    engineCycle?: unknown;
    sofcWarmup?: unknown;
    engine?: { ticks?: unknown; efficiency?: unknown; elapsed?: unknown; boosted?: unknown };
    outputs?: unknown;
    inputs?: unknown;
  };
  return (
    Number.isFinite(entry.fuelRemaining) &&
    Number(entry.fuelRemaining) >= 0 &&
    Number.isFinite(entry.fuelTotal) &&
    Number(entry.fuelTotal) >= 0 &&
    Number.isFinite(entry.waterDebt) &&
    Number(entry.waterDebt) >= 0 &&
    (entry.airIntakeSeconds === undefined || (typeof entry.airIntakeSeconds === "number" &&
      entry.airIntakeSeconds >= 0 && entry.airIntakeSeconds < 1)) &&
    [entry.steamBurnSeconds, entry.fluidBurnSeconds].every((phase) => phase === undefined ||
      (typeof phase === "number" && phase >= 0 && phase < 0.5)) &&
    (entry.magicAbsorbSeconds === undefined ||
      (typeof entry.magicAbsorbSeconds === "number" && entry.magicAbsorbSeconds >= 0 && entry.magicAbsorbSeconds < 4)) &&
    (entry.engineCycle === undefined || validEngineCycle(entry.engineCycle)) &&
    (entry.sofcWarmup === undefined ||
      (typeof entry.sofcWarmup === "number" && Number.isInteger(entry.sofcWarmup) && entry.sofcWarmup >= 0 && entry.sofcWarmup <= 10_000)) &&
    (entry.engine === undefined || (!!entry.engine &&
      typeof entry.engine.ticks === "number" && Number.isInteger(entry.engine.ticks) && entry.engine.ticks >= 0 && entry.engine.ticks <= 1001 &&
      typeof entry.engine.efficiency === "number" && Number.isInteger(entry.engine.efficiency) && entry.engine.efficiency >= 0 && entry.engine.efficiency <= 30_000 &&
      typeof entry.engine.elapsed === "number" && entry.engine.elapsed >= 0 && entry.engine.elapsed < 0.05 &&
      typeof entry.engine.boosted === "boolean")) &&
    !!entry.outputs &&
    validCounts(entry.outputs) &&
    (entry.inputs === undefined || validCounts(entry.inputs))
  );
};
import { validBackground, type BoardBackground } from "./background";
import { validHiddenWireKinds, type SavedWireCategory } from "./wire-display";
export type BoardSave = {
  version: 1;
  nodes: BoardNode[];
  edges?: Wire[];
  viewport: Viewport;
  background?: BoardBackground;
  stationWiresHidden?: boolean;
  hiddenWireKinds?: SavedWireCategory[];
};
export function loadBoard(): BoardSave | null {
  try {
    return parseBoardSave(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    return null;
  }
}
// Only the local packing path opts into this cache. Imports always validate
// fresh data, and incomplete structures are never cached.
const validatedCompleted = new WeakMap<object, string | undefined>();
function validSavedSpatial(state: Parameters<typeof validSpatialProgress>[0],
  progress: unknown, id: string | undefined, reuse: boolean) {
  if (reuse && progress === undefined && validatedCompleted.has(state) && validatedCompleted.get(state) === id) return true;
  const valid = validSpatialBuild(state, id) && validSpatialProgress(state, progress, id);
  if (valid && reuse && progress === undefined) validatedCompleted.set(state, id);
  return valid;
}
export function parseBoardSave(data: unknown, removeInvalidEntries = false, reuseCompletedStructures = false,
  reportInvalidNodes?: (nodes: readonly BoardNode[]) => void): BoardSave | null {
  try {
    let value = data as BoardSave;
    if (value?.hiddenWireKinds !== undefined && !validHiddenWireKinds(value.hiddenWireKinds)) return null;
    if (value?.stationWiresHidden !== undefined && typeof value.stationWiresHidden !== "boolean") return null;
    if (value?.background !== undefined && !validBackground(value.background)) return null;
    if (value?.version !== 1 || !Array.isArray(value.nodes) || value.nodes.length > 2000)
      return null;
    if (value.edges !== undefined && (!Array.isArray(value.edges) || value.edges.length > 10000))
      return null;
    if (removeInvalidEntries) value = {
      ...value,
      nodes: value.nodes.filter((node) => node && typeof node === "object" && node.data && typeof node.data === "object"),
      edges: value.edges?.filter((edge) => edge && typeof edge === "object"),
    };
    const migrated = migratePowerDevices(value);
    if (!migrated) return null;
    const now = Date.now();
    value = { ...migrated, nodes: migrated.nodes.flatMap<BoardNode>((node) => {
      if (node.type === "machine" && isPortalItem(node.data?.machineItemId)) node = restoreNetherPortal(node);
      if (node.type === "machine" && node.data?.spatialBuild) {
        if (replacementController(node.data.machineItemId)) {
          const { spatialBuild: _retiredStructure, ...data } = node.data;
          node = { ...node, data };
        } else {
          node = activateSpatialFarm(migrateBrickSpatialLayout(node));
        }
      }
      if (node.type === "machine" && node.data?.automatic) {
        const { locked: _locked, ...automatic } = node.data.automatic as typeof node.data.automatic & { locked?: unknown };
        node = { ...node, data: { ...node.data, automatic } };
      }
      if (node.type === "machine" && Array.isArray(node.data?.pinnedSettings) &&
          node.data.pinnedSettings.some((key) => String(key) === "automatic-recipe")) {
        node = { ...node, data: { ...node.data,
          pinnedSettings: node.data.pinnedSettings.filter((key) => String(key) !== "automatic-recipe") } };
      }
      if (node.type === "chest" && Array.isArray(node.data?.slots) && node.data.slots.length === 30) {
        const chest = chestById(node.data.chestId);
        if (chest.patternOnly)
          return [{ ...node, data: { ...node.data, slots: [...node.data.slots, ...Array<null>(chest.slots - 30).fill(null)] } }];
      }
      if (node.type === "machine" && node.data?.machineRecipe) {
        const machineRecipe = adaptSavedSteamRecipe(node.data.machineRecipe, node.data.machineItemId);
        const shared = node.data.sharedRecipes;
        const extra = Array.isArray(shared?.extra)
          ? shared.extra.map((state) => adaptSavedSteamRecipe(state, node.data.machineItemId)) : undefined;
        if (machineRecipe !== node.data.machineRecipe || extra?.some((state, index) => state !== shared!.extra[index]))
          return [{ ...node, data: { ...node.data, machineRecipe, sharedRecipes: shared && extra ? { ...shared, extra } : shared } }];
      }
      if (node.type !== "loot") return [node];
      if (node.data?.expiresAt === undefined && node.data) {
        return [{ ...node, data: { ...node.data, expiresAt: now + LOOT_CARD_LIFETIME_MS } }];
      }
      return typeof node.data?.expiresAt === "number" && node.data.expiresAt <= now ? [] : [node];
    }) };
    // A stored plant is rebuilt against its current drop table, so a save from before a drop changed still loads.
    // A stored pack gains the fields its card gained later (the power port), so older packs still load too.
    value = {
      ...value,
      nodes: value.nodes.map((node) =>
        node.type === "machine" && node.data.machineItemId !== EBF_ITEM && typeof node.data.blastCoilId === "string" &&
          isBlastCoil(node.data.blastCoilId)
          ? { ...node, data: { ...node.data, blastCoilId: undefined } }
          : node.type === "plant" && node.data?.plant
          ? {
              ...node,
              data: { ...node.data, plant: repairPlantState(node.data.plant) as PlantState },
            }
          : node.type === "pack" && node.data?.pack
            ? {
                ...node,
                data: { ...node.data, pack: repairPackState(node.data.pack) as PackState },
              }
            : node.type === "trash"
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    destroyed: Number.isFinite(node.data.destroyed) ? node.data.destroyed : 0,
                    destroyedEu: Number.isFinite(node.data.destroyedEu)
                      ? node.data.destroyedEu
                      : 0,
                    resources:
                      node.data.resources && typeof node.data.resources === "object"
                        ? node.data.resources
                        : {},
                  },
                }
              : node,
      ),
    };
    // An older trash card kept one port per resource. Its wires move to the single wildcard input, so they are
    // found again the moment the board draws instead of waiting for a handle that no longer exists.
    const byId = new Map(value.nodes.map((node) => [node.id, node]));
    value = {
      ...value,
      edges: value.edges?.filter((edge) => {
        const source = byId.get(edge.source);
        // Old wall cards offered a zero-output power port that no longer exists.
        return !(source?.type === "machine" && source.data.nonRecipe?.sourceId === "railcraft-water-tank" &&
          edge.sourceHandle === portId("output", ENERGY_SLOT) && edge.data?.sourceRecipe === `energy:${edge.source}`);
      }).map((edge) => {
        const source = byId.get(edge.source);
        if (source?.type === "machine" && isFurnace(source.data.machineItemId)) {
          const first = machinePorts(source.data.machineRecipe?.recipe.outputs ?? [])[0];
          if (first && edge.sourceHandle === portId("output", machineSlotKey(first)))
            edge = { ...edge, sourceHandle: portId("output", FURNACE_OUTPUT),
              data: edge.data && { ...edge.data, sourceRecipe: `furnace-output:${source.id}` } };
        }
        const target = byId.get(edge.target);
        if (target?.type === "machine" && isSteamConsumer(target.data.machineItemId) && edge.data) {
          const oldSteam = portId("input", machineSlotKey(STEAM_RESOURCE));
          const generic = edge.targetHandle === portId("input", AUTO_FLUID);
          const from = readPort(source, edge.sourceHandle);
          if (edge.targetHandle === oldSteam || (generic &&
            (from?.resource.id === STEAM_RESOURCE.id || automaticLayout(target.data)[1] === 0))) {
            edge = { ...edge, targetHandle: portId("input", STEAM_INPUT),
              data: { ...edge.data, targetRecipe: steamPortRecipe(target.id) } };
          }
        }
        if (source?.type === "machine" && source.data.rcTank?.built && edge.data?.sourceRecipe?.startsWith("rc-tank:")) {
          const sourceRecipe = tankPortRecipe(source,"outputs");
          if (edge.data.sourceRecipe !== sourceRecipe || edge.sourceHandle !== portId("output",RC_TANK_OUTPUT))
            edge = {...edge,sourceHandle:portId("output",RC_TANK_OUTPUT),data:{...edge.data,sourceRecipe,rate:Math.max(edge.data.rate,rcTankWireRate(sourceRecipe)),unit:"/t"}};
        }
        if (target?.type === "machine" && target.data.rcTank?.built && edge.data?.targetRecipe?.startsWith("rc-tank:"))
          edge = {...edge,targetHandle:portId("input",RC_TANK_INPUT),data:{...edge.data,targetRecipe:tankPortRecipe(target,"inputs")}};
        if (target?.type === "machine" && isFurnace(target.data.machineItemId)) {
          const first = machinePorts(target.data.machineRecipe?.recipe.inputs ?? [])[0];
          if (first && edge.targetHandle === portId("input", machineSlotKey(first)))
            edge = { ...edge, targetHandle: portId("input", AUTO_FURNACE_INPUT),
              data: edge.data && { ...edge.data, targetRecipe: `furnace-auto:${target.id}` } };
        }
        if (target?.type !== "trash" || edge.targetHandle === TRASH_INPUT) return edge;
        return {
          ...edge,
          targetHandle: TRASH_INPUT,
          data: { ...edge.data!, targetRecipe: `trash:${edge.target}` },
        };
      }),
    };
    const invalidNodes = value.nodes.filter(
        (n: BoardNode) => !(
          typeof n.id === "string" &&
          (n.type === "factoryLink" ||
            n.type === "machine" ||
            n.type === "vein" ||
            n.type === "buffer" ||
            n.type === "plant" ||
            n.type === "oil" ||
            n.type === "tank" ||
            n.type === "power" ||
            n.type === "water" ||
            n.type === "pack" ||
            n.type === "trash" ||
            n.type === "chest" ||
            n.type === "loot" ||
            n.type === "assembler" ||
            n.type === "ae" || n.type === "annotation" || n.type === "group-frame") &&
          (n.board === undefined || typeof n.board === "string") &&
          (n.groupId === undefined || typeof n.groupId === "string") &&
          typeof n.data?.title === "string" && validProductionMeter(n.productionMeter) &&
          ((n.type !== "machine" && n.type !== "plant" && n.type !== "water" && n.type !== "chest" && n.type !== "trash") || validMachinePayments(n.data.paidDevices)) &&
          (n.type !== "machine" || (validMachinePayments(n.data.paidParts) &&
            (n.data.paidStructureCopies === undefined || (Number.isSafeInteger(n.data.paidStructureCopies) &&
              n.data.paidStructureCopies >= 0 && n.data.paidStructureCopies < (n.data.aePatterns?.copies ?? 1))) &&
            (n.data.structureStack === undefined || (n.data.structureStack &&
              Number.isSafeInteger(n.data.structureStack.copies) && n.data.structureStack.copies >= 1 &&
              n.data.structureStack.copies + (n.data.aePatterns?.copies ?? 1) <= MAX_MACHINE_COPIES &&
              !!n.data.structureStack.paid && validMachinePayments(n.data.structureStack.paid))))) &&
          (n.type !== "machine" || n.data.spatialBuild === undefined ||
            (n.data.sharedStructureError === true
              ? !!n.data.spatialBuild.group && n.data.nonRecipePaused === true && !n.data.pendingConstruction &&
                validSpatialBuild(n.data.spatialBuild, n.data.machineItemId, true)
              : n.data.sharedStructureError === undefined &&
                validSavedSpatial(n.data.spatialBuild, n.data.pendingConstruction, n.data.machineItemId, reuseCompletedStructures))) &&
          (n.type === "annotation" ? validAnnotation(n.data.annotation, n.id)
            : n.type === "group-frame" ? validColorTag(n.data.color) && typeof n.data.collapsed === "boolean" &&
              Number.isFinite(n.data.width) && n.data.width >= groupMinimum.width &&
              Number.isFinite(n.data.height) && n.data.height >= groupMinimum.height
            : n.type === "factoryLink" ? validFactoryLink(n.data) : n.type === "machine"
            ? (n.data.machineItemId === undefined || typeof n.data.machineItemId === "string") &&
              (n.data.drawerExclusions === undefined || (n.data.machineItemId === DRAWER_MANAGER_ITEM &&
                Array.isArray(n.data.drawerExclusions) && n.data.drawerExclusions.every((id) => typeof id === "string"))) &&
              (n.data.stationAccess === undefined || (isCraftingStation(n.data.machineItemId) && validStationAccess(n.data.stationAccess))) &&
              (n.data.stationWiresHidden === undefined || (isCraftingStation(n.data.machineItemId) && typeof n.data.stationWiresHidden === "boolean")) &&
              (n.data.rcTank === undefined || validRcTank(n.data.rcTank, n.data.machineItemId)) &&
              (n.data.steamBuffer === undefined || (isSteamConsumer(n.data.machineItemId) &&
                Number.isSafeInteger(n.data.steamBuffer) && n.data.steamBuffer >= 0)) &&
              (n.data.netherPortal === undefined || (isPortalItem(n.data.machineItemId) && ["pending", "built"].includes(n.data.netherPortal))) &&
              (n.data.smeltery === undefined || (smelteryKind(n.data.machineItemId) === "furnace" && validSmelteryState(n.data.smeltery))) &&
              (n.data.cauldron === undefined || (n.data.machineItemId === CAULDRON_ITEM && validCauldronFill(n.data.cauldron))) &&
              (n.data.vendingSlots === undefined || (n.data.machineItemId === VENDING_ITEM && validVendingSlots(n.data.vendingSlots))) &&
              (n.data.dryingRack === undefined || (isDryingRack(n.data.machineItemId) && validDryingRack(n.data.dryingRack))) &&
              (n.data.caster === undefined || (["table", "basin"].includes(smelteryKind(n.data.machineItemId) ?? "") && validCastingState(n.data.caster))) &&
              (n.data.blastCoilId === undefined || (n.data.machineItemId === EBF_ITEM &&
                !n.data.pendingConstruction && typeof n.data.blastCoilId === "string" && isBlastCoil(n.data.blastCoilId))) &&
              (n.data.constructionQuantities === undefined || validQuantities(n.data.machineItemId,n.data.constructionQuantities,n.data.importedCopies)) &&
              (n.data.installedStructure === undefined || (!n.data.pendingConstruction &&
                validInstalledStructure(n.data.installedStructure, n.data.machineItemId))) &&
              (n.data.timeVialBoost === undefined || validTimeVialBoost(n.data.timeVialBoost)) &&
              (n.data.nonRecipePaused === undefined || typeof n.data.nonRecipePaused === "boolean") &&
              (n.data.pinnedSettings === undefined || validMachineSettingPins(n.data.pinnedSettings)) &&
              (n.data.powerShutdown === undefined || (n.data.powerShutdown === true && n.data.nonRecipePaused === true)) &&
              (n.data.nonRecipe === undefined || validNonRecipe(n.data.nonRecipe)) &&
              (n.data.importedTier === undefined || validTier(n.data.importedTier)) &&
              (n.data.awaitingDevice === undefined || (n.data.awaitingDevice === true &&
                typeof n.data.machineItemId === "string" && !!n.data.machineRecipe)) &&
              (n.data.importedCopies === undefined ||
                ((n.data.awaitingDevice || n.data.pendingConstruction) && !!n.data.machineRecipe &&
                  !n.data.aePatterns && Number.isInteger(n.data.importedCopies) &&
                  n.data.importedCopies >= 2 && n.data.importedCopies <= MAX_MACHINE_COPIES)) &&
              (n.data.pendingConstruction === undefined || (
                typeof n.data.machineItemId === "string" &&
                (n.data.spatialBuild || validConstruction(n.data.pendingConstruction, n.data.machineItemId, n.data.importedCopies,
                  n.data.smeltery ? smelteryChoices(n.data.smeltery.layout) : n.data.nonRecipe?.settings,n.data.constructionQuantities)) &&
                !n.data.aePatterns &&
                !n.data.energy && !n.data.furnace && !n.data.nonRecipe && !n.data.debugPower)) &&
              (n.data.cleanroom === undefined || (n.data.machineItemId === CLEANROOM && validCleanroom(n.data.cleanroom))) &&
              (n.data.launchFuel === undefined || (isLaunchPad(n.data.machineItemId) && validLaunchFuel(n.data.launchFuel))) &&
              (n.data.launchRocket === undefined || (isLaunchPad(n.data.machineItemId) && n.data.launchRocket?.count === 1 &&
                typeof n.data.launchRocket.resource?.id === "string" && mountedRocketTier(n.data.launchRocket) > 0)) &&
              (n.data.boiler === undefined || validBoiler(n.data.boiler)) &&
              (n.data.boilerFuel === undefined ||
                ((n.data.boilerFuel as { kind?: unknown }).kind === "liquid" ||
                  (n.data.boilerFuel as { kind?: unknown }).kind === "solid") &&
                  typeof (n.data.boilerFuel as { key?: unknown }).key === "string") &&
              (n.data.liquidAirHatch === undefined || n.data.liquidAirHatch === true) &&
              (n.data.debugTuning === undefined || validMachineTuning(n.data.debugTuning, n.data.machineItemId)) &&
              (n.data.energy === undefined ||
                ((isElectricMachine(n.data.machineItemId) || n.data.machineItemId === CLEANROOM || isLaunchPad(n.data.machineItemId) || !!n.data.nonRecipe) &&
                  validEnergy(n.data.energy))) &&
              (n.data.powerDevice === undefined ||
                (validPowerDevice(n.data.powerDevice, n.data.machineItemId, n.data.aePatterns?.copies) &&
                  n.data.energy === undefined &&
                  n.data.machineRecipe === undefined &&
                  n.data.furnace === undefined)) &&
              (!powerDeviceKind(n.data.machineItemId) || n.data.nonRecipe ||
                (n.data.machineRecipe === undefined &&
                  n.data.energy === undefined &&
                  n.data.furnace === undefined)) &&
              (n.data.debugPower === undefined ||
                (validDebugPower(n.data.debugPower) &&
                  n.data.machineItemId === undefined &&
                  n.data.machineRecipe === undefined &&
                  n.data.energy === undefined &&
                  n.data.powerDevice === undefined &&
                  n.data.furnace === undefined)) &&
              (n.data.machineRecipe === undefined || isMachineRecipeState(n.data.machineRecipe)) &&
              (n.data.virtualCircuit === undefined || validVirtualCircuit(n.data.virtualCircuit)) &&
              (n.data.hatchContents === undefined || (n.data.hatchContents && typeof n.data.hatchContents === "object" &&
                !Array.isArray(n.data.hatchContents) && Object.values(n.data.hatchContents).every((positions) =>
                  positions && typeof positions === "object" && !Array.isArray(positions) &&
                  Object.values(positions).every((amount) => Number.isFinite(amount) && amount >= 0)))) &&
              (n.data.uniqueItemInputs === undefined || typeof n.data.uniqueItemInputs === "boolean") &&
              (n.data.automatic === undefined || (!n.data.sharedRecipes && validAutomaticMachine(n.data.automatic))) &&
              (n.data.sharedRecipes === undefined || (!!n.data.machineRecipe && validSharedRecipes(n.data.sharedRecipes) &&
                [n.data.machineRecipe, ...n.data.sharedRecipes.extra].reduce((sum, state) => sum + (state.processing ? state.processing.reservedCopies ?? 1 : 0), 0) <= (n.data.aePatterns?.copies ?? 1))) &&
              validMachinePatterns(n) &&
              (n.data.furnace === undefined || validFurnace(n.data.furnace))
            : n.type === "vein"
              ? isVeinState(n.data.vein)
              : n.type === "plant"
                ? isPlantState(n.data.plant) && (n.data.breeding === undefined || validBreedingField(n.data.breeding)) &&
                  (n.data.cropManager === undefined || (n.data.breeding === undefined && validCropManager(n.data.cropManager))) &&
                  (n.data.industrialFarm === undefined || (n.data.breeding === undefined &&
                    n.data.cropManager === undefined && validIndustrialFarm(n.data.industrialFarm) &&
                    (!n.data.industrialFarm.structure ||
                      (validSpatialBuild(n.data.industrialFarm.structure, INDUSTRIAL_FARM_ITEM) &&
                       validSpatialProgress(n.data.industrialFarm.structure, undefined, INDUSTRIAL_FARM_ITEM)))))
                : n.type === "oil"
                  ? isOilState(n.data.oil)
                  : n.type === "water"
                    ? isWaterState(n.data.water)
                    : n.type === "pack"
                      ? isPackState(n.data.pack)
                      : n.type === "trash"
                        ? (n.data.kind === undefined || ["item", "fluid", "power"].includes(n.data.kind)) &&
                          (n.data.filter === undefined || validWireFilter(n.data.filter)) &&
                          Number.isFinite(n.data.destroyed) &&
                          n.data.destroyed >= 0 &&
                          (n.data.destroyedEu === undefined ||
                            (Number.isFinite(n.data.destroyedEu) && n.data.destroyedEu >= 0)) &&
                          !!n.data.resources &&
                          typeof n.data.resources === "object" &&
                          Object.values(n.data.resources).every((kind) =>
                            ["item", "fluid", "power"].includes(kind as string),
                          )
                        : n.type === "power"
                          ? typeof n.data.title === "string" &&
                            Number.isInteger(n.data.tier) &&
                            n.data.tier >= 0 &&
                            n.data.tier < 15 &&
                            Number.isFinite(n.data.stored) &&
                            n.data.stored >= 0
                          : n.type === "assembler"
                            ? validAssembler(n.data.assembler)
                          : n.type === "ae"
                            ? validAE(n.data.ae)
                          : n.type === "loot"
                            ? validLootPrizes(n.data.prizes) && Number.isSafeInteger(n.data.expiresAt) && n.data.expiresAt > 0
                          : n.type === "chest"
                            ? validChest(n.data.chestId, n.data.slots) &&
                              (n.data.routing === undefined || validChestRouting(n.data.routing))
                          : n.type === "tank"
                    ? n.data.resource?.kind === "fluid" &&
                      typeof n.data.resource.id === "string" &&
                      Number.isFinite(n.data.count) &&
                      n.data.count >= 0 &&
                      validTankUpgrade(n.data.upgrade) &&
                      (n.data.upgradeSlots === undefined || (Array.isArray(n.data.upgradeSlots) &&
                        n.data.upgradeSlots.length === 5 && n.data.upgradeSlots.every((resource) => resource === null || validTankUpgrade({ resource })))) &&
                      (n.data.voidOverflow === undefined || typeof n.data.voidOverflow === "boolean") &&
                      (typeof n.data.debugUnlimited === "boolean" ||
                        (n.data.debugUnlimited === undefined && n.data.count <= tankCapacity(n.data.upgrade?.resource)))
                    : n.data.resource?.kind === "item" &&
                typeof n.data.resource.id === "string" &&
                Number.isInteger(n.data.count) &&
                n.data.count >= 0 &&
                validBufferUpgrade(n.data.upgrade) && validDrawerUpgrades(n.data.drawerUpgrades) &&
                (n.data.voidOverflow === undefined || typeof n.data.voidOverflow === "boolean") &&
                (typeof n.data.debugUnlimited === "boolean" ||
                  (n.data.debugUnlimited === undefined && n.data.count <= bufferCapacity(n.data)))) &&
          Number.isFinite(n.position?.x) &&
          Number.isFinite(n.position?.y)),
    );
    if (invalidNodes.length && !removeInvalidEntries) {
      reportInvalidNodes?.(invalidNodes);
      return null;
    }
    if (removeInvalidEntries) {
      const invalid = new Set(invalidNodes);
      const retained = value.nodes.filter((node) => !invalid.has(node));
      const retainedIds = new Set(retained.map((node) => node.id));
      value = { ...value, nodes: retained.map((node) => {
        if (node.type !== "ae") return node;
        const ae = node.data.ae;
        return { ...node, data: { ...node.data, ae: { ...ae,
          links: ae.links.filter((link) => retainedIds.has(link.target)),
          orders: ae.orders?.filter((order) =>
            (order.graph?.steps ?? [order]).every((step) => retainedIds.has(step.target))),
        } } };
      }) };
    }
    value = { ...value, nodes: value.nodes.map((node) =>
      node.type === "machine" && smelteryKind(node.data.machineItemId) === "basin" &&
        (node.data.title === "浇铸盆" || node.data.title === "浇筑盆")
        ? { ...node, data: { ...node.data, title: CASTING_BASIN_NAME } } : node) };
    const groupLookup = new Map(value.nodes.map((node) => [node.id, node]));
    value = { ...value, nodes: value.nodes.map((node) => {
      if (!node.groupId) return node;
      const parent = groupLookup.get(node.groupId);
      const ancestors = groupParents(node, groupLookup);
      if (parent && isGroup(parent) && boardId(parent) === boardId(node) && ancestors.length && !ancestors.at(-1)?.groupId) return node;
      return { ...node, groupId: undefined };
    }) };
    value = { ...value, nodes: value.nodes.map((node) => node.type === "machine" &&
      node.data.machineItemId === VENDING_ITEM && !node.data.installedStructure && !node.data.pendingConstruction
      ? { ...node, data: { ...node.data, pendingConstruction: true as const } } : node) };
    // Legacy saves omitted the entire furnace state. Restore ports before callers validate wires.
    value = { ...value, nodes: value.nodes.map((node) => {
      if (node.type !== "machine" || node.data.pendingConstruction || node.data.awaitingDevice ||
          node.data.smeltery || smelteryKind(node.data.machineItemId) !== "furnace") return node;
      const { installedStructure, paidParts } = node.data;
      const drains = paidParts?.[installedStructure?.[DRAIN] ?? DRAIN] ?? 1;
      const tanks = paidParts?.[installedStructure?.[TANK] ?? TANK] ?? 1;
      const height = Math.ceil((drains + tanks + 1) / 12);
      const layout = smelteryLayout({ drains: String(drains), tanks: String(tanks), height: String(height) }, true);
      return { ...node, data: { ...node.data, smeltery: newSmeltery(layout) } };
    }) };
    value = { ...value, nodes: value.nodes.map(node => {
      if(node.type!=="machine" || node.data.pendingConstruction) return node;
      let data=resizeAutomatic(node.data);
      if(data.machineRecipe) data={...data,machineRecipe:bindHatchRecipeLimits(data,data.machineRecipe)};
      if(data.sharedRecipes) data={...data,sharedRecipes:{...data.sharedRecipes,extra:data.sharedRecipes.extra.map(state=>bindHatchRecipeLimits(data,state))}};
      return data===node.data?node:{...node,data};
    }) };
    const owners = factoryOwners(value.nodes);
    const addresses = new Set<string>(), aeTargets = new Set<string>();
    for (const node of value.nodes) {
      if (node.type !== "ae") continue;
      if (addresses.has(node.data.ae.address)) return null;
      addresses.add(node.data.ae.address);
      for (const link of node.data.ae.links) {
        if (aeTargets.has(link.target) || link.target === node.id) return null;
        const target = value.nodes.find((candidate) => candidate.id === link.target);
        if (target && (target.type === "ae" || (target.type === "machine" && target.data.pendingConstruction) || !aeCanvasTarget(target, node.board ?? "main", owners) ||
          !["machine", "pack", "buffer", "chest", "power", "assembler"].includes(target.type))) return null;
        aeTargets.add(link.target);
      }
      for (const order of node.data.ae.orders ?? []) {
        for (const step of order.graph?.steps ?? [order]) {
          const target = value.nodes.find((candidate) => candidate.id === step.target);
          if (!node.data.ae.links.some((link) => link.target === step.target)) return null;
          if ("machine" in step && step.machine) {
            if (target?.type !== "machine" || target.data.aePatterns?.mode !== "ae" ||
              (step.feed?.running ?? 0) > Number.MAX_SAFE_INTEGER) return null;
          } else {
            const group = target?.type === "assembler" ? target.data.assembler.groups[step.group] : undefined;
            if (!group?.host || !group.machines.some(Boolean)) return null;
          }
        }
      }
    }
    if (
      value.edges !== undefined &&
      !removeInvalidEntries && !value.edges.every(
          (edge: Wire) =>
            validWire(edge) && (edge.board === undefined || typeof edge.board === "string"),
        )
    )
      return null;
    if (
      !value.viewport ||
      ![value.viewport.x, value.viewport.y, value.viewport.zoom].every(Number.isFinite) ||
      value.viewport.zoom < 0.05 ||
      value.viewport.zoom > 3 * uiScaleFactor(UI_SCALE_MAX_PERCENT, UI_SCALE_BASE)
    )
      return null;
    return removeInvalidEntries && value.edges
      ? { ...value, edges: value.edges.filter((edge) =>
        validWire(edge) && (edge.board === undefined || typeof edge.board === "string")) }
      : value;
  } catch {
    return null;
  }
}
