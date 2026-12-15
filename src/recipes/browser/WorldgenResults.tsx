import { matchesPinyinSearch } from "../../localization/pinyin-search";
import type { IndexedResource } from "../../items/types";
import type { BrowserQuery } from "../types";
import { CropRecipeSlot } from "./CropBreedingPreview";
import type { LookupHandlers } from "./LookupRow";
import data from "./worldgen-data.json";
import "./worldgen-results.css";

type Face = { id: string; name: string; iconPath?: string; dominantColor?: string };
type Vein = { id: string; name: string; height: string; heightByDimension: Record<string, string>;
  weight: number; size: number; density: number; layers: Face[][]; dimensions: string[]; dimensionIcons: Face[] };
type PoorOre = { id: string; height: string; amountPerChunk: number;
  ores: Face[]; drops: Face[]; dimensions: string[]; dimensionIcons: Face[] };
type Fluid = Face & { deposits: { dimension: string; chance: number; min: number; max: number }[] };
type WorldgenRows = { veins: Vein[]; poorOres: PoorOre[]; fluids: Fluid[] };
const rows: WorldgenRows = data;
const dimensionItems = new Map<string, Face>();
for (const row of [...rows.veins, ...rows.poorOres]) {
  for (const item of row.dimensionIcons) {
    const code = /^gtneioreplugin:blockdimensiondisplay_([a-z0-9]+)$/i.exec(item.id)?.[1];
    if (code) dimensionItems.set(code.toLowerCase(), item);
  }
}
const dimensionItem = (code: string) => dimensionItems.get(code.toLowerCase());

const VEIN = "矿脉信息";
const POOR = "贫瘠矿石信息";
const FLUID = "地下流体信息";
const layerNames = ["上层矿石", "下层矿石", "中层矿石", "散乱分布"];

const resource = (face: Face, kind = "item"): IndexedResource =>
  ({ id: face.id, kind, translatedName: face.name, iconPath: face.iconPath, dominantColor: face.dominantColor, recipeCount: 0 });

type WorldgenPage = { kind: "vein"; row: Vein } | { kind: "poor"; row: PoorOre } | { kind: "fluid"; row: Fluid };
const pages: { id: string; rows: WorldgenPage[]; icon?: IndexedResource }[] = [
  { id: VEIN, rows: rows.veins.map((row) => ({ kind: "vein", row })),
    icon: rows.veins[0]?.layers[0]?.[0] && resource(rows.veins[0].layers[0][0]) },
  { id: POOR, rows: rows.poorOres.map((row) => ({ kind: "poor", row })),
    icon: rows.poorOres[0]?.ores[0] && resource(rows.poorOres[0].ores[0]) },
  { id: FLUID, rows: rows.fluids.map((row) => ({ kind: "fluid", row })),
    icon: rows.fluids[0] && resource(rows.fluids[0], "fluid") },
];

function faces(page: WorldgenPage): IndexedResource[] {
  if (page.kind === "fluid") return [resource(page.row, "fluid"), ...page.row.deposits.flatMap(({ dimension }) => {
    const item = dimensionItem(dimension);
    return item ? [resource(item)] : [];
  })];
  const items = page.kind === "vein" ? page.row.layers.flat() : [...page.row.ores, ...page.row.drops];
  return [...items, ...page.row.dimensionIcons].map((item) => resource(item));
}

