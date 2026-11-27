import { Pickaxe } from "lucide-react";
import type { ToolMaterial } from "../tinkers/tool-materials";
import { CropRecipeSlot } from "./CropBreedingPreview";
import type { LookupHandlers } from "./LookupRow";

const format = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 6 });
const number = (value: number) => format.format(value);

export function ToolMaterialResults({ row, handlers }: { row?: ToolMaterial; handlers: LookupHandlers }) {
  if (!row) return <div className="nrw-empty">没有匹配的工具材料</div>;
  const resources = (row.resources ?? []).filter((resource) => resource.iconPath)
    .map((resource) => ({ ...resource, translatedName: resource.translatedName ?? undefined }));
  const [durability, handle, speed, harvest, attack] = row.base;
  const [draw, flight] = row.bow ?? [];
  const [mass, breakChance] = row.arrow ?? [];
  return <div className="nrw-grid tool-material-results">
    <article key={row.id} className="cc-card nrw-card tool-material-card" data-recipe="">
      <section>
        <div className="tool-material-art">
          <CropRecipeSlot label={row.name} resources={resources} handlers={handlers} showBeforeFit />
          <Pickaxe size={22} aria-hidden />
        </div>
        <div>
          <strong>{row.name}</strong>
          <dl>
            <dt>基础耐久</dt><dd>{number(durability)}</dd>
            <dt>手柄系数</dt><dd>{number(handle)}×</dd>
            <dt>满耐久</dt><dd>{number(durability * handle)}</dd>
            <dt>采掘速度</dt><dd>{number(speed)}</dd>
            <dt>采掘等级</dt><dd>{harvest}</dd>
            <dt>攻击力</dt><dd>{number(attack / 2)} 心</dd>
            {row.reinforced > 0 && <><dt>强化</dt><dd>{row.reinforced}</dd></>}
            {row.shoddy !== 0 && <><dt>{row.shoddy > 0 ? "石缚" : "锯齿"}</dt><dd>{number(Math.abs(row.shoddy))}</dd></>}
          </dl>
        </div>
      </section>
      {(row.bow || row.arrow) && <section>
        <div className="tool-material-art">
          <CropRecipeSlot label={row.name} resources={resources} handlers={handlers} showBeforeFit />
        </div>
        <div>
          <strong>弓与箭</strong>
          <dl>
            {draw !== undefined && <><dt>拉弓速度</dt><dd>{number(draw)}</dd><dt>箭矢速度</dt><dd>{number(flight)}</dd></>}
            {mass !== undefined && <><dt>重量</dt><dd>{number(mass)}</dd><dt>损坏几率</dt><dd>{number(breakChance)}</dd></>}
          </dl>
        </div>
      </section>}
      <small>{row.reference ? "GTNH 游戏内数据" : (row.bow || row.arrow) ? "本地配置快照 · 弓箭为基础注册值" : "本地材料配置快照"}</small>
    </article>
  </div>;
}
