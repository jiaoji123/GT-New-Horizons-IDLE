import { cleanroomCoverage, cleanroomIssue } from "../../factory/machines/cleanroom";
import { recipeNeedsCleanroom } from "../../recipes/cleanroom";
import { chestById } from "../../factory/containers/chests/chests";
import { factoryOwners } from "./factory-links";
import { advanceElectricAssembly } from "../crafting/machine-patterns";
import { productionEnergy } from "../../factory/energy/production-power";
import { spendFactoryEnergy } from "../../factory/packs/factory-energy";
import type { BoardNode } from "../../factory/board/node-types";
import { deposit, withdraw } from "../storage/model";
import { machinePorts, machineSlotKey, isManualWorkbench } from "../../factory/machines/machine-recipes";
import { transferMachineSlot } from "../../factory/machines/machine-transfer";
import type { Stack } from "../../inventory/model";
import { aeItemKey } from "../storage/model";
import { bufferCapacity, bufferCountAfterDeposit, bufferVoids } from "../../factory/wires/buffer-upgrades";
import { flowKey } from "../../factory/packs/pack-core";
import { isFurnace, fuelSeconds } from "../../factory/machines/furnace/furnace-fuels";
import type { FurnaceRecipeLookup } from "../../factory/machines/furnace/furnace-auto";
import { emptyFurnace } from "../../factory/machines/furnace/furnace";
import { powerDeviceKind, defaultPowerDevice, fuelDefinition } from "../../factory/energy/power-devices";
import { stepAssembly } from "../crafting/assembly-orders";

type Core = Extract<BoardNode, { type: "ae" }>;
const whitelistSets = new WeakMap<readonly string[], ReadonlySet<string>>();
function whitelistIndex(ids: readonly string[]) {
  let index = whitelistSets.get(ids);
  if (!index) {
    index = new Set(ids);
    whitelistSets.set(ids, index);
  }
  return index;
}

