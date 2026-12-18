import { sharedRecipeOrder } from "../machines/shared-recipes";
import { validWireFilter } from "../wires/wire-filter";
import { carryRuleStructure, originalMachineRun } from "../energy/machine-rules";
import { machineInputCapacity } from "../machines/liquid-air-hatch";
import { energyCapacity, electricMachineDefinition, electricRecipeStats, isElectricMachine, VOLTAGES } from "../energy/model";
import { productionEnergy } from "../energy/production-power";
import { electricBatchLimit, calculateElectricRound } from "../energy/overclock";
import { machineParallelLimit } from "../energy/machine-behavior";
import { blastHeatAvailable, blastHeatRequired, blastHeatShortage } from "../energy/blast-heat";
import { machineOutputCapacity, machinePorts } from "../machines/machine-recipes";
import { electricInput, electricOutput, powerDeviceKind } from "../energy/power-devices";
import { fuelSeconds, isFurnace } from "../machines/furnace/furnace-fuels";
import type { BoardNode } from "../board/node-types";
import { plantDefinition } from "../agriculture/definitions";
import { hasPlantDefinition } from "../agriculture/definitions";
import { harvestDevice } from "../agriculture/harvest-devices";
import { WATER_ID, WATER_PER_SECOND } from "../resource-cards/water/water-core";
import { readPort, validWire, type Wire } from "../wires/model";

/** Items and fluids a packed card buffers for one resource, in its own units. */
export const PACK_ITEM_CAPACITY = 64;
export const PACK_FLUID_CAPACITY = 64_000;
/** The main board's id; every other board belongs to a pack card. */
export const MAIN_BOARD = "main";
/** A furnace burns one coal for eighty seconds; that is the fuel rate a packed furnace asks for. */
const FURNACE_SECONDS_PER_FUEL = 80;
const FURNACE_FUEL = "minecraft:coal";

export interface PackFlow {
  /** Not `id`/`kind`: the save codec would compact such an object into a resource reference and lose the rate. */
  resourceId: string;
  resourceKind: "item" | "fluid";
  /** Per second, always positive. */
  rate: number;
  /** "input" is a deficit the pack must be fed; "output" is a surplus it hands out. */
  direction: "input" | "output";
}

/** A wire that crossed the pack's border when it was packed, kept so unpacking can put it back. */
export interface PackWire {
  key: string;
  kind: "item" | "fluid" | "power";
  direction: "input" | "output";
  innerNodeId: string;
  innerHandleId: string;
  outerNodeId: string;
  outerHandleId: string;
  sourceRecipe: string;
  targetRecipe: string;
  rate: number;
  unit: string;
  transport?: NonNullable<Wire["data"]>["transport"];
  paused?: boolean;
  powerLimit?: NonNullable<Wire["data"]>["powerLimit"];
  filter?: NonNullable<Wire["data"]>["filter"];
  materialRateLimit?: number | null;
}

export interface PackState {
  /** The board holding the packed cards. */
  boardId: string;
  /** The board the pack card itself sits on. */
  parentBoard: string;
  title: string;
  machines: number;
  /** EU a second the packed machines want minus what its generators make; positive means it needs power. */
  euT: number;
  flows: PackFlow[];
  simulation?: { flows: PackFlow[]; euT: number };
  /** Buffered inputs and outputs, keyed `kind:id`. */
  inputs: Record<string, number>;
  outputs: Record<string, number>;
  /** EU held for the power port, and how much it can hold. */
  energy: number;
  energyCapacity: number;
  wires: PackWire[];
  parkedWires?: Wire[];
}

export interface PackSink {
  kind: "item" | "fluid";
  id: string;
  /** Per second the wire carries into the trash card. */
  rate: number;
}

export const flowKey = (kind: string, id: string) => `${kind}:${id}`;
const capacityOf = (key: string) =>
  key.startsWith("fluid:") ? PACK_FLUID_CAPACITY : PACK_ITEM_CAPACITY;
export const packCapacity = (kind: "item" | "fluid") =>
  kind === "fluid" ? PACK_FLUID_CAPACITY : PACK_ITEM_CAPACITY;

