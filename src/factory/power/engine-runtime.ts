import { rocketAirIntake } from "./rocket-air-intake";
import { CHEMICAL_ENGINE_SOURCE, chemicalDynamo } from "./chemical-dynamo";
import type { MachineNode } from "../machines/MachineCard";
import { energyCapacity, VOLTAGES } from "../energy/model";
import { sourceDynamoLimit, sourceOutputEnergy } from "../energy/power-devices";
import { meterResource } from "../overview/production-meter";
import { defaultBoilerState, type EngineCycleState } from "./boiler";
import { generatorSlotKey, type GeneratorFlow } from "./generator";
import { powerPlannerData } from "./planner/planner-data";
import { neutralArmResource, rocketBatch, rocketOutputEUt } from "./planner/sources/engines";

type InputStock = {
  fuel: GeneratorFlow;
  find: (name: string) => GeneratorFlow | undefined;
  read: (flow?: GeneratorFlow) => number;
  spend: (flow: GeneratorFlow | undefined, amount: number) => void;
};

function reset(cycle: EngineCycleState, fault?: EngineCycleState["fault"], keepPower = false) {
  cycle.runtime = 0;
  cycle.left = 0;
  cycle.heat = 0;
  if (!keepPower) cycle.power = 0;
  cycle.boosted = false;
  cycle.fault = fault;
  return 0;
}

function rocketTick(c: EngineCycleState, stock: InputStock, density: number, limit: number, room: number) {
  const air = stock.find("Air"), co2 = stock.find("Carbon Dioxide"), hydrogen = stock.find("Liquid Hydrogen");
  const airUsed = Math.floor(c.power / 100);
  const co2Used = c.runtime % 72 === 0 ? (c.boosted ? 3 : 1) : 0;
  if (stock.read(air) < airUsed) return reset(c, "air", true);
  if (stock.read(co2) < co2Used) return reset(c, "co2", true);
  const starting = !c.left;
  const hydrogenUsed = Math.floor(c.power * 3 / 1000);
  const boosted = starting ? !!hydrogen && stock.read(hydrogen) >= Math.max(1, hydrogenUsed) : c.boosted;
  const batch = starting ? rocketBatch(stock.read(stock.fuel), density, boosted) : undefined;
  if (starting && !batch) return reset(c, "fuel", true);
  const power = batch?.power ?? c.power;
  if (rocketOutputEUt(power) > limit) return reset(c, "dynamo");
  const output = c.heat >= (starting ? 2000 : 1000) ? rocketOutputEUt(Math.min(power, c.heat)) : 0;
  if (output > room + 1e-9) {
    c.fault = "output";
    return 0;
  }
  if (batch) {
    stock.spend(stock.fuel, batch.fuel);
    if (boosted) stock.spend(hydrogen, hydrogenUsed);
    c.power = power;
    c.boosted = boosted;
    c.left = 21;
  }
  stock.spend(air, airUsed);
  stock.spend(co2, co2Used);
  c.heat = Math.min(c.power, c.heat + Math.floor(c.power / 2000));
  c.left--;
  c.runtime = (c.runtime + 1) % 1002;
  return output;
}

function chemicalTick(c: EngineCycleState, stock: InputStock, density: number, coefficient: number, limit: number) {
  if (!c.left) {
    const fuel = stock.read(stock.fuel);
    if (!fuel) {
      c.power = 0;
      c.boosted = false;
      c.fault = "fuel";
      return 0;
    }
    const promoter = stock.find("Combustion Promoter");
    const amount = stock.read(promoter);
    const efficiency = amount ? Math.floor(15000 * Math.exp(-coefficient * fuel / amount)) : 0;
    const power = Math.floor(Math.floor(fuel * density / 20) * efficiency / 10000);
    if (power > limit) return reset(c, "dynamo");
    stock.spend(stock.fuel, fuel);
    stock.spend(promoter, amount);
    c.power = power;
    c.boosted = amount > 0;
    c.left = 20;
  }
  if (!c.boosted) c.fault = "promoter";
  if (c.power > limit) return reset(c, "dynamo");
  c.left--;
  c.heat = Math.min(200, c.heat + 1);
  return c.power;
}

