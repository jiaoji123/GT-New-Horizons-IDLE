import { fortuneLevel, fortuneTag, isLootBag, questFortuneLevel } from "../items/fortune";
import { chineseResourceName } from "../localization/resource-names";
import { getInventory, setInventory } from "../inventory/store";
import { sameItem, type Inventory, type Stack } from "../inventory/model";
import type { IndexedResource } from "../items/types";
import { tinkersPart } from "../items/tconstruct-parts";
import { supplementalItemIcon } from "../items/supplemental-item-icons";
import { assembledTool } from "../recipes/tinkers/assembly";
import displayOverrides from "./item-display-overrides.json";
import { getQuestProgress, questUnlocked, updateQuestProgress, type QuestProgress } from "./progress";
import type { Quest, QuestEntry, QuestItem } from "./types";

const itemDisplayOverrides: Readonly<Record<string, { name: string; icon?: string } | undefined>> = displayOverrides;
const princessSpecies: Readonly<Record<string, string | undefined>> = {
  "forestry.speciesForest": "森林", "forestry.speciesModest": "温和", "forestry.speciesTropical": "热带",
  "forestry.speciesWintry": "凛冬", "forestry.speciesMarshy": "沼泽", "magicbees.speciesUnusual": "非凡",
  "magicbees.speciesSorcerous": "巫术", "magicbees.speciesMystical": "神秘",
};

export const questResource = (item: QuestItem): IndexedResource => {
  const part = tinkersPart(item.id);
  const id = part?.id ?? item.id;
  const display = itemDisplayOverrides[id.toLowerCase()];
  const genome = (item.nbt as { "Genome:10"?: { "Chromosomes:9"?: Record<string, { "UID0:8"?: string }> } } | undefined)
    ?.["Genome:10"]?.["Chromosomes:9"]?.["0:10"]?.["UID0:8"];
  const species = id === "forestry:beeprincessge" && genome ? princessSpecies[genome] : undefined;
  const oak = id === "forestry:sapling" && genome === "forestry.treeOak";
  const fortune = questFortuneLevel(id, item.nbt);
  return {
    id,
    kind: "item",
    displayName: part?.displayName ?? item.name,
    translatedName: species ? `${species}公主蜂` : oak ? "橡树树苗" :
      part?.translatedName ?? display?.name ?? chineseResourceName({ kind: "item", id }),
    iconPath: oak ? "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/oak_sapling-7c49c7bbde39.png" :
      display?.icon ?? item.icon ?? part?.iconPath ?? supplementalItemIcon(id),
    recipeCount: 0,
    ...(fortune ? { nbt: fortuneTag(id, fortune) } : {}),
  };
};

export function questDisplayResource(item: QuestItem): IndexedResource {
  const resource = questResource(item);
  const tool = (item.nbt as { "InfiTool:10"?: Record<string, unknown> } | undefined)?.["InfiTool:10"];
  if (!tool) return resource;
  const stats = Object.fromEntries(Object.entries(tool).map(([key, value]) => [key.split(":")[0], value]));
  const renderResource = { ...resource, id: item.id.toLowerCase(), nbt: JSON.stringify({ InfiTool: stats }) };
  const assembly = assembledTool(renderResource);
  return assembly ? { ...renderResource, translatedName: `${assembly.parts[0]?.name ?? ""}${assembly.tool.name}` } : resource;
}

// RC-2's first delivery accepts vanilla log variants. Keep this compatibility scoped to logWood.
function matches(stack: Stack, item: QuestItem, ignoreNbt = false) {
  const level = questFortuneLevel(item.id, item.nbt);
  return stack.resource.kind === "item" && matchesId(stack.resource.id, item) &&
    (ignoreNbt || (!level && !isLootBag(item.id)) || fortuneLevel(stack.resource) === level);
}

function matchesId(id: string, item: QuestItem) {
  return id === item.id ||
    tinkersPart(item.id)?.id === id ||
    (item.id.endsWith("@32767") && id.replace(/@\d+$/, "").toLowerCase() === item.id.slice(0, -6).toLowerCase()) ||
    (item.ore === "logWood" && /^minecraft:log2?(?:@\d+)?$/.test(id));
}

export function huntTarget(task: QuestEntry) {
  const id = task.data["target:8"], count = task.data["required:3"];
  if (task.type === "hunt" && typeof id === "string" && typeof count === "number" &&
    Number.isSafeInteger(count) && count > 0 && task.data["ignoreNBT:1"] === 1 &&
    !task.data["damageType:8"]) return { id, count };
}

export function isNetherVisitTask(task: QuestEntry) {
  const data = task.data;
  return task.type === "location" && data["taskID:8"] === "bq_standard:location" &&
    data["dimension:3"] === -1 && data["range:3"] === -1 && data["biome:3"] === -1 &&
    data["invert:1"] === 0 && data["structure:8"] === "";
}