interface Totals {
  consumed: Map<string, { kind: "item" | "fluid"; amount: number }>;
  produced: Map<string, { kind: "item" | "fluid"; amount: number }>;
  machines: number;
  euT: number;
  energyCapacity: number;
}

const addTotal = (
  map: Map<string, { kind: "item" | "fluid"; amount: number }>,
  kind: "item" | "fluid",
  id: string,
  amount: number,
) => {
  if (!(amount > 0)) return;
  const key = flowKey(kind, id),
    current = map.get(key);
  map.set(key, { kind, amount: (current?.amount ?? 0) + amount });
};

export function packedMachineRate(
  data: Extract<BoardNode, { type: "machine" }>["data"],
  useRunningRound = false,
  allocatedCopies?: number,
) {
  const { machineItemId, machineRecipe, blastCoilId, aePatterns, pendingConstruction, awaitingDevice } = data;
  if (!machineRecipe || data.nonRecipePaused || data.powerShutdown || aePatterns?.mode === "ae" || pendingConstruction || awaitingDevice) return;
  const recipe = machineRecipe.recipe;
  const totalCopies = aePatterns?.copies ?? 1;
  const copies = allocatedCopies ?? totalCopies;
  if (!isElectricMachine(machineItemId))
    return recipe.durationTicks > 0 ? { recipe, rate: copies * 20 / recipe.durationTicks, eut: 0 } : undefined;

  const supplied = productionEnergy(data);
  const energy = carryRuleStructure(supplied, { ...supplied, stored: Infinity,
    amps: allocatedCopies === undefined ? supplied.amps : Math.max(1, Math.floor((supplied.amps ?? 1) * copies / totalCopies)),
  });
  const required = blastHeatRequired(recipe, machineItemId);
  const blast = originalMachineRun(recipe, energy, machineItemId, blastCoilId)?.blast;
  const available = blast ? blast.coilHeat + blast.voltageBonus : blastHeatAvailable(machineItemId, blastCoilId, energy.tier);
  if (blastHeatShortage(required, available)) return;
  const processing = useRunningRound ? machineRecipe.processing : undefined;
  if (processing) {
    const batches = processing.batches ?? 1;
    const base = electricRecipeStats(machineRecipe, machineItemId);
    const duration = processing.round?.durationTicks ?? base.durationTicks;
    const eut = processing.round?.eut ?? base.eut * batches;
    if (duration > 0) return { recipe, rate: batches * 20 / duration, eut };
  }
  const base = electricRecipeStats({ ...machineRecipe, processing: undefined }, machineItemId);
  if (base.durationTicks <= 0) return;
  const slotLimit = (items: typeof recipe.inputs, upgrade = false) => Math.min(Infinity, ...machinePorts(items).map((item) =>
    Math.floor(machineInputCapacity(item, upgrade, machineRecipe) / item.amount),
  ));
  const batches = Math.min(
    machineParallelLimit(machineItemId, energy.tier, copies, recipe, energy, blastCoilId),
    electricBatchLimit(base.eut, energy, machineItemId, required, available, recipe, blastCoilId),
    slotLimit(recipe.inputs, data.liquidAirHatch),
    Math.min(Infinity, ...machinePorts(recipe.outputs).map((item) =>
      Math.floor(machineOutputCapacity(machineRecipe, item) / item.amount))),
  );
  if (!(batches > 0)) return;
  const round = calculateElectricRound(base, energy, batches, machineItemId, required, available, blastCoilId, copies);
  return { recipe, rate: batches * 20 / round.durationTicks, eut: round.eut, durationTicks: round.durationTicks };
}

