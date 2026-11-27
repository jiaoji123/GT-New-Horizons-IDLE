import { useEffect, useState } from "react";
import { biomeHumidity, biomeTemperature, chunkBiome, chunkKey, validChunk, type Chunk, type Expedition } from "../world/world";

const defaultRadius = 256;
const maxRadius = 1024;
const resultLimit = 24;

type SearchQuery = { name: string; radius: number; minTemp: number; maxTemp: number; minHumidity: number; maxHumidity: number };
type Match = { chunk: Chunk; name: string; temperature: number; humidity: number };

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
  world: Expedition; onFocus: (chunk: Chunk) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState<SearchQuery>();
  const [results, setResults] = useState<Match[]>();
  const [busy, setBusy] = useState(false);
  const { seed, worldgenVersion } = world;
  const position = world.position;

  useEffect(() => {
    if (!query) return;
    const filters = query;
    const { radius } = filters;
    const chunks = nearbyChunks(position, radius);
    const exact: Match[] = [], partial: Match[] = [];
    const nearestByBiome = new Map<string, Match>();
    const width = radius * 2 + 1;
    const left = position.x - radius, top = position.z - radius;
    const checked = new Uint8Array(width * width);
    const biomes = new Array<ReturnType<typeof chunkBiome> | undefined>(checked.length);
    let region: { id: string; queue: number[]; index: number } | undefined;
    let timer: number;

    const keyOf = (chunk: Chunk) => (chunk.z - top) * width + chunk.x - left;
    const chunkAt = (key: number) => ({ x: left + key % width, z: top + Math.floor(key / width) });
    const biomeAt = (key: number, chunk: Chunk) =>
      biomes[key] ?? (biomes[key] = chunkBiome({ seed, worldgenVersion }, chunk));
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
        if (next.done || (!filters.name && partial.length === resultLimit)) {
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
  }, [query, seed, worldgenVersion, position]);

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
        radius: number("radius", defaultRadius),
        minTemp: number("minTemp", -Infinity), maxTemp: number("maxTemp", Infinity),
        minHumidity: number("minHumidity", 0), maxHumidity: number("maxHumidity", 100),
      };
      const maxTemp = form.elements.namedItem("maxTemp") as HTMLInputElement;
      const maxHumidity = form.elements.namedItem("maxHumidity") as HTMLInputElement;
      maxTemp.setCustomValidity(next.maxTemp < next.minTemp ? "最高温度不能低于最低温度" : "");
      maxHumidity.setCustomValidity(next.maxHumidity < next.minHumidity ? "最高湿度不能低于最低湿度" : "");
      if (!form.reportValidity() || !Number.isInteger(next.radius) || next.radius < 1 || next.radius > maxRadius) return;
      setResults(undefined);
      setBusy(true);
      setQuery(next);
    }} onInput={(event) => {
      const form = event.currentTarget;
      (form.elements.namedItem("maxTemp") as HTMLInputElement).setCustomValidity("");
      (form.elements.namedItem("maxHumidity") as HTMLInputElement).setCustomValidity("");
    }}>
      <label>群系 <input name="biome" placeholder="群系名称" /></label>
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
    {results?.length === 0 && <p role="status">附近没有符合条件的区块。</p>}
    {!!results?.length && <div className="expedition-search-results">
      {results.map(({ chunk, name, temperature, humidity }) =>
        <button type="button" key={chunkKey(chunk)} onClick={() => onFocus(chunk)}>
          {name} · {chunk.x}, {chunk.z} · {temperature} ℃ · {humidity}%
        </button>)}
    </div>}
  </section>;
}