export function hasVisitedNether(expedition: Inventory["expedition"]) {
  // Leaving a dimension archives the terrain that was active there.
  return expedition?.dimension === "nether" || Boolean(expedition?.inactiveDimensions?.nether);
}

export function supportsQuestTask(task: QuestEntry) {
  if (isNetherVisitTask(task)) return true;
  if (task.type === "hunt") return !!huntTarget(task);
  if (task.type !== "retrieval" && !(task.type === "crafting" && task.data["allowCraft:1"] === 1))
    return false;
  return task.items.length > 0 && task.items.every((item) =>
    !!item.id && Number.isSafeInteger(item.count) && item.count > 0 &&
    (!item.nbt || task.data["ignoreNBT:1"] === 1 || questFortuneLevel(item.id, item.nbt) > 0 || (
      // The local index collapses knife material variants into one item ID.
      task.type === "retrieval" && task.data["consume:1"] === 0 &&
      task.data["partialMatch:1"] === 1 && item.id === "gregtech:gt.metatool.01@34" &&
      (item.nbt as Record<string, Record<string, unknown>>)["GT.ToolStats:10"]?.["PrimaryMaterial:8"] === "Flint"
    ) || (
      task.type === "crafting" && task.data["partialMatch:1"] === 1 &&
      item.id === "gregtech:gt.metatool.01@14" &&
      (item.nbt as Record<string, Record<string, unknown>>)["GT.ToolStats:10"]?.["PrimaryMaterial:8"] === "Wood"
    )),
  );
}

export function canCheckQuest(quest: Quest) {
  const tasks = quest.tasks.filter((task) => task.type !== "optional_retrieval");
  return tasks.some(supportsQuestTask) && (quest.flags["taskLogic:8"] === "OR" ||
    tasks.every((task) => task.type === "checkbox" || supportsQuestTask(task)));
}

export function questItemCount(slots: (Stack | null)[], item: QuestItem, ignoreNbt = false) {
  return slots.reduce((sum, stack) => sum + (stack && matches(stack, item, ignoreNbt) ? stack.count : 0), 0);
}

export function questCraftCount(crafted: Record<string, number>, item: QuestItem, ignoreNbt = false) {
  const id = tinkersPart(item.id)?.id ?? item.id;
  const level = questFortuneLevel(id, item.nbt);
  if (!item.ore && !id.endsWith("@32767")) {
    const count = (key: string) => Object.hasOwn(crafted, key) ? crafted[key] : 0;
    if (level && !ignoreNbt) return count(id + "#fortune" + level);
    return count(id) + (ignoreNbt ? [1, 2, 3].reduce((sum, fortune) => sum + count(id + "#fortune" + fortune), 0) : 0);
  }
  return Object.entries(crafted).reduce((sum, [key, count]) => {
    const [base, suffix] = key.split("#fortune");
    return sum + ((ignoreNbt || Number(suffix ?? 0) === level) && matchesId(base, item) ? count : 0);
  }, 0);
}

function allocate(slots: (Stack | null)[], items: QuestItem[], ignoreNbt: boolean) {
  for (const item of items) {
    let need = item.count;
    for (const [index, stack] of slots.entries()) {
      if (!need) break;
      if (!stack || !matches(stack, item, ignoreNbt)) continue;
      const take = Math.min(stack.count, need);
      slots[index] = take === stack.count ? null : { ...stack, count: stack.count - take };
      need -= take;
    }
    if (need) return false;
  }
  return true;
}

type QuestResult = string | { message: string; progress: QuestProgress; inventory?: Inventory };

export function planQuestConfirmation(quest: Quest, index: number, progress: QuestProgress): QuestResult {
  if (!Number.isInteger(index) || quest.tasks[index]?.type !== "checkbox") return "这项条件无法确认";
  if (progress.completed.includes(quest.id)) return "任务已完成";
  if (!questUnlocked(quest.parents, quest.flags["questLogic:8"], new Set(progress.completed)))
    return "请先完成前置任务";
  const previous = progress.confirmed?.[quest.id] ?? [];
  if (previous.includes(index)) return "已确认";
  const indices = [...previous, index];
  const done = quest.flags["taskLogic:8"] === "OR" || quest.tasks.every((task, slot) =>
    task.type === "optional_retrieval" || (task.type === "checkbox" && indices.includes(slot)),
  );
  return { message: done ? "任务已完成" : "已确认阅读，请完成其余条件", progress: {
    ...progress,
    confirmed: { ...progress.confirmed, [quest.id]: indices },
    completed: done ? [...progress.completed, quest.id] : progress.completed,
  } };
}

