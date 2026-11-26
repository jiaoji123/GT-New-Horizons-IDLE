import { putInto, transferChestSlot } from "../factory/containers/chests/chest-transfer";
import { clickSlot, clickTrash, EXPLORATION_WAREHOUSE_SIZE, type ExplorationStorage, type Stack } from "../inventory/model";
import { getInventory, setInventory } from "../inventory/store";
import { recordQuestKill } from "../quests/progress";
import { saveCurrent } from "../saves/store";
import { loadItemResource } from "../factory/machines/useMachinePicture";

const empty: ExplorationStorage = { slots: Array(EXPLORATION_WAREHOUSE_SIZE).fill(null), equipment: {}, receipts: {} };
const resourceId = /^[a-z0-9_|.-]+:[a-z0-9_./-]+(?:@\d+)?$/i;
const gear = /^(?:minecraft:)(wooden|stone|iron|golden|diamond|leather|chainmail)_(sword|helmet|chestplate|leggings|boots)$/;
const slots: Record<string, string> = { sword: "weapon", helmet: "helm", chestplate: "body", leggings: "legs", boots: "boots" };

export function explorationBridge() {
  let active = true;
  const api = {
    snapshot() {
      const bag = getInventory();
      const storage = bag.exploration ?? empty;
      return { slots: bag.slots, held: bag.held, trash: bag.trash, chest: storage.slots, equipment: storage.equipment };
    },
    click(area: "bag" | "chest" | "trash", index: number, right: boolean, shift: boolean) {
      if (!active || !Number.isInteger(index) || index < 0) return;
      setInventory((bag) => {
        if (area === "trash") return clickTrash(bag);
        if (area === "bag" && !shift) return index < bag.slots.length ? clickSlot(bag, index, right) : bag;
        if (area !== "bag" && area !== "chest") return bag;
        const storage = bag.exploration ?? empty;
        const next = transferChestSlot(storage.slots, bag, area, index, right, shift);
        return { ...next.inventory, exploration: { ...storage, slots: next.slots } };
      });
    },
    equip(index: number, slot: string) {
      if (!active || !Number.isInteger(index)) return false;
      const bag = getInventory();
      const from = index === -1 ? bag.held : bag.slots[index];
      if (!from || slots[gear.exec(from.resource.id)?.[2] ?? ""] !== slot) return false;
      const storage = bag.exploration ?? empty;
      const current = storage.equipment[slot];
      const next = bag.slots.slice();
      const remaining = from.count > 1 ? { ...from, count: from.count - 1 } : null;
      if (index >= 0) next[index] = remaining;
      const returned = current ? putInto(next, current) : { slots: next, rest: null };
      if (returned.rest) return false;
      setInventory({ ...bag, slots: returned.slots, held: index === -1 ? remaining : bag.held, exploration: {
        ...storage, equipment: { ...storage.equipment, [slot]: { ...from, count: 1 } },
      } });
      return true;
    },
    unequip(slot: string) {
      if (!active) return false;
      const bag = getInventory();
      const storage = bag.exploration ?? empty;
      const item = storage.equipment[slot];
      if (!item) return false;
      const returned = putInto(bag.slots, item);
      if (returned.rest) return false;
      const equipment = { ...storage.equipment };
      delete equipment[slot];
      setInventory({ ...bag, slots: returned.slots, exploration: { ...storage, equipment } });
      return true;
    },
    async deliver(token: string, id: string, count: number, settled = 0) {
      if (!active || !/^[a-f0-9-]{36}$/.test(token) || !resourceId.test(id) ||
        !Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(settled) || settled < 0 || settled > count) return -1;
      if (/^hunt:(Pig|Cow|Chicken|Sheep)$/.test(id) && count === 1) {
        const bag = getInventory();
        const storage = bag.exploration ?? empty;
        if (!storage.receipts[token] && !settled) {
          recordQuestKill(id.slice(5));
          const receipts = Object.fromEntries([...Object.entries(storage.receipts), [token, 1]].slice(-512));
          setInventory({ ...bag, exploration: { ...storage, receipts } });
        }
        await saveCurrent(false);
        return 1;
      }
      const resource = await loadItemResource(id).catch(() => null);
      if (!active || !resource || resource.id !== id || resource.kind !== "item") return -1;
      const bag = getInventory();
      const storage = bag.exploration ?? empty;
      const delivered = Math.max(settled, storage.receipts[token] ?? 0);
      const rest = count - delivered;
      if (rest <= 0) {
        if ((storage.receipts[token] ?? 0) > settled) await saveCurrent(false);
        return count;
      }
      const result = putInto(bag.slots, { resource, count: rest } as Stack);
      const total = count - (result.rest?.count ?? 0);
      if (total === delivered) {
        if (delivered > settled) await saveCurrent(false);
        return delivered;
      }
      const receipts = Object.fromEntries([...Object.entries(storage.receipts).filter(([key]) => key !== token),
        [token, total]].slice(-512));
      setInventory({ ...bag, slots: result.slots, exploration: { ...storage, receipts } });
      await saveCurrent(false);
      return total;
    },
  };
  return { api, close: () => { active = false; } };
}