function neutralTick(c: EngineCycleState, stock: InputStock, rate: number, density: number,
  structure: typeof powerPlannerData.lneStructureTiers[number], base: typeof powerPlannerData.lneBases[number] | undefined,
  paused: boolean, limit: number, copies: number, armTier: number, armLimit: number) {
  const acid = paused ? 0 : Math.min(stock.read(stock.fuel), rate);
  let output = 0;
  if (acid) {
    stock.spend(stock.fuel, acid);
    if (c.left) c.left--;
    else {
      const booster = base && stock.find(base.name + " Dust");
      c.boosted = !!booster && stock.read(booster) > 0;
      if (base && c.boosted) {
        stock.spend(booster, 1);
        c.left = base.boostTicks;
      }
    }
    const multiplier = c.boosted ? base?.multiplier ?? 1 : 1;
    c.power = Math.min(Math.floor(acid * density * multiplier) * copies, limit);
    output = Math.floor(c.power * c.heat / 10000);
    c.heat = Math.min(10000, c.heat + 50);
    c.residue += Math.floor(0.05 * density ** 0.8 * acid * c.factor / 1000);
    if (Math.abs(c.factor - c.goal) <= 15) {
      do c.goal = 700 + Math.floor(Math.random() * 601);
      while (Math.abs(c.factor - c.goal) <= 50);
    }
    const step = (Math.floor(Math.random() * 23) - 7) * Math.sign(c.goal - c.factor);
    c.factor = Math.max(500, Math.min(1500, c.factor + step));
  } else if (!paused) {
    c.heat = 0;
    c.power = 0;
    c.fault = "fuel";
  }
  const armId = neutralArmResource(armTier);
  const arm = armId ? stock.find(armId) : undefined;
  const count = Math.min(armLimit, stock.read(arm));
  const boost = count ? Math.sqrt(count) * (armTier <= 4 ? 1.2 : 1.4) ** armTier : 1;
  c.runtime = (c.runtime + 1) % 1200;
  if (count && !c.runtime && Math.floor(Math.random() * 45 * (armTier + 2)) < count) stock.spend(arm, 1);
  const decay = Math.floor(structure.baseDecay * boost * c.residue ** 0.08 * (paused ? 0.1 : 1));
  c.residue = Math.max(0, c.residue - decay);
  if (!paused && c.residue > Math.max(99999, structure.residueCapacity)) return reset(c, "residue");
  return output;
}

