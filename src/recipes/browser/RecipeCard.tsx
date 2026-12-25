import { recipeNeedsCleanroom } from "../cleanroom";
import { HatchIssueTooltip } from "../../factory/machines/construction/HatchIssueTooltip";
import type { HatchRecipeIssue } from "../../factory/machines/construction/hatch-capacity";
import { workbenchPreview } from "./workbench-preview";
import { tierChipColors } from "../../original/clean/tokens";
import { useState, type CSSProperties } from "react";
import type { ResourceAmount, Recipe, RateView } from "../types";
import { LookupRow, type LookupHandlers, type ChipAmount } from "./LookupRow";
import { formatRecipeLitres } from "../../items/fluid-amount";
import { recipeHeatRequirement } from "../../factory/energy/blast-heat";
import { isWorkbench, matchesIngredient } from "../crafting/craft";
import type { IndexedResource } from "../../items/types";
import { CraftButton } from "../crafting/CraftButton";
import { isTinkersCraft } from "../tinkers/tinkers-stations";
import "../../original/clean/clean.css";
import "../../items/nei/nei-recipe.css";

function matchesInputVariant(variant: IndexedResource, input: IndexedResource): boolean {
  return matchesIngredient(variant, input) ||
    !!input.alternatives?.some((member) => matchesInputVariant(variant, member));
}
const RATE_VIEW_UNITS = {
  tick: { multiplier: 1 / 20, per: "t" },
  second: { multiplier: 1, per: "s" },
  minute: { multiplier: 60, per: "min" },
  hour: { multiplier: 3600, per: "hr" },
};
function formatRate(n: number, d = 2) {
  return n.toLocaleString("en-US", { maximumFractionDigits: d });
}
function trimTrailingZeros(s: string) {
  return s;
}
export function mergeChipResources<
  T extends ResourceAmount & { consumed?: boolean; chance?: number },
>(resources: T[]): T[] {
  const merged = new Map<string, T>();
  for (const raw of resources) {
    const resource = raw;
    const key = [
      resource.kind,
      resource.id,
      resource.consumed === false ? "nc" : "c",
      resource.chance ?? 1,
    ].join("|");
    const existing = merged.get(key);
    if (existing) {
      merged.set(key, { ...existing, amount: existing.amount + resource.amount });
    } else {
      merged.set(key, resource);
    }
  }
  return [...merged.values()];
}