function packedMachineRates(data: Extract<BoardNode, { type: "machine" }>["data"], useRunningRound: boolean) {
  const shared = data.sharedRecipes;
  if (!shared || !data.machineRecipe) {
    const work = packedMachineRate(data, useRunningRound);
    return work ? [work] : [];
  }
  const states = [data.machineRecipe, ...shared.extra];
  const order = sharedRecipeOrder(shared);
  const running = order.filter(index => states[index].processing);
  const idle = order.filter(index => !states[index].processing)
    .sort((a, b) => (states[b].priority ?? 0) - (states[a].priority ?? 0));
  let free = data.aePatterns?.copies ?? 1;
  return [...running, ...idle].flatMap(index => {
    const machineRecipe = states[index];
    const copies = Math.min(free, machineRecipe.processing?.reservedCopies ?? machineRecipe.copyLimit ?? free);
    if (copies <= 0) return [];
    const work = packedMachineRate({ ...data, machineRecipe }, useRunningRound, copies);
    if (!work) return [];
    free -= copies;
    return [work];
  });
}

function collect(nodes: readonly BoardNode[], totals: Totals, simulation: boolean, useRunningRound: boolean) {
  for (const node of nodes) {
    if (node.type === "pack") {
      const pack = node.data.pack;
      const inner = simulation ? pack.simulation ?? pack : pack;
      for (const flow of inner.flows)
        addTotal(
          flow.direction === "input" ? totals.consumed : totals.produced,
          flow.resourceKind,
          flow.resourceId,
          flow.rate,
        );
      totals.euT += inner.euT;
      totals.machines += pack.machines;
      totals.energyCapacity += pack.energyCapacity;
      continue;
    }
    if (node.type === "water") {
      addTotal(totals.produced, "fluid", WATER_ID, node.data.water.paused ? 0 : WATER_PER_SECOND);
      continue;
    }
    if (node.type === "plant") {
      const plant = node.data.plant,
        device = harvestDevice(plant.harvester?.resource);
      // A save from a crop that no longer exists must not take the whole board down with it.
      if (!device || plant.harvester?.enabled === false || !hasPlantDefinition(plant.plantId))
        continue;
      const definition = plantDefinition(plant.plantId),
        extras = definition.drops.filter((drop) => !drop.guaranteed),
        extraTotal = extras.reduce((sum, drop) => sum + drop.weight, 0);
      for (const drop of definition.drops) {
        const share = drop.guaranteed ? 1 : extraTotal ? drop.weight / extraTotal : 0;
        addTotal(totals.produced, "item", drop.id, share * device.speed);
      }
      continue;
    }
    if (node.type !== "machine") continue;
    const copies = node.data.aePatterns?.copies ?? 1;
    totals.machines += copies;
    const itemId = node.data.machineItemId;
    if (isElectricMachine(itemId)) totals.energyCapacity += 2 * (electricMachineDefinition(itemId)?.kind === "single" ? 1 : copies) * energyCapacity(productionEnergy(node.data));
    else if (!node.data.debugPower) {
      const capacity = Math.max(electricInput(node)?.capacity ?? 0, electricOutput(node)?.capacity ?? 0);
      totals.energyCapacity += 2 * copies * capacity;
    }
    if (node.data.pendingConstruction) continue;
    if (!node.data.nonRecipe && powerDeviceKind(itemId) === "generator") {
      const output = electricOutput(node);
      if (output?.active && (node.data.powerDevice?.fuelCount ?? 0) > 0)
        totals.euT -= VOLTAGES[output.tier] * output.amps;
      continue;
    }
    const works = packedMachineRates(node.data, useRunningRound);
    if (!works.length) continue;
    for (const work of works) {
      totals.euT += work.eut;
      for (const input of work.recipe.inputs)
        if (input.consumed !== false)
          addTotal(totals.consumed, input.kind as "item" | "fluid", input.id, input.amount * work.rate * (input.consumeChance ?? 1));
      for (const output of work.recipe.outputs)
        addTotal(totals.produced, output.kind as "item" | "fluid", output.id, output.amount * work.rate * (output.chance ?? 1));
    }
    if (isFurnace(itemId)) {
      const id = node.data.furnace?.fuelId ?? FURNACE_FUEL;
      const seconds = fuelSeconds({ id, kind: "item", recipeCount: 0 }, itemId) || FURNACE_SECONDS_PER_FUEL;
      addTotal(totals.consumed, "item", id, copies / seconds);
    }
  }
}