export function findWorldgenTabs(query: BrowserQuery) {
  const search = query.query.trim().toLowerCase();
  const strip = (id: string, wildcard: boolean) => id.toLowerCase().replace(wildcard ? /@\d+$/ : /@0$/, "");
  return pages.map((tab) => {
    const matched = tab.rows.filter((page) => {
      const items = faces(page);
      const matches = (clause: BrowserQuery["clauses"][number], item: IndexedResource) =>
        item.kind === clause.kind && strip(item.id, !!clause.wildcardMetadata) === strip(clause.id, !!clause.wildcardMetadata);
      const includes = (clause: BrowserQuery["clauses"][number]) => items.some((item) => matches(clause, item));
      for (const role of ["takes", "makes"] as const) {
        const clauses = query.clauses.filter((clause) => clause.role === role);
        if (!clauses.length) continue;
        const mode = role === "takes" ? query.takesOp : query.makesOp;
        if (mode === "any" ? !clauses.some(includes) : !clauses.every(includes)) return false;
      }
      const dimensions = page.kind === "fluid" ? page.row.deposits.map((deposit) => deposit.dimension) : page.row.dimensions;
      return !search || [tab.id, page.row.id, ...("name" in page.row ? [page.row.name] : []), ...dimensions,
        ...items.flatMap((item) => [item.id, item.translatedName ?? ""])].some((value) => matchesPinyinSearch(value, search));
    });
    return { ...tab, rows: matched, count: matched.length };
  });
}

function Slots({ items, handlers }: { items: Face[]; handlers: LookupHandlers }) {
  return <div className="worldgen-slots">{items.map((item, index) =>
    <CropRecipeSlot key={item.id + ":" + index} label={item.name} resources={[resource(item)]} handlers={handlers} />)}</div>;
}

export function WorldgenResults({ page, handlers }: { page?: WorldgenPage; handlers: LookupHandlers }) {
  if (!page) return <div className="nrw-empty">{pages.every((tab) => !tab.rows.length)
    ? "本地尚未导入 GTNH 世界生成数据" : "没有匹配的世界生成信息"}</div>;
  if (page.kind === "fluid") {
    const { row } = page;
    return <section className="worldgen-result">
      <div className="worldgen-layer">
        <CropRecipeSlot label={row.name} resources={[resource(row, "fluid")]} handlers={handlers} />
        <h3>{row.name}</h3>
      </div>
      <table><thead><tr><th>生成世界</th><th>生成概率</th><th>储量（L）</th></tr></thead>
        <tbody>{row.deposits.map(({ dimension, chance, min, max }, index) => {
          const item = dimensionItem(dimension);
          return <tr key={dimension + ":" + index}>
            <td>{item ? <div className="worldgen-layer">
              <CropRecipeSlot label={item.name} resources={[resource(item)]} handlers={handlers}/>
              <span>{item.name}</span>
            </div> : dimension}</td>
            <td>{(chance / 100).toFixed(2)}%</td>
            <td>{min.toLocaleString()}–{max.toLocaleString()}</td>
          </tr>;
        })}</tbody>
      </table>
    </section>;
  }
  const { row } = page;
  return <section className="worldgen-result">
    {page.kind === "vein" ? <>
      <h3>{page.row.name}</h3>
      {page.row.layers.map((layer, index) => <div key={layerNames[index]} className="worldgen-layer">
        <CropRecipeSlot label={layerNames[index]} resources={layer.map((item) => resource(item))} handlers={handlers}/>
        <div>{layerNames[index]}<div>{layer[0]?.name ?? "—"}</div></div>
      </div>)}
      <div className="worldgen-facts"><span>生成高度 {row.height}</span><span>生成权重 {page.row.weight}</span>
        <span>密度 {page.row.density}</span><span>尺寸 {page.row.size}</span></div>
      {Object.entries(page.row.heightByDimension ?? {}).map(([dimension, height]) => <div key={dimension}>{dimension} · {height}</div>)}
    </> : <>
      <h3>{page.row.ores[0]?.name ?? page.row.id}</h3>
      <CropRecipeSlot label="贫瘠矿石" resources={page.row.ores.map((item) => resource(item))} handlers={handlers}/>
      <div className="worldgen-facts"><span>生成高度 {row.height}</span><span>每区块数量 {page.row.amountPerChunk}</span></div>
      {page.row.drops.length > 0 && <><div>可能掉落</div><Slots items={page.row.drops} handlers={handlers} /></>}
    </>}
    <div>生成世界 · {row.dimensions.join("、")}</div>
    <Slots items={row.dimensionIcons} handlers={handlers} />
  </section>;
}
