import { trashAllows } from "../containers/trash/model";
import { wireResourceAllowed, type WireFilter } from "./wire-filter";
import { STEAM_INPUT, STEAM_RESOURCE, isSteamConsumer, steamBufferCapacity, steamStored, steamRuntime, steamFuelKey } from "../machines/steam-buffer";
import { tankRoom, depositTank, drainTank } from "../machines/rc-tank/model";
import { createHatchTopologyCache, MATERIAL_HATCH_PORT_PREFIX, ownsMaterialInput } from "../machines/construction/hatch-topology";
import { debitMaterialHatch, depositMaterialHatch, independentHatchCount, materialHatchKind, materialHatchOutputs, persistMaterialHatches, reachableSharedOutputs, sharedInputRoom } from "../machines/construction/hatch-runtime";
import { recipeVirtualCircuit } from "../machines/virtual-circuit";
import { autoOutputKind } from "../machines/automatic-drawers";
import { repeatsMachineInput } from "../machines/machine-transfer";
import { isSmelteryDrawerKey } from "../smeltery/ports";
import { bindHatchRecipeLimits, hatchRecipeIssue } from "../machines/construction/hatch-capacity";
import { automaticInputKind, automaticRoom, createAutomaticLookup, depositAutomatic, resizeAutomatic, settleAutomatic, stageAutomatic, takeAutomaticOutput } from "../machines/automatic";
import { advanceCasting, advanceSmeltery, smelteryKind } from "../smeltery/model";
import { depositSmeltery, drainSmeltery, smelteryFluidAvailable, smelteryInputRoom } from "../smeltery/ports";
import { stepBreedingField } from "../agriculture/breeding/core";
import { addFarmItem, advanceIndustrialFarm, farmCapacity, farmFluidCapacity, farmInputCount, farmItemPort } from "../agriculture/breeding/industrial-farm";
import { addCropSupplyFluid, advanceCropManager, cropSupply, cropSupplyCapacity, cropSupplyPotency, isCropFieldWire, toggleCropManager } from "../agriculture/breeding/crop-manager";
import { startPerformance, finishPerformance } from "../../performance/metrics";
import { advanceDryingRack } from "../machines/drying-rack/drying-rack";
import { captureProduction } from "../overview/production-meter";
import { linkCapacity } from "../links/model";
import { machineInputCapacity } from "../machines/liquid-air-hatch";
import { advanceSharedRecipe, machineSection, patchMachineSection } from "../machines/shared-recipes";
import { AUTO_FURNACE_INPUT, FURNACE_OUTPUT, advanceAutomaticFurnace, createFurnaceRecipeLookup, legacyAutomaticInput } from "../machines/furnace/furnace-auto";
import { advanceWithTimeVial } from "../machines/time-vial";
import { electricStatus, stepEnergy } from "../energy/runtime";
import { activeAssemblyDraws, productionEnergy } from "../energy/production-power";
import { stepAE } from "../../ae/networks/runtime";
import { generatorFuelHandle, defaultPowerDevice } from "../energy/power-devices";
import { emptyFurnace } from "../machines/furnace/furnace";
import { steamMachine } from "../machines/steam-machines";
import { advanceTimed } from "../machines/timed";
import { BLAST_FURNACE_ITEM, isFurnace, FURNACE_FUEL_SLOT } from "../machines/furnace/furnace-fuels";
import { machineParallelLimit } from "../energy/machine-behavior";
import { cleanroomCoverage, cleanroomIssue } from "../machines/cleanroom";
import { CLEANROOM } from "../machines/construction/spatial";
import { isElectricMachine, suppliesGlobalPower } from "../energy/model";
import { defaultBoilerState } from "../power/boiler";
import { advanceSourceBuffers, sourceFlows, sourceInputCapacity } from "../power/source-buffers";
import { aeTargetIds, factoryOwners } from "../../ae/networks/factory-links";
import type { BoardNode } from "../board/node-types";
import { chestOutputSlots, defaultChestRouting, takeChestOutput } from "../containers/chests/chest-routing";
import { putInto } from "../containers/chests/chest-transfer";
import { sameItem } from "../../inventory/model";
import { isAccessWire, matches, portId, readPort, wireStillFits, type ResourcePort, type Wire } from "./model";
import { advanceManualVein, manualVeinJob } from "../resource-cards/veins/manual-vein";
import type { Expedition } from "../../exploration/world/world";
import { advanceVeinMining, selectedVeinOre, veinOreEnabled, VEIN_MERGED_OUTPUT, type VeinState } from "../resource-cards/veins/vein-core";
import { advancePlantHarvest } from "../agriculture/plant-core";
import { advanceOil, oilFluidBuffer, setOilFluidBuffer, type OilState } from "../resource-cards/oil/oil-core";
import { advanceWater } from "../resource-cards/water/water-core";
import { advancePack, flowKey, MAIN_BOARD, packCapacity, packOutputSeconds, packedMachineRate } from "../packs/pack-core";
import { tankCountAfterDeposit, tankInputRoom } from "../containers/fluids/tank-upgrades";
import { bufferCountAfterDeposit, bufferInputRoom } from "./buffer-upgrades";

