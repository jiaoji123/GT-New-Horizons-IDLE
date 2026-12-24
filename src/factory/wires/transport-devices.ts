import { LASER_TUNNEL } from "../power/laser-tunnel";
import { validWireFilter, type WireFilter } from "./wire-filter";
// GregTech main pipe registry, matching docs/GTNH管道与电线传输参数表.md.
import { rcTankWireRate } from "../machines/rc-tank/model";
import { FAUCET, FAUCET_RATE } from "../smeltery/model";
import catalog from "./transport-catalog.json";
import type { IndexedResource } from "../../items/types";
import type { Inventory, Stack } from "../../inventory/model";
import { putInto } from "../containers/chests/chest-transfer";
import type { Wire } from "./model";

export const MAX_ITEM_RATE = 32768;
export const MAX_FLUID_RATE = 20000000;
export const MAX_WIRE_VOLTAGE = 2147483640;
export const MAX_WIRE_AMPS = 16000000;
export const MAX_WIRE_POWER = MAX_WIRE_VOLTAGE * MAX_WIRE_AMPS;
export type WirePowerLimit = { voltage: number; amps: number };
export type TransportDevice = {
  kind: "item" | "fluid" | "power";
  rate: number;
  powerLimit?: WirePowerLimit;
};
const tiers = ["ULV", "LV", "MV", "HV", "EV", "IV", "LuV", "ZPM", "UV", "UHV", "UEV", "UIV", "UMV", "UXV", "MAX"];
const devices = new Map<number, TransportDevice>();
for (const row of catalog) {
  if (row.kind === "item") {
    const divisors = row.tinySmall ? [16, 8, 4, 2, 1] : [4, 2, 1];
    row.ids!.forEach((id, index) => {
      const divisor = divisors[index % divisors.length];
      const slots = Math.max(Math.floor(row.slots! / divisor), 1);
      const seconds = Math.max(Math.floor(divisor / row.slots!), 1);
      devices.set(id, { kind: "item", rate: slots * 64 / seconds });
    });
  } else if (row.kind === "fluid") {
    const base = row.capacity!;
    const rates = row.explicitRates ?? [
      Math.floor(base / 6) * 20, Math.floor(base / 3) * 20, base * 20,
      base * 40, base * 80, base * 80, Math.floor(base / 3) * 180,
    ];
    row.ids!.forEach((id, index) => devices.set(id, { kind: "fluid", rate: rates[index] }));
  } else {
    const voltage = row.tier === "MAX" ? MAX_WIRE_VOLTAGE : 8 * 4 ** tiers.indexOf(row.tier!);
    const multipliers = [1, 2, 4, 8, 12, 16];
    for (let index = 0; index < (row.cable ? 12 : 6); index++) {
      const amps = row.amps! * multipliers[index % 6];
      devices.set(row.startId! + index, { kind: "power", rate: voltage * amps * 20, powerLimit: { voltage, amps } });
    }
  }
}
export function transportDevice(resource: IndexedResource): TransportDevice | undefined {
  if (resource.kind !== "item") return;
  if (resource.id === "minecraft:hopper") return { kind: "item", rate: 20 / 8 };
  if (resource.id === FAUCET || resource.id === "tconstruct:searedblocknether@1")
    return { kind: "fluid", rate: FAUCET_RATE };
  const match = /^gregtech:gt\.blockmachines@(\d+)$/.exec(resource.id);
  return match ? devices.get(Number(match[1])) : undefined;
}
export function materialWireRates(data: NonNullable<Wire["data"]>) {
  const source = rcTankWireRate(data.sourceRecipe);
  const pipe = data.transport ? transportDevice(data.transport.resource)?.rate ?? 0 : 0;
  return { source, pipe, maximum: Math.max(source, pipe) };
}

function configuredMaterialRate(data: NonNullable<Wire["data"]>) {
  return Math.min(data.materialRateLimit ?? Infinity, materialWireRates(data).maximum);
}

export function configureMaterialWire(wire: Wire, kind: "item" | "fluid", limit: number | null | undefined, filter?: WireFilter) {
  const data = wire.data;
  if (!data || (limit != null && (!Number.isFinite(limit) || limit < 0 || limit > materialWireRates(data).maximum)) ||
      (filter !== undefined && (!validWireFilter(filter) || kind === "fluid" && !!filter.orePattern))) throw new Error("连线速率或过滤规则无效");
  if (limit === undefined) return { ...wire, data: { ...data, filter } };
  const next = { ...data, materialRateLimit: limit, filter };
  return { ...wire, data: { ...next, rate: configuredMaterialRate(next) } };
}

export function removeMaterialWireTransport(wire: Wire, bag: Inventory, kind: string | undefined) {
  const data = wire.data;
  if (!data?.transport || (kind !== "item" && kind !== "fluid")) throw new Error("这根连线上没有可取回的管道");
  if (bag.held) throw new Error("请先放下手中的物品");
  const next = { ...data, transport: undefined, powerLimit: undefined };
  return { wire: { ...wire, data: { ...next, rate: configuredMaterialRate(next) } },
    inventory: { ...bag, held: data.transport } };
}