// Item logistics run on the existing clock. Fractional time stays outside the save and never accumulates while paused.
export function stepAE(nodes: BoardNode[], credits: Map<string, number>, dt: number, lookupFurnace?: FurnaceRecipeLookup,
  cores: readonly Core[] = nodes.filter((node): node is Core => node.type === "ae")): BoardNode[] {
  if (!cores.some((node) => node.data.ae.enabled)) {
    credits.clear();
    return nodes;
  }
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let owners: ReturnType<typeof factoryOwners> | undefined;
  const claimed = new Set<string>(),
    alive = new Set<string>();
  let changed = false;
  for (const original of cores) {
    let state = original.data.ae;
    if (!state.enabled) continue;
    for (const link of state.links) {
      let target = byId.get(link.target);
      if (
        !target ||
        target.type === "ae" ||
        target.type === "assembler" ||
        (target.type === "chest" && chestById(target.data.chestId).patternOnly) ||
        (target.type === "machine" && isManualWorkbench(target.data.machineItemId)) ||
        claimed.has(target.id)
      )
        continue;
      claimed.add(target.id);
      const key = `${original.id}:${target.id}`;
      alive.add(key);
      const budget = Math.min(10000, (credits.get(key) ?? 0) + link.rate * dt);
      let remaining = Math.floor(budget);
      const whitelist = whitelistIndex(link.whitelist);
      const allowed = (item: Stack) =>
        !whitelist.size || whitelist.has(item.resource.id);
      const collect = (item: Stack, apply: (count: number) => void) => {
        if (!link.receive || !allowed(item) || remaining <= 0) return;
        const result = deposit(state, item, remaining);
        if (!result.moved) return;
        state = result.state;
        remaining -= result.moved;
        apply(result.moved);
      };
      if (target.type === "machine" && !target.data.nonRecipe && powerDeviceKind(target.data.machineItemId) === "generator") {
        const old = target.data.powerDevice ?? defaultPowerDevice(target.data.machineItemId!);
        let device = old;
        const fuel = fuelDefinition(device.fuelId)!;
        if (device.emptyCount)
          collect(
            {
              resource: {
                kind: "item",
                id: fuel.outputId,
                displayName: fuel.outputName,
                recipeCount: 0,
              },
              count: device.emptyCount,
            },
            (moved) => {
              device = { ...device, emptyCount: device.emptyCount - moved };
            },
          );
        if (link.supply && remaining > 0) {
          const index = state.items.findIndex(
            (item) => item.resource.id === device.fuelId && allowed(item),
          );
          if (index >= 0) {
            const moved = Math.min(
              remaining,
              state.items[index].count,
              Math.max(0, link.batches - device.fuelCount),
            );
            if (moved) {
              device = { ...device, fuelCount: device.fuelCount + moved };
              state = withdraw(state, index, moved);
              remaining -= moved;
            }
          }
        }
        if (device !== old) target = { ...target, data: { ...target.data, powerDevice: device } };
      } else if (
        target.type === "machine" &&
        target.data.aePatterns?.mode !== "ae" &&
        target.data.machineRecipe
      ) {
        let runtime = target.data.machineRecipe;
        for (const slot of machinePorts(runtime.recipe.outputs)) {
          const slotId = machineSlotKey(slot),
            count = runtime.outputs[slotId] ?? 0;
          if (slot.kind !== "item" || !count) continue;
          collect({ resource: slot, count }, (moved) => {
            runtime = { ...runtime, outputs: { ...runtime.outputs, [slotId]: count - moved } };
          });
        }
        if (link.supply && !target.data.furnace?.autoRecipe)
          for (const slot of machinePorts(runtime.recipe.inputs)) {
            if (slot.kind !== "item" || remaining <= 0) continue;
            const key = machineSlotKey(slot);
            const wanted = Math.min(64, slot.amount * link.batches) - (runtime.inputs[key] ?? 0);
            if (wanted <= 0) continue;
            for (let i = 0; i < state.items.length; i++) {
              const item = state.items[i];
              if (!allowed(item)) continue;
              const transfer = transferMachineSlot(
                runtime,
                "inputs",
                key,
                { ...item, count: Math.min(64, wanted, remaining, item.count) },
                false,
              );
              if (!transfer) continue;
              const moved = transfer.state.inputs[key] - (runtime.inputs[key] ?? 0);
              state = withdraw(state, i, moved);
              runtime = transfer.state;
              remaining -= moved;
              break;
            }
          }
        if (runtime !== target.data.machineRecipe)
          target = { ...target, data: { ...target.data, machineRecipe: runtime } };
      } else if (target.type === "pack") {
        let pack = target.data.pack;
        for (const flow of (pack.simulation ?? pack).flows.filter((flow) => flow.resourceKind === "item")) {
          const key = flowKey("item", flow.resourceId);
          if (flow.direction === "output") {
            const count = pack.outputs[key] ?? 0;
            if (count)
              collect(
                { resource: { kind: "item", id: flow.resourceId, recipeCount: 0 }, count },
                (moved) => {
                  pack = { ...pack, outputs: { ...pack.outputs, [key]: count - moved } };
                },
              );
          } else if (link.supply && remaining > 0) {
            const index = state.items.findIndex(
              (item) => item.resource.id === flow.resourceId && !item.chargeEU && allowed(item),
            );
            if (index < 0) continue;
            const present = pack.inputs[key] ?? 0;
            const moved = Math.floor(
              Math.min(
                remaining,
                state.items[index].count,
                Math.max(0, Math.min(64, Math.ceil(flow.rate) * link.batches) - present),
              ),
            );
            if (moved) {
              pack = { ...pack, inputs: { ...pack.inputs, [key]: present + moved } };
              state = withdraw(state, index, moved);
              remaining -= moved;
            }
          }
        }
        if (pack !== target.data.pack) target = { ...target, data: { ...target.data, pack } };
      } else if (target.type === "buffer") {
        const resourceId = target.data.resource.id;
        const unlimited = target.data.debugUnlimited;
        let count = target.data.count;
        if (count || unlimited)
          collect({ resource: target.data.resource, count: unlimited ? remaining : count }, (moved) => {
            count -= moved;
          });
        // A bidirectional container is treated as a source to avoid importing and exporting the same stack.
        if (link.supply && !link.receive) {
          const index = state.items.findIndex(
            (item) => item.resource.id === resourceId && !item.chargeEU && allowed(item),
          );
          if (index >= 0) {
            const moved = Math.min(
              remaining,
              state.items[index].count,
              bufferVoids(target.data) ? Infinity : Math.max(
                0,
                Math.min(bufferCapacity(target.data), link.batches * 64) - count,
              ),
            );
            state = withdraw(state, index, moved);
            count = bufferCountAfterDeposit({ ...target.data, count }, moved);
            remaining -= moved;
          }
        }
        if (!unlimited && count !== target.data.count) target = { ...target, data: { ...target.data, count } };
      } else if (target.type === "chest") {
        const previousSlots = target.data.slots;
        const slots = target.data.slots.slice();
        for (let i = 0; i < slots.length; i++) {
          const item = slots[i];
          if (item)
            collect(item, (moved) => {
              slots[i] = moved === item.count ? null : { ...item, count: item.count - moved };
            });
        }
        if (link.supply && !link.receive) {
          for (let i = 0; i < slots.length && remaining > 0; i++) {
            const index = state.items.findIndex(
              (item) => allowed(item) && (!slots[i] || aeItemKey(slots[i]!) === aeItemKey(item)),
            );
            if (index < 0) continue;
            const item = state.items[index],
              moved = Math.min(remaining, item.count, 64 - (slots[i]?.count ?? 0));
            if (!moved) continue;
            slots[i] = { ...item, count: (slots[i]?.count ?? 0) + moved };
            state = withdraw(state, index, moved);
            remaining -= moved;
          }
        }
        if (slots.some((item, i) => item !== previousSlots[i]))
          target = { ...target, data: { ...target.data, slots } };
      }
      if (target.type === "machine" && target.data.furnace?.autoRecipe &&
        target.data.aePatterns?.mode !== "ae" && link.supply && remaining > 0 && lookupFurnace) {
        const furnace = target.data.furnace;
        const slot = furnace.autoInput;
        const limit = Math.min(64, link.batches) - (slot?.count ?? 0);
        const index = limit > 0 ? state.items.findIndex((item) => allowed(item) && !item.chargeEU &&
          (!slot || slot.resource.id === item.resource.id) && !!lookupFurnace(item.resource.id)) : -1;
        if (index >= 0) {
          const item = state.items[index];
          const moved = Math.min(limit, remaining, item.count);
          state = withdraw(state, index, moved);
          remaining -= moved;
          target = { ...target, data: { ...target.data, furnace: { ...furnace,
            autoInput: { resource: item.resource, count: (slot?.count ?? 0) + moved } } } };
        }
      }
      if (
        target.type === "machine" &&
        isFurnace(target.data.machineItemId) &&
        link.supply &&
        remaining > 0
      ) {
        const furnace = target.data.furnace ?? emptyFurnace();
        const index = state.items.findIndex(
          (item) =>
            allowed(item) &&
            !item.chargeEU &&
            fuelSeconds(item.resource) > 0 &&
            (!furnace.fuelId || furnace.fuelId === item.resource.id.replace(/@0$/, "")) &&
            (!furnace.fuel?.count || furnace.fuel.resource.id === item.resource.id),
        );
        if (index >= 0) {
          const item = state.items[index],
            present = furnace.fuel?.count ?? 0;
          const moved = Math.min(
            remaining,
            item.count,
            Math.max(0, Math.min(64, link.batches) - present),
          );
          if (moved) {
            state = withdraw(state, index, moved);
            remaining -= moved;
            target = {
              ...target,
              data: {
                ...target.data,
                furnace: {
                  ...furnace,
                  fuel: { resource: item.resource, count: present + moved },
                },
              },
            };
          }
        }
      }
      credits.set(key, Math.min(1, budget - Math.floor(budget)));
      if (target !== byId.get(target.id)) {
        byId.set(target.id, target);
        changed = true;
      }
    }
    state = stepAssembly(
      state,
      (id) => byId.get(id),
      dt,
      (machine) => {
        byId.set(machine.id, machine);
        changed = true;
      },
      (machine, step, ready, seconds) => {
        const recipe = machine.data.aePatterns?.slots.find((entry) => entry?.id === step.machine?.recipeId) ??
          machine.data.machineRecipe?.recipe;
        if (recipeNeedsCleanroom(recipe)) {
          const room = cleanroomCoverage(byId.values()).get(machine.id);
          if (cleanroomIssue(recipe, room) || (step.feed?.running ?? 0) > (room?.capacity ?? 0))
            return { node: machine, step };
          ready = Math.min(ready, room?.capacity ?? 0);
        }
        const local = productionEnergy(machine.data);
        const next = spendFactoryEnergy(machine, local, byId, owners ??= factoryOwners(nodes), (energy) => {
          const funded = energy === local ? machine : { ...machine, data: { ...machine.data, energy } };
          const advanced = advanceElectricAssembly(funded, step, ready, seconds);
          return { ...advanced, energy: productionEnergy(advanced.node.data) };
        });
        if (next.step === step && next.energy === local) return { node: machine, step };
        return { step: next.step, node: { ...next.node, data: { ...next.node.data, energy: next.energy } } };
      },
    );
    if (state !== original.data.ae) {
      byId.set(original.id, { ...original, data: { ...original.data, ae: state } });
      changed = true;
    }
  }
  for (const key of credits.keys()) if (!alive.has(key)) credits.delete(key);
  return changed ? nodes.map((node) => byId.get(node.id)!) : nodes;
}