/** How much of a wire's source resource sits in the upstream card. */
function availableFrom(node: BoardNode, port: { key: string; resource: { kind: string; id: string } }): number {
  if (node.type === "factoryLink") return node.data.outputs[port.key]?.count ?? 0;
  if (node.type === "chest") return node.data.slots[Number(port.key)]?.count ?? 0;
  if (node.type === "vein") return node.data.vein.buffer[port.key] ?? 0;
  if (node.type === "plant" && node.data.industrialFarm) return node.data.industrialFarm.outputs[port.key]?.count ?? 0;
  if (node.type === "plant") return node.data.cropManager
    ? node.data.cropManager.outputs[port.key]?.count ?? 0 : node.data.plant.buffer[port.key] ?? 0;
  if (node.type === "oil") return oilFluidBuffer(node.data.oil, port.key);
  if (node.type === "water") return node.data.water.buffer;
  if (node.type === "pack")
    return node.data.pack.outputs[flowKey(port.resource.kind, port.key)] ?? 0;
  if (node.type === "tank" || node.type === "buffer") return node.data.debugUnlimited ? Infinity : node.data.count;
  if (node.type === "machine") {
    if (node.data.rcTank) return node.data.rcTank.count;
    if (node.data.automatic && Object.hasOwn(node.data.automatic.outputs, port.key)) return node.data.automatic.outputs[port.key].count;
    if (node.data.smeltery) return smelteryFluidAvailable(node, port.resource.id);
    if (node.data.caster) return node.data.caster.output?.count ?? 0;
    if (node.data.boiler) return node.data.boiler.outputs[port.key] ?? 0;
    if (node.data.powerDevice?.kind === "generator") return node.data.powerDevice.emptyCount;
    const section = machineSection(node.data, port.key);
    return section.state?.outputs[section.key] ?? 0;
  }
  return 0;
}
function transportSource(from: BoardNode, handle: string | null | undefined, to: BoardNode, target: ResourcePort | undefined, resolvePort = readPort, filter?: WireFilter) {
  const port = resolvePort(from, handle);
  if (!port || port.unassignedDrawer || (to.type !== "trash" && !target)) return;
  if (to.type === "machine" && target?.key === AUTO_FURNACE_INPUT &&
    (!to.data.furnace?.autoRecipe || legacyAutomaticInput(to.data.machineRecipe))) return;
  const itemPort = target && farmItemPort(target.key);
  const farm = to.type === "plant" && itemPort ? to.data.industrialFarm : undefined;
  const accepted = (resource: ResourcePort["resource"]) =>
    ((resource.kind !== "item" && resource.kind !== "fluid") || wireResourceAllowed(filter, resource.id, resource.kind)) &&
    (to.type === "trash" ? trashAllows(to.data, resource) : (target?.recipe.startsWith("rc-tank:") || target?.unassignedDrawer || target?.key.startsWith(MATERIAL_HATCH_PORT_PREFIX)
      ? target.resource.kind === resource.kind : matches(target!.resource, resource))) &&
    (to.type !== "machine" || !target || target.key.startsWith(MATERIAL_HATCH_PORT_PREFIX) || !repeatsMachineInput(to.data, target.key, resource)) &&
    (to.type !== "machine" || !to.data.automatic || !target || !automaticInputKind(target.key) || automaticRoom(to.data.automatic, resource, to.data.uniqueItemInputs) > 0) &&
    (to.type !== "machine" || !smelteryKind(to.data.machineItemId) || !!target && smelteryInputRoom(to, target.key, resource) > 0) &&
    (to.type !== "machine" || !to.data.rcTank || tankRoom(to, resource) > 0) &&
    (!farm || !itemPort || !!addFarmItem(farm, itemPort, { resource, count: 1 }));
  if (from.type === "machine" && from.data.automatic && autoOutputKind(port.key)) {
    const kind = autoOutputKind(port.key);
    for (const [key, stack] of Object.entries(from.data.automatic.outputs)) {
      const resource = { ...stack.resource, amount: 1 };
      if (stack.count > 0 && resource.kind === kind && accepted(resource)) return { ...port, key, resource };
    }
    return;
  }
  if (from.type === "vein") {
    const vein = from.data.vein;
    if (!vein.merged) return port.key !== VEIN_MERGED_OUTPUT && veinOreEnabled(vein, port.key) &&
      accepted(port.resource) ? port : undefined;
    if (to.type === "buffer" && bufferInputRoom(to.data) <= 0) return;
    const selected = selectedVeinOre(vein);
    for (const [key, count] of Object.entries(vein.buffer)) {
      if (count <= 0 || !veinOreEnabled(vein, key) || (selected && selected !== key)) continue;
      const resource = { ...port.resource, id: key };
      if (accepted(resource) && (to.type !== "chest" ||
          to.data.slots.some((slot) => !slot || (slot.count < 64 && sameItem(slot, { resource, count: 1 }))))) return { ...port, key, resource };
    }
    return;
  }
  if (from.type !== "chest")
    return port.resource.id !== FURNACE_OUTPUT && accepted(port.resource) ? port : undefined;
  const section = to.type === "machine" && target ? machineSection(to.data, target.key) : undefined;
  const queued = to.type === "machine" && target
    ? target.key === AUTO_FURNACE_INPUT ? to.data.furnace?.autoInput?.resource
      : target.key === FURNACE_FUEL_SLOT ? to.data.furnace?.fuel?.resource
      : section?.state?.inputItems?.[section.key]
    : undefined;
  for (const index of chestOutputSlots(from.data.slots, from.data.routing?.lastOutput)) {
    const stack = from.data.slots[index]!;
    if ((target?.unassignedDrawer || (to.type === "machine" && to.data.automatic)) && (stack.chargeEU || stack.wear)) continue;
    const resource = { ...stack.resource, amount: 1 };
    if (accepted(resource) && (!queued || queued.id === resource.id) && (to.type !== "chest" || to.data.slots.some((slot) =>
      !slot || (slot.resource.id === resource.id && !slot.chargeEU && slot.count < 64))))
      return { ...port, key: String(index), resource };
  }
}
function takeFrom(
  node: BoardNode,
  port: { key: string; resource: { kind: string; id: string } },
  amount: number,
): BoardNode | undefined {
  if (node.type === "oil") return { ...node, data: { ...node.data,
    oil: setOilFluidBuffer(node.data.oil, port.key, oilFluidBuffer(node.data.oil, port.key) - amount) } };
  if (node.type === "water") return { ...node, data: { ...node.data, water: { ...node.data.water, buffer: node.data.water.buffer - amount } } };
  if (node.type === "vein")
    return {
      ...node,
      data: {
        ...node.data,
        vein: { ...node.data.vein, buffer: { ...node.data.vein.buffer, [port.key]: (node.data.vein.buffer[port.key] ?? 0) - amount } },
      },
    };
  if (node.type === "plant" && node.data.industrialFarm) {
    const farm = node.data.industrialFarm, slot = farm.outputs[port.key];
    if (!slot) return node;
    return { ...node, data: { ...node.data, industrialFarm: { ...farm,
      outputs: { ...farm.outputs, [port.key]: { ...slot, count: slot.count - amount } },
    } } };
  }
  if (node.type === "plant" && node.data.cropManager) {
    const manager = node.data.cropManager, slot = manager.outputs[port.key];
    if (!slot) return;
    return { ...node, data: { ...node.data, cropManager: { ...manager,
      outputs: { ...manager.outputs, [port.key]: { ...slot, count: slot.count - amount } },
    } } };
  }
  if (node.type === "plant")
    return {
      ...node,
      data: {
        ...node.data,
        plant: { ...node.data.plant, buffer: { ...node.data.plant.buffer, [port.key]: (node.data.plant.buffer[port.key] ?? 0) - amount } },
      },
    };
  if (node.type === "chest") {
    return { ...node, data: { ...node.data, slots: takeChestOutput(node.data.slots, Number(port.key), amount),
      routing: { ...defaultChestRouting, lastOutput: port.resource.id } } };
  }
  if (node.type === "factoryLink") {
    const slot = node.data.outputs[port.key];
    if (!slot) return;
    return { ...node, data: { ...node.data, outputs: { ...node.data.outputs, [port.key]: { ...slot, count: slot.count - amount } } } };
  }
  if (node.type === "tank" || node.type === "buffer")
    return { ...node, data: { ...node.data, count: node.data.debugUnlimited ? node.data.count : node.data.count - amount } };
  if (node.type === "pack")
    return {
      ...node,
      data: {
        ...node.data,
        pack: {
          ...node.data.pack,
          outputs: {
            ...node.data.pack.outputs,
            [flowKey(port.resource.kind, port.key)]:
              (node.data.pack.outputs[flowKey(port.resource.kind, port.key)] ?? 0) - amount,
          },
        },
      },
    };
  if (node.type === "machine") {
    if (node.data.rcTank) return drainTank(node, amount);
    if (node.data.automatic && Object.hasOwn(node.data.automatic.outputs, port.key))
      return { ...node, data: { ...node.data, automatic: takeAutomaticOutput(node.data.automatic, port.key, amount) } };
    if (node.data.powerDevice?.kind === "generator") return { ...node, data: { ...node.data,
      powerDevice: { ...node.data.powerDevice, emptyCount: node.data.powerDevice.emptyCount - amount } } };
    if (node.data.smeltery) return drainSmeltery(node, port.resource.id, amount);
    if (node.data.caster) {
      const output = node.data.caster.output;
      if (!output || output.count < amount) return;
      return { ...node, data: { ...node.data, caster: { ...node.data.caster,
        output: output.count === amount ? undefined : { ...output, count: output.count - amount } } } };
    }
    if (node.data.boiler)
      return {
        ...node,
        data: {
          ...node.data,
          boiler: {
            ...node.data.boiler,
            outputs: {
              ...node.data.boiler.outputs,
              [port.key]: (node.data.boiler.outputs[port.key] ?? 0) - amount,
            },
          },
        },
      };
    const { index, key, state } = machineSection(node.data, port.key);
    if (state) return {
      ...node,
      data: patchMachineSection(node.data, index, {
        ...state, outputs: { ...state.outputs, [key]: (state.outputs[key] ?? 0) - amount },
      }),
    };
  }
  return undefined;
}
/** An output wired to storage must have somewhere to send its next complete batch. */
type TransportWorld = { nodes: BoardNode[]; edges: Wire[]; expedition?: Expedition;
  boundFluid?: (oil: OilState, dt: number) => OilState;
  boundMining?: (vein: VeinState, dt: number, manual?: (state: VeinState, eligibleStock?: Record<string, number>) => VeinState) => VeinState };