/**
 * What the packed cards take in and hand out, as rates: every machine's recipe is spread over its duration, a furnace
 * adds the coal it burns, the water tank yields its fixed rate and a plant its expected drops at the installed
 * harvester's speed. A nested pack contributes its own ports. Generators inside offset the power draw at their rated
 * output. Resources made and used inside cancel out, and anything a wire feeds to a trash card inside is destroyed
 * before it can leave the pack.
 */
export function summarizePack(
  nodes: readonly BoardNode[],
  sinks: readonly PackSink[] = [],
  { simulation = false, useRunningRound = false } = {},
) {
  const totals: Totals = {
    consumed: new Map(),
    produced: new Map(),
    machines: 0,
    euT: 0,
    energyCapacity: 0,
  };
  collect(nodes, totals, simulation, useRunningRound);
  for (const sink of sinks) {
    const key = flowKey(sink.kind, sink.id),
      made = totals.produced.get(key);
    if (made) made.amount = Math.max(0, made.amount - sink.rate);
  }
  const flows: PackFlow[] = [];
  for (const [key, entry] of totals.consumed) {
    const surplus = totals.produced.get(key);
    const net = entry.amount - (surplus?.amount ?? 0);
    if (net > 1e-9)
      flows.push({
        resourceId: key.slice(key.indexOf(":") + 1),
        resourceKind: entry.kind,
        rate: net,
        direction: "input",
      });
  }
  for (const [key, entry] of totals.produced) {
    const deficit = totals.consumed.get(key);
    const net = entry.amount - (deficit?.amount ?? 0);
    if (net > 1e-9)
      flows.push({
        resourceId: key.slice(key.indexOf(":") + 1),
        resourceKind: entry.kind,
        rate: net,
        direction: "output",
      });
  }
  flows.sort((a, b) => b.rate - a.rate || a.resourceId.localeCompare(b.resourceId));
  return {
    machines: totals.machines,
    energyCapacity: totals.energyCapacity,
    euT: Math.round(totals.euT * 1000) / 1000,
    flows,
  };
}

/** Every item or fluid a wire on this board pours into a trash card, as a per-second sink. */
export function collectTrashSinks(
  nodes: readonly BoardNode[],
  edges: readonly Wire[],
): PackSink[] {
  const byId = new Map(nodes.map((node) => [node.id, node])),
    sinks: PackSink[] = [];
  for (const edge of edges) {
    if (edge.data?.paused) continue;
    const from = byId.get(edge.source),
      to = byId.get(edge.target);
    if (!from || to?.type !== "trash") continue;
    const port = readPort(from, edge.sourceHandle);
    if (!port || (port.resource.kind !== "item" && port.resource.kind !== "fluid")) continue;
    const perSecond = (edge.data?.rate ?? 0) * (edge.data?.unit === "/t" ? 20 : 1);
    if (perSecond > 0)
      sinks.push({ kind: port.resource.kind, id: port.resource.id, rate: perSecond });
  }
  return sinks;
}

function summarizeSimulation(nodes: readonly BoardNode[], edges: readonly Wire[], live: ReadonlySet<string>) {
  const simulated = nodes.filter((node) => !live.has(node.id) && node.type !== "power");
  const { flows, euT } = summarizePack(simulated, collectTrashSinks(simulated, edges), { simulation: true });
  return { flows, euT };
}

export function createPack(
  boardId: string,
  parentBoard: string,
  nodes: readonly BoardNode[],
  wires: PackWire[],
  edges: readonly Wire[],
  live: ReadonlySet<string>,
): PackState {
  const summary = summarizePack(nodes, collectTrashSinks(nodes, edges));
  const simulation = summarizeSimulation(nodes, edges, live);
  return {
    boardId,
    parentBoard,
    title: "打包工厂",
    machines: summary.machines,
    euT: summary.euT,
    flows: summary.flows,
    inputs: {},
    outputs: {},
    energy: 0,
    energyCapacity: summary.energyCapacity,
    simulation,
    wires,
  };
}

