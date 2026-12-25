import { drainLaserReceivers } from "../machines/construction/hatch-runtime";
import { advanceCleanroom, cleanroomCoverage, cleanroomIssue } from "../machines/cleanroom";
import { recipeNeedsCleanroom } from "../../recipes/cleanroom";
import { isLaunchPad } from "../machines/rocket-launch";
import { LASER_TUNNEL, laserDynamo, laserReceiver } from "../power/laser-tunnel";
import { trashAllows } from "../containers/trash/model";
import { advanceWithTimeVial } from "../machines/time-vial";
import { sourcePowerDemand } from "../power/generator";
import { stageAutomatic, settleAutomatic, type createAutomaticLookup } from "../machines/automatic";
import { energyPortMembers, hatchTopology, installedEnergyPorts } from "../machines/construction/hatch-topology";
import { sharedAutomaticInputs, sharedDebugChargeRoom, sharedEnergyDraw, sharedOutputsFit, sharedPowerLimits, sharedRecipeInputs, sharedWorkOrder } from "../machines/construction/hatch-runtime";
import { hatchRecipeIssue } from "../machines/construction/hatch-capacity";
import { CLEANROOM, spatialRecipeFits } from "../machines/construction/spatial";
import { machineInputAmount } from "../machines/machine-recipes";
import { captureProduction } from "../overview/production-meter";
import { cropManagerPower } from "../agriculture/breeding/crop-manager";
import { farmPower } from "../agriculture/breeding/industrial-farm";
import { originalMachineRun } from "./machine-rules";
import { machineInputCapacity } from "../machines/liquid-air-hatch";
import { advanceSharedRecipe } from "../machines/shared-recipes";
import { factoryOwners } from "../../ae/networks/factory-links";
import { packPowerSide, spendFactoryEnergy } from "../packs/factory-energy";
import {
  electricInput,
  sourceInputEnergy,
  sourceOutputEnergy,
  electricOutput,
  type ElectricPort,
  advanceGenerator,
  defaultPowerDevice,
  powerDeviceKind,
} from "./power-devices";
import { blastHeatAvailable, blastHeatRequired, blastHeatShortage } from "./blast-heat";
import { energyHatchTier, productionEnergy, type ProductionDraw } from "./production-power";
import { machineParallelLimit } from "./machine-behavior";
import { calculateElectricRound, electricBatchLimit, electricRoundVoltageFits, recipeVoltageLimit } from "./overclock";
import { publishPowerFlows, type PowerFlow } from "./network-status";
import {
  finishMachineRound,
  machineRoundCapacity,
  startMachineRound,
  machineOutputCapacity,
  machinePorts,
  machineSlotKey,
  type MachineRecipeState,
} from "../machines/machine-recipes";
import type { BoardNode } from "../board/node-types";
import { readPort, wireStillFits, type Wire } from "../wires/model";
import {
  isElectricMachine,
  VOLTAGES,
  electricRecipeMap,
  electricRecipeStats,
  electricMachineDefinition,
  energyAmps,
  energyCapacity,
  suppliesGlobalPower,
  type EnergyState,
} from "./model";
function supported(runtime: MachineRecipeState, itemId?: string) {
  const r = runtime.recipe;
  const stats = electricRecipeStats(runtime, itemId),
    definition = electricMachineDefinition(itemId);
  return (
    !!definition?.recipeMaps.includes(electricRecipeMap(runtime) ?? "") &&
    stats.eut > 0 &&
    Number.isFinite(stats.eut) &&
    Number.isFinite(stats.durationTicks) &&
    stats.durationTicks >= 1 &&
    r.outputs.length > 0 &&
    r.inputs.every((x) => (x.chance ?? 1) === 1) &&
    [...r.inputs, ...r.outputs].every(
      (x) =>
        ["item", "fluid"].includes(x.kind) &&
        x.amount > 0 &&
        Number.isFinite(x.amount) &&
        (x.kind !== "item" || Number.isInteger(x.amount)) &&
        Number.isFinite(x.chance ?? 1) &&
        (x.chance ?? 1) >= 0 &&
        (x.chance ?? 1) <= 1 &&
        (x.consumeChance ?? 1) === 1,
    )
  );
}
const hasInputs = (r: MachineRecipeState) =>
  machinePorts(r.recipe.inputs).every((x) => machineInputAmount(r, x) >= x.amount);
const outputRoom = (r: MachineRecipeState) =>
  machinePorts(r.recipe.outputs).every(
    (x) =>
      (r.outputs[machineSlotKey(x)] ?? 0) + x.amount * (r.processing?.batches ?? 1) <= machineOutputCapacity(r, x),
  );
export function electricRoundPreview(
  runtime: MachineRecipeState,
  energy: EnergyState,
  itemId?: string,
  coilId?: string,
  copies = 1,
  batchLimit = Infinity,
) {
  const base = electricRecipeStats(runtime, itemId);
  if (runtime.processing)
    return {
      batches: runtime.processing.batches ?? 1,
      round: runtime.processing.round ?? {
        durationTicks: base.durationTicks,
        eut: base.eut * (runtime.processing.batches ?? 1),
        overclocks: 0,
        heatOverclocks: 0,
      },
    };
  const required = blastHeatRequired(runtime.recipe, itemId);
  const blast = originalMachineRun(runtime.recipe, energy, itemId, coilId)?.blast;
  const available = blast ? blast.coilHeat + blast.voltageBonus : blastHeatAvailable(itemId, coilId, energy.tier);
  const batches =
    base.eut > 0 && !blastHeatShortage(required, available)
      ? machineRoundCapacity(
          runtime,
          Math.min(
            batchLimit,
            machineParallelLimit(itemId, energy.tier, copies, runtime.recipe, energy, coilId),
            electricBatchLimit(base.eut, energy, itemId, required, available, runtime.recipe, coilId),
          ),
        )
      : 0;
  return {
    batches,
    round: calculateElectricRound(base, energy, batches || 1, itemId, required, available, coilId, copies),
  };
}

