import { isDebugMode, useDebugMode } from "../factory/board/debug-mode";
import { LAUNCH_OPEN_MAP, launchDestinationTier, spaceDestinationsByTier } from "../factory/machines/rocket-launch";
import { DIMENSIONS, canEnterDimension, dimensionOf, dimensionNames, dimensionUnlocked, isSpaceDimension, switchDimension, type Dimension } from "./world/world";
import { stopManualVein } from "../factory/resource-cards/veins/manual-vein";
import { performanceScene } from "../performance/PerformanceMonitor";
import { ExploreMenuButton, GameMenu } from "../app/shell/GameMenu";
import { ArrowUpRight, Pickaxe } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isEditableKeyboardTarget } from "../original/keyboard";
import { loadItemResource } from "../factory/machines/useMachinePicture";
import { putInto } from "../factory/containers/chests/chest-transfer";
import { getInventory, setInventory, useInventory } from "../inventory/store";
import { resourceLabel, type IndexedResource } from "../items/types";
import { hasOil } from "./world/oil";
import { chunkOilDeposit, createBoundFluid, fluidDepositStock } from "../factory/resource-cards/oil/bound-fluid";
import type { OilState } from "../factory/resource-cards/oil/oil-core";
import { pumpDevice } from "../factory/resource-cards/oil/pumps";
import { biomeHumidity, biomeTemperature, chunkBiome, chunkDistance, chunkKey, equippedGatheringSlot, equippedGatheringTool, toolSlots, MAX_VISITED_CHUNKS, randomAt,
  isChunkRevealed, miningTool, newExpedition, origin, structureChestKey, validChunk, type Chunk, type EquipmentSlot, type Expedition } from "./world/world";
import { ExpeditionSearch } from "./map/ExpeditionSearch";
import { CharacterEquipment } from "./character/CharacterEquipment";
import { changeEquipment, type EquipmentSource } from "./character/equipment";
import { ExpeditionMap } from "./map/ExpeditionMap";
import { warmCharacterPreview } from "./character/CharacterSkinPreview";
import { TAINTED_LAND, taintFeatures } from "./gathering/thaumcraft-plants";
import { chunkGatherables, treeHarvest, type GatherablePlant, type ResourceRule } from "./gathering/chunk-gathering";
import { CharacterVitals, ExplorationFood } from "./survival/CharacterVitals";
import { MonsterCombat } from "./combat/MonsterCombat";
import { recoveryTick, spendEnergy } from "./survival/survival";
import { AnimalGathering } from "./animals/AnimalGathering";
import { fillExplorationBucket, fillExplorationWater } from "./gathering/buckets";
import { maxResourceMultiplier, normalizeResourceMultipliers, resourceMultiplierFields, structureInstanceKey,
  type ResourceCategoryMultiplier } from "./world/resource-multipliers";
import { createBoundVein, pruneBoundVeins } from "../factory/resource-cards/veins/bound-vein";
import { miningDevice } from "../factory/resource-cards/veins/mining-devices";
import type { VeinState } from "../factory/resource-cards/veins/vein-core";
import type { BoardNode } from "../factory/board/node-types";
import { readSaveState, updateBackgroundFactories, useSaveSelection } from "../saves/store";
import { chunkOres, compareOreStock } from "./world/overworld-ores";
import { loadPoorOreDrops } from "./gathering/poor-ore-drops";
import { RUBBER_LOG, RUBBER_LOGS_PER_TREE, RUBBER_TAPS_KEY, STICKY_RESIN, treetapRemaining } from "./gathering/rubber";
import { twilightStructureAt } from "./world/twilight-structures";
import { lootDungeonAt, netherFortressAt } from "./world/structures";
import { dungeonResultKey, dungeonReward, dungeonRewardsKey } from "./world/dungeon-rewards";
import { sortStorageSlots, type Inventory, type Stack } from "../inventory/model";
import { ChestWindow } from "../factory/containers/chests/ChestCard";
import { chestForItem } from "../factory/containers/chests/chests";
import { collectMeteorite, markMeteoriteChestMoved, meteoriteLoot, meteoriteAt, meteoriteChest, meteoriteMiningPeriod, meteoriteMiningTier, meteoriteStone, meteoriteSupplies } from "./world/meteorites";
import { LootGames, type LootGameKind } from "../loot-games/LootGamesButton";
import { recordLootDungeonDiscovery } from "../quests/progress";
import "./exploration.css";

const movementKeys: Readonly<Record<string, Chunk>> = {
  KeyW: { x: 0, z: -1 },
  KeyA: { x: -1, z: 0 },
  KeyS: { x: 0, z: 1 },
  KeyD: { x: 1, z: 0 },
};

const detailTabs = [
  ["character", "人物"],
  ["combat", "战斗"],
  ["animals", "中立生物"],
  ["surface", "地表资源"],
  ["blocks", "方块"],
  ["fluids", "流体"],
  ["structures", "结构"],
] as const;
type DetailTab = typeof detailTabs[number][0];

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

type ResourceCategory = "ore" | "surface" | "blocks";
type HarvestJob = {
  chunk: Chunk;
  seed: number;
  tools: string;
  key: string;
  category: ResourceCategory;
  resource: IndexedResource;
  period: number;
  count: number;
  bucket?: boolean;
  resin?: boolean;
  meteoriteAction?: "mine" | "break";
  dungeonBreakStage?: number;
  structureInstance?: number;
  pool: IndexedResource[];
  poorOreDrops?: Awaited<ReturnType<typeof loadPoorOreDrops>>;
  extra?: IndexedResource;
  plantProduce?: IndexedResource;
  tree?: {
    sapling: IndexedResource;
    apple?: IndexedResource;
    leaves?: IndexedResource;
    logs: number;
  };
};

function toolSignature(gear: Expedition["gear"]) {
  return toolSlots.map((slot) => gear[slot]?.resource.id ?? "").join("|");
}

function availableResources(world: Expedition, chunk: Chunk, category: ResourceCategory) {
  return category === "ore" ? chunkOres(world, chunk) : chunkGatherables(world, chunk, category);
}

