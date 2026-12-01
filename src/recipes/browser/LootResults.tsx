import { matchesPinyinSearch } from "../../localization/pinyin-search";
import type { BrowserQuery } from "../types";
import { resourceLabel, type IndexedResource } from "../../items/types";
import type { LookupHandlers } from "./LookupRow";
import { CropRecipeSlot } from "./CropBreedingPreview";
import data from "./loot-data.json";
import "./loot-results.css";

const BAG = "战利品袋";
const WORLD = "世界生成战利品";
export const isLootMap = (map?: string) => map === BAG || map === WORLD;
export const lootPageSize = (map: string) => map === BAG ? 1 : 4;

interface Drop {
  item: string;
  raw: string;
  min: number;
  max: number;
  weight: number;
  id?: string;
  group?: string;
  limit?: number;
  nbt?: string;
}

const art: Record<string, Partial<IndexedResource>> = data.resources;
const resource = (id: string): IndexedResource => ({ ...art[id], id, kind: "item", recipeCount: 0 });
const pools = data.pools.map((pool) => ({
  ...pool, icon: resource(pool.icon), drops: pool.entries.map((entry: Drop) => ({ ...entry, resource: { ...resource(entry.item), ...(entry.nbt ? { nbt: entry.nbt } : {}) } })),
}));
type Pool = (typeof pools)[number];
const byMap = {
  [BAG]: pools.filter((pool) => pool.kind === "bag" && pool.key !== "0"),
  [WORLD]: pools.filter((pool) => pool.kind === "world"),
};
const bagWeights = new Map(pools.filter((pool) => pool.kind === "bag").map((pool) =>
  [pool.key, pool.drops.reduce((sum, entry) => sum + entry.weight, 0)]));
const bagIcon = byMap[BAG].find((pool) => pool.icon.iconPath)?.icon;

function matchesSide(query: BrowserQuery, role: "takes" | "makes", items: IndexedResource[]) {
  const clauses = query.clauses.filter((clause) => clause.role === role);
  if (!clauses.length) return true;
  const op = role === "takes" ? query.takesOp : query.makesOp;
  const matches = (clause: typeof clauses[number], item: IndexedResource) => {
    const strip = (id: string) => id.toLowerCase().replace(clause.wildcardMetadata ? /@\d+$/ : /@0$/, "");
    return clause.kind === item.kind && strip(clause.id) === strip(item.id);
  };
  const matchesClause = (clause: typeof clauses[number]) => items.some((item) => matches(clause, item));
  if (op === "any") return clauses.some(matchesClause);
  return clauses.every(matchesClause) && (op !== "only" || items.every((item) => clauses.some((clause) => matches(clause, item))));
}

export function findLootTabs(query: BrowserQuery) {
  const search = query.query.trim().toLowerCase();
  return ([BAG, WORLD] as const).map((id) => {
    const rows = byMap[id].filter((pool) => {
      const drops = pool.drops.map((entry) => entry.resource);
      return matchesSide(query, "takes", [pool.icon]) && matchesSide(query, "makes", drops) &&
        (!search || [id, pool.name, pool.key, ...drops.map(resourceLabel), ...drops.map((item) => item.id)]
          .some((name) => matchesPinyinSearch(name, search)));
    });
    return { id, count: rows.length, rows, icon: id === BAG ? bagIcon : byMap[WORLD][0]?.icon };
  });
}

const bagOddsLabel = "\u6389\u843d % (F0/1/2/3) ";
const range = (min: number, max: number) => min === max ? String(min) : min + "–" + max;

export function LootResults({ rows, handlers }: { rows: Pool[]; handlers: LookupHandlers }) {
  if (!rows.length) return <div className="nrw-empty">没有匹配的战利品</div>;
  return <div className="nrw-grid loot-results">
    {rows.map((pool) => {
      const total = pool.drops.reduce((sum, entry) => sum + entry.weight, 0);
      const trashWeight = bagWeights.get(pool.trash ?? "") ?? 0;
      const bagShares = [trashWeight, trashWeight - Math.floor(trashWeight * 0.33),
        trashWeight - Math.floor(trashWeight * 0.66), 0];
      const title = pool.kind === "bag" && pool.name.startsWith("dreamcraft.")
        ? pool.icon.translatedName || pool.icon.displayName || "战利品袋 #" + pool.key : pool.name;
      return <section key={pool.key} className="cc-card nrw-card loot-pool" data-recipe="">
        <header className="loot-pool-header">
          <CropRecipeSlot label={title} resources={[pool.icon]} handlers={handlers} />
          <div><strong>{title}</strong><div>抽取次数 {range(pool.min, pool.max)}
            {pool.trash && " · 合并池 #" + pool.trash}</div></div>
        </header>
        <div className="loot-pool-grid">
          {pool.drops.map((entry, index) => <CropRecipeSlot key={index}
            label={entry.raw} resources={[entry.resource]} handlers={handlers} count={entry.max}
            extra={[
              "数量 " + range(entry.min, entry.max),
              "权重 " + entry.weight,
              ...(pool.mode === "OVERRIDE" && total > 0 ? ["单次权重占比 " + (100 * entry.weight / total).toFixed(2) + "%"] : []),
              ...(pool.kind === "bag" && total > 0 ? [bagOddsLabel + bagShares
                .map((trash) => (100 * entry.weight / (total + trash)).toFixed(2) + "%").join(" / ")] : []),
              ...(entry.group ? ["掉落组 " + entry.group] : []),
              ...(entry.limit ? ["掉落次数上限 " + entry.limit] : []),
              ...(entry.id ? ["掉落 ID " + entry.id] : []),
            ]} />)}
        </div>
      </section>;
    })}
  </div>;
}