export function advanceBatchEngine(node: MachineNode, model: { inputs: GeneratorFlow[] }, dt: number): MachineNode {
  if (!(dt > 0)) return node;
  const { data } = node;
  const { sourceId, settings = {} } = data.nonRecipe!;
  const chemical = sourceId === CHEMICAL_ENGINE_SOURCE;
  const dynamo = chemical ? chemicalDynamo(data) : undefined;
  const energy = sourceOutputEnergy(data);
  if (!energy.amps || (chemical && !dynamo)) return node;
  const state = data.boiler ?? defaultBoilerState();
  const previous = state.engineCycle;
  const cycle: EngineCycleState = previous ? { ...previous } : {
    elapsed: 0, runtime: 0, left: 0, heat: 0, power: 0, boosted: false, residue: 0, factor: 1000, goal: 1000,
  };
  const rocket = sourceId === "large-rocket-engine", neutral = sourceId === "large-neutralization-engine";
  const fuel = model.inputs[0];
  if (!fuel) return node;
  const value = (rocket ? powerPlannerData.rocketFuels : neutral ? powerPlannerData.chemFuels :
    powerPlannerData.ucfeFuels).find((entry) => entry.name === fuel.name);
  if (!value?.euPerLiter) return node;
  const density = value.euPerLiter;
  const coefficient = "promoterCoefficient" in value ? Number(value.promoterCoefficient ?? 0.04) : 0.04;
  const base = powerPlannerData.lneBases.find((entry) => entry.name === settings.base);
  const structureName = data.spatialBuild ? "T" + (data.spatialBuild.structureTier ?? 1) : settings.structure;
  const structure = powerPlannerData.lneStructureTiers.find((entry) => entry.name === structureName) ??
    powerPlannerData.lneStructureTiers[0];
  const armTier = powerPlannerData.lneRobotArms.find((entry) => entry.name === settings.armTier)?.tier ?? 2;
  const armLimit = Math.min(16, Math.max(0, Math.floor(Number(settings.arms) || 0)));
  const copies = data.aePatterns?.copies ?? 1;
  const inputs = { ...state.inputs };
  let measured = node;
  const stock: InputStock = {
    fuel,
    find: (name) => model.inputs.find((flow) => flow.name === name),
    read: (flow) => flow ? Math.floor((inputs[generatorSlotKey(flow.resource)] ?? 0) / copies) : 0,
    spend: (flow, liters) => {
      if (!flow || !liters) return;
      const key = generatorSlotKey(flow.resource), amount = liters * copies;
      inputs[key] -= amount;
      measured = meterResource(measured, "input", flow.resource.kind, flow.resource.id, amount);
    },
  };
  const capacity = energyCapacity(energy);
  const installedLimit = sourceDynamoLimit(data);
  const limit = Number.isFinite(installedLimit) ? installedLimit : energy.amps * VOLTAGES[energy.tier];
  let stored = energy.stored;
  let shutdown = data.powerShutdown;
  const paused = data.nonRecipePaused === true;
  if (paused && !previous) return node;
  const elapsed = cycle.elapsed + dt;
  const ticks = Math.floor((elapsed + 1e-9) * 20);
  cycle.elapsed = Math.max(0, elapsed - ticks / 20);
  if (paused && rocket) {
    reset(cycle, cycle.fault === "output" ? undefined : cycle.fault, true);
    cycle.generatedEUt = 0;
  }
  if (paused && neutral) {
    cycle.heat = 0;
    cycle.power = 0;
  }
  for (let i = 0; i < ticks; i++) {
    const finishChemical = chemical && cycle.left > 0 && !shutdown;
    if (paused && !finishChemical && (!neutral || !cycle.residue)) break;
    if (!paused || finishChemical) cycle.fault = undefined;
    const output = rocket ? rocketTick(cycle, stock, density, limit / copies, (capacity - stored) / copies)
      : neutral ? neutralTick(cycle, stock, Math.floor(fuel.perSecond / copies / 20), density, structure, base, paused, limit, copies, armTier, armLimit)
      : chemicalTick(cycle, stock, density, coefficient, dynamo!.limitPerMachine);
    if (rocket) cycle.generatedEUt = output;
    if (cycle.fault === "air" || cycle.fault === "residue" || cycle.fault === "dynamo") { shutdown = true; break; }
    stored = Math.min(capacity, stored + (neutral ? output : output * copies));
    if ((cycle.fault === "fuel" && !neutral) || cycle.fault === "co2" || cycle.fault === "output") break;
  }
  if (measured === node && stored === energy.stored && shutdown === data.powerShutdown && previous &&
    (Object.keys(cycle) as (keyof EngineCycleState)[]).every((key) => cycle[key] === previous[key])) return node;
  return { ...measured, data: { ...measured.data,
    ...(shutdown ? { powerShutdown: true as const, nonRecipePaused: true } : {}),
    energy: { ...energy, stored }, boiler: { ...state, inputs, engineCycle: cycle },
  } };
}

export function advanceRocketWithIntake(node: MachineNode, model: { inputs: GeneratorFlow[] }, dt: number): MachineNode {
  if (!(dt > 0)) return node;
  const intake = rocketAirIntake(node.data);
  const air = model.inputs.find(({ name }) => name === "Air");
  if (!intake || !air) return advanceBatchEngine(node, model, dt);
  const key = generatorSlotKey(air.resource);
  let phase = node.data.boiler?.airIntakeSeconds ?? 0;
  while (dt > 1e-9) {
    const step = Math.min(dt, 1 - phase);
    const boiler = node.data.boiler;
    // Let an empty, freshly started engine wait for its first intake pulse.
    if ((boiler?.inputs?.[key] ?? 0) > 0 || boiler?.engineCycle?.left)
      node = advanceBatchEngine(node, model, step);
    phase += step;
    dt -= step;
    if (phase + 1e-9 < 1) continue;
    phase = 0;
    const state = node.data.boiler ?? defaultBoilerState();
    const stored = state.inputs?.[key] ?? 0;
    const added = Math.max(0, Math.min(intake.liters, intake.capacity - stored));
    if (added > 0) node = { ...node, data: { ...node.data, boiler: {
      ...state, inputs: { ...state.inputs, [key]: stored + added },
    } } };
  }
  const state = node.data.boiler ?? defaultBoilerState();
  return phase === (state.airIntakeSeconds ?? 0) ? node : {
    ...node, data: { ...node.data, boiler: { ...state, airIntakeSeconds: phase } },
  };
}