// When the source changes, keep the installed pipe but recalculate the tank's built-in speed.
export function rcTankReconnectRate(wire: Wire | undefined, sourceRecipe: string): { rate: number; unit: "/t" | "/s" } | undefined {
  if (wire?.data?.sourceRecipe === sourceRecipe) return;
  const next = rcTankWireRate(sourceRecipe);
  if (!next && !rcTankWireRate(wire?.data?.sourceRecipe)) return;
  const pipe = wire?.data?.transport && transportDevice(wire.data.transport.resource);
  return { rate: Math.min(wire?.data?.materialRateLimit ?? Infinity, Math.max(next, pipe?.rate ?? 0)), unit: next ? "/t" : "/s" };
}
export function validWirePower(value: unknown): value is WirePowerLimit {
  const limit = value as WirePowerLimit | undefined;
  return !!limit && Number.isInteger(limit.voltage) && limit.voltage >= 0 && limit.voltage <= MAX_WIRE_VOLTAGE &&
    Number.isInteger(limit.amps) && limit.amps >= 0 && limit.amps <= MAX_WIRE_AMPS;
}
export function validWireDevice(value: unknown) {
  const stack = value as Stack | undefined;
  return !!stack && stack.count === 1 && !!stack.resource && !!transportDevice(stack.resource);
}
export function refundRemovedWirePipes(wires: readonly Wire[], inventory: Inventory,
  handleOverflow?: (wire: Wire, stack: Stack) => boolean) {
  let slots = inventory.slots;
  for (const wire of wires) {
    const pipe = wire.data?.transport;
    if (!pipe) continue;
    const kind = transportDevice(pipe.resource)?.kind;
    if (kind !== "item" && kind !== "fluid" && kind !== "power") continue;
    const returned = putInto(slots, pipe);
    if (returned.rest && !handleOverflow?.(wire, returned.rest))
      return kind === "power" ? "背包空间不足，无法返还线缆" : "背包空间不足，无法返还管道";
    slots = returned.slots;
  }
  return slots === inventory.slots ? inventory : { ...inventory, slots };
}

export function pruneDisconnectedWires(edges: Wire[], inventory: Inventory, stillFits: (wire: Wire) => boolean,
  handleOverflow?: (wire: Wire, stack: Stack) => boolean) {
  let nextInventory = inventory;
  let cableBlocked = false;
  const kept = edges.filter((wire) => {
    if (stillFits(wire)) return true;
    const cable = wire.data?.transport;
    if (!cable) return false;
    const refund = refundRemovedWirePipes([wire], nextInventory, handleOverflow);
    if (typeof refund === "string") {
      cableBlocked = true;
      return true;
    }
    nextInventory = refund;
    return false;
  });
  return { edges: kept.length === edges.length ? edges : kept, inventory: nextInventory, cableBlocked };
}

export function installWireTransport(wire: Wire, bag: Inventory, kind: string | undefined, fromBag?: number) {
  if (!wire.data) throw new Error("连线已不存在");
  if (wire.data.sourceRecipe.startsWith(LASER_TUNNEL)) throw new Error("激光隧道的速率由动力仓决定");
  if (fromBag !== undefined && (!Number.isInteger(fromBag) || fromBag < 0 || fromBag >= bag.slots.length))
    throw new Error("背包槽位无效");
  const stack = fromBag === undefined ? bag.held : bag.slots[fromBag];
  const device = stack && transportDevice(stack.resource);
  if (!stack || !device) throw new Error("请从背包拿起或拖入可用的传输设备");
  if (device.kind !== kind) throw new Error("传输设备与连线类型不匹配");
  if (wire.data.transport?.resource.id === stack.resource.id) return {
    wire: { ...wire, data: { ...wire.data, rate: Math.min(device.kind === "power" ? Infinity : wire.data.materialRateLimit ?? Infinity,
      Math.max(device.rate, rcTankWireRate(wire.data.sourceRecipe))),
      unit: device.kind === "power" || rcTankWireRate(wire.data.sourceRecipe) ? "/t" as const : "/s" as const, powerLimit: device.powerLimit } },
    inventory: bag,
  };
  const remaining = stack.count > 1 ? { ...stack, count: stack.count - 1 } : null;
  let slots = bag.slots;
  let held = fromBag === undefined ? remaining : bag.held;
  if (fromBag !== undefined) {
    slots = [...slots];
    slots[fromBag] = remaining;
  }
  if (wire.data.transport) {
    const returned = putInto(slots, wire.data.transport);
    if (returned.rest) {
      if (held) throw new Error("背包需要空位以取回原管道或线缆");
      held = returned.rest;
    }
    slots = returned.slots;
  }
  return {
    wire: { ...wire, data: { ...wire.data, rate: Math.min(device.kind === "power" ? Infinity : wire.data.materialRateLimit ?? Infinity,
      Math.max(device.rate, rcTankWireRate(wire.data.sourceRecipe))), unit: device.kind === "power" || rcTankWireRate(wire.data.sourceRecipe) ? "/t" as const : "/s" as const,
      transport: { resource: structuredClone(stack.resource), count: 1 }, powerLimit: device.powerLimit } },
    inventory: { ...bag, slots, held },
  };
}
