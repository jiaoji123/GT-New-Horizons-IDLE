import { useEffect, useState } from "react";
import { twilightStructureAt } from "../world/twilight-structures";
import { lootDungeonAt, netherFortressAt } from "../world/structures";
import { meteoriteAt, meteoriteChest, meteoriteStone, meteoriteSupplies } from "../world/meteorites";
import { chunkAnimals } from "../animals/animals";
import { chunkMonsters } from "../combat/combat";
import { chunkGatherables } from "../gathering/chunk-gathering";
import { getInventory } from "../../inventory/store";
import { canMatchOverworldOre, chunkOres, compareOreStock } from "../world/overworld-ores";
import { biomeHumidity, biomeTemperature, chunkBiome, chunkKey, validChunk, type Chunk, type Expedition } from "../world/world";

const defaultRadius = 256;
const maxRadius = 1024;
const resultLimit = 24;

const resourceTypes = [
  ["all", "全部"], ["ore", "矿物"], ["surface", "地表资源"],
  ["animals", "中立生物"], ["combat", "怪物"], ["blocks", "常见方块"], ["structures", "结构"],
] as const;
type ResourceType = typeof resourceTypes[number][0];
type ResourceMatch = { name: string; count: number; tab: "blocks" | "surface" | "animals" | "combat" | "structures" };
type SearchQuery = { name: string; resource: string; resourceType: ResourceType; includeUnexplored: boolean; radius: number; minTemp: number; maxTemp: number; minHumidity: number; maxHumidity: number; minQuantity: number; maxQuantity: number };
type Match = { chunk: Chunk; name: string; temperature: number; humidity: number; resources?: ResourceMatch[]; unexplored?: boolean };

function hasResourceFilters(query: SearchQuery) {
  return !!query.resource || query.resourceType !== "all" || query.minQuantity > 0 || Number.isFinite(query.maxQuantity);
}

function matchingResources(world: Expedition, chunk: Chunk, query: SearchQuery, matchOre: boolean) {
  const matches: ResourceMatch[] = [];
  const record = (type: Exclude<ResourceType, "all">, tab: ResourceMatch["tab"],
    load: () => Array<{ name: string; id: string; remaining?: number; rank?: string }>) => {
    if (query.resourceType !== "all" && query.resourceType !== type) return;
    const counted = new Map<string, ResourceMatch>();
    for (const item of load()) {
      const count = item.remaining ?? 1;
      if (count <= 0) continue;
      const name = item.rank ? item.rank + " " + item.name : item.name;
      if (!name.toLowerCase().includes(query.resource) && !item.id.toLowerCase().includes(query.resource)) continue;
      const key = item.id + ":" + name;
      const previous = counted.get(key);
      if (previous) previous.count += count;
      else counted.set(key, { name, tab, count });
    }
    for (const match of counted.values()) {
      if (match.count >= query.minQuantity && match.count <= query.maxQuantity) matches.push(match);
    }
  };
  if (matchOre) record("ore", "blocks", () => chunkOres(world, chunk).sort(compareOreStock));
  record("surface", "surface", () => chunkGatherables(world, chunk, "surface"));
  record("animals", "animals", () => chunkAnimals(world, chunk));
  record("combat", "combat", () => chunkMonsters(world, chunk));
  record("blocks", "blocks", () => chunkGatherables(world, chunk, "blocks"));
  record("structures", "structures", () => {
    const dungeon = lootDungeonAt(world, chunk);
    const meteorite = meteoriteAt(world, chunk);
    const fortress = netherFortressAt(world, chunk);
    const found = fortress ? [fortress] : dungeon ? [{ id: dungeon.id, name: dungeon.name, remaining: dungeon.instances }] : [];
    const twilight=twilightStructureAt(world,chunk);
    if(twilight) found.push(twilight);
    if (meteorite) {
      const stocks = Array.from({ length: meteorite.instances }, (_, instance) =>
        meteoriteSupplies(meteorite.stoneCount, world.chunks[chunkKey(chunk)], instance));
      found.push(
        { id: meteorite.id, name: meteorite.name, remaining: meteorite.instances },
        { id: meteoriteStone.id, name: "陨石块", remaining: stocks.reduce((sum, stock) => sum + stock.stone, 0) },
        { id: meteoriteChest.id, name: "陨石箱子", remaining: stocks.filter((stock) => !stock.destroyed).length },
      );
    }
    return found;
  });
  return matches;
}

function* nearbyChunks(center: Chunk, radius: number) {
  yield center;
  for (let r = 1; r <= radius; r++) {
    for (let offset = -r; offset < r; offset++) {
      yield { x: center.x + offset, z: center.z - r };
      yield { x: center.x + r, z: center.z + offset };
      yield { x: center.x - offset, z: center.z + r };
      yield { x: center.x - r, z: center.z - offset };
    }
  }
}