const emptyCanvas: readonly BoardNode[] = [];
export function ExplorationButton({ canvasNodes = emptyCanvas, onPlaceMining, onPlaceFluid, onPlaceStructureChest, onResetMining }: {
  canvasNodes?: readonly BoardNode[];
  onPlaceMining?: (vein: VeinState, title: string) => boolean;
  onPlaceFluid?: (oil: OilState, title: string) => boolean;
  onPlaceStructureChest?: (itemId: string, slots: Array<Stack | null>, title: string) => boolean;
  onResetMining?: (worldId: string | undefined) => void;
} = {}) {
  const [open, setOpen] = useState(false);
  const debug = useDebugMode();
  const [panel, setPanel] = useState<"world" | "search">();
  const [lootGame, setLootGame] = useState<{ game: LootGameKind; chunk: Chunk; seed: number; worldId?: string; instance: number }>();
  const [rewardChest, setRewardChest] = useState<{
    key: string; chestId: string; title: string; slots: Array<Stack | null>;
  }>();
  const [detailTab, setDetailTab] = useState<DetailTab>("character");
  const tabId = useId();
  const [seedInput, setSeedInput] = useState("");
  const waterRequest = useRef<number | undefined>(undefined);
  const [multiplierInputs, setMultiplierInputs] = useState<Partial<Record<ResourceCategoryMultiplier, string>>>({});
  const [dimensionMenu, setDimensionMenu] = useState(false);
  const [dimensionSearch, setDimensionSearch] = useState("");
  function changeDimension(target: Dimension) {
    const bag = getInventory();
    if (!bag.expedition) return;
    const next = switchDimension(bag.expedition, target, isDebugMode());
    if (next === bag.expedition) return;
    stop();
    setInventory({ ...bag, expedition: next });
    setSelected(next.position);
    setMapFocus(undefined);
    setPanel(undefined);
    setRewardChest(undefined);
    setMessage("");
    setDimensionMenu(false);
    setWorldRevision((revision) => revision + 1);
  }
  const [worldRevision, setWorldRevision] = useState(0);
  const [mapFocus, setMapFocus] = useState<Chunk>();
  const [selected, setSelected] = useState<Chunk>(origin);
  const [job, setJob] = useState<HarvestJob>();
  const [message, setMessage] = useState("");
  const pending = useRef(0);
  const started = useRef(0);
  const progress = useRef<HTMLProgressElement>(null);
  const page = useRef<HTMLElement>(null);
  const { inventory } = useInventory();
  const world = inventory.expedition;
  useEffect(() => {
    const world = getInventory().expedition;
    if (!debug && world && isSpaceDimension(world.dimension) && !dimensionUnlocked(world, world.dimension)) changeDimension("overworld");
  }, [debug, world?.dimension]);
  const backgroundFactories = useSaveSelection((state) => open ? state.factories : undefined);
  const activeFactory = readSaveState().factoryId;
  const miningNodes = open ? [...canvasNodes, ...(backgroundFactories ?? [])
    .filter((plan) => plan.id !== activeFactory).flatMap((plan) => plan.board.nodes)] : [];
  const miners = miningNodes.flatMap((node) => {
    if (node.type !== "vein") return [];
    const { binding, miner } = node.data.vein;
    return binding && miner && binding.worldId === world?.miningId ?
      [{ center: binding.center, range: binding.range, resource: miner.resource }] : [];
  });

  function placeFluid(chunk: Chunk, fromHand: boolean) {
    if (!onPlaceFluid) { setMessage("请先打开工厂画布"); return; }
    const bag = getInventory();
    const world = bag.expedition;
    if (!world || !validChunk(chunk)) return;
    if (!Object.hasOwn(world.chunks, chunkKey(chunk))) { setMessage("请先前往此区块"); return; }
    const expedition = world.miningId ? world : { ...world, miningId: crypto.randomUUID() };
    const held = fromHand ? bag.held : null;
    if (fromHand && !pumpDevice(held?.resource)) return;
    if (miningNodes.some((node) => node.type === "oil" && node.data.oil.field?.worldId === expedition.miningId &&
      node.data.oil.field && !node.data.oil.field.detached && chunkKey(node.data.oil.field.center) === chunkKey(chunk) &&
      !!node.data.oil.pump === fromHand)) {
      setMessage("这个区块已有对应流体卡");
      return;
    }
    const oil = createBoundFluid(expedition, chunk, held?.resource);
    if (!oil) { setMessage("当前区块没有可采流体"); return; }
    if (!onPlaceFluid(oil, `探索流体 (${chunk.x}, ${chunk.z})`)) {
      setMessage("工厂卡片已达上限");
      return;
    }
    setInventory({ ...bag, expedition, held: held ? held.count > 1 ? { ...held, count: held.count - 1 } : null : bag.held });
    setMessage("流体卡已添加到工厂");
  }

  function placeMining(chunk: Chunk, fromHand: boolean) {
    if (!onPlaceMining) { setMessage("请先打开工厂画布"); return; }
    const bag = getInventory();
    if (!bag.expedition) return;
    const expedition = bag.expedition.miningId ? bag.expedition : { ...bag.expedition, miningId: crypto.randomUUID() };
    const held = fromHand ? bag.held : null;
    if (fromHand ? !miningDevice(held?.resource) : !Object.hasOwn(expedition.chunks, chunkKey(chunk))) return;
    if (miningNodes.some((node) => node.type === "vein" && node.data.vein.binding && node.data.vein.binding.worldId === expedition.miningId &&
        chunkKey(node.data.vein.binding.center) === chunkKey(chunk) && !!node.data.vein.miner === fromHand)) {
      setMessage("这个区块已有对应矿脉卡");
      return;
    }
    const vein = createBoundVein(expedition, chunk, held?.resource);
    if (!vein) { setMessage("范围内没有可采矿物"); return; }
    if (!onPlaceMining(vein, "探索矿脉 (" + chunk.x + ", " + chunk.z + ")")) {
      setMessage("工厂卡片已达上限");
      return;
    }
    setInventory({ ...bag, expedition,
      held: held ? held.count === 1 ? null : { ...held, count: held.count - 1 } : bag.held });
    setMessage("矿脉卡已添加到工厂");
  }

  useEffect(() => {
    if (open && !rewardChest) page.current?.focus({ preventScroll: true });
  }, [open, rewardChest]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setInventory((bag) => {
      if (!bag.expedition) return bag;
      const next = recoveryTick(bag.expedition);
      return next === bag.expedition ? bag : { ...bag, expedition: next };
    }), 4000);
    return () => window.clearInterval(timer);
  }, [open]);

  function stop() {
    pending.current++;
    setJob(undefined);
  }

  function warmPreview() {
    if (detailTab === "character") warmCharacterPreview(getInventory().expedition?.gear ?? {});
  }

  function openMap() {
    warmPreview();
    const bag = getInventory();
    const previous = bag.expedition;
    const current = previous?.worldgenVersion ? previous :
      { ...newExpedition(randomSeed()), gear: previous?.gear ?? {}, netherUnlocked: previous?.netherUnlocked, twilightUnlocked: previous?.twilightUnlocked, spaceUnlocked: previous?.spaceUnlocked };
    if (current !== previous) stop();
    setInventory((latest) => latest.expedition === current && !latest.exploration ? latest :
      { ...latest, exploration: undefined, expedition: current });
    setSelected(current.position);
    setMapFocus(undefined);
    setPanel(undefined);
    setRewardChest(undefined);
    setMessage("");
    setDimensionMenu(false);
    setOpen(true);
  }

  useEffect(() => {
    const arrive = () => { stop(); openMap(); };
    window.addEventListener(LAUNCH_OPEN_MAP, arrive);
    return () => window.removeEventListener(LAUNCH_OPEN_MAP, arrive);
  });

  function regenerate() {
    const value = seedInput.trim();
    const seed = value === "" ? randomSeed() : Number(value);
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return;
    if (!window.confirm("重新生成会清除当前世界的探索进度和矿物开采记录。继续吗？")) return;
    stop();
    const multipliers = normalizeResourceMultipliers(world?.resourceMultipliers);
    for (const [key] of resourceMultiplierFields) {
      const input = multiplierInputs[key]?.trim();
      if (input) multipliers[key] = Number(input);
    }
    const fresh = newExpedition(seed, multipliers);
    onResetMining?.(fresh.miningId);
    const previous = getInventory().expedition;
    updateBackgroundFactories((plan) => pruneBoundVeins(plan.board, fresh.miningId, previous));
    setInventory((bag) => ({ ...bag, exploration: undefined,
      expedition: { ...fresh, dimension: bag.expedition?.dimension, netherUnlocked: bag.expedition?.netherUnlocked, twilightUnlocked: bag.expedition?.twilightUnlocked, spaceUnlocked: bag.expedition?.spaceUnlocked, inactiveDimensions: bag.expedition?.inactiveDimensions, gear: bag.expedition?.gear ?? {}, survival: bag.expedition?.survival } }));
    setSelected(origin);
    setMapFocus(undefined);
    setWorldRevision((revision) => revision + 1);
    setSeedInput("");
    setMessage("");
  }

  function togglePanel(next: typeof panel) {
    setPanel(panel === next ? undefined : next);
    if (next === "world") { setSeedInput(""); setMultiplierInputs({}); }
  }

  function toggleMapLighting() {
    setInventory((bag) => !bag.expedition ? bag :
      { ...bag, expedition: { ...bag.expedition, mapLit: !bag.expedition.mapLit } });
  }

  function travel(chunk: Chunk) {
    if (!validChunk(chunk)) return false;
    const key = chunkKey(chunk);
    stop();
    setInventory((bag) => {
      const current = bag.expedition;
      if (!current ||
        (!Object.hasOwn(current.chunks, key) && Object.keys(current.chunks).length >= MAX_VISITED_CHUNKS)) return bag;
      return { ...bag, expedition: spendEnergy({ ...current, position: chunk,
        chunks: Object.hasOwn(current.chunks, key) ? current.chunks : { ...current.chunks, [key]: {} } },
        chunkDistance(current.position, chunk)) };
    });
    const position = getInventory().expedition?.position;
    if (!position || chunkKey(position) !== key) {
      setMessage("已达到可记录区块上限");
      return false;
    }
    setMessage("");
    return true;
  }

  function travelAndFocus(chunk: Chunk) {
    if (!travel(chunk)) return;
    setSelected(chunk);
    setMapFocus(chunk);
  }

  function moveCharacter(offset: Chunk) {
    const position = getInventory().expedition?.position;
    if (position) travelAndFocus({ x: position.x + offset.x, z: position.z + offset.z });
  }

  function equip(slot: EquipmentSlot, source: EquipmentSource) {
    const result = changeEquipment(getInventory(), slot, source);
    if (!result) return;
    if ("error" in result) {
      setMessage(result.error);
      return;
    }
    if (toolSlots.some((toolSlot) => toolSlot === slot)) stop();
    setInventory(result);
    setMessage("");
  }

  async function collectWater(key: string, bulk: boolean) {
    if (!world || chunkDistance(world.position, selected)) return;
    if (waterRequest.current !== pending.current) stop();
    const request = pending.current;
    waterRequest.current = request;
    try {
      const resource = await loadItemResource("minecraft:water_bucket");
      const bag = getInventory();
      const current = bag.expedition;
      const id = chunkKey(selected);
      if (pending.current !== request || !current || current.miningId !== world.miningId ||
          current.seed !== world.seed || chunkKey(current.position) !== id) return;
      const source = chunkGatherables(current, selected, "blocks").find((entry) => entry.key === key);
      if (!source?.remaining) { setMessage("这里的水源已采完。"); return; }
      const result = fillExplorationWater(bag.slots, resource, Math.min(source.remaining, bulk ? 64 : 1));
      if ("error" in result) { setMessage(result.error); return; }
      const used = current.chunks[id];
      setInventory({ ...bag, slots: result.slots, expedition: spendEnergy({
        ...current, chunks: { ...current.chunks, [id]: { ...used, [key]: (used?.[key] ?? 0) + result.count } },
      }, result.count) });
      setMessage(`已装水 ${result.count} 桶。`);
    } catch {
      if (pending.current === request) setMessage("无法读取水桶数据。");
    }
  }

  async function harvest(category: ResourceCategory, key: string, itemId: string, period: number, count = 1, rule?: Pick<ResourceRule, "pool" | "extra" | "bucket">, remove?: GatherablePlant, resin = false) {
    if (!world || chunkDistance(world.position, selected) ||
        (resin && !equippedGatheringTool(world.gear, "treetap"))) return;
    if (category === "ore") stopManualVein();
    const request = ++pending.current;
    setJob(undefined);
    const tools = toolSignature(world.gear);
    const shearsId = equippedGatheringTool(world.gear, "shears")?.resource.id;
    try {
      const tree = remove?.wood
        ? { ...remove.wood, leaves: shearsId ? remove.wood.leaves : undefined, apples: false }
        : category === "surface" ? treeHarvest(itemId, shearsId) : undefined;
      const [resource, sapling, apple, leaves, pool, extra, plantProduce, poorOreDrops] = await Promise.all([
        loadItemResource(remove?.item ?? itemId),
        tree && loadItemResource(tree.sapling),
        tree?.apples ? loadItemResource("minecraft:apple") : undefined,
        tree?.leaves ? loadItemResource(tree.leaves) : undefined,
        Promise.all((rule?.pool ?? []).map(loadItemResource)),
        rule?.extra ? loadItemResource(rule.extra) : undefined,
        remove ? loadItemResource(itemId) : undefined,
        category === "ore" && key.startsWith("small/") ? loadPoorOreDrops(itemId, world.dimension) : undefined,
      ]);
      const current = getInventory().expedition;
      if (pending.current !== request || !current || current.seed !== world.seed ||
        chunkKey(current.position) !== chunkKey(selected) || toolSignature(current.gear) !== tools) return;
      if (rule?.bucket) {
        const check = fillExplorationBucket(getInventory().slots, { resource, count: 1 });
        if (!check.slots) { setMessage(check.error); return; }
      }
      setMessage("");
      setJob({ category, key, chunk: selected, seed: world.seed, tools, resource, period, count, bucket: rule?.bucket, resin, pool, extra, plantProduce, poorOreDrops,
        tree: tree && sapling ? { sapling, apple, leaves, logs: tree.logs } : undefined });
    } catch {
      if (pending.current === request) setMessage("无法读取采集物品数据");
    }
  }

  useEffect(() => {
    if (!job) return;
    started.current = performance.now();
    if (progress.current) progress.current.value = 0;
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - started.current;
      if (progress.current) progress.current.value = Math.min(100, elapsed / job.period * 100);
      if (elapsed < job.period) return;
      const bag = getInventory();
      const current = bag.expedition;
      const key = chunkKey(job.chunk);
      if (job.dungeonBreakStage !== undefined) {
        setJob(undefined);
        if (current?.seed === job.seed && chunkKey(current.position) === key)
          handleStructureChest(job.dungeonBreakStage, "break", job.chunk, job.structureInstance);
        return;
      }
      if (job.meteoriteAction) {
        if (!current || current.seed !== job.seed || chunkKey(current.position) !== key ||
            toolSignature(current.gear) !== job.tools) {
          setJob(undefined);
          return;
        }
        const result = collectMeteorite(bag, job.chunk, job.meteoriteAction, job.structureInstance);
        if (typeof result === "string") {
          setMessage(result);
          setJob(undefined);
          return;
        }
        setInventory(result.inventory);
        setMessage(result.message);
        const meteorite = meteoriteAt(current, job.chunk);
        const stock = meteorite && meteoriteSupplies(meteorite.stoneCount, result.inventory.expedition.chunks[key], job.structureInstance);
        if (job.meteoriteAction === "mine" && stock?.stone) {
          started.current = performance.now();
          if (progress.current) progress.current.value = 0;
        } else {
          setJob(undefined);
        }
        return;
      }
      const id = job.key;
      const entry = current && availableResources(current, job.chunk, job.category).find((entry) => entry.key === id);
      const plant = job.plantProduce && entry && "plantKey" in entry ? entry : undefined;
      if (!current || !entry || current.seed !== job.seed || chunkKey(current.position) !== key ||
        toolSignature(current.gear) !== job.tools ||
        (job.plantProduce ? !plant?.plantsRemaining : !entry.remaining)) {
        setJob(undefined);
        return;
      }
      const chunk = current.chunks[key];
      const harvested = chunk[id] ?? 0;
      if (job.resin) {
        const slot = equippedGatheringSlot(current.gear, "treetap");
        const tap = slot && current.gear[slot];
        if (!slot || !tap || !("resinRemaining" in entry) || !entry.resinRemaining) {
          setJob(undefined);
          return;
        }
        const tapped = chunk[RUBBER_TAPS_KEY] ?? 0;
        const treeIndex = Math.floor(harvested / RUBBER_LOGS_PER_TREE);
        const roll = randomAt(current.seed, job.chunk.x, job.chunk.z, 15530 + treeIndex * 3 + tapped);
        const count = roll < 0.6 ? 1 : roll < 0.9 ? 2 : 3;
        const added = putInto(bag.slots, { resource: job.resource, count });
        if (added.rest) {
          setMessage("背包空间不足，采集已暂停");
          setJob(undefined);
          return;
        }
        const gear = { ...current.gear };
        const durability = treetapRemaining(tap);
        if (durability === 1) delete gear[slot];
        else gear[slot] = { ...tap, wear: (tap.wear ?? 0) + 1 };
        setInventory({ ...bag, slots: added.slots, expedition: spendEnergy({
          ...current, gear, chunks: { ...current.chunks, [key]: { ...chunk, [RUBBER_TAPS_KEY]: tapped + 1 } },
        }) });
        if (durability === 1) setMessage("木龙头已损坏");
        if (durability === 1 || entry.resinRemaining === 1) setJob(undefined);
        else started.current = performance.now();
        return;
      }
      const stalk = "nextStalk" in entry ? entry.nextStalk : 0;
      const logs = job.tree ? (plant ? job.tree.logs : Math.min(entry.remaining, job.tree.logs)) : stalk || 1;
      const dropIndex = Math.floor(randomAt(job.seed, job.chunk.x, job.chunk.z, 11900 + harvested) * job.pool.length);
      const drops = job.poorOreDrops?.(job.seed, job.chunk, harvested) ??
        [{ resource: job.pool[dropIndex] ?? job.resource, count: job.tree || stalk ? logs : job.count }];
      if (plant?.nextPlantProduce && job.plantProduce) {
        drops.push({ resource: job.plantProduce, count: plant.nextPlantProduce });
      }
      if (job.extra) drops.push({ resource: job.extra, count: 1 });
      if (job.tree) {
        const roll = randomAt(job.seed, job.chunk.x, job.chunk.z, 7400 + harvested);
        drops.push({ resource: job.tree.sapling, count: roll < 0.25 && logs >= 5 ? 2 : 1 });
        if (job.tree.apple && randomAt(job.seed, job.chunk.x, job.chunk.z, 7800 + harvested) < 0.25) {
          drops.push({ resource: job.tree.apple, count: 1 });
        }
        if (job.tree.leaves) drops.push({ resource: job.tree.leaves, count: logs * 2 });
      }
      let slots = bag.slots;
      if (job.bucket) {
        const filled = fillExplorationBucket(slots, drops[0]);
        if (!filled.slots) {
          setMessage(filled.error);
          setJob(undefined);
          return;
        }
        slots = filled.slots;
      }
      for (const drop of job.bucket ? [] : drops) {
        if (!drop.count) continue;
        const added = putInto(slots, drop);
        if (added.rest) {
          setMessage("背包空间不足，采集已暂停");
          setJob(undefined);
          return;
        }
        slots = added.slots;
      }
      const consumed = { ...chunk };
      const fellingRubber = id === "gather/" + RUBBER_LOG;
      if (plant) {
        consumed[plant.plantKey] = (chunk[plant.plantKey] ?? 0) + 1;
        if (plant.nextPlantProduce) consumed[id] = harvested + plant.nextPlantProduce;
      } else {
        consumed[id] = harvested + logs;
        if (fellingRubber) delete consumed[RUBBER_TAPS_KEY];
      }
      setInventory({ ...bag, slots, expedition: spendEnergy({
        ...current, chunks: { ...current.chunks, [key]: consumed },
      }) });
      if (fellingRubber) setJob(undefined);
      else started.current = performance.now();
    }, 100);
    return () => window.clearInterval(timer);
  }, [job]);

  const visited = world && Object.hasOwn(world.chunks, chunkKey(selected));
  const selectedRevealed = world && isChunkRevealed(world, selected);
  const knowsSelected = world && (world.mapLit || selectedRevealed);
  const here = world && chunkDistance(world.position, selected) === 0;
  const biome = world && knowsSelected ? chunkBiome(world, selected) : undefined;
  const twilightStructure = open && world && visited && detailTab === "structures" ? twilightStructureAt(world,selected) : undefined;
  const fortress = open && world && visited && detailTab === "structures" ? netherFortressAt(world, selected) : undefined;
  const dungeon = open && world && visited && detailTab === "structures" ? lootDungeonAt(world, selected) : undefined;
  const dungeonState = world?.chunks[chunkKey(selected)];
  function settleDungeon(stages: number) {
    if (!lootGame) return;
    const { chunk, seed, worldId, instance } = lootGame;
    const key = chunkKey(chunk);
    const resultKey = structureInstanceKey(dungeonResultKey, instance);
    setInventory((bag) => {
      const current = bag.expedition;
      const entry = current?.chunks[key];
      if (!current || current.seed !== seed || current.miningId !== worldId || !entry ||
          entry[resultKey] || instance >= (lootDungeonAt(current, chunk)?.instances ?? 0)) return bag;
      return { ...bag, expedition: { ...current, chunks: {
        ...current.chunks, [key]: { ...entry, [resultKey]: stages + 1 },
      } } };
    });
    setMessage(stages ? "奖励箱已出现在结构列表。" : "挑战结束，本次没有奖励箱。");
  }

  function handleStructureChest(kind: "meteorite" | number, action: "open" | "push" | "break" = "open", chunk = selected, instance = 0) {
    const bag = getInventory();
    const current = bag.expedition;
    const key = chunkKey(chunk);
    const entry = current?.chunks[key];
    if (!current || !entry || chunkKey(current.position) !== key) return;
    const chestKey = structureChestKey(chunk, kind, instance);
    const isMeteorite = kind === "meteorite";
    const itemId = isMeteorite ? meteoriteChest.id : "minecraft:chest";
    const chest = chestForItem(itemId);
    if (!chest) return;

    let prizes: Stack[];
    let nextEntry: Record<string, number>;
    if (isMeteorite) {
      const meteor = meteoriteAt(current, chunk);
      if (!meteor || instance >= meteor.instances) return;
      const status = meteoriteSupplies(meteor.stoneCount, entry, instance);
      if (status.destroyed) return;
      prizes = status.claimed ? [] : meteoriteLoot(current.seed, chunk, instance);
      nextEntry = markMeteoriteChestMoved(entry, instance);
    } else {
      const bit = 1 << (kind - 1);
      const resultKey = structureInstanceKey(dungeonResultKey, instance);
      const rewardsKey = structureInstanceKey(dungeonRewardsKey, instance);
      if (instance >= (lootDungeonAt(current, chunk)?.instances ?? 0) || kind >= (entry[resultKey] ?? 0) ||
          ((entry[rewardsKey] ?? 0) & bit)) return;
      prizes = dungeonReward(current.seed, chunk, kind, instance);
      nextEntry = { ...entry, [rewardsKey]: (entry[rewardsKey] ?? 0) | bit };
    }
    const title = isMeteorite ? chest.label : "小游戏奖励箱 · 第 " + kind + " 关";
    const slots = current.structureChests?.[chestKey] ??
      Array.from({ length: chest.slots }, (_, index) => prizes[index] ?? null);
    if (action === "open") {
      stop();
      setRewardChest({ key: chestKey, chestId: chest.id, title, slots });
      return;
    }
    if (action === "push" && !onPlaceStructureChest?.(itemId, slots, title)) {
      setMessage("无法推送箱子，请先打开有空位的工厂画布。");
      return;
    }
    let backpack = bag.slots;
    if (action === "break") {
      const drops = slots.filter((stack): stack is Stack => stack !== null);
      drops.push({ resource: { id: itemId, kind: "item", translatedName: chest.label, iconPath: chest.art, recipeCount: 0 }, count: 1 });
      for (const drop of drops) {
        const added = putInto(backpack, drop);
        if (added.rest) { setMessage("背包空间不足，箱子和物品仍留在原处。"); return; }
        backpack = added.slots;
      }
    }
    const structureChests = { ...current.structureChests };
    delete structureChests[chestKey];
    setInventory({ ...bag, slots: backpack, expedition: { ...current, structureChests, chunks: { ...current.chunks, [key]: nextEntry } } });
    setMessage(action === "break" ? "已收取奖励箱和剩余战利品。" : "箱子已推送到画布。");
  }

  function saveStructureChest(slots: Array<Stack | null>, bag: Inventory = getInventory()) {
    const current = bag.expedition;
    if (!current || !rewardChest) return;
    setInventory({ ...bag, expedition: { ...current, structureChests: {
      ...current.structureChests, [rewardChest.key]: slots,
    } } });
  }

  const meteorite = open && world && visited && detailTab === "structures" ? meteoriteAt(world, selected) : undefined;
  const takeMeteorite = (action: "break" | "mine", instance: number) => {
    if (!world || !here) return;
    const period = action === "mine" ? meteoriteMiningPeriod(tool) : 1000;
    if (!period) return;
    const resource = action === "mine" ? meteoriteStone : meteoriteChest;
    stop();
    setMessage("");
    setJob({
      category: "ore", key: resource.id, chunk: selected, seed: world.seed,
      tools: toolSignature(world.gear), resource, period,
      count: 1, pool: [], meteoriteAction: action, structureInstance: instance,
    });
  };
  const ores = open && world && visited && detailTab === "blocks" ? chunkOres(world, selected).filter((ore) => ore.remaining > 0).sort(compareOreStock) : [];

  const gatherables = open && world && visited && (detailTab === "surface" || detailTab === "blocks" || detailTab === "fluids")
    ? chunkGatherables(world, selected, detailTab === "surface" ? "surface" : "blocks")
      .filter((entry) => !!entry.bucket === (detailTab === "fluids"))
    : [];
  const oilDeposit = open && world && visited && detailTab === "fluids" ? chunkOilDeposit(world, selected) : undefined;
  const oilStock = world && oilDeposit ? fluidDepositStock(world, selected, oilDeposit) : 0;
  const taintedFeatures = open && world && visited && detailTab === "surface" && biome?.id === TAINTED_LAND
    ? taintFeatures(world, selected) : [];
  const tool = miningTool(equippedGatheringTool(world?.gear, "pickaxe"));
  const axe = equippedGatheringTool(world?.gear, "axe");
  const shears = equippedGatheringTool(world?.gear, "shears");
  const shovel = equippedGatheringTool(world?.gear, "shovel");

  const treetap = equippedGatheringTool(world?.gear, "treetap");
  const gatheringRows = gatherables.map((entry) => {
    const category = detailTab === "surface" ? "surface" : "blocks";
    const tree = category === "surface" ? treeHarvest(entry.id, shears?.resource.id) : undefined;
    const faster = tree ? !!axe : !!entry.shovel && !!shovel;
    const hasTool = (!entry.tool || !!equippedGatheringTool(world?.gear, entry.tool)) &&
      (!entry.tier || (tool?.tier ?? 0) >= entry.tier);
    const required = { pickaxe: "镐", shears: "剪刀" };
    const noDrop = entry.shovel === "for-drop" && !shovel;
    return <div className="expedition-ore" key={entry.key}>
      <div>{entry.name}<small>{entry.remaining.toLocaleString()} {entry.unit ?? "个"}
        {entry.stalks && " · " + entry.stalksRemaining + " 根"}
        {entry.plant && ` · ${entry.plantsRemaining} ${entry.plant.wood ? "棵" : "株"}`}
        {entry.tool && ` · 需要${required[entry.tool]}${entry.tier ? `（采掘等级 ${entry.tier}）` : ""}`}
        {entry.bucket && " · 需要空桶"}
        {noDrop && " · 装备铲子可获得雪球"}
        {tree && ` · 约 ${Math.ceil(entry.remaining / tree.logs)} 棵${tree.leaves ? " · 收集树叶" : ""}`}
        {entry.id === RUBBER_LOG && entry.remaining > 0 &&
          (treetap ? ` · 当前树可采脂 ${entry.resinRemaining} 次` : " · 采脂需在备用工具槽装备木龙头")}</small></div>
      <div className="expedition-gather-actions">
        {entry.plant && <button type="button" disabled={!here || !entry.plantsRemaining}
          onClick={() => void harvest(category, entry.key, entry.id, entry.plant?.wood ? (axe ? 1800 : 4500) : 1500, 1, undefined, entry.plant)}>
          {entry.plant.wood ? "伐木" : "采集灌木"}
        </button>}
        <button type="button" disabled={!here || !entry.remaining || !hasTool}
          onClick={(event) => {
            if (entry.id === "minecraft:water_bucket") void collectWater(entry.key, event.shiftKey);
            else void harvest(category, entry.key, noDrop ? entry.id : entry.drop ?? entry.id,
              tree ? (faster ? 1800 : 4500) : (faster ? 750 : 1500), noDrop ? 0 : entry.count, entry);
          }}>
          {tree ? "伐木" : entry.stalks ? "采集整根" : entry.action ?? "采集"}
        </button>
        {entry.id === RUBBER_LOG && <button type="button"
          disabled={!here || !treetap || !entry.resinRemaining}
          onClick={() => void harvest("surface", entry.key, STICKY_RESIN, 1500, 1, undefined, undefined, true)}>
          采集橡胶
        </button>}
      </div>
    </div>;
  });

  return <>
    <ExploreMenuButton onClick={openMap} onWarmup={warmPreview} />
    {open && world && createPortal(
      <section ref={page} className="expedition-page" inert={!!rewardChest} role="dialog" tabIndex={-1} aria-label="MC 探索" onKeyDown={(event) => {
        if (!event.currentTarget.contains(event.target as Node)) return;
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") return;
        if (event.code === "KeyE" && !(event.target instanceof Element && event.target.closest("input, textarea, select"))) return;
        const offset = movementKeys[event.code];
        if (offset && !panel && !event.defaultPrevented && !event.nativeEvent.isComposing &&
          !event.ctrlKey && !event.altKey && !event.metaKey && !isEditableKeyboardTarget(event.target)) {
          event.preventDefault();
          moveCharacter(offset);
        }
        if (event.key === "Escape") {
          event.preventDefault();
          if (panel) setPanel(undefined);
          else setOpen(false);
        }
        event.stopPropagation();
      }}>
        <GameMenu page="exploration" onLeaveExploration={() => setOpen(false)}
          readScene={() => performanceScene("MC 探索", [])}>
          <span className="game-menu-stat">区块 {selected.x}, {selected.z}</span>
          <div className="game-menu-group">
            <button type="button" aria-pressed={panel === "world"} onClick={() => togglePanel("world")}>世界生成</button>
            <button type="button" aria-pressed={panel === "search"} onClick={() => togglePanel("search")}>区块搜索</button>
            <button type="button" aria-pressed={!!world.mapLit} onClick={toggleMapLighting}>{world.mapLit ? "关闭地图点亮" : "点亮地图"}</button>
            <button type="button" onClick={() => setOpen(false)}>返回工厂</button>
          </div>
        </GameMenu>
        <div className="expedition-layout">
          <ExpeditionMap key={world.miningId ?? worldRevision} world={world} selected={selected} focus={mapFocus} onSelect={setSelected} miners={miners}
            dimensionControl={<div className="expedition-dimension">
              <button type="button" aria-expanded={dimensionMenu} onClick={() => {
                setDimensionMenu(!dimensionMenu); setDimensionSearch("");
              }}>{dimensionNames[dimensionOf(world)]} ▾</button>
              {dimensionMenu && <div className="expedition-dimension-menu" data-map-scroll="">
                <input aria-label="搜索维度" placeholder="搜索维度" value={dimensionSearch}
                  onChange={(event) => setDimensionSearch(event.target.value)} />
                {[
                  ...DIMENSIONS.filter((key) => !isSpaceDimension(key)),
                  ...spaceDestinationsByTier.filter((key) => dimensionUnlocked(world, key)),
                  ...spaceDestinationsByTier.filter((key) => !dimensionUnlocked(world, key)),
                ].map((key) => [key, dimensionNames[key]] as const).filter(([key, name]) =>
                  (key + name + (key === "nether" ? "下届" : "")).includes(dimensionSearch.trim().toLowerCase())).map(([key, name]) =>
                  <button key={key} type="button" disabled={!canEnterDimension(world, key, debug)}
                    aria-pressed={dimensionOf(world) === key} onClick={() => changeDimension(key)}>
                    {isSpaceDimension(key) && launchDestinationTier(key) > 0 ? `T${launchDestinationTier(key)}·` : ""}
                    {name}{!dimensionUnlocked(world, key) && canEnterDimension(world, key, debug) ? " · DEBUG" : ""}
                  </button>)}
              </div>}
            </div>}
            chunkInfo={
            <div className="expedition-location">
              <h2>区块 {selected.x}, {selected.z}</h2>
              <p>{biome?.name ?? "未探索"}{here ? " · 角色所在" : ""}</p>
              {biome && <p>温度 {biomeTemperature(biome.climate.temperature)} ℃ · 湿度 {biomeHumidity(biome.climate.rainfall)}%</p>}
              {world && selectedRevealed && hasOil(world, selected) && <p>石油</p>}
            </div>
            }
            onTeleport={travelAndFocus}
            onChunkClick={(chunk) => {
              if (pumpDevice(getInventory().held?.resource)) {
                placeFluid(chunk, true);
                return true;
              }
              if (!miningDevice(getInventory().held?.resource)) return false;
              placeMining(chunk, true);
              return true;
            }} />
          <aside className="expedition-details">
            <div className="expedition-tabs" role="tablist" aria-label="探索详情"
              onKeyDown={(event) => {
                const current = detailTabs.findIndex(([key]) => key === detailTab);
                const last = detailTabs.length - 1;
                const index = event.key === "ArrowLeft" ? (current + last) % detailTabs.length :
                  event.key === "ArrowRight" ? (current + 1) % detailTabs.length :
                  event.key === "Home" ? 0 : event.key === "End" ? last : -1;
                if (index < 0) return;
                event.preventDefault();
                setDetailTab(detailTabs[index][0]);
                event.currentTarget.querySelectorAll("button")[index]?.focus();
              }}>
              {detailTabs.map(([key, label]) => <button key={key} type="button" role="tab"
                id={`${tabId}-${key}`} aria-controls={`${tabId}-content`}
                tabIndex={detailTab === key ? 0 : -1} aria-selected={detailTab === key}
                onClick={() => setDetailTab(key)}>{label}</button>)}
            </div>
            <div key={(world.miningId ?? world.seed) + ":" + detailTab} id={`${tabId}-content`} className="expedition-tab-content"
              role="tabpanel" aria-labelledby={`${tabId}-${detailTab}`} tabIndex={0}>
              {detailTab === "character" ? <>
                <h3>装备</h3>
                <CharacterEquipment gear={world.gear} held={inventory.held}
                  onSlot={(slot, unload) => equip(slot, unload ? "unload" : "hand")}
                  onBackpackSlot={equip} />
                <h3>状态与属性</h3>
                <CharacterVitals world={world}>
                  <dt>所在区块</dt><dd>{world.position.x}, {world.position.z}</dd>
                  <dt>已探索区块</dt><dd>{Object.keys(world.chunks).length.toLocaleString()}</dd>
                  <dt>当前行动</dt><dd>{job ? (job.meteoriteAction === "break" || job.dungeonBreakStage !== undefined) ? "破坏箱子中" : job.category === "ore" ? "采矿中" : "采集中" : "空闲"}</dd>
                  <dt>采掘等级</dt><dd>{tool?.tier ?? "未装备"}</dd>
                  <dt>采掘速度</dt><dd>{tool?.speed ?? "未装备"}</dd>
                </CharacterVitals>
                <ExplorationFood world={world} slots={inventory.slots} />
              </> : !visited || !biome ? <p>前往此区块后可查看资源。</p>
                : detailTab === "combat" ? <>
                  <h3>区块怪物</h3>
                  <CharacterVitals world={world} />
                  <MonsterCombat key={`${world.seed}:${chunkKey(selected)}`} world={world} chunk={selected}
                    onMessage={setMessage} onStart={stop}
                    onDeath={() => { stop(); setSelected(origin); setMapFocus({ ...origin }); }} />
                </>
                : detailTab === "animals" ? <>
                  <h3>中立生物</h3>
                  <AnimalGathering key={`${world.seed}:${chunkKey(selected)}`} world={world} chunk={selected} onMessage={setMessage} onStartHunt={stop}
                    onDeath={() => { stop(); setSelected(origin); setMapFocus({ ...origin }); }} />
                </> : detailTab === "surface" ? <>
                  <h3>树木与花草</h3>
                  {taintedFeatures.length > 0 && <p>{taintedFeatures.join("、")}</p>}
                  {gatheringRows.length ? gatheringRows
                    : <p>暂无已适配的地表资源。</p>}
                </> : detailTab === "fluids" ? <>
                  <div className="expedition-mining-header">
                    <h3>流体</h3>
                    <button type="button" title="将此区块的流体推送到当前画布"
                      aria-label="推送流体" disabled={!onPlaceFluid || (!oilStock && !gatherables.some((entry) => entry.remaining > 0))}
                      onClick={() => placeFluid(selected, false)}><ArrowUpRight size={15} aria-hidden /></button>
                  </div>
                  {gatheringRows}
                  {oilDeposit && <div className="expedition-ore"><div>石油<small>{oilStock.toLocaleString()} L</small></div></div>}
                  {!oilDeposit && !gatherables.length && <p>没有发现流体。</p>}
                </> : detailTab === "structures" ? (
                  <>
                  {meteorite && Array.from({ length: meteorite.instances }, (_, instance) => {
                    const meteoriteStock = meteoriteSupplies(meteorite.stoneCount, dungeonState, instance);
                    return <Fragment key={instance}>
                      <h3>{meteorite.name}{meteorite.instances > 1 ? ` · ${instance + 1}` : ""}</h3>
                      <div className="expedition-ore">
                        <div>{resourceLabel(meteoriteStone)}（陨石块） ×{meteoriteStock.stone}
                          <small>采掘等级 {meteoriteMiningTier}</small>
                        </div>
                        <button type="button" disabled={!here || !meteoriteStock.stone || !meteoriteMiningPeriod(tool) || job?.meteoriteAction === "mine"}
                          onClick={() => takeMeteorite("mine", instance)}>采集</button>
                      </div>
                      <div className="expedition-ore">
                        <div>{resourceLabel(meteoriteChest)} ×{meteoriteStock.destroyed ? 0 : 1}</div>
                        {!meteoriteStock.destroyed && <div className="expedition-ore-actions">
                          <button type="button" disabled={!here} onClick={() => handleStructureChest("meteorite", "open", selected, instance)}>打开</button>
                          <button type="button" disabled={!here || !onPlaceStructureChest}
                            title={onPlaceStructureChest ? undefined : "请先打开工厂画布"}
                            onClick={() => handleStructureChest("meteorite", "push", selected, instance)}>推送</button>
                          <button type="button" disabled={!here} onClick={() => takeMeteorite("break", instance)}>破坏</button>
                        </div>}
                      </div>
                    </Fragment>;
                  })}
                  {dungeon && Array.from({ length: dungeon.instances }, (_, instance) => {
                    const dungeonStages = dungeonState?.[structureInstanceKey(dungeonResultKey, instance)];
                    const dungeonTaken = dungeonState?.[structureInstanceKey(dungeonRewardsKey, instance)] ?? 0;
                    return <Fragment key={instance}>
                      <div className="expedition-ore">
                        <div>{dungeon.name}{dungeon.instances > 1 ? ` · ${instance + 1}` : ""}</div>
                        <button type="button" disabled={!here || dungeonStages !== undefined} onClick={() => {
                          if (!here) return;
                          stop();
                          recordLootDungeonDiscovery();
                          setLootGame({ game: dungeon.game, chunk: selected, seed: world.seed, worldId: world.miningId, instance });
                        }}>{dungeonStages === undefined ? "探索" : "已结算"}</button>
                      </div>
                        {Array.from({ length: Math.max(0, (dungeonStages ?? 1) - 1) }, (_, index) => {
                          const stage = index + 1;
                          if (dungeonTaken & (1 << index)) return null;
                          return <div className="expedition-ore" key={stage}>
                            <div>小游戏奖励箱 · 第 {stage} 关</div>
                            <div className="expedition-ore-actions">
                              <button type="button" disabled={!here} onClick={() => handleStructureChest(stage, "open", selected, instance)}>打开</button>
                              <button type="button" disabled={!here || !onPlaceStructureChest}
                                title={onPlaceStructureChest ? undefined : "请先打开工厂画布"}
                                onClick={() => handleStructureChest(stage, "push", selected, instance)}>推送</button>
                              <button type="button" disabled={!here || (job?.dungeonBreakStage === stage && job.structureInstance === instance)} onClick={() => {
                                const chest = chestForItem("minecraft:chest");
                                if (!chest) return;
                                stop();
                                setMessage("");
                                setJob({
                                  category: "ore", key: chest.itemId, chunk: selected, seed: world.seed,
                                  tools: toolSignature(world.gear), period: 1000, count: 1, pool: [], dungeonBreakStage: stage, structureInstance: instance,
                                  resource: { id: chest.itemId, kind: "item", displayName: "小游戏奖励箱 · 第 " + stage + " 关",
                                    iconPath: chest.art, recipeCount: 0 },
                                });
                              }}>破坏</button>
                            </div>
                          </div>;
                        })}
                    </Fragment>;
                  })}
                  {fortress && <h3>{fortress.name}</h3>}
                  {twilightStructure && <><h3>{twilightStructure.name} ×{twilightStructure.remaining}</h3><p>已发现结构 · 挑战与战利品将在后续阶段开放。</p></>}
                  {!dungeon && !meteorite && !fortress && !twilightStructure && <p>未发现结构。</p>}
                  </>
                ) : <>
                  <h3>常见方块</h3>
                  {gatheringRows}
                  <div className="expedition-mining-header">
                    <h3>矿物</h3>
                    <button type="button" title="将此区块的矿脉推送到当前画布"
                      aria-label="推送矿脉" disabled={!onPlaceMining || !ores.some((entry) => !entry.small)}
                      onClick={() => placeMining(selected, false)}><ArrowUpRight size={15} aria-hidden /></button>
                  </div>
                  {here && !tool && <p>在人物页签的工具栏装备镐。</p>}
                  {ores.length ? ores.map((ore) => <div className="expedition-ore" key={ore.key}>
                    <div>{ore.name}<small>{ore.remaining.toLocaleString()} 个 · 采掘等级 {ore.tier}</small></div>
                    <button type="button" disabled={!here || !ore.remaining || !tool || tool.tier < ore.tier}
                      onClick={() => tool && void harvest("ore", ore.key, ore.id, 12_000 / tool.speed)}>开采</button>
                  </div>) : <p>没有发现矿藏。</p>}
                </>}
            </div>
            {job && <div className="expedition-job">
              <span><Pickaxe size={15} /> {(job.meteoriteAction === "break" || job.dungeonBreakStage !== undefined) ? "破坏 " : ""}{resourceLabel(job.resource)}</span>
              <progress ref={progress} max={100} aria-label="采集进度" />
              <button type="button" onClick={stop}>{(job.meteoriteAction === "break" || job.dungeonBreakStage !== undefined) ? "取消破坏" : "停止采集"}</button>
            </div>}
            {message && <p role="status">{message}</p>}
          </aside>
        {panel === "world" && <section className="expedition-menu" aria-label="世界生成">
          <header><strong>世界生成</strong><button type="button" onClick={() => setPanel(undefined)}>关闭</button></header>
          <form onSubmit={(event) => { event.preventDefault(); regenerate(); }}>
            <p>当前种子 <output>{world.seed}</output></p>
            <label>新种子 <input type="number" min={0} max={0xffffffff} step={1} value={seedInput}
              placeholder="留空则随机生成" onChange={(event) => setSeedInput(event.target.value)} /></label>
            <fieldset>
              <legend>资源生成倍率（×）</legend>
              {resourceMultiplierFields.map(([key, label]) => <label key={key}>{label}
                <input type="number" min={0} max={maxResourceMultiplier} step="any" required
                  value={multiplierInputs[key] ?? world.resourceMultipliers?.[key] ?? 1}
                  onChange={(event) => setMultiplierInputs({ ...multiplierInputs, [key]: event.target.value })} />
              </label>)}
            </fieldset>
            <button type="submit">重新生成</button>
          </form>
        </section>}
        {panel === "search" && <ExpeditionSearch world={world} onClose={() => setPanel(undefined)}
          onFocus={(chunk, tab) => {
            setSelected(chunk);
            setMapFocus({ ...chunk });
            if (tab) setDetailTab(tab);
          }} />}
        </div>
      </section>, document.body)}
    {open && world && rewardChest && <ChestWindow
      id={rewardChest.key} chestId={rewardChest.chestId} title={rewardChest.title}
      slots={world.structureChests?.[rewardChest.key] ?? rewardChest.slots}
      onSlots={saveStructureChest} onTransfer={saveStructureChest}
      onSort={() => saveStructureChest(sortStorageSlots(world.structureChests?.[rewardChest.key] ?? rewardChest.slots))}
      onClose={() => setRewardChest(undefined)} />}
    {open && lootGame && <LootGames fixedGame={lootGame.game} onFinish={settleDungeon} close={() => setLootGame(undefined)} />}
  </>;
}