function formatChipAmount(
  resource: ResourceAmount,
  rateView: RateView,
  durationTicks: number,
  ratioDivisor = 1,
): ChipAmount {
  // Ratio: lowest terms, no time, no unit prefix - a 1:1 recipe says 1 and 1, not x1 and x1. Fluids keep their L so a
  // litre never reads as an item.
  if (rateView === "ratio") {
    const reduced = resource.amount / ratioDivisor;
    return resource.kind === "fluid"
      ? { text: reduced.toLocaleString(), unit: "L" }
      : { text: reduced.toLocaleString() };
  }

  // The EU view reads INPUTS as written (see the RateView note).
  if (rateView === "recipe" || rateView === "eu" || durationTicks <= 0) {
    if (resource.kind === "fluid") {
      return { text: formatRecipeLitres(resource.amount), unit: "L" };
    }
    return { text: `×${resource.amount.toLocaleString()}` };
  }

  const unit = RATE_VIEW_UNITS[rateView];
  const value = ((resource.amount * 20) / durationTicks) * unit.multiplier;
  const text = trimTrailingZeros(formatRate(value, value >= 100 ? 0 : value >= 10 ? 1 : 2));
  return resource.kind === "fluid"
    ? { text: value >= 1 ? formatRecipeLitres(value) : text, unit: `L/${unit.per}` }
    : { text, unit: `/${unit.per}` };
}
export function CardArrow() {
  return (
    <span className="nrw-card-arrow" aria-hidden>
      <svg viewBox="0 0 22 15" width="22" height="15" fill="currentColor">
        <path d="M0 5h13V0l9 7.5-9 7.5v-5H0z" />
      </svg>
    </span>
  );
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}
// Presentation tree extracted from LookupRecipeCard; no add/deploy callback is exposed.
export function RecipeCard({
  recipe,
  rateView,
  handlers,
  onChoose,
  chooseLabel,
  hatchIssue,
  hideCraft,
  craftingStation,
  inputVariants,
}: {
  recipe: Recipe;
  rateView: RateView;
  handlers: LookupHandlers;
  onChoose?: (recipe: Recipe) => void;
  chooseLabel?: string;
  hatchIssue?: HatchRecipeIssue;
  hideCraft?: boolean;
  craftingStation?: string;
  inputVariants?: readonly IndexedResource[];
}) {
  const sourceRecipe = recipe;
  recipe = workbenchPreview(recipe);
  const tinkers = isTinkersCraft(sourceRecipe);
  const workbench = isWorkbench(sourceRecipe);
  // A synthesized Generators card is a power source, not a timed recipe: its name sits in the head and its EU is an
  // output on the right rail. Every other card keeps the recipe-time head and the left-hand power draw.
  const powerCard = typeof sourceRecipe.metadata?.powerSourceId === "string";
  const powerVariants = (
    sourceRecipe.metadata?.powerVariants as
      | Array<{
          tier: string;
          label?: string;
          euPerTick: number;
          inputs: ResourceAmount[];
          outputs: ResourceAmount[];
        }>
      | undefined
  )?.filter((variant) => variant?.tier);
  const [variantIndex, setVariantIndex] = useState(0);
  const activeVariant = powerVariants?.length
    ? powerVariants[variantIndex % powerVariants.length]
    : undefined;
  if (activeVariant)
    recipe = {
      ...recipe,
      name: activeVariant.label ?? recipe.name,
      inputs: activeVariant.inputs,
      outputs: activeVariant.outputs,
      eut: activeVariant.euPerTick,
      minimumTier: activeVariant.tier,
    };
  const requiredHeat = recipeHeatRequirement(sourceRecipe);
  const chip = recipe.minimumTier ? tierChipColors(recipe.minimumTier) : undefined;
  const inputs = mergeChipResources(recipe.inputs),
    outputs = mergeChipResources(recipe.outputs);
  const amounts = [...inputs, ...outputs]
    .filter((r) => r.consumed !== false)
    .map((r) => r.amount)
    .filter((n) => Number.isInteger(n) && n > 0);
  const divisor = amounts.reduce(gcd, 0) || 1;
  const row = (r: ResourceAmount, side: "input" | "output", i: number) => {
    const variant = side === "input" && (r.wildcardMetadata || r.id.endsWith("@32767") || r.alternatives?.length)
      ? inputVariants?.find((candidate) => matchesInputVariant(candidate, r)) : undefined;
    const display = variant ? { ...variant, amount: r.amount, consumed: r.consumed,
      consumeChance: r.consumeChance, alternatives: undefined } : r;
    const kept = r.consumed === false;
    const average =
      side === "output" && r.chance !== undefined ? { ...r, amount: r.amount * r.chance } : r;
    const amount: ChipAmount = kept
      ? { text: "不消耗" }
      : rateView === "eu" && side === "output"
        ? {
            text: formatRate(
              average.amount > 0
                ? (Math.max(0, recipe.eut) * recipe.durationTicks) / average.amount
                : 0,
            ),
            unit: r.kind === "fluid" ? "EU/L" : "EU/个",
            energy: "output",
          }
        : formatChipAmount(average, rateView, recipe.durationTicks, divisor);
    return (
      <LookupRow
        key={`${side}-${i}`}
        side={side}
        resource={display}
        amount={amount}
        chance={side === "output" ? r.chance : undefined}
        kept={kept}
        handlers={{ ...handlers, onHoverSlot: (resource) => handlers.onHoverSlot(resource, sourceRecipe) }}
      />
    );
  };
  const chooseButton = <button
    type="button" className="cc-key" data-glyph="plus" disabled={!!hatchIssue}
    aria-label={hatchIssue?.message ?? chooseLabel ?? (onChoose ? "为当前机器设置此配方" : "放置配方卡片（暂未实装）")}
    title={hatchIssue ? undefined : chooseLabel ?? (onChoose ? "设置为当前机器的配方" : "放置功能暂未实装")}
    onClick={event => { event.stopPropagation(); if (!hatchIssue) onChoose?.(sourceRecipe); }} />;
  return (
    <article data-recipe="" className="cc-card nrw-card" style={{ width: 260 }}>
      <div className="cc-head" data-heat={requiredHeat !== undefined ? "" : undefined}>
        {hatchIssue ? <HatchIssueTooltip issue={hatchIssue} className="nrw-hatch-choose">{chooseButton}</HatchIssueTooltip> : chooseButton}
        <div className={`cc-name ${powerCard || tinkers ? "nrw-card-named" : "nrw-card-time"}`}>
          {tinkers ? recipe.outputs[0]?.translatedName ?? recipe.name
            : powerCard ? recipe.name : `${formatRate(recipe.durationTicks / 20, 1)} 秒`}
        </div>
        {requiredHeat !== undefined && (
          <span className="nrw-card-time nrw-card-heat" title="最低炉温">
            炉温 {requiredHeat.toLocaleString()} K
          </span>
        )}
        {recipeNeedsCleanroom(sourceRecipe) && <span className="nrw-card-time">需要超净间</span>}
        <span className="nrw-grow" />
        {!workbench && recipe.minimumTier &&
          recipe.minimumTier !== "NONE" &&
          (powerVariants && powerVariants.length > 1 ? (
            <button
              type="button"
              className="cc-chip power-tier-chip"
              data-fixed=""
              data-tier-switch=""
              title="左键升级，右键降级"
              style={
                chip
                  ? ({
                      "--chip-bg": chip.background,
                      "--chip-border": chip.border,
                      "--chip-ink": chip.ink,
                      "--chip-hover": chip.background,
                      "--chip-pressed": chip.background,
                    } as CSSProperties)
                  : undefined
              }
              onClick={(event) => {
                event.stopPropagation();
                setVariantIndex((index) => (index + 1) % powerVariants.length);
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setVariantIndex(
                  (index) => (index - 1 + powerVariants.length) % powerVariants.length,
                );
              }}
            >
              {recipe.minimumTier}
            </button>
          ) : (
            <div
              className="cc-chip"
              data-fixed=""
              style={
                chip
                  ? ({
                      "--chip-bg": chip.background,
                      "--chip-border": chip.border,
                      "--chip-ink": chip.ink,
                      "--chip-hover": chip.background,
                      "--chip-pressed": chip.background,
                    } as CSSProperties)
                  : undefined
              }
            >
              {recipe.minimumTier}
            </div>
          ))}
      </div>
      <div className="cc-rail" data-side="input">
        {inputs.map((r, i) => row(r, "input", i))}
        {recipe.eut > 0 && !powerCard && !workbench && (
          <div className="cc-row" data-power="" data-side="input">
            <span className="cc-bolt" />
            <span className="cc-num" data-unit="EU/t">
              {recipe.eut.toLocaleString()}
            </span>
            <span className="cc-pname">电力</span>
          </div>
        )}
      </div>
      <CardArrow />
      <div className="cc-rail" data-side="output">
        {powerCard && recipe.eut > 0 && (
          <div className="cc-row" data-power="" data-side="output">
            <span className="cc-bolt" />
            <span className="cc-num" data-unit="EU/t">
              {recipe.eut.toLocaleString()}
            </span>
            <span className="cc-pname">电力</span>
          </div>
        )}
        {outputs.map((r, i) => row(r, "output", i))}
      </div>
      {!hideCraft && <CraftButton recipe={sourceRecipe} station={craftingStation} />}
    </article>
  );
}