export function planQuestCompletion(quest: Quest, progress: QuestProgress, inventory: Inventory): QuestResult {
  if (!canCheckQuest(quest)) return "这项任务暂未接入完成判定";
  if (progress.completed.includes(quest.id)) return "任务已完成";
  if (!questUnlocked(quest.parents, quest.flags["questLogic:8"], new Set(progress.completed))) return "请先完成前置任务";
  let slots = inventory.slots;
  const check = (task: QuestEntry, index: number) => {
    if (task.type === "checkbox")
      return progress.confirmed?.[quest.id]?.includes(index) ? undefined : "请先确认阅读";
    if (!supportsQuestTask(task)) return "这项任务的条件暂未接入";
    if (isNetherVisitTask(task)) return hasVisitedNether(inventory.expedition) ? undefined : "请先在探索地图切换到下界";
    const hunt = huntTarget(task);
    if (hunt) return (progress.kills?.[hunt.id] ?? 0) >= hunt.count ? undefined : "击杀数量不足";
    const ignoreNbt = task.data["ignoreNBT:1"] === 1;
    if (task.type === "crafting")
      return task.items.every((item) => questCraftCount(progress.crafted, item, ignoreNbt) >= item.count)
        ? undefined : "请在工作台实际合成所需物品";
    const consume = task.data["consume:1"] === 1;
    const available = consume ? slots : inventory.slots;
    const next = available.slice();
    const items = task.data["requireOnlyOneItem:1"] === 1
      ? task.items.filter((item) => questItemCount(available, item, ignoreNbt) >= item.count).slice(0, 1)
      : task.items;
    if (!items.length || !allocate(next, items, ignoreNbt))
      return consume ? "背包里的交付材料不足" : "背包里的检测物品不足";
    if (consume) slots = next;
  };
  const tasks = quest.tasks.map((task, index) => ({ task, index }))
    .filter(({ task }) => task.type !== "optional_retrieval");
  if (quest.flags["taskLogic:8"] === "OR") {
    if (!tasks.some(({ task, index }) => !check(task, index))) return "请满足至少一项完成条件";
  } else {
    for (const { task, index } of tasks) {
      const error = check(task, index);
      if (error) return error;
    }
  }
  return { message: "任务已完成",
    progress: { ...progress, completed: [...progress.completed, quest.id] },
    inventory: slots === inventory.slots ? inventory : { ...inventory, slots },
  };
}

export function planQuestReward(quest: Quest, progress: QuestProgress, inventory: Inventory,
  choices: Readonly<Record<number, number>>, player?: string): QuestResult {
  if (!progress.completed.includes(quest.id)) return "请先完成任务";
  const claimed = player ? progress.guestClaims?.[player] ?? [] : progress.claimed;
  if (claimed.includes(quest.id)) return "奖励已领取";
  if (player && !progress.guestClaims?.[player] && Object.keys(progress.guestClaims ?? {}).length >= 64)
    return "这个存档的联机领奖记录已达上限";
  if (!quest.rewards.length) return "这项任务没有奖励";
  const slots = inventory.slots.slice();
  for (const [index, reward] of quest.rewards.entries()) {
    if (reward.type !== "item" && reward.type !== "choice") return "这项奖励暂未接入";
    const choice = choices[index];
    const chosen = Number.isSafeInteger(choice) && choice >= 0 ? reward.items[choice] : undefined;
    if (reward.type === "choice" && !chosen) return "请先选择奖励";
    for (const item of reward.type === "choice" && chosen ? [chosen] : reward.items) {
      const resource = questResource(item);
      if ((!resource.displayName && !resource.translatedName) || (item.nbt && !resource.nbt) || !Number.isSafeInteger(item.count) || item.count <= 0)
        return "这项奖励的物品数据暂不可用";
      let remaining = item.count;
      for (let i = 0; remaining && i < slots.length; i++) {
        const slot = slots[i];
        if (!slot || !sameItem(slot, { resource, count: 1 })) continue;
        const moved = Math.min(remaining, 64 - slot.count);
        slots[i] = { ...slot, count: slot.count + moved };
        remaining -= moved;
      }
      for (let i = 0; remaining && i < slots.length; i++) {
        if (slots[i]) continue;
        const moved = Math.min(remaining, 64);
        slots[i] = { resource, count: moved };
        remaining -= moved;
      }
      if (remaining) return "背包空间不足，奖励未领取";
    }
  }
  return { message: "已领取奖励",
    progress: player
      ? { ...progress, guestClaims: { ...progress.guestClaims, [player]: [...claimed, quest.id] } }
      : { ...progress, claimed: [...claimed, quest.id] },
    inventory: { ...inventory, slots },
  };
}

function commitQuest(result: QuestResult) {
  if (typeof result === "string") return result;
  if (result.inventory) setInventory(result.inventory);
  updateQuestProgress(result.progress);
  return result.message;
}

export function confirmQuestReading(quest: Quest, index: number) {
  return commitQuest(planQuestConfirmation(quest, index, getQuestProgress()));
}

export function completeQuest(quest: Quest) {
  return commitQuest(planQuestCompletion(quest, getQuestProgress(), getInventory()));
}

export function claimQuest(quest: Quest, choices: Readonly<Record<number, number>> = {}) {
  return commitQuest(planQuestReward(quest, getQuestProgress(), getInventory(), choices));
}
