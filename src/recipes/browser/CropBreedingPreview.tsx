import { useEffect, useState } from "react";
import { TIER_NAMES } from "../../factory/energy/model";
import type { CropBreedingRecipe, CropHarvestRow, CropPoolRow } from "../../factory/agriculture/breeding/recipe-data";
import { CROP_BREEDING_MAP } from "../../factory/agriculture/breeding/recipe-data";
import { ResourceArt } from "../../items/ResourceArt";
import { McFloatingTip, itemTipLines } from "../../items/nei/McTip";
import { resourceLabel, type IndexedResource } from "../../items/types";
import type { LookupHandlers } from "./LookupRow";

// Allow scaling past the slot's size to compensate for transparent sprite margins.
export const CROP_RECIPE_ICON_SIZE = 72;
const textureRoot = "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/";
export const cropBreedingTab = {
  id: CROP_BREEDING_MAP,
  icon: {
    kind: "item", id: "cropsnh:cropsticks", displayName: "作物架", recipeCount: 0,
    iconPath: textureRoot + "crop_sticks-9bd748b35919.png",
  },
};
const parentAreas = ["left", "right", "outer-left", "outer-right"];

export function CropRecipeSlot({ area, label, resources, handlers, paused = false, count = 1, chance, extra, showBeforeFit }: {
  area?: string; label: string; resources: IndexedResource[]; handlers: LookupHandlers;
  paused?: boolean; count?: number; chance?: number; extra?: string[]; showBeforeFit?: boolean;
}) {
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const [index, setIndex] = useState(0);
  const hovering = !!hover;
  useEffect(() => {
    if (resources.length < 2 || paused || hovering) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % resources.length), 1000);
    return () => window.clearInterval(timer);
  }, [resources.length, paused, hovering]);
  const resource = resources[index];
  const amount = resource && { ...resource, amount: count, chance };
  const name = resource && resourceLabel(resource);
  return <div className="crop-breeding-slot" style={{ gridArea: area }} aria-label={name ?? label}>
    <button type="button" className="nrw-slot" disabled={!resource} aria-label={name ?? label}
      onMouseEnter={(event) => {
        setHover({ x: event.clientX, y: event.clientY });
        handlers.onHoverSlot(amount);
      }}
      onMouseMove={(event) => {
        if (!event.buttons) setHover({ x: event.clientX, y: event.clientY });
      }}
      onMouseLeave={() => { setHover(undefined); handlers.onHoverSlot(undefined); }}
      onClick={(event) => {
        event.stopPropagation();
        if (amount) handlers.onBrowseResource(amount, "recipes");
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!amount) return;
        if (event.shiftKey) handlers.onChipMenu(event, amount);
        else handlers.onBrowseResource(amount, "uses");
      }}>
      {resource && <ResourceArt resource={resource} iconPixelSize={CROP_RECIPE_ICON_SIZE} showBeforeFit={showBeforeFit} />}
      {chance !== undefined && chance < 1 && <span className="crop-product-chance">{(chance * 100).toFixed(2)}%</span>}
      {count > 1 && <span className="crop-product-count">{count}</span>}
    </button>
    {resource && name && hover && <McFloatingTip {...hover}
      lines={itemTipLines({ name, id: resource.id, tooltip: resource.tooltip,
        extra: extra ?? (resources.length > 1 ? [`可用方块 ${index + 1}/${resources.length}`] : undefined) })} />}
  </div>;
}

export function CropPoolResults({ rows, handlers }: { rows: CropPoolRow[]; handlers: LookupHandlers }) {
  return <div className="nrw-grid crop-breeding-results">
    {rows.map(({ id, name, seeds }) => <section key={id} className="cc-card nrw-card crop-breeding-preview crop-detail-card" data-recipe="">
      <div className="crop-detail-items">{seeds.map((seed) =>
        <CropRecipeSlot key={seed.id} label="种子" resources={[seed]} handlers={handlers} />)}</div>
      <div>突变池：{name}</div>
    </section>)}
  </div>;
}