export function electricStatus(
  runtime: MachineRecipeState | undefined,
  energy: EnergyState,
  itemId?: string,
  coilId?: string,
  copies = 1,
  liquidAirHatch = false,
) {
  if (!runtime) return "选择配方";
  const stats = electricRecipeStats(runtime, itemId);
  if (!(stats.eut > 0)) return "缺少电力加工参数";
  if (!supported(runtime, itemId)) return "此配方暂不支持加工";
  const blast = originalMachineRun(runtime.recipe, energy, itemId, coilId)?.blast;
  if (
    blastHeatShortage(
      blastHeatRequired(runtime.recipe, itemId),
      blast ? blast.coilHeat + blast.voltageBonus : blastHeatAvailable(itemId, coilId, energy.tier),
    )
  )
    return "炉温不足";
  if (originalMachineRun(runtime.recipe, energy, itemId, coilId)?.report.state === "over-tier") return "电压或结构等级不足";
  if (!originalMachineRun(runtime.recipe, energy, itemId, coilId) && stats.eut > recipeVoltageLimit(energy, itemId)) return "电压不足";
  if (machinePorts(runtime.recipe.inputs).some((x) => x.amount > machineInputCapacity(x, liquidAirHatch, runtime)))
    return "单批材料超过缓存容量";
  if (machinePorts(runtime.recipe.outputs).some((x) => x.amount > machineOutputCapacity(runtime, x)))
    return "单批产出超过缓存容量";
  const { batches, round } = electricRoundPreview(runtime, energy, itemId, coilId, copies);
  const awaitingOutput = !!runtime.processing &&
    runtime.processing.progressSeconds + 1e-8 >= round.durationTicks / 20;
  if (!outputRoom(runtime) && (!runtime.processing || awaitingOutput)) return "输出缓存已满";
  if (awaitingOutput) return "正在加工";
  if (!runtime.processing && !hasInputs(runtime)) return "等待材料";
  if (!originalMachineRun(runtime.recipe, energy, itemId, coilId) && !electricRoundVoltageFits(stats.eut, energy.tier, round, itemId, recipeVoltageLimit(energy, itemId))) return "电压不足";
  if (
    !batches ||
    energy.stored + 1e-8 < round.eut ||
    VOLTAGES[energy.tier] * energyAmps(energy) < round.eut
  )
    return "缺电暂停";
  return "正在加工";
}
// One logical GT tick: reserve inputs once, then pay for precisely the work performed.
export function advanceElectric(
  runtime: MachineRecipeState | undefined,
  energy: EnergyState,
  random: () => number = Math.random,
  itemId?: string,
  copies = 1,
  coilId?: string,
  liquidAirHatch = false,
  destinationFits?: (runtime: MachineRecipeState) => boolean,
  pauseOnShortage = false,
  cleanness = 10000,
): { runtime: MachineRecipeState | undefined; energy: EnergyState; shutdown?: true } {
  const canFinish = (batch: MachineRecipeState) => outputRoom(batch) && (destinationFits?.(batch) ?? true);
  // An extra tick of an already started batch uses the round validated on start.
  const activeRound = pauseOnShortage ? runtime?.processing?.round : undefined;
  // Inputs are already reserved: restarting repeats the work, never the material debit.
  if (runtime?.processing) {
    const round = activeRound ?? electricRoundPreview(runtime, energy, itemId, coilId, copies).round;
    const work = Math.min(1 / 20, Math.max(0, round.durationTicks / 20 - runtime.processing.progressSeconds));
    if (work <= 1e-8)
      return { runtime: canFinish(runtime) ? finishMachineRound(runtime, random, cleanness) : runtime, energy };
    if (work > 0 && energy.stored + 1e-8 < round.eut * 20 * work) {
      if (pauseOnShortage) return { runtime, energy };
      return { runtime: { ...runtime, processing: { ...runtime.processing, progressSeconds: 0 } },
        energy: { ...energy, stored: 0 }, shutdown: true };
    }
  }
  if (!runtime) return { runtime, energy };
  if (activeRound) {
    if (energy.stored + 1e-8 < activeRound.eut || VOLTAGES[energy.tier] * energyAmps(energy) < activeRound.eut)
      return { runtime, energy };
  } else if (electricStatus(runtime, energy, itemId, coilId, copies, liquidAirHatch) !== "正在加工") {
    return { runtime, energy };
  }
  let { batches, round } = activeRound
    ? { batches: runtime.processing?.batches ?? 1, round: activeRound }
    : electricRoundPreview(runtime, energy, itemId, coilId, copies);
  let next = runtime;
  if (!next.processing) {
    if (destinationFits) {
      let low = 0, high = batches;
      while (low < high) {
        const candidate = Math.ceil((low + high) / 2);
        if (destinationFits({ ...runtime, processing: { progressSeconds: 0, batches: candidate } })) low = candidate;
        else high = candidate - 1;
      }
      if (!low) return { runtime, energy };
      if (low !== batches) ({ batches, round } = electricRoundPreview(runtime, energy, itemId, coilId, copies, low));
      if (!batches || energy.stored + 1e-8 < round.eut) return { runtime, energy };
    }
    next = startMachineRound(next, batches, { ...electricRecipeStats(runtime, itemId), round });
  }
  const duration = round.durationTicks / 20;
  const work = Math.min(1 / 20, Math.max(0, duration - next.processing!.progressSeconds));
  const progress = next.processing!.progressSeconds + work;
  const remaining = Math.max(0, energy.stored - round.eut * 20 * work);
  if (progress + 1e-8 >= duration && canFinish(next)) {
    next = finishMachineRound(next, random, cleanness);
  } else next = { ...next, processing: { ...next.processing!, progressSeconds: Math.min(progress, duration) } };
  return { runtime: next, energy: { ...energy, stored: remaining } };
}
function vialPowerDemand(data: Extract<BoardNode, { type: "machine" }>["data"], energy: EnergyState) {
  const capacity = energyCapacity(energy);
  const full = { ...energy, stored: capacity };
  const recipes = [data.machineRecipe, ...(data.sharedRecipes?.extra ?? [])];
  const copies = data.aePatterns?.copies ?? 1;
  let demand = 0;
  for (const runtime of recipes) {
    if (!runtime) continue;
    if (runtime.processing) {
      // The active round already reserved inputs and resolved overclocks.
      const round = runtime.processing.round ?? electricRoundPreview(runtime, energy, data.machineItemId, data.blastCoilId, copies).round;
      const remaining = round.durationTicks - runtime.processing.progressSeconds * 20;
      if (remaining > 1e-8 && round.eut <= VOLTAGES[energy.tier] * energyAmps(energy))
        demand += round.eut * Math.min(1, remaining);
      continue;
    }
    if (data.nonRecipePaused || !spatialRecipeFits(data, runtime.recipe) || hatchRecipeIssue(data, runtime.recipe, runtime) ||
        electricStatus(runtime, full, data.machineItemId, data.blastCoilId, copies, data.liquidAirHatch) !== "正在加工") continue;
    demand += electricRoundPreview(runtime, full, data.machineItemId, data.blastCoilId, copies).round.eut;
  }
  return Math.min(demand, capacity);
}