export function ExpeditionSearch({ world, onFocus, onClose }: {
  world: Expedition; onFocus: (chunk: Chunk, tab?: ResourceMatch["tab"]) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState<SearchQuery>();
  const [results, setResults] = useState<Match[]>();
  const [busy, setBusy] = useState(false);
  const { seed, worldgenVersion, dimension } = world;
  const position = world.position;

  useEffect(() => {
    if (!query) return;
    const filters = query;
    const { radius } = filters;
    const findResources = hasResourceFilters(filters);
    // Use a snapshot so live mining does not restart a search already in progress.
    const inventoryWorld = getInventory().expedition;
    const matchOre = findResources && canMatchOverworldOre(filters.resource);
    const discoveredOnly = findResources && !filters.includeUnexplored;
    const resourceChunks = discoveredOnly && inventoryWorld ? Object.keys(inventoryWorld.chunks)
      .map((key) => {
        const [x, z] = key.split(",").map(Number);
        return { x, z };
      })
      .filter((chunk) => Math.abs(chunk.x - position.x) <= radius && Math.abs(chunk.z - position.z) <= radius)
      .sort((a, b) => Math.max(Math.abs(a.x - position.x), Math.abs(a.z - position.z)) -
        Math.max(Math.abs(b.x - position.x), Math.abs(b.z - position.z))) : [];
    const chunks = discoveredOnly ? resourceChunks.values() : nearbyChunks(position, radius);
    const exact: Match[] = [], partial: Match[] = [];
    const nearestByBiome = new Map<string, Match>();
    const width = radius * 2 + 1;
    const left = position.x - radius, top = position.z - radius;
    const checked = new Uint8Array(findResources ? 0 : width * width);
    const biomes = new Array<ReturnType<typeof chunkBiome> | undefined>(checked.length);
    let region: { id: string; queue: number[]; index: number } | undefined;
    let timer: number;

    const keyOf = (chunk: Chunk) => (chunk.z - top) * width + chunk.x - left;
    const chunkAt = (key: number) => ({ x: left + key % width, z: top + Math.floor(key / width) });
    const biomeAt = (key: number, chunk: Chunk) =>
      biomes[key] ?? (biomes[key] = chunkBiome({ seed, worldgenVersion, dimension }, chunk));
    function visitNeighbor(active: NonNullable<typeof region>, key: number) {
      if (checked[key]) return;
      const chunk = chunkAt(key);
      if (!validChunk(chunk) || biomeAt(key, chunk).id !== active.id) return;
      checked[key] = 1;
      active.queue.push(key);
    }

    function scan() {
      const end = performance.now() + 6;
      while (performance.now() < end) {
        if (region) {
          const key = region.queue[region.index++];
          const column = key % width;
          if (column > 0) visitNeighbor(region, key - 1);
          if (column < width - 1) visitNeighbor(region, key + 1);
          if (key >= width) visitNeighbor(region, key - width);
          if (key + width < checked.length) visitNeighbor(region, key + width);
          if (region.index === region.queue.length) region = undefined;
          continue;
        }
        const next = chunks.next();
        if (next.done || ((findResources || !filters.name) && partial.length === resultLimit)) {
          const ranked = [...exact, ...partial];
          const selected = new Set([...nearestByBiome.values()].slice(0, resultLimit));
          for (const match of ranked) {
            if (selected.size >= resultLimit) break;
            selected.add(match);
          }
          const exactMatches = new Set(exact);
          setResults([...selected].sort((a, b) => Number(exactMatches.has(b)) - Number(exactMatches.has(a))));
          setBusy(false);
          return;
        }
        const chunk = next.value;
        const key = keyOf(chunk);
        if (!validChunk(chunk) || checked[key]) continue;
        const biome = biomeAt(key, chunk);
        const displayName = biome.name.toLowerCase(), registryName = biome.climate.name.toLowerCase();
        const temperature = biomeTemperature(biome.climate.temperature);
        const humidity = biomeHumidity(biome.climate.rainfall);
        if (temperature < filters.minTemp || temperature > filters.maxTemp ||
          humidity < filters.minHumidity || humidity > filters.maxHumidity) continue;
        if (filters.name && !displayName.includes(filters.name) && !registryName.includes(filters.name)) continue;

        if (findResources && inventoryWorld) {
          const resources = matchingResources(inventoryWorld, chunk, filters, matchOre);
          if (resources.length) partial.push({ chunk, name: biome.name, temperature, humidity, resources,
            unexplored: !Object.hasOwn(inventoryWorld.chunks, chunkKey(chunk)) });
          continue;
        }

        const isExact = filters.name && (displayName === filters.name || registryName === filters.name);
        const target = isExact ? exact : partial;
        if (target.length >= resultLimit && (!filters.name || nearestByBiome.has(biome.id))) continue;
        const match = { chunk, name: biome.name, temperature, humidity };
        if (target.length < resultLimit) target.push(match);
        if (filters.name && !nearestByBiome.has(biome.id)) nearestByBiome.set(biome.id, match);
        checked[key] = 1;
        region = { id: biome.id, queue: [key], index: 0 };
      }
      timer = window.setTimeout(scan, 0);
    }
    timer = window.setTimeout(scan, 0);
    return () => window.clearTimeout(timer);
  }, [query, seed, worldgenVersion, dimension, world.miningId, position]);

  return <section className="expedition-menu" aria-label="区块搜索">
    <header><strong>区块搜索</strong><button type="button" onClick={onClose}>关闭</button></header>
    <form onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      const number = (key: string, fallback: number) => {
        const value = String(fields.get(key) ?? "");
        return value === "" ? fallback : Number(value);
      };
      const next = {
        name: String(fields.get("biome") ?? "").trim().toLowerCase(),
        resource: String(fields.get("resource") ?? "").trim().toLowerCase(),
        resourceType: resourceTypes.find(([id]) => id === fields.get("resourceType"))?.[0] ?? "all",
        includeUnexplored: fields.has("includeUnexplored"),
        radius: number("radius", defaultRadius),
        minTemp: number("minTemp", -Infinity), maxTemp: number("maxTemp", Infinity),
        minHumidity: number("minHumidity", 0), maxHumidity: number("maxHumidity", 100),
        minQuantity: number("minQuantity", 0), maxQuantity: number("maxQuantity", Infinity),
      };
      const maxTemp = form.elements.namedItem("maxTemp") as HTMLInputElement;
      const maxHumidity = form.elements.namedItem("maxHumidity") as HTMLInputElement;
      maxTemp.setCustomValidity(next.maxTemp < next.minTemp ? "最高温度不能低于最低温度" : "");
      maxHumidity.setCustomValidity(next.maxHumidity < next.minHumidity ? "最高湿度不能低于最低湿度" : "");
      const maxQuantity = form.elements.namedItem("maxQuantity") as HTMLInputElement;
      maxQuantity.setCustomValidity(next.maxQuantity < next.minQuantity ? "最大资源量不能低于最小资源量" : "");
      if (!form.reportValidity() || !Number.isInteger(next.radius) || next.radius < 1 || next.radius > maxRadius) return;
      setResults(undefined);
      setBusy(true);
      setQuery(next);
    }} onInput={(event) => {
      const form = event.currentTarget;
      (form.elements.namedItem("maxTemp") as HTMLInputElement).setCustomValidity("");
      (form.elements.namedItem("maxHumidity") as HTMLInputElement).setCustomValidity("");
      (form.elements.namedItem("maxQuantity") as HTMLInputElement).setCustomValidity("");
    }}>
      <label>群系 <input name="biome" placeholder="群系名称" /></label>
      <label>资源 <input name="resource" placeholder="名称或物品 ID" /></label>
      <label>资源类型
        <select name="resourceType">
          {resourceTypes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <fieldset><legend>资源数量</legend>
        <input type="number" name="minQuantity" min={0} step={1} aria-label="最小资源量" placeholder="最少" />
        <input type="number" name="maxQuantity" min={0} step={1} aria-label="最大资源量" placeholder="最多" />
      </fieldset>
      <label className="expedition-search-checkbox">
        <input type="checkbox" name="includeUnexplored" /> 包含未探索区块
      </label>
      <fieldset><legend>温度（℃）</legend>
        <input type="number" name="minTemp" aria-label="最低温度" placeholder="最低" />
        <input type="number" name="maxTemp" aria-label="最高温度" placeholder="最高" />
      </fieldset>
      <fieldset><legend>湿度（%）</legend>
        <input type="number" name="minHumidity" min={0} max={100} aria-label="最低湿度" placeholder="最低" />
        <input type="number" name="maxHumidity" min={0} max={100} aria-label="最高湿度" placeholder="最高" />
      </fieldset>
      <label>搜索范围（区块）
        <input type="number" name="radius" defaultValue={defaultRadius} min={1} max={maxRadius} step={1} required />
      </label>
      <button type="submit">搜索</button>
    </form>
    {busy && <p role="status">正在搜索区块…</p>}
    {results?.length === 0 && <p role="status">
      {query && hasResourceFilters(query)
        ? query.includeUnexplored ? "搜索范围内没有匹配资源。" : "搜索范围内已探索的区块没有匹配资源。" : "附近没有符合条件的区块。"}
    </p>}
    {!!results?.length && <div className="expedition-search-results">
      {results.map(({ chunk, name, temperature, humidity, resources, unexplored }) =>
        <button type="button" key={chunkKey(chunk)} onClick={() => onFocus(chunk, resources?.[0]?.tab)}>
          {name} · {chunk.x}, {chunk.z} · {temperature} ℃ · {humidity}%{unexplored ? " · 未探索" : ""}
          {resources && <small>{resources.map(({ name, count }) => `${name} ×${count.toLocaleString()}`).join("、")}</small>}
        </button>)}
    </div>}
  </section>;
}
