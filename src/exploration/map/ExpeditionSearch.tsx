import { useEffect, useState } from "react";
import { biomeHumidity, biomeTemperature, chunkBiome, chunkKey, validChunk, type Chunk, type Expedition } from "../world/world";

const radius = 256;
const resultLimit = 24;

type SearchQuery = { name: string; minTemp: number; maxTemp: number; minHumidity: number; maxHumidity: number };
type Match = { chunk: Chunk; name: string; temperature: number; humidity: number };

function* nearbyChunks(center: Chunk) {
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
    const chunks = nearbyChunks(position);
    const matches: Match[] = [];
    let timer: number;

    function scan() {
      const end = performance.now() + 6;
      while (performance.now() < end) {
        const next = chunks.next();
        if (next.done || matches.length === resultLimit) {
          setResults(matches);
          setBusy(false);
          return;
        }
        const chunk = next.value;
        if (!validChunk(chunk)) continue;
        const biome = chunkBiome({ seed, worldgenVersion }, chunk);
        const temperature = biomeTemperature(biome.climate.temperature);
        const humidity = biomeHumidity(biome.climate.rainfall);
        if ((!filters.name || biome.name.includes(filters.name) ||
          biome.climate.name.toLowerCase().includes(filters.name)) &&
          temperature >= filters.minTemp && temperature <= filters.maxTemp &&
          humidity >= filters.minHumidity && humidity <= filters.maxHumidity) {
          matches.push({ chunk, name: biome.name, temperature, humidity });
        }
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
        minTemp: number("minTemp", -Infinity), maxTemp: number("maxTemp", Infinity),
        minHumidity: number("minHumidity", 0), maxHumidity: number("maxHumidity", 100),
      };
      const maxTemp = form.elements.namedItem("maxTemp") as HTMLInputElement;
      const maxHumidity = form.elements.namedItem("maxHumidity") as HTMLInputElement;
      maxTemp.setCustomValidity(next.maxTemp < next.minTemp ? "最高温度不能低于最低温度" : "");
      maxHumidity.setCustomValidity(next.maxHumidity < next.minHumidity ? "最高湿度不能低于最低湿度" : "");
      if (!form.reportValidity()) return;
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
      <button type="submit">搜索附近 {radius} 格</button>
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