// Snapshot source budgets before transfers. Newly received EU cannot circulate again in the same tick.
export function stepEnergy(
  nodes: BoardNode[],
  edges: Wire[],
  ticks: number,
  turn: number,
  draws?: ReadonlyMap<string, ProductionDraw>,
  showFlows = true,
  globalSupply = nodes.some((node) => node.type === "machine" && suppliesGlobalPower(node.data.debugPower)),
  finishChecks?: ReadonlyMap<string, (runtime: MachineRecipeState) => boolean>,
  automaticLookup?: ReturnType<typeof createAutomaticLookup>,
  resolveHatches = hatchTopology,
  energyPhase = 0,
): BoardNode[] {
  if (!ticks) return nodes;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const topology = resolveHatches(nodes);
  const cleanrooms = nodes.filter((node) => node.type === "machine" && node.data.machineItemId === CLEANROOM);
  const workOrder = topology.groups.length ? sharedWorkOrder(topology, byId) : [...byId.keys()];
  const owners = factoryOwners(nodes);
  const vialTargets = new Set(nodes.flatMap((node) =>
    node.type === "machine" && node.data.timeVialBoost && isElectricMachine(node.data.machineItemId) ? [node.id] : []));
  const vialInputs = new Map<string, Wire[]>();
  const vialSources = new Set<string>();
  if (vialTargets.size) for (const edge of edges) {
    if (!vialTargets.has(edge.target) || !edge.data?.rate) continue;
    const from = byId.get(edge.source);
    if (!from || readPort(from, edge.sourceHandle)?.resource.kind !== "power") continue;
    const incoming = vialInputs.get(edge.target) ?? [];
    incoming.push(edge);
    vialInputs.set(edge.target, incoming);
    vialSources.add(edge.source);
  }
  const totals = new Map<
    string,
    { amount: number; problem: string; source: string; target: string }
  >();
  let changed = false;
  const finishedAutomatic = new Set<string>();
  for (let tick = 0; tick < ticks; tick++) {
    const sharedLimit = sharedPowerLimits(topology, byId);
    for (const [id, node] of byId) {
      if (node.type !== "machine" || node.data.pendingConstruction || node.data.awaitingDevice || node.data.nonRecipe || !powerDeviceKind(node.data.machineItemId)) continue;
      const old = node.data.powerDevice;
      const initial = old ?? defaultPowerDevice(node.data.machineItemId!);
      const next = advanceWithTimeVial(initial, node.data.timeVialBoost, state => advanceGenerator(state, node.data.aePatterns?.copies));
      if (next !== old) {
        byId.set(id, captureProduction(node, () => ({ ...node, data: { ...node.data, powerDevice: next } })));
        changed = true;
      }
    }
    const sourceBudget = new Map<string, number>(),
      targetBudget = new Map<string, number>();
    const directTargets = globalSupply ? new Set<string>() : undefined;
    const openingStock = new Map<string, number>();
    for (const node of byId.values()) {
      if (node.type === "trash") {
        targetBudget.set(node.id, Infinity);
        continue;
      }
      if (node.type === "pack") {
        // A packed factory is its own power port: its EU/t is what it draws, or what its generators make on top.
        const pack = node.data.pack;
        const side = packPowerSide(pack);
        if (side === "input") {
          directTargets?.add(node.id);
          if (globalSupply && pack.energy < pack.energyCapacity) {
            byId.set(node.id, { ...node, data: { ...node.data, pack: { ...pack, energy: pack.energyCapacity } } });
            changed = true;
          }
          if (!globalSupply) targetBudget.set(node.id, Math.max(pack.euT, pack.energyCapacity / 800));
        }
        else if (side === "output") {
          const output = -(pack.simulation ?? pack).euT;
          sourceBudget.set(node.id, Math.min(output, Math.max(0, pack.energy)));
        }
        continue;
      }
      if (node.type === "power") {
        sourceBudget.set(node.id, Math.max(0, node.data.stored));
        if (vialSources.has(node.id)) openingStock.set(node.id, node.data.stored);
        targetBudget.set(node.id, VOLTAGES[node.data.tier] ?? 32);
        continue;
      }
      if (node.type === "plant" && node.data.industrialFarm?.built) {
        const farm = node.data.industrialFarm, input = farmPower(farm);
        if (globalSupply) {
          directTargets?.add(node.id);
          if (input.stored < input.capacity) {
            byId.set(node.id, { ...node, data: { ...node.data, industrialFarm: { ...farm, stored: input.capacity } } });
            changed = true;
          }
        } else targetBudget.set(node.id, VOLTAGES[input.tier] * input.amps);
        continue;
      }
      if (node.type === "plant" && node.data.cropManager) {
        const input = cropManagerPower(node.data.cropManager);
        if (globalSupply) {
          directTargets?.add(node.id);
          if (input.stored < input.capacity) {
            byId.set(node.id, { ...node, data: { ...node.data, cropManager: { ...node.data.cropManager, stored: input.capacity } } });
            changed = true;
          }
        } else targetBudget.set(node.id, VOLTAGES[input.tier]);
        continue;
      }
      if (node.type !== "machine") continue;
      const output = electricOutput(node),
        input = electricInput(node, draws?.get(node.id));
      if (output?.active && !output.infinite && vialSources.has(node.id))
        openingStock.set(node.id, Math.max(0, output.stored - output.reserve));
      if (output)
        sourceBudget.set(
          node.id,
          output.active
            ? Math.min(
                (output.packetVoltage ?? VOLTAGES[output.tier]) * output.amps,
                output.outputLimit ?? Infinity,
                output.infinite ? Infinity : Math.max(0, output.stored - output.reserve),
              )
            : 0,
        );
      if (!input?.active) continue;
      if (!globalSupply) {
        targetBudget.set(node.id, VOLTAGES[input.tier] * input.amps);
        continue;
      }
      // Supply the local buffer before resolving cables so connected generators keep their EU.
      directTargets?.add(node.id);
      const room = node.data.nonRecipe ? input.capacity - input.stored : sharedDebugChargeRoom(node.id, topology, byId, input.capacity - input.stored);
      if (room <= 0) continue;
      const deviceKind = node.data.nonRecipe ? undefined : powerDeviceKind(node.data.machineItemId);
      const device = node.data.powerDevice ??
        (deviceKind ? defaultPowerDevice(node.data.machineItemId!) : undefined);
      byId.set(node.id, {
        ...node,
        data: device
          ? { ...node.data, powerDevice: { ...device, stored: input.stored + room } }
          : { ...node.data, energy: { ...(sourceInputEnergy(node.data) ?? productionEnergy(node.data)), stored: input.stored + room } },
      });
      changed = true;
    }
    const laserPulse = (energyPhase + tick) % 20 === 16;
    if (laserPulse && drainLaserReceivers(topology, byId)) changed = true;
    if (laserPulse) for (const [id, node] of byId) {
      if (node.type !== "machine") continue;
      const dynamo = laserDynamo(node);
      const receiver = !dynamo && !topology.rows.has(id) ? laserReceiver(node) : undefined;
      if (!dynamo && !receiver) continue;
      const energy = dynamo ? sourceOutputEnergy(node.data) : productionEnergy(node.data);
      const loss = dynamo ? dynamo.ratedAmps * dynamo.copies : (receiver!.hatch.ratedAmps ?? 0) * receiver!.copies;
      if (!energy.stored) continue;
      byId.set(id, { ...node, data: { ...node.data, energy: {
        ...energy, stored: Math.max(0, energy.stored - loss),
      } } });
      changed = true;
    }
    const sentLasers = new Set<string>();
    type ExtraPowerStep = { sent: Map<string, number>; received: Map<string, number>; hatchLimit: typeof sharedLimit };
    const deliverPower = (edge: Wire, extra?: ExtraPowerStep, requested = Infinity): number => {
      const from = byId.get(edge.source),
        to = byId.get(edge.target);
      const resource = from && readPort(from, edge.sourceHandle)?.resource;
      if (!from || !to || resource?.kind !== "power" || (to.type === "trash" && !trashAllows(to.data, resource))) return 0;
      const fromPack = from.type === "pack",
        toPack = to.type === "pack",
        toTrash = to.type === "trash";
      if (!fromPack && from.type !== "machine" && from.type !== "power") return 0;
      if (!toPack && !toTrash && to.type !== "machine" && to.type !== "power" && to.type !== "plant") return 0;
      const flow = totals.get(edge.id) ?? {
        amount: 0,
        problem: "",
        source: from.id,
        target: to.id,
      };
      totals.set(edge.id, flow);
      if (edge.data?.sourceRecipe.startsWith(LASER_TUNNEL)) {
        if (extra || !laserPulse || edge.data.paused || directTargets?.has(to.id)) return 0;
        if (from.type !== "machine" || to.type !== "machine" || !wireStillFits(edge, (id) => byId.get(id))) return 0;
        const dynamo = laserDynamo(from);
        const key = readPort(to, edge.targetHandle)?.key;
        const receiver = laserReceiver(to, key);
        if (!dynamo || !receiver || sentLasers.has(from.id)) return 0;
        if (from.data.boiler?.engineCycle?.fault === "dynamo" || from.data.boiler?.engineCycle?.fault === "dynamo-warmup") {
          flow.problem = "动力仓功率不足";
          return 0;
        }
        sentLasers.add(from.id);
        const source = sourceOutputEnergy(from.data);
        const target = productionEnergy(to.data);
        const voltage = VOLTAGES[dynamo.tier];
        const stored = source.stored;
        const physical = sharedLimit(to.id, voltage, key, false, voltage, true);
        const room = Math.min(energyCapacity(target) - target.stored, physical?.room ?? Infinity);
        const amount = stored > voltage * dynamo.copies
          ? Math.max(0, Math.min(stored, dynamo.limitPerMachine * dynamo.copies * 20, room)) : 0;
        if (amount) {
          byId.set(from.id, { ...from, data: { ...from.data, energy: { ...source, stored: stored - amount } } });
          changed = true;
        }
        if (amount) {
          const additions = physical?.record(amount);
          const hatchStored = { ...target.hatchStored };
          for (const [port, eu] of Object.entries(additions ?? {})) hatchStored[port] = (hatchStored[port] ?? 0) + eu;
          byId.set(to.id, { ...to, data: { ...to.data, energy: { ...target, stored: target.stored + amount,
            ...(additions ? { hatchStored } : {}) } } });
        }
        flow.amount += amount;
        flow.problem = amount ? "" : room <= 0 ? "接收端电量已满" : "动力仓电量不足";
        return amount;
      }
      if (!extra && directTargets?.has(to.id)) {
        flow.problem = "";
        return 0;
      }
      const source: ElectricPort | undefined = fromPack
          ? {
              capacity: 0,
              stored: 0,
              reserve: 0,
              infinite: false,
              active: true,
              tier: 0,
              amps: 0,
            }
          : from.type === "power"
            ? {
                tier: from.data.tier,
                amps: 1,
                capacity: (VOLTAGES[from.data.tier] ?? 32) * 64,
                stored: from.data.stored,
                reserve: 0,
                active: from.data.stored > 0,
              }
            : electricOutput(from),
        target = toPack
          ? {
              capacity: (to.type === "pack" && to.data.pack.energyCapacity) || 0,
              stored: (to.type === "pack" && to.data.pack.energy) || 0,
              reserve: 0,
              active: true,
              tier: 0,
              amps: 0,
            }
          : toTrash
            ? {
                capacity: Infinity,
                stored: 0,
                reserve: 0,
                active: true,
                tier: 0,
                amps: 0,
              }
            : to.type === "power"
              ? {
                  tier: to.data.tier,
                  amps: 1,
                  capacity: (VOLTAGES[to.data.tier] ?? 32) * 64,
                  stored: to.data.stored,
                  reserve: 0,
                  active: true,
                }
              : to.type === "plant" ? (to.data.industrialFarm ? farmPower(to.data.industrialFarm) :
                to.data.cropManager && cropManagerPower(to.data.cropManager))
              : electricInput(to, draws?.get(to.id));
      if (!source || !target || !wireStillFits(edge, (id) => byId.get(id))) {
        flow.problem = "端口已变化";
        return 0;
      }
      if (!source.active || !target.active) {
        flow.problem = "设备已关闭或未安装电池";
        return 0;
      }
      // A packed factory has no voltage of its own: any power line may feed it, and its own output feeds any line.
      const targetKey = readPort(to, edge.targetHandle)?.key;
      const scoped = energyPortMembers(targetKey);
      const hatch = scoped && to.type === "machine"
        ? installedEnergyPorts(to.data.machineItemId, to.data.spatialBuild, to.id, to.data.aePatterns?.copies).find(({ key }) => scoped.includes(key)) : undefined;
      const targetTier = hatch ? energyHatchTier(hatch.item) ?? target.tier : target.tier;
      const customPacket = source.packetVoltage;
      if (!fromPack && !toPack && !toTrash && (customPacket === undefined
        ? source.tier !== targetTier : customPacket > VOLTAGES[targetTier])) {
        flow.problem = source.tier > targetTier ? "过压，拒绝传输" : "电压不匹配，需要变压器";
        return 0;
      }
      const limit = edge.data?.powerLimit;
      const receivingVoltage = (toPack || toTrash) && limit ? limit.voltage : VOLTAGES[targetTier];
      const packetVoltage = fromPack ? receivingVoltage : customPacket ?? VOLTAGES[source.tier];
      if (limit && packetVoltage > limit.voltage) {
        flow.problem = "超过线缆额定电压";
        return 0;
      }
      const wirePower = limit ? Math.min((edge.data?.rate ?? 0) / 20, packetVoltage * limit.amps) : (edge.data?.rate ?? 0) / 20;
      // Packed factories expose a continuous aggregate power rate rather than a physical voltage tier.
      const wholePackets = !fromPack && (!toPack || customPacket !== undefined);
      if (wholePackets && !(packetVoltage > 0)) return 0;
      const demandLimit = wholePackets && Number.isFinite(requested)
        ? Math.ceil(requested / packetVoltage) * packetVoltage : requested;
      const available = extra ? Math.min(
        openingStock.get(from.id) ?? 0,
        Math.max(0, source.stored - source.reserve),
        Math.max(0, Math.min(packetVoltage * source.amps, source.outputLimit ?? Infinity)
          - (extra.sent.get(from.id) ?? 0)),
      ) : sourceBudget.get(from.id) ?? 0;
      const accepted = extra
        ? Math.max(0, VOLTAGES[target.tier] * target.amps - (extra.received.get(to.id) ?? 0))
        : targetBudget.get(to.id) ?? 0;
      const ampBudgetVoltage = customPacket !== undefined && !toPack && !toTrash ? VOLTAGES[target.tier] : packetVoltage;
      const acceptedPower = customPacket !== undefined && !toPack && !toTrash
        ? Math.floor(accepted / ampBudgetVoltage) * packetVoltage : accepted;
      const physical = to.type === "machine" && !to.data.nonRecipe
        ? (extra?.hatchLimit ?? sharedLimit)(to.id, receivingVoltage, targetKey, wholePackets, packetVoltage) : undefined;
      const transferLimit = Math.min(
        available,
        demandLimit,
        physical?.rate ?? acceptedPower,
        wirePower,
        physical?.room ?? (target.capacity - target.stored),
        // Legacy machine energy snapshots still enforce this machine's own cache limit.
        target.capacity - target.stored,
      );
      const room = target.capacity - target.stored;
      // The fuel loader accepts the last partial packet to reach its exact buffer capacity.
      const fillsLaunchBuffer = to.type === "machine" && isLaunchPad(to.data.machineItemId) &&
        room > 0 && room < packetVoltage && transferLimit === room;
      const amount = wholePackets && !fillsLaunchBuffer
        ? Math.floor(transferLimit / packetVoltage) * packetVoltage : transferLimit;
      if (!(amount > 0)) {
        flow.problem = !edge.data?.rate
          ? "连线已暂停"
          : target.stored >= target.capacity
            ? "接收端电量已满"
            : !available
              ? "输出能力或电源缓存不足"
              : wholePackets && transferLimit > 0
                ? `不足一个 ${packetVoltage.toLocaleString()} EU 电包`
                : "输入电流达到上限";
        return 0;
      }
      const additions = physical?.record(amount);
      const acceptedBudget = customPacket === undefined ? amount : amount / packetVoltage * ampBudgetVoltage;
      if (extra) {
        extra.sent.set(from.id, (extra.sent.get(from.id) ?? 0) + amount);
        extra.received.set(to.id, (extra.received.get(to.id) ?? 0) + acceptedBudget);
      } else {
        sourceBudget.set(from.id, available - amount);
        targetBudget.set(to.id, accepted - acceptedBudget);
      }
      const opening = openingStock.get(from.id);
      if (opening !== undefined) openingStock.set(from.id, Math.max(0, opening - amount));
      if (fromPack) {
        const pack = from.type === "pack" ? from.data.pack : undefined;
        if (pack)
          byId.set(from.id, {
            ...from,
            data: { ...from.data, pack: { ...pack, energy: Math.max(0, pack.energy - amount) } },
          });
      } else if (from.type === "power")
        byId.set(from.id, {
          ...from,
          data: { ...from.data, stored: Math.max(0, from.data.stored - amount) },
        });
      else if (from.type === "machine" && from.data.nonRecipe) {
        const energy = sourceOutputEnergy(from.data);
        byId.set(from.id, {
          ...from,
          data: {
            ...from.data,
            energy: { ...energy, stored: Math.max(0, energy.stored - amount) },
          },
        });
      } else if (!source.infinite)
        byId.set(from.id, {
          ...from,
          data: {
            ...from.data,
            powerDevice: {
              ...from.data.powerDevice!,
              stored: from.data.powerDevice!.stored - amount,
            },
          },
        });
      const latest = byId.get(to.id)!;
      if (latest.type === "trash") {
        flow.amount += amount;
        flow.problem = "";
        changed = true;
        return amount;
      }
      if (latest.type === "pack") {
        byId.set(to.id, {
          ...latest,
          data: {
            ...latest.data,
            pack: {
              ...latest.data.pack,
              energy: Math.min(target.capacity, latest.data.pack.energy + amount),
            },
          },
        });
        flow.amount += amount;
        flow.problem = "";
        changed = true;
        return amount;
      }
      if (latest.type === "power") {
        byId.set(to.id, {
          ...latest,
          data: {
            ...latest.data,
            stored: Math.min(target.capacity, latest.data.stored + amount),
          },
        });
        flow.amount += amount;
        flow.problem = "";
        changed = true;
        return amount;
      }
      if (latest.type === "plant" && latest.data.industrialFarm) {
        byId.set(to.id, { ...latest, data: { ...latest.data, industrialFarm: {
          ...latest.data.industrialFarm, stored: Math.min(target.capacity, target.stored + amount),
        } } });
        flow.amount += amount;
        flow.problem = "";
        changed = true;
        return amount;
      }
      if (latest.type === "plant" && latest.data.cropManager) {
        byId.set(to.id, { ...latest, data: { ...latest.data, cropManager: {
          ...latest.data.cropManager, stored: Math.min(target.capacity, target.stored + amount),
        } } });
        flow.amount += amount;
        flow.problem = "";
        changed = true;
        return amount;
      }
      if (latest.type !== "machine") return 0;
      if (latest.data.powerDevice)
        byId.set(to.id, {
          ...latest,
          data: {
            ...latest.data,
            powerDevice: {
              ...latest.data.powerDevice,
              stored: Math.min(target.capacity, target.stored + amount),
            },
          },
        });
      else {
        const energy = sourceInputEnergy(latest.data) ?? productionEnergy(latest.data);
        const hatchStored = { ...energy.hatchStored };
        for (const [port, eu] of Object.entries(additions ?? {}))
          hatchStored[port] = (hatchStored[port] ?? 0) + eu;
        byId.set(to.id, {
          ...latest,
          data: {
            ...latest.data,
            energy: { ...energy, stored: Math.min(target.capacity, target.stored + amount),
              ...(additions ? { hatchStored } : {}),
            },
          },
        });
      }
      flow.amount += amount;
      flow.problem = "";
      changed = true;
      return amount;
    };
    for (let n = 0; n < edges.length; n++)
      deliverPower(edges[(n + turn + tick) % edges.length]);

    for (const room of cleanrooms) {
      const node = byId.get(room.id);
      if (node?.type !== "machine") continue;
      const advanced = advanceCleanroom(node);
      if (advanced !== node) { byId.set(node.id, advanced); changed = true; }
    }
    const cleanCoverage = cleanrooms.length ? cleanroomCoverage(byId.values()) : undefined;
    // Virtual ticks share a source's rated output across receivers. Only
    // storage present before the ordinary transfers can fund these draws.
    const vialSteps = new Map<number, ExtraPowerStep>();
    function replenishVialPower(node: Extract<BoardNode, { type: "machine" }>, extraTick: number, requested: number) {
      const incoming = vialInputs.get(node.id);
      if (!incoming?.length || requested <= 1e-8) return node;
      let deficit = requested;
      let step = vialSteps.get(extraTick);
      if (!step) {
        step = { sent: new Map(), received: new Map(), hatchLimit: sharedPowerLimits(topology, byId) };
        vialSteps.set(extraTick, step);
      }
      for (let i = 0; i < incoming.length && deficit > 1e-8; i++) {
        const edge = incoming[(i + turn + tick + extraTick) % incoming.length];
        deficit -= deliverPower(edge, step, deficit);
      }
      const updated = byId.get(node.id);
      return updated?.type === "machine" ? updated : node;
    }
    // Bound the total extra electrical work in one ordinary tick as well as
    // the time each boosted card can spend, so many vials cannot stall it.
    let vialBudgetMs = 24;
    for (const id of workOrder) {
      const original = byId.get(id)!;
      if (original.type !== "machine") continue;
      const boost = original.data.timeVialBoost;
      const started = boost ? performance.now() : 0;
      const budget = boost ? Math.max(0, Math.min(vialBudgetMs, Math.max(1, boost.rate / 8))) : 0;
      const measured = advanceWithTimeVial(original, boost, (current, extraTick) => {
        const data = current.data;
        if (
          data.pendingConstruction || data.awaitingDevice ||
          data.aePatterns?.mode === "ae" ||
          data.powerShutdown ||
          (data.nonRecipePaused && (!data.machineItemId?.startsWith("gregtech:") ||
            (!data.machineRecipe?.processing && !data.sharedRecipes?.extra.some((state) => state.processing)))) ||
          sourcePowerDemand(data.nonRecipe) > 0 || finishedAutomatic.has(id) || !isElectricMachine(data.machineItemId)
        )
          return current;
        const canPull = extraTick > 0 && vialInputs.has(id);
        const before = productionEnergy(current.data);
        const supply = canPull && topology.rows.has(id) ? sharedEnergyDraw(current, before, topology, byId).energy : before;
        const demand = canPull ? vialPowerDemand(data, supply) : 0;
        const node = canPull ? replenishVialPower(current, extraTick, demand - supply.stored) : current;
        const previous = node === current ? before : productionEnergy(node.data);
        const advancedNode = captureProduction(node, () => {
          const advanced = spendFactoryEnergy(node, previous, byId, owners, (available) => {
            const inGroup = topology.rows.has(id);
            const room = cleanCoverage?.get(id);
            const energyLoan = inGroup ? sharedEnergyDraw(node, available, topology, byId) : undefined;
            const supply = energyLoan?.energy ?? available;
            if (inGroup && node.data.automatic && automaticLookup) {
              const loan = sharedAutomaticInputs(node, topology, byId);
              const staged = stageAutomatic({ ...node.data, automatic: loan.automatic }, automaticLookup,
                (runtime) => !cleanroomIssue(runtime.recipe, room) && ["正在加工", "缺电暂停"].includes(electricStatus(runtime, supply,
                  node.data.machineItemId, node.data.blastCoilId, 1, node.data.liquidAirHatch)),
                (runtime) => machineParallelLimit(node.data.machineItemId, supply.tier, 1, runtime.recipe, supply, node.data.blastCoilId));
              if (!staged || cleanroomIssue(staged.data.machineRecipe?.recipe, room)) return { data: node.data, energy: available };
              const result = advanceElectric(staged.data.machineRecipe, supply, Math.random,
                node.data.machineItemId, 1, node.data.blastCoilId, node.data.liquidAirHatch,
                (batch) => staged.canFinish(batch) && sharedOutputsFit(id, batch, topology, byId), extraTick > 0,
                recipeNeedsCleanroom(staged.data.machineRecipe?.recipe) ? room?.cleanness : undefined);
              if (result.runtime === staged.data.machineRecipe && result.energy === supply)
                return { data: node.data, energy: available };
              const settled = settleAutomatic({ ...staged.data, machineRecipe: result.runtime }, staged);
              const automatic = loan.settle(settled.automatic!);
              return { data: { ...settled, automatic,
                ...(result.shutdown ? { powerShutdown: true as const, nonRecipePaused: true } : {}) },
                energy: energyLoan ? energyLoan.settle(result.energy) : result.energy };
            }
            const checks = finishChecks?.get(id);
            const destinationFits = inGroup ? (batch: MachineRecipeState) =>
              (!checks || checks(batch)) && sharedOutputsFit(id, batch, topology, byId) : checks;
            const totalCopies = node.data.aePatterns?.copies ?? 1;
            let remainingAmps = energyAmps(supply);
            const step = advanceSharedRecipe<ReturnType<typeof advanceElectric>>(node.data, (runtime, _section, copies, prior) => {
              const remaining = prior?.energy ?? supply;
              const partitioned = !!node.data.sharedRecipes && totalCopies > 1;
              const amps = Math.min(remainingAmps, Math.max(1, Math.floor(energyAmps(supply) * copies / totalCopies)));
              if (partitioned && amps <= 0) return { runtime, energy: remaining, shutdown: prior?.shutdown };
              const scoped = partitioned ? { ...remaining, amps } : remaining;
              if (prior?.shutdown || (runtime && !runtime.processing && (node.data.nonRecipePaused || !spatialRecipeFits(node.data, runtime.recipe) || !!hatchRecipeIssue(node.data, runtime.recipe, runtime))))
                return { runtime, energy: remaining, shutdown: prior?.shutdown };
              if (cleanroomIssue(runtime?.recipe, room)) return { runtime, energy: remaining, shutdown: prior?.shutdown };
              const cleanRecipe = recipeNeedsCleanroom(runtime?.recipe);
              const activeCopies = cleanRecipe ? Math.min(copies, room?.capacity ?? 0) : copies;
              if (cleanRecipe && runtime?.processing && runtime.processing.batches >
                  machineParallelLimit(node.data.machineItemId, scoped.tier, activeCopies, runtime.recipe, scoped, node.data.blastCoilId))
                return { runtime, energy: remaining, shutdown: prior?.shutdown };
              const loan = inGroup && !node.data.automatic ? sharedRecipeInputs(node, runtime, topology, byId) : undefined;
              const result = advanceElectric(loan?.runtime ?? runtime, scoped, Math.random, node.data.machineItemId,
                activeCopies, node.data.blastCoilId, node.data.liquidAirHatch, destinationFits, extraTick > 0,
                cleanRecipe ? room?.cleanness : undefined);
              if (partitioned) remainingAmps = Math.max(0, remainingAmps - Math.min(amps,
                Math.ceil(Math.max(0, remaining.stored - result.energy.stored) / VOLTAGES[supply.tier])));
              return { ...result, runtime: loan ? loan.settle(result.runtime) : result.runtime,
                energy: scoped === remaining ? result.energy : result.energy.stored === remaining.stored ? remaining : { ...remaining, stored: result.energy.stored },
                shutdown: prior?.shutdown || result.shutdown };
            }, state => {
              const native = machineParallelLimit(node.data.machineItemId, supply.tier, 1, state.recipe, supply, node.data.blastCoilId);
              return Math.ceil((state.processing?.batches ?? 1) / Math.max(1, native));
            });
            if (finishChecks?.has(id) && step.data.machineRecipe &&
                step.data.machineRecipe !== node.data.machineRecipe && !step.data.machineRecipe.processing) {
              finishedAutomatic.add(id);
            }
            return { data: step.result.shutdown ? { ...step.data, powerShutdown: true as const, nonRecipePaused: true } : step.data, energy: energyLoan ? energyLoan.settle(step.result.energy) : step.result.energy };
          });
          const needsPowerUpdate = node.data.energy && node.data.energy !== previous;
          if (advanced.data === node.data && advanced.energy === previous && !needsPowerUpdate) return node;
          return { ...node, data: { ...advanced.data, energy: advanced.energy } };
          });
        if (advancedNode !== node) byId.set(id, advancedNode);
        if (!canPull || advancedNode === node) return advancedNode;
        // Pay from the attached source as each extra tick runs, even if the
        // machine had enough local EU. Any pre-charge already paid counts.
        const chargedBefore = Math.max(0, previous.stored - before.stored);
        const spent = Math.max(0, previous.stored - productionEnergy(advancedNode.data).stored);
        return replenishVialPower(advancedNode, extraTick, spent - chargedBefore);
      }, budget);
      if (boost) vialBudgetMs -= performance.now() - started;
      if (measured !== original) changed = true;
    }
  }
  const status = new Map<string, PowerFlow>();
  for (const [id, flow] of totals)
    status.set(id, {
      eut: flow.amount / ticks,
      problem: flow.amount ? "" : flow.problem,
      source: flow.source,
      target: flow.target,
    });
  if (showFlows) publishPowerFlows(status);
  return changed ? nodes.map((node) => byId.get(node.id)!) : nodes;
}