/** Recomputes the numbers after its cards changed inside the sub-canvas, keeping the stored buffers. */
export function refreshPack(
  pack: PackState,
  nodes: readonly BoardNode[],
  edges: readonly Wire[],
  live: ReadonlySet<string>,
): PackState {
  const summary = summarizePack(nodes, collectTrashSinks(nodes, edges));
  const simulation = summarizeSimulation(nodes, edges, live);
  const capacity = summary.energyCapacity;
  return {
    ...pack,
    machines: summary.machines,
    euT: summary.euT,
    flows: summary.flows,
    energyCapacity: capacity,
    simulation,
    energy: Math.min(pack.energy, capacity),
  };
}

// Refresh child factories before their parents so each machine contributes once to each containing factory.
export function refreshFactories(nodes: BoardNode[], edges: readonly Wire[], live: ReadonlySet<string>): BoardNode[] {
  const children = new Map<string, BoardNode[]>();
  for (const node of nodes) {
    const board = node.board ?? MAIN_BOARD;
    const group = children.get(board) ?? [];
    group.push(node);
    children.set(board, group);
  }
  const refreshed = new Map<string, BoardNode>();
  const visiting = new Set<string>();
  const refresh = (node: BoardNode): BoardNode => {
    if (node.type !== "pack") return node;
    const prior = refreshed.get(node.id);
    if (prior) return prior;
    if (visiting.has(node.id)) return node;
    visiting.add(node.id);
    const pack = node.data.pack;
    const inside = (children.get(pack.boardId) ?? []).map(refresh);
    const next = { ...node, data: { ...node.data, pack: refreshPack(pack, inside, edges, live) } };
    visiting.delete(node.id);
    refreshed.set(node.id, next);
    return next;
  };
  return nodes.map(refresh);
}

/** A packed factory can use the fraction of a tick that its tightest output can hold. */
export function packOutputSeconds(pack: PackState, seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  for (const flow of (pack.simulation ?? pack).flows) {
    if (flow.direction !== "output" || flow.rate <= 0) continue;
    const key = flowKey(flow.resourceKind, flow.resourceId);
    const room = Math.max(0, capacityOf(key) - (pack.outputs[key] ?? 0));
    seconds = Math.min(seconds, room / flow.rate);
  }
  return seconds;
}

export function advancePack(pack: PackState, seconds: number, localEnergy = 0): PackState {
  seconds = packOutputSeconds(pack, seconds);
  if (seconds <= 0) return pack;
  const { flows, euT } = pack.simulation ?? pack;
  if (!flows.length && !euT) return pack;
  const energyNeed = Math.max(0, euT * 20 * seconds - localEnergy);
  const energyGain = Math.max(0, -euT * 20 * seconds);
  for (const flow of flows) {
    if (flow.direction !== "input") continue;
    const key = flowKey(flow.resourceKind, flow.resourceId);
    if ((pack.inputs[key] ?? 0) + 1e-9 < flow.rate * seconds) return pack;
  }
  if (energyNeed > 0 && pack.energy + 1e-9 < energyNeed) return pack;
  const inputs = { ...pack.inputs },
    outputs = { ...pack.outputs };
  for (const flow of flows) {
    const key = flowKey(flow.resourceKind, flow.resourceId),
      amount = flow.rate * seconds;
    if (flow.direction === "input") inputs[key] = (inputs[key] ?? 0) - amount;
    else outputs[key] = (outputs[key] ?? 0) + amount;
  }
  const energy = Math.min(
    pack.energyCapacity,
    Math.max(0, pack.energy - energyNeed + energyGain),
  );
  return { ...pack, inputs, outputs, energy };
}