export type TransportCheckpoint = {
  credit: Map<string, number>;
  aeCredit: Map<string, number>;
  energyRemainder: number;
  energyPhase?: number;
  turn: number;
};

export function createTransportStepper(request = fetch) {
  const automaticLookup = createAutomaticLookup(request);
  const resolveHatches = createHatchTopologyCache();
  let previousCores: Extract<BoardNode, { type: "ae" }>[] = [];
  let linked = new Set<string>();
  let previousOwners: Extract<BoardNode, { type: "pack" }>[] = [];
  let owners = factoryOwners([]);
  let previousEdges: Wire[] | undefined;
  let materialEdges: Wire[] = [];
  let cropLinks = new Map<string, Set<string>>();
  let previousOperational = new Set<string>();
  let edges: Wire[] = [];
  const furnaceRecipes = createFurnaceRecipeLookup(request);
  const blastRecipes = createFurnaceRecipeLookup(request, BLAST_FURNACE_ITEM);
  const credit = new Map<string, number>();
  const aeCredit = new Map<string, number>();
  let energyRemainder = 0;
  let energyPhase = 0;
  let turn = 0;
  return {
    checkpoint(): TransportCheckpoint {
      return { credit: new Map(credit), aeCredit: new Map(aeCredit), energyRemainder, energyPhase, turn };
    },
    restore(state: TransportCheckpoint) {
      credit.clear();
      aeCredit.clear();
      for (const [key, amount] of state.credit) credit.set(key, amount);
      for (const [key, amount] of state.aeCredit) aeCredit.set(key, amount);
      energyRemainder = state.energyRemainder;
      energyPhase = state.energyPhase ?? 0;
      turn = state.turn;
    },
    pause() {
      energyRemainder = 0;
      aeCredit.clear();
    },
    step(world: TransportWorld, dt: number, activeBoard = MAIN_BOARD, background = false): BoardNode[] {
      if (!dt) return world.nodes;
      const performanceStart = startPerformance();
      let mined = false;
      energyRemainder += dt * 20;
      const energyTicks = Math.floor(energyRemainder + 1e-9);
      energyRemainder = Math.max(0, energyRemainder - energyTicks);
      const cores = world.nodes.filter((node): node is Extract<BoardNode, { type: "ae" }> => node.type === "ae");
      if (cores.length !== previousCores.length || cores.some((node, i) =>
        node.id !== previousCores[i].id || node.data.ae.links !== previousCores[i].data.ae.links)) {
        linked = aeTargetIds(cores);
        previousCores = cores;
      }
      const packs = world.nodes.filter((node): node is Extract<BoardNode, { type: "pack" }> => node.type === "pack");
      if (packs.length !== previousOwners.length || packs.some((node, i) =>
        node.id !== previousOwners[i].id || node.board !== previousOwners[i].board ||
        node.data.pack.boardId !== previousOwners[i].data.pack.boardId)) {
        owners = factoryOwners(packs);
        previousOwners = packs;
      }
      const live = new Set(world.nodes.filter((node) =>
        (node.board ?? MAIN_BOARD) === activeBoard || node.type === "ae" ||
        linked.has(node.id) || node.type === "power",
      ).map((node) => node.id));
      const openFactories = new Set<string>();
      const addOwners = (board: string | undefined, found?: Set<string>) => {
        const seen = new Set<string>();
        while (board && !seen.has(board)) {
          seen.add(board);
          const owner = owners.get(board);
          if (!owner) break;
          live.add(owner.id);
          found?.add(owner.id);
          board = owner.board;
        }
      };
      addOwners(activeBoard, openFactories);
      for (const node of world.nodes) if (live.has(node.id)) addOwners(node.board);
      const operational = (node: BoardNode) => live.has(node.id) &&
        (node.type !== "machine" || (!node.data.awaitingDevice && !node.data.pendingConstruction));
      let resized = false;
      const originalNodes = world.nodes.filter(operational).map((node) => {
        if (node.type !== "machine") return node;
        let data = resizeAutomatic(node.data);
        if (!data.automatic && data.aePatterns?.mode !== "ae" && data.machineRecipe) {
          const attach = (state: NonNullable<typeof data.machineRecipe>) => {
            const current = data.sharedRecipes ? state.virtualCircuit ?? data.virtualCircuit : data.virtualCircuit;
            const virtualCircuit = recipeVirtualCircuit(data.machineItemId ?? "", state.recipe, current) ?? current;
            return bindHatchRecipeLimits(data,state.virtualCircuit === virtualCircuit ? state : { ...state, virtualCircuit });
          };
          const machineRecipe = attach(data.machineRecipe);
          const shared = data.sharedRecipes;
          const extra = shared?.extra.map(attach);
          if (machineRecipe !== data.machineRecipe || extra?.some((state, i) => state !== shared!.extra[i]))
            data = { ...data, machineRecipe, sharedRecipes: shared && extra ? { ...shared, extra } : shared };
        }
        if (data === node.data) return node;
        resized = true;
        return { ...node, data };
      });
      const operationalIds = new Set(originalNodes.map((node) => node.id));
      const changedEdges = previousEdges !== world.edges;
      if (changedEdges) {
        previousEdges = world.edges;
        cropLinks = new Map();
        materialEdges = [];
        for (const edge of world.edges) {
          if (isCropFieldWire(edge)) {
            const list = cropLinks.get(edge.source) ?? new Set<string>();
            list.add(edge.target);
            cropLinks.set(edge.source, list);
          } else if (!isAccessWire(edge)) materialEdges.push(edge);
        }
      }
      if (changedEdges || operationalIds.size !== previousOperational.size ||
          [...operationalIds].some((id) => !previousOperational.has(id))) {
        previousOperational = operationalIds;
        edges = materialEdges.filter((edge) => operationalIds.has(edge.source) && operationalIds.has(edge.target));
      }
      const lockedFields = new Set<string>();
      for (const node of world.nodes) if (node.type === "plant" && node.data.cropManager?.running) {
        const linked = cropLinks.get(node.id);
        if (linked?.size === node.data.cropManager.fields.length &&
          node.data.cropManager.fields.every((id) => linked.has(id)))
          for (const id of linked) lockedFields.add(id);
      }
      const aeStart = startPerformance();
      const staged = new Map<string, NonNullable<ReturnType<typeof stageAutomatic>>>();
      const aeNodes = stepAE(originalNodes, aeCredit, dt, furnaceRecipes, cores);
      const hatchGroups = resolveHatches(aeNodes);
      const cleanCoverage = aeNodes.some((node) => node.type === "machine" && node.data.machineItemId === CLEANROOM)
        ? cleanroomCoverage(aeNodes) : undefined;
      const stagedNodes = aeNodes.map((node) => {
        if (node.type !== "machine" || !node.data.automatic) return node;
        const electricity = isElectricMachine(node.data.machineItemId);
        if (electricity && hatchGroups.rows.has(node.id)) return node;
        const energy = electricity ? productionEnergy(node.data) : undefined;
        const copies = node.data.aePatterns?.copies ?? 1;
        const next = stageAutomatic(node.data, automaticLookup,
          (runtime) => {
            if (cleanroomIssue(runtime.recipe, cleanCoverage?.get(node.id))) return false;
            if (!energy) return runtime.recipe.durationTicks > 0 && runtime.recipe.outputs.length > 0;
            const status = electricStatus(runtime, energy, node.data.machineItemId, node.data.blastCoilId, copies, node.data.liquidAirHatch);
            return status === "正在加工" || status === "缺电暂停";
          },
          (runtime) => energy ? machineParallelLimit(node.data.machineItemId, energy.tier, copies,
            runtime.recipe, energy, node.data.blastCoilId) : copies * Number(runtime.recipe.metadata?.steamParallel ?? 1));
        if (!next) return node;
        staged.set(node.id, next);
        return { ...node, data: next.data };
      });
      const suppliedNodes = staged.size ? stagedNodes : aeNodes;
      finishPerformance("ae", aeStart);
      const energyStart = startPerformance();
      const globalSupply = world.nodes.some((node) => node.type === "machine" &&
        !node.data.awaitingDevice && !node.data.pendingConstruction && suppliesGlobalPower(node.data.debugPower));
      const poweredNodes = stepEnergy(suppliedNodes, edges, energyTicks, turn,
        activeAssemblyDraws(suppliedNodes), !background, globalSupply,
        staged.size ? new Map([...staged].map(([id, state]) => [id, state.canFinish])) : undefined,
        automaticLookup, resolveHatches, energyPhase);
      energyPhase = (energyPhase + energyTicks) % 20;
      finishPerformance("energy", energyStart);
      mined = resized || poweredNodes !== originalNodes;
      const localChanges = new Map<string, BoardNode>();
      const byBoard = new Map<string, BoardNode[]>();
      for (const node of world.nodes) {
        const board = node.board ?? MAIN_BOARD;
        const list = byBoard.get(board) ?? [];
        list.push(node);
        byBoard.set(board, list);
      }
      const nodes = poweredNodes.map((original) => advanceWithTimeVial(original,
        original.type === "machine" ? original.data.timeVialBoost : undefined,
        (node) => captureProduction(node, () => {
          if (node.type === "machine" && node.data.aePatterns?.mode === "ae") return node;
          if (node.type === "machine" && !node.data.pendingConstruction && !node.data.awaitingDevice) {
            if (node.data.dryingRack) {
              const dryingRack = advanceDryingRack(node.data.dryingRack, dt);
              if (dryingRack === node.data.dryingRack) return node;
              mined = true;
              return { ...node, data: { ...node.data, dryingRack } };
            }
            const kind = smelteryKind(node.data.machineItemId);
            if (kind === "furnace" && node.data.smeltery) {
              const smeltery = advanceSmeltery(node.data.smeltery, dt);
              if (smeltery === node.data.smeltery) return node;
              mined = true;
              return { ...node, data: { ...node.data, smeltery } };
            }
            if ((kind === "table" || kind === "basin") && node.data.caster) {
              const caster = advanceCasting(kind, node.data.caster, dt);
              if (caster === node.data.caster) return node;
              mined = true;
              return { ...node, data: { ...node.data, caster } };
            }
          }
          if (node.type === "machine" && isFurnace(node.data.machineItemId)) {
            const currentHeat = node.data.furnace ?? emptyFurnace();
            const itemId = node.data.machineItemId;
            const lookup = itemId === BLAST_FURNACE_ITEM ? blastRecipes : furnaceRecipes;
            const advanced = advanceAutomaticFurnace(node.data.machineRecipe, currentHeat, lookup, dt, node.data.aePatterns?.copies, itemId);
            if (advanced.state === node.data.machineRecipe && advanced.furnace === currentHeat)
              return node;
            mined = true;
            return {
              ...node,
              data: { ...node.data, machineRecipe: advanced.state, furnace: advanced.furnace },
            };
          }
          // Coke ovens, bricked blast furnaces and the like work on the recipe's own duration, with no power port.
          if (
            node.type === "machine" &&
            !isFurnace(node.data.machineItemId) &&
            !isElectricMachine(node.data.machineItemId) &&
            !node.data.powerDevice &&
            !node.data.debugPower &&
            (!node.data.automatic || staged.has(node.id))
          ) {
            const steam = steamMachine(node.data.machineItemId);
            const stopping = !!node.data.nonRecipePaused && !!node.data.machineItemId?.startsWith("gregtech:");
            let stored = steamStored(node.data);
            const auto = staged.has(node.id);
            const result = advanceSharedRecipe(node.data, (runtime, _index, copies) => {
              const hatchIssue = runtime && hatchRecipeIssue(node.data, runtime.recipe, runtime);
              if (((stopping || hatchIssue) && !runtime?.processing) ||
                  (steam && steam.pressure !== "pump" && !runtime?.recipe.metadata?.steamFuelPerTick)) return { runtime };
              const fuel = !auto && steamFuelKey(runtime);
              const supplied = fuel ? steamRuntime(runtime, stored) : runtime;
              const advanced = advanceTimed(supplied, dt, Math.random, copies,
                stopping || !!hatchIssue || !!node.data.sharedRecipes || auto, node.data.liquidAirHatch, staged.get(node.id)?.canFinish);
              if (!fuel || !advanced) return { runtime: advanced };
              stored = advanced.inputs[fuel] ?? 0;
              return { runtime: advanced === supplied ? runtime : steamRuntime(advanced, 0) };
            }, state => Math.ceil((state.processing?.batches ?? 1) / Math.max(1, Number(state.recipe.metadata?.steamParallel ?? 1))));
            const data = !auto && stored !== steamStored(node.data) ? { ...result.data, steamBuffer: stored } : result.data;
            if (data === node.data) return node;
            mined = true;
            return { ...node, data };
          }
          if (node.type === "plant") {
            if (node.data.industrialFarm) {
              const industrialFarm = advanceIndustrialFarm(node.data.industrialFarm, dt);
              if (industrialFarm === node.data.industrialFarm) return node;
              mined = true;
              return { ...node, data: { ...node.data, industrialFarm } };
            }
            if (node.data.cropManager) {
              let manager = node.data.cropManager;
              if (manager.running && manager.drawProfile === undefined) {
                const off = { ...manager, running: false };
                const refreshed = toggleCropManager({ ...node, data: { ...node.data, cropManager: off } },
                  world.edges, (id) => world.nodes.find((entry) => entry.id === id));
                manager = typeof refreshed === "string" ? off : refreshed;
              }
              const cropManager = advanceCropManager(manager, dt, cropLinks.get(node.id));
              if (cropManager === node.data.cropManager) return node;
              mined = true;
              return { ...node, data: { ...node.data, cropManager } };
            }
            if (node.data.breeding) {
              if (lockedFields.has(node.id)) return node;
              const breeding = stepBreedingField(node.data.breeding, dt);
              if (breeding === node.data.breeding) return node;
              mined = true;
              return { ...node, data: { ...node.data, breeding } };
            }
            const plant = advancePlantHarvest(node.data.plant, dt, Math.random);
            if (plant === node.data.plant) return node;
            mined = true;
            return { ...node, data: { ...node.data, plant } };
          }
          if (node.type === "oil") {
            const oil = node.data.oil.field && !node.data.oil.field.detached ? world.boundFluid?.(node.data.oil, dt) ?? node.data.oil
              : advanceOil(node.data.oil, dt);
            if (oil === node.data.oil) return node;
            mined = true;
            return { ...node, data: { ...node.data, oil } };
          }
          if (node.type === "water") {
            const water = advanceWater(node.data.water, dt);
            if (water === node.data.water) return node;
            mined = true;
            return { ...node, data: { ...node.data, water } };
          }
          if (node.type === "pack") {
            if (openFactories.has(node.id) || ((node.board ?? MAIN_BOARD) !== activeBoard && !linked.has(node.id))) return node;
            const seconds = packOutputSeconds(node.data.pack, dt);
            if (seconds <= 0) return node;
            // A collapsed factory's abstract machines spend their own stored EU before the shared buffer.
            let remaining = Math.max(0, (node.data.pack.simulation ?? node.data.pack).euT * 20 * seconds);
            const debits = new Map<string, BoardNode>();
            const visited = new Set<string>();
            const collectLocal = (board: string) => {
              if (visited.has(board)) return;
              visited.add(board);
              for (const device of byBoard.get(board) ?? []) {
                if (!remaining) break;
                if (device.type === "pack" && !linked.has(device.id)) collectLocal(device.data.pack.boardId);
                if (live.has(device.id) || device.type !== "machine" || !device.data.energy?.stored) continue;
                const energy = productionEnergy(device.data);
                const eut = packedMachineRate(device.data)?.eut ?? 0;
                const debit = Math.min(remaining, energy.stored, eut * 20 * seconds);
                if (!debit) continue;
                debits.set(device.id, { ...device, data: { ...device.data, energy: { ...energy, stored: energy.stored - debit } } });
                remaining -= debit;
              }
            };
            if (remaining) collectLocal(node.data.pack.boardId);
            const credit = Math.max(0, (node.data.pack.simulation ?? node.data.pack).euT * 20 * seconds) - remaining;
            const pack = advancePack(node.data.pack, seconds, credit);
            if (pack !== node.data.pack)
              for (const [id, update] of debits) localChanges.set(id, update);
            if (pack === node.data.pack) return node;
            mined = true;
            return { ...node, data: { ...node.data, pack } };
          }
          if (node.type !== "vein") return node;
          const manual = manualVeinJob()?.id === node.id
            ? (state: VeinState, eligibleStock?: Record<string, number>) =>
                advanceManualVein(node.id, state, dt, world.expedition, eligibleStock)
            : undefined;
          const vein = node.data.vein.binding
            ? world.boundMining?.(node.data.vein, dt, manual) ?? node.data.vein
            : advanceVeinMining(node.data.vein, dt, Math.random);
          const next = !node.data.vein.binding && manual ? manual(vein) : vein;
          if (next === node.data.vein) return node;
          mined = true;
          return { ...node, data: { ...node.data, vein: next } };
        }))),
        byId = new Map(nodes.map((node) => {
          const prepared = staged.get(node.id);
          if (node.type === "machine" && prepared) return [node.id, { ...node, data: settleAutomatic(node.data, prepared) }] as const;
          return [node.id, node] as const;
        }));
      let changed = mined;
      for (const [id, node] of byId) {
        if (node.type !== "machine") continue;
        const next = advanceWithTimeVial(node, node.data.timeVialBoost, (current) => advanceSourceBuffers(current, dt));
        if (next === node) continue;
        byId.set(id, next);
        changed = true;
      }
      const sharedHatches = resolveHatches(nodes);
      const active = new Set(edges.map((edge) => edge.id));
      for (const id of credit.keys()) if (!active.has(id)) credit.delete(id);
      const mergedEdges = edges.filter((edge) => {
        const source = byId.get(edge.source);
        return source?.type === "vein" && source.data.vein.merged;
      });
      const mergedIds = new Set(mergedEdges.map((edge) => edge.id));
      const mergedClaimed = new Set<string>();
      // Each immutable node version gets one lookup per handle. A transfer that
      // changes a node installs a new version in byId and cannot reuse stale ports.
      const portCache = new WeakMap<BoardNode, Map<string, ResourcePort | undefined>>();
      const resolvePort: typeof readPort = (node, handle) => {
        if (!node || !handle) return;
        let ports = portCache.get(node);
        if (!ports) portCache.set(node, ports = new Map());
        if (!ports.has(handle)) ports.set(handle, readPort(node, handle));
        return ports.get(handle);
      };
      for (let n = 0; n < mergedEdges.length + edges.length; n++) {
        const priority = n < mergedEdges.length;
        const edge = priority ? mergedEdges[n] : edges[(n - mergedEdges.length + turn) % edges.length];
        if ((!priority && mergedIds.has(edge.id)) || (priority && mergedClaimed.has(edge.source))) continue;
        const claimOutput = () => { if (priority) mergedClaimed.add(edge.source); };
        if (edge.data?.paused || !edge.data?.rate || !wireStillFits(edge, (id) => byId.get(id), resolvePort)) {
          credit.delete(edge.id);
          continue;
        }
        let from = byId.get(edge.source)!;
        const to = byId.get(edge.target)!;
        const targetPort = resolvePort(to, edge.targetHandle);
        if (targetPort && !ownsMaterialInput(sharedHatches, to.id, targetPort.resource.kind)) {
          credit.delete(edge.id);
          continue;
        }
        const scopedTarget = targetPort?.key.startsWith(MATERIAL_HATCH_PORT_PREFIX) ? targetPort : undefined;
        let source = transportSource(from, edge.sourceHandle, to, targetPort, resolvePort, edge.data.filter);
        const originalPort = resolvePort(from, edge.sourceHandle);
        const kind = originalPort && materialHatchKind("outputs", originalPort.resource.kind);
        let sharedAvailable = Infinity;
        const scopedSource = originalPort?.key.startsWith(MATERIAL_HATCH_PORT_PREFIX) ? originalPort : undefined;
        if (scopedSource) {
          source = undefined;
          for (const { owner, key, count } of materialHatchOutputs(from.id, scopedSource.key, sharedHatches, byId)) {
            if (owner.id === to.id || typeof key !== "string") continue;
            const candidate = transportSource(owner, portId("output", key), to, targetPort, resolvePort, edge.data.filter);
            if (!candidate || (scopedTarget &&
                !depositMaterialHatch(to.id, scopedTarget.key, candidate.resource, 1, sharedHatches, byId, owner.id))) continue;
            source = candidate;
            from = owner;
            sharedAvailable = count;
            break;
          }
        } else if (originalPort && (kind === "itemOutput" || kind === "fluidOutput") &&
            (!source || !availableFrom(from, source)) && !independentHatchCount(sharedHatches, from.id, kind)) {
          for (const { owner, key, count } of reachableSharedOutputs(from.id, kind, sharedHatches, byId)) {
            if (owner.id === to.id) continue;
            const candidate = transportSource(owner, portId("output", key), to, targetPort, resolvePort, edge.data.filter);
            if (!candidate || !(autoOutputKind(originalPort.key) ? candidate.resource.kind === originalPort.resource.kind
              : matches(originalPort.resource, candidate.resource))) continue;
            source = candidate;
            from = owner;
            sharedAvailable = count;
            break;
          }
        }
        if (!source) {
          credit.delete(edge.id);
          continue;
        }
        const outlet = source;
        const debit = (count: number) => {
          const updated = takeFrom(from, outlet, count);
          return updated && scopedSource
            ? debitMaterialHatch(updated, outlet.key, outlet.resource, scopedSource.key, count) : updated;
        };
        if (scopedTarget) {
          const budget = (credit.get(edge.id) ?? 0) + edge.data.rate * dt;
          const count = Math.min(Math.floor(budget + 1e-9), sharedAvailable, availableFrom(from, source));
          credit.set(edge.id, Math.max(0, budget - Math.floor(budget)));
          if (count <= 0) continue;
          const deposit = depositMaterialHatch(to.id, scopedTarget.key, source.resource, count, sharedHatches, byId, from.id);
          if (!deposit) continue;
          const upstream = debit(deposit.count);
          if (!upstream) continue;
          claimOutput();
          byId.set(upstream.id, upstream);
          byId.set(deposit.node.id, deposit.node);
          changed = true;
          continue;
        }
        const target = targetPort ?? source;
        if (to.type === "machine" && target.key === STEAM_INPUT && isSteamConsumer(to.data.machineItemId)) {
          if (source.resource.kind !== "fluid" || source.resource.id !== STEAM_RESOURCE.id) continue;
          claimOutput();
          const budget = (credit.get(edge.id) || 0) + edge.data.rate * dt;
          const count = Math.floor(Math.min(budget + 1e-9, sharedAvailable, availableFrom(from, source),
            Math.max(0, steamBufferCapacity(to.data) - steamStored(to.data))));
          credit.set(edge.id, Math.max(0, budget - Math.floor(budget)));
          if (count <= 0) continue;
          const upstream = debit(count);
          if (!upstream) continue;
          byId.set(from.id, upstream);
          byId.set(to.id, { ...to, data: { ...to.data, steamBuffer: steamStored(to.data) + count } });
          changed = true;
          continue;
        }
        if (to.type === "machine" && to.data.automatic && automaticInputKind(target.key)) {
          if (isSteamConsumer(to.data.machineItemId) && source.resource.kind === "fluid" && source.resource.id === STEAM_RESOURCE.id) continue;
          claimOutput();
          const budget = (credit.get(edge.id) || 0) + edge.data.rate * dt;
          const count = Math.floor(Math.min(budget + 1e-9, sharedAvailable, availableFrom(from, source),
            sharedInputRoom(to.id, source.resource, sharedHatches, byId,
              automaticRoom(to.data.automatic, source.resource, to.data.uniqueItemInputs))));
          credit.set(edge.id, Math.max(0, budget - Math.floor(budget)));
          if (count <= 0) continue;
          const upstream = debit(count);
          if (!upstream) continue;
          byId.set(from.id, upstream);
          byId.set(to.id, { ...to, data: { ...to.data, automatic: depositAutomatic(to.data.automatic, source.resource, count, to.data.uniqueItemInputs) } });
          changed = true;
          continue;
        }
        if (to.type === "machine" && to.data.rcTank) {
          claimOutput();
          const budget = (credit.get(edge.id) || 0) + edge.data.rate * dt;
          const count = Math.floor(Math.min(budget + 1e-9, sharedAvailable, availableFrom(from, source), tankRoom(to, source.resource)));
          credit.set(edge.id, budget - Math.floor(budget));
          if (count <= 0) continue;
          const upstream = debit(count);
          if (!upstream) continue;
          byId.set(from.id, upstream);
          byId.set(to.id, depositTank(to, source.resource, count));
          changed = true;
          continue;
        }
        if (to.type === "machine" && smelteryKind(to.data.machineItemId)) {
          claimOutput();
          const budget = (credit.get(edge.id) || 0) + edge.data.rate * dt;
          const count = Math.floor(Math.min(budget + 1e-9, sharedAvailable, availableFrom(from, source),
            smelteryInputRoom(to, target.key, source.resource)));
          credit.set(edge.id, budget - Math.floor(budget));
          if (count <= 0) continue;
          const upstream = debit(count);
          if (!upstream) continue;
          byId.set(from.id, upstream);
          byId.set(to.id, depositSmeltery(to, target.key, source.resource, count));
          changed = true;
          continue;
        }
        if (from.type !== "machine" && from.type !== "pack" && from.type !== "factoryLink" &&
            from.type !== "chest" && from.type !== "buffer" && from.type !== "tank" && from.type !== "vein" &&
            from.type !== "plant" && from.type !== "oil" && from.type !== "water") continue;
        const supplyKey = target.key === "water" || target.key === "fertilizer" ? target.key : undefined;
        const cropManager = to.type === "plant" && supplyKey ? to.data.cropManager : undefined;
        const itemPort = farmItemPort(target.key);
        const farm = to.type === "plant" && (supplyKey || itemPort) ? to.data.industrialFarm : undefined;
        if (!cropManager && !farm && to.type !== "machine" && to.type !== "pack" && to.type !== "factoryLink" && to.type !== "buffer" &&
            to.type !== "tank" && to.type !== "chest" && to.type !== "trash") continue;
        if (!["item", "fluid"].includes(source.resource.kind)) continue;
        const sourceTarget = to.type === "machine" ? sourceFlows(to.data)?.inputs.find((flow) =>
          target.key === `${flow.resource.kind}:${flow.resource.id}`) : undefined;
        const fluid = source.resource.kind === "fluid",
          capacity = sourceTarget && to.type === "machine"
            ? sourceInputCapacity(to.data, sourceTarget)
            : to.type === "machine" && target.key === generatorFuelHandle ? 64 * (to.data.aePatterns?.copies ?? 1)
            : farm ? (itemPort ? farmCapacity(farm.tier) : farmFluidCapacity(farm, supplyKey)) :
            cropManager && supplyKey ? cropSupplyCapacity(cropManager, supplyKey) :
            to.type === "trash" || to.type === "chest"
              ? Infinity
              : to.type === "factoryLink" ? linkCapacity(source.resource.kind)
              : to.type === "pack"
              ? packCapacity(fluid ? "fluid" : "item")
              : to.type === "tank"
                ? tankInputRoom(to.data) + to.data.count
                : to.type === "buffer"
                  ? bufferInputRoom(to.data) + to.data.count
                  : machineInputCapacity(target.resource, to.type === "machine" && to.data.liquidAirHatch, to.type === "machine" ? machineSection(to.data,target.key).state : undefined);
        const targetSection = to.type === "machine" ? machineSection(to.data, target.key) : undefined;
        const runtime = targetSection?.state;
        const generatorTarget = to.type === "machine" && target.key === generatorFuelHandle;
        const fuelTarget =
          to.type === "machine" &&
          target.key === FURNACE_FUEL_SLOT &&
          isFurnace(to.data.machineItemId);
        const autoTarget = to.type === "machine" && target.key === AUTO_FURNACE_INPUT;
        const queuedAuto = autoTarget ? to.data.furnace?.autoInput : undefined;
        const autoStack = autoTarget
          ? (from.type === "chest" ? from.data.slots[Number(source.key)] : null) ?? { resource: source.resource, count: 1 }
          : undefined;
        const queuedFuel = to.type === "machine" ? to.data.furnace?.fuel : undefined;
        const present = farm && itemPort ? farm[itemPort]?.count ?? 0 :
          farm && supplyKey ? farmInputCount(farm, supplyKey) : cropManager && supplyKey ? cropSupply(cropManager, supplyKey).count :
          to.type === "trash" || to.type === "chest"
            ? 0
            : to.type === "factoryLink" ? to.data.inputs[target.key]?.count ?? 0
            : to.type === "pack"
            ? (to.data.pack.inputs[flowKey(fluid ? "fluid" : "item", target.key)] ?? 0)
            : to.type === "tank" || to.type === "buffer"
              ? to.data.count
              : sourceTarget && to.type === "machine" ? to.data.boiler?.inputs?.[target.key] ?? 0
              : generatorTarget
                ? (to.data.powerDevice?.fuelCount ?? 0)
                : fuelTarget
                  ? (queuedFuel?.count ?? 0)
                  : autoTarget ? (queuedAuto?.count ?? 0) : runtime?.inputs[targetSection!.key] || 0;
        const available = Math.min(sharedAvailable,
          from.type === "factoryLink" ? availableFrom(from, source) : from.type === "chest" ? availableFrom(from, source) : from.type === "vein"
            ? from.data.vein.buffer[source.key]
            : from.type === "plant"
              ? availableFrom(from, source)
              : from.type === "oil"
                ? availableFrom(from, source)
                : from.type === "water"
                  ? from.data.water.buffer
                  : from.type === "pack"
                    ? (from.data.pack.outputs[flowKey(source.resource.kind, source.key)] ?? 0)
                    : from.type === "tank" || from.type === "buffer"
                      ? availableFrom(from, source)
                      : from.data.powerDevice?.kind === "generator"
                        ? from.data.powerDevice.emptyCount
                        : from.data.boiler
                          ? (from.data.boiler.outputs[source.key] ?? 0)
                          : availableFrom(from, source));
        const actual = autoTarget ? queuedAuto?.resource : fuelTarget ? queuedFuel?.resource : runtime?.inputItems?.[targetSection!.key];
        if (
          !available ||
          present >= capacity ||
          (queuedAuto && autoStack && !sameItem(queuedAuto, autoStack)) ||
          (present > 0 &&
            actual &&
            (actual.id !== source.resource.id || actual.kind !== source.resource.kind))
        ) {
          credit.delete(edge.id);
          continue;
        }
        const budget = (credit.get(edge.id) || 0) + edge.data.rate * dt;
        claimOutput();
        // Move whole millibuckets and keep the remainder on the line, so a machine's fluid slot never shows a
        // fraction: the clock's 100 ms steps do not divide every rate evenly.
        const potency = cropManager ? cropSupplyPotency(source.resource.id) : 1;
        let count = Math.min(
          Math.floor(budget + 1e-9),
          Math.floor(available + 1e-9),
          Math.floor((capacity - present + 1e-9) / potency),
        );
        if (to.type === "machine") count = Math.floor(sharedInputRoom(to.id, source.resource, sharedHatches, byId, count));
        const delivery = to.type === "chest" && count > 0
          ? putInto(to.data.slots, { resource: source.resource, count })
          : undefined;
        if (delivery) count -= delivery.rest?.count ?? 0;
        const farmDelivery = farm && itemPort && count > 0 ? addFarmItem(farm, itemPort, { resource: source.resource, count }) : undefined;
        if (farm && itemPort) count = farmDelivery?.count ?? 0;
        credit.set(edge.id, Math.min(1, Math.max(0, budget - count)));
        if (!count) continue;
        if (from.type === "chest")
          byId.set(from.id, debit(count)!);
        else if (from.type === "vein")
          byId.set(from.id, {
            ...from,
            data: {
              ...from.data,
              vein: {
                ...from.data.vein,
                buffer: { ...from.data.vein.buffer, [source.key]: available - count },
              },
            },
          });
        else if (from.type === "oil")
          byId.set(from.id, {
            ...from,
            data: { ...from.data, oil: { ...from.data.oil, buffer: available - count } },
          });
        else if (from.type === "water")
          byId.set(from.id, {
            ...from,
            data: { ...from.data, water: { ...from.data.water, buffer: available - count } },
          });
        else if (from.type === "pack")
          byId.set(from.id, {
            ...from,
            data: {
              ...from.data,
              pack: {
                ...from.data.pack,
                outputs: {
                  ...from.data.pack.outputs,
                  [flowKey(source.resource.kind, source.key)]: available - count,
                },
              },
            },
          });
        else if (from.type === "tank" || from.type === "buffer")
          byId.set(from.id, { ...from, data: { ...from.data, count: from.data.debugUnlimited ? from.data.count : available - count } });
        else if (from.type === "plant") {
          const taken = debit(count);
          if (taken) byId.set(from.id, taken);
        }
        else if (from.type === "factoryLink") {
          const taken = debit(count);
          if (!taken) continue;
          byId.set(from.id, taken);
        } else if (from.type === "machine" && from.data.powerDevice?.kind === "generator")
          byId.set(from.id, {
            ...from,
            data: {
              ...from.data,
              powerDevice: { ...from.data.powerDevice, emptyCount: available - count },
            },
          });
        else if (from.data.boiler)
          byId.set(from.id, {
            ...from,
            data: {
              ...from.data,
              boiler: {
                ...from.data.boiler,
                outputs: { ...from.data.boiler.outputs, [source.key]: available - count },
              },
            },
          });
        else {
          const taken = debit(count);
          if (!taken) continue;
          byId.set(from.id, taken);
        }
        const latest = byId.get(to.id)!;
        if (latest.type === "plant" && farmDelivery) {
          byId.set(to.id, { ...latest, data: { ...latest.data, industrialFarm: farmDelivery.farm } });
          changed = true;
          continue;
        }
        if (latest.type === "plant" && latest.data.industrialFarm && supplyKey) {
          const industrialFarm = latest.data.industrialFarm, id = source.resource.id;
          byId.set(to.id, { ...latest, data: { ...latest.data, industrialFarm: { ...industrialFarm,
            inputs: { ...industrialFarm.inputs, [id]: (industrialFarm.inputs[id] ?? 0) + count },
          } } });
          changed = true;
          continue;
        }
        if (latest.type === "plant" && latest.data.cropManager && supplyKey) {
          const manager = latest.data.cropManager;
          byId.set(to.id, { ...latest, data: { ...latest.data, cropManager: {
            ...manager, supplies: { ...manager.supplies, [supplyKey]:
              addCropSupplyFluid(cropSupply(manager, supplyKey), source.resource.id, count) },
          } } });
          changed = true;
          continue;
        }
        if (latest.type === "trash") {
          changed = true;
          continue;
        }
        if (latest.type === "factoryLink") {
          const slot = latest.data.inputs[target.key];
          if (!slot) continue;
          byId.set(latest.id, { ...latest, data: { ...latest.data, inputs: {
            ...latest.data.inputs, [target.key]: { ...slot, count: present + count },
          } } });
          changed = true;
          continue;
        }
        if (latest.type === "pack") {
          byId.set(to.id, {
            ...latest,
            data: {
              ...latest.data,
              pack: {
                ...latest.data.pack,
                inputs: {
                  ...latest.data.pack.inputs,
                  [flowKey(source.resource.kind, target.key)]: present + count,
                },
              },
            },
          });
          changed = true;
          continue;
        }
        if (latest.type === "chest" && delivery) {
          byId.set(to.id, { ...latest, data: { ...latest.data, slots: delivery.slots } });
          changed = true;
          continue;
        }
        if ((latest.type === "tank" || latest.type === "buffer") && isSmelteryDrawerKey(latest.data.resource.id)) {
          byId.set(latest.id, { ...latest, data: {
            ...latest.data, resource: source.resource, smelteryDrawerKey: latest.data.resource.id, count,
          } });
          changed = true;
          continue;
        }
        if (latest.type === "tank" || latest.type === "buffer") {
          byId.set(to.id, { ...latest, data: { ...latest.data, count: latest.type === "buffer" ? bufferCountAfterDeposit(latest.data, count) :
            tankCountAfterDeposit(latest.data, count) } });
          changed = true;
          continue;
        }
        if (latest.type !== "machine") continue;
        if (sourceTarget) {
          const state = latest.data.boiler ?? defaultBoilerState();
          byId.set(to.id, { ...latest, data: { ...latest.data, boiler: {
            ...state, inputs: { ...state.inputs, [target.key]: present + count },
          } } });
          changed = true;
          continue;
        }
        if (generatorTarget) {
          const state = latest.data.powerDevice ?? defaultPowerDevice(latest.data.machineItemId!);
          byId.set(to.id, {
            ...latest,
            data: { ...latest.data, powerDevice: { ...state, fuelCount: present + count } },
          });
          changed = true;
          continue;
        }
        if (autoTarget) {
          byId.set(to.id, { ...latest, data: { ...latest.data, furnace: {
            ...(latest.data.furnace ?? emptyFurnace()),
            autoInput: { ...autoStack, resource: source.resource, count: present + count },
          } } });
          changed = true;
          continue;
        }
        if (fuelTarget) {
          byId.set(to.id, {
            ...latest,
            data: {
              ...latest.data,
              furnace: {
                ...(latest.data.furnace ?? emptyFurnace()),
                fuel: { resource: source.resource, count: present + count },
              },
            },
          });
          changed = true;
          continue;
        }
        const section = machineSection(latest.data, target.key);
        if (!section.state) continue;
        byId.set(to.id, {
          ...latest,
          data: patchMachineSection(latest.data, section.index, {
            ...section.state,
            inputs: { ...section.state.inputs, [section.key]: present + count },
            inputItems: fluid ? section.state.inputItems :
              { ...section.state.inputItems, [section.key]: source.resource },
          }),
        });
        changed = true;
      }
      if (changed) persistMaterialHatches(sharedHatches, byId);
      for (const [id, node] of byId) {
        if (node.type !== "machine" || !node.data.timeVialBoost) continue;
        const remainingMs = node.data.timeVialBoost.remainingMs - Math.round(dt * 1000);
        byId.set(id, { ...node, data: { ...node.data, timeVialBoost: remainingMs > 0
          ? { ...node.data.timeVialBoost, remainingMs } : undefined } });
        changed = true;
      }
      turn++;
      const result = changed
        ? world.nodes.map((node) => byId.get(node.id) ?? localChanges.get(node.id) ?? node)
        : world.nodes;
      finishPerformance("simulation", performanceStart);
      return result;
    },
  };
}