const biomeLabels: Record<string, string> = {
  FOREST: "森林", HILLS: "丘陵", PLAINS: "平原", LUSH: "茂盛", HOT: "炎热", COLD: "寒冷",
  WET: "湿润", DRY: "干燥", SWAMP: "沼泽", MOUNTAIN: "山地", NETHER: "下界", END: "末地", WASTELAND: "废土",
};
function FarmSubsoilDetails({ resources, handlers }: { resources: IndexedResource[]; handlers: LookupHandlers }) {
  const [open, setOpen] = useState(false);
  if (!resources.length) return <div>工业农场底土：无需底土</div>;
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>工业农场可用底土（{resources.length} 种，每株 1 块）</summary>
    {open && <div className="crop-farm-subsoils">
      {resources.map((resource) => <div className="crop-farm-subsoil" key={resource.id}>
        <CropRecipeSlot label="工业农场底土" resources={[resource]} handlers={handlers} />
        <span>{resourceLabel(resource)}</span>
      </div>)}
    </div>}
  </details>;
}

export function CropHarvestResults({ rows, handlers }: { rows: CropHarvestRow[]; handlers: LookupHandlers }) {
  return <div className="nrw-grid crop-breeding-results">
    {rows.map(({ id, seed, soils, subsoils, drops, rounds, details, farmTier, farmSubsoils }) =>
      <section key={id} className="cc-card nrw-card crop-breeding-preview crop-detail-card" data-recipe="">
        <div className="crop-harvest-body">
          <div className="crop-harvest-ground">
            <div className="crop-breeding-frame" aria-hidden />
            <CropRecipeSlot area="target" label="种子" resources={[seed]} handlers={handlers} />
            <CropRecipeSlot area="soil" label="土壤" resources={soils} handlers={handlers} />
            <CropRecipeSlot area="subsoil" label="底土" resources={subsoils} handlers={handlers} />
          </div>
          <span className="crop-harvest-arrow" aria-hidden>➜</span>
          <div className="crop-detail-items">{drops.map(({ resource, count, weight }, index) =>
            <CropRecipeSlot key={index} label="作物产物" resources={[resource]} count={count}
              chance={Math.min(1, weight / 10000)} handlers={handlers} />)}</div>
        </div>
        <div className="crop-detail-facts">
          {details?.[0] != null && <div>等级：{details[0]}</div>}
          {details?.[1] != null && <div>生长点数：{details[1].toLocaleString()}</div>}
          <div>掉落系数：{rounds}</div>
          {!!details?.[2].length && <div>喜好：{details[2].map((biome) => biomeLabels[biome] ?? biome).join("、")}</div>}
          <div>工业农场最低苗床：{TIER_NAMES[farmTier]}</div>
          <FarmSubsoilDetails resources={farmSubsoils} handlers={handlers} />
        </div>
      </section>)}
  </div>;
}

function CropBreedingCard({ recipe, handlers, paused }: {
  recipe: CropBreedingRecipe; handlers: LookupHandlers; paused: boolean;
}) {
  return <section className="cc-card nrw-card crop-breeding-preview" data-recipe="" aria-label="作物杂交配方">
    <div className="crop-breeding-layout">
      <div className="crop-breeding-frame" aria-hidden />
      {parentAreas.slice(0, recipe.parents.length > 2 ? 4 : 2).map((area, index) =>
        <CropRecipeSlot key={area} area={area} label="亲本种子" handlers={handlers} paused={paused}
          resources={recipe.parents.slice(index, index + 1)} />)}
      <CropRecipeSlot area="target" label="目标种子" resources={[recipe.target]} handlers={handlers} paused={paused} />
      <CropRecipeSlot area="soil" label="土壤" resources={recipe.soils} handlers={handlers} paused={paused} />
      <CropRecipeSlot area="subsoil" label="底土" resources={recipe.subsoils} handlers={handlers} paused={paused} />
    </div>
  </section>;
}

export function CropBreedingResults({ recipes, handlers }: {
  recipes: CropBreedingRecipe[]; handlers: LookupHandlers;
}) {
  const [shiftHeld, setShiftHeld] = useState(false);
  useEffect(() => {
    const update = (event: KeyboardEvent) => setShiftHeld(event.shiftKey);
    const reset = () => setShiftHeld(false);
    window.addEventListener("keydown", update, true);
    window.addEventListener("keyup", update, true);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", update, true);
      window.removeEventListener("keyup", update, true);
      window.removeEventListener("blur", reset);
    };
  }, []);
  return <div className="nrw-grid crop-breeding-results">
    {recipes.map((recipe) => <CropBreedingCard key={recipe.id} recipe={recipe} handlers={handlers} paused={shiftHeld} />)}
  </div>;
}