/** Fills in what an older pack card did not store, so a save from before the power port still loads. */
export function repairPackState(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const pack = value as Partial<PackState> & {
    flows?: Array<Record<string, unknown>>;
  };
  if (typeof pack.boardId !== "string") return value;
  const euT = Number.isFinite(pack.euT) ? (pack.euT as number) : 0;
  // The first pack cards stored a flow as `id`/`kind`; those names collide with the save codec's resource
  // shorthand, so they were renamed. Old saves are rewritten here instead of failing their checksum on load.
  const flows = (Array.isArray(pack.flows) ? pack.flows : [])
    .map((flow) => ({
      resourceId: typeof flow.resourceId === "string" ? flow.resourceId : String(flow.id ?? ""),
      resourceKind: flow.resourceKind ?? flow.kind,
      rate: Number(flow.rate),
      direction: flow.direction,
    }))
    .filter(
      (flow) =>
        !!flow.resourceId &&
        (flow.resourceKind === "item" || flow.resourceKind === "fluid") &&
        Number.isFinite(flow.rate) &&
        flow.rate > 0 &&
        (flow.direction === "input" || flow.direction === "output"),
    ) as PackFlow[];
  return {
    ...pack,
    title: typeof pack.title === "string" ? pack.title : "打包工厂",
    parentBoard: typeof pack.parentBoard === "string" ? pack.parentBoard : MAIN_BOARD,
    machines: Number.isSafeInteger(pack.machines) && (pack.machines ?? 0) >= 0 ? pack.machines : 0,
    euT,
    energy: Number.isFinite(pack.energy) ? pack.energy : 0,
    energyCapacity: Number.isFinite(pack.energyCapacity)
      ? pack.energyCapacity
      : Math.max(0, Math.round(euT * 20 * 64)),
    inputs: pack.inputs && typeof pack.inputs === "object" ? pack.inputs : {},
    outputs: pack.outputs && typeof pack.outputs === "object" ? pack.outputs : {},
    flows,
    wires: Array.isArray(pack.wires) ? pack.wires : [],
  };
}

export function isPackState(value: unknown): value is PackState {
  if (!value || typeof value !== "object") return false;
  const pack = value as PackState;
  if (
    typeof pack.boardId !== "string" ||
    typeof pack.parentBoard !== "string" ||
    typeof pack.title !== "string" ||
    !Number.isSafeInteger(pack.machines) ||
    pack.machines < 0 ||
    !Number.isFinite(pack.euT) ||
    !Number.isFinite(pack.energy) ||
    pack.energy < 0 ||
    !Number.isFinite(pack.energyCapacity) ||
    pack.energyCapacity < 0 ||
    !Array.isArray(pack.flows) ||
    !Array.isArray(pack.wires) ||
    (pack.parkedWires !== undefined && (!Array.isArray(pack.parkedWires) || pack.parkedWires.length > 10000 ||
      !pack.parkedWires.every(wire => wire && validWire(wire))))
  )
    return false;
  if (
    !pack.flows.every(
      (flow) =>
        typeof flow.resourceId === "string" &&
        (flow.resourceKind === "item" || flow.resourceKind === "fluid") &&
        (flow.direction === "input" || flow.direction === "output") &&
        Number.isFinite(flow.rate) &&
        flow.rate > 0,
    )
  )
    return false;
  if (
    !pack.wires.every(
      (wire) =>
        typeof wire.key === "string" &&
        ["item", "fluid", "power"].includes(wire.kind) &&
        (wire.direction === "input" || wire.direction === "output") &&
        typeof wire.innerNodeId === "string" &&
        typeof wire.innerHandleId === "string" &&
        typeof wire.outerNodeId === "string" &&
        typeof wire.outerHandleId === "string" &&
        (wire.paused === undefined || typeof wire.paused === "boolean") &&
        (wire.filter === undefined || validWireFilter(wire.filter)) &&
        (wire.materialRateLimit == null || Number.isFinite(wire.materialRateLimit) && wire.materialRateLimit >= 0),
    )
  )
    return false;
  for (const map of [pack.inputs, pack.outputs]) {
    if (!map || typeof map !== "object" || Array.isArray(map)) return false;
    for (const [key, amount] of Object.entries(map)) {
      if (!/^(item|fluid):/.test(key)) return false;
      if (!Number.isFinite(amount) || amount < 0 || amount > capacityOf(key) + 1e-6) return false;
    }
  }
  return true;
}
