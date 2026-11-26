import { matchesPinyinSearch } from "../../localization/pinyin-search";
import { cropManagerDevices } from "../agriculture/breeding/crop-manager";
import { useEffect, useMemo, useState } from "react";
import { PixelBolt } from "../../items/chrome/pixel-icons";
import { ResourceArt } from "../../items/ResourceArt";
import { ModPick } from "../../items/chrome/ModPick";
import { useUiScale } from "../../original/ui-scale";
import { tierChipColors } from "../../original/clean/tokens";
import type { IndexedResource } from "../../items/types";
import { NON_RECIPE_GROUPS, type NonRecipeGroupId, type NonRecipeSource } from "./non-recipe-sources";
import { getPowerStructureArt } from "./structure-art";
import { TIERS } from "../../recipes/types";
import "./power-picker.css";

export interface PowerVariant {
  tier: string;
  itemId?: string;
  resource?: IndexedResource;
}
export type PickedPowerSource = NonRecipeSource & {
  resource?: IndexedResource;
  variants?: PowerVariant[];
};
const cropManagerSource: PickedPowerSource = {
  id: "crop-manager", name: "作物管理器", group: "other", blurb: "连接育种田并自动收获作物。",
  variants: cropManagerDevices.map((device) => ({
    itemId: device.id, tier: device.voltage,
    resource: { kind: "item", id: device.id, displayName: device.label, iconPath: device.art, recipeCount: 0 },
  })),
};

/** The original picker's five columns: the short groups share one. */
const COLUMNS: ReadonlyArray<ReadonlyArray<NonRecipeGroupId>> = [
  ["other", "burners"],
  ["turbines"],
  ["steam"],
  ["engines", "passive"],
  ["reactors", "endgame"],
];

/** The original lists the planning cards first; they have no machine of their own yet. */
const PLANNING_CARDS = [
  { id: "custom-rate", name: "自定义速率", note: "待接入" },
  { id: "fluid-tank", name: "流体罐", note: "待接入" },
  { id: "crop-farm", name: "作物农场", note: "待接入" },
] as const;

const SHEET_W = 802;
/** The chrome layer's extra zoom over the interface scale (`CHROME_SCREEN_K` in the original). */
const SCREEN_K = 2 / 1.17;

const sourceLabel = (source: NonRecipeSource) =>
  source.resource?.translatedName || source.resource?.displayName || source.name;

/** The variants a source can show; a single-tier source is one variant at its own tier. */
const variantsOf = (source: PickedPowerSource): PowerVariant[] =>
  source.variants?.length
    ? source.variants
    : [{ tier: source.tier ?? "NONE", itemId: source.itemId, resource: source.resource }];

/** The variant the picker is currently showing for a source. */
const shownVariant = (source: PickedPowerSource, chosen: Record<string, number>) => {
  const variants = variantsOf(source);
  return variants[(chosen[source.id] ?? 0) % variants.length];
};

export function PowerPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (source: PickedPowerSource) => void;
}) {
  const [sources, setSources] = useState<PickedPowerSource[]>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<NonRecipeGroupId | "all">("all");
  const [tier, setTier] = useState("all");
  const [chosenTier, setChosenTier] = useState<Record<string, number>>({});
  const [top, setTop] = useState(64);
  const uiScale = useUiScale();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setGroup("all");
    setTier("all");
    setChosenTier({});
    if (sources) return;
    let active = true;
    void fetch("/api/power-sources")
      .then((response) => {
        if (!response.ok) throw new Error("非配方机器列表读取失败");
        return response.json() as Promise<{ sources: PickedPowerSource[] }>;
      })
      .then(
        (data) => {
          if (active) setSources([cropManagerSource, ...data.sources.filter((source) => source.id !== cropManagerSource.id)]);
        },
        (cause: unknown) => {
          if (active) setError(cause instanceof Error ? cause.message : "非配方机器列表读取失败");
        },
      );
    return () => {
      active = false;
    };
  }, [open, sources]);

  useEffect(() => {
    if (!open) return;
    const bar = document.querySelector("[data-game-board]");
    setTop(bar ? Math.max(0, bar.getBoundingClientRect().bottom + 4) : 64);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  // The filter lists every voltage the variants can show, in the game's tier order, not the order sources are read in.
  const tiers = useMemo(() => {
    const present = new Set<string>();
    for (const source of sources ?? [])
      for (const variant of variantsOf(source)) present.add(variant.tier);
    const order = new Map(TIERS.map((value, index) => [value, index]));
    return [...present].sort((a, b) => (order.get(a) ?? TIERS.length) - (order.get(b) ?? TIERS.length));
  }, [sources]);
  const terms = query.trim().toLocaleLowerCase();
  const visible = useMemo(
    () =>
      (sources ?? []).filter((source) => {
        if (group !== "all" && source.group !== group) return false;
        if (tier !== "all" && shownVariant(source, chosenTier).tier !== tier) return false;
        if (!terms) return true;
        const text = `${source.name} ${sourceLabel(source)} ${source.id} ${source.itemId ?? ""} ${source.blurb}`;
        return matchesPinyinSearch(text, terms);
      }),
    [sources, group, tier, terms, chosenTier],
  );

  if (!open) return null;
  // The original sheet is laid out in 802 GUI pixels and wears the interface scale plus the chrome zoom, so its
  // picture tiles stay wide and short; shrinking the whole sheet where the board is narrow keeps the columns intact.
  const scale = Math.min(uiScale * SCREEN_K, (window.innerWidth - 16) / SHEET_W);
  const stepTier = (source: PickedPowerSource, delta: number) => {
    const list = variantsOf(source);
    if (list.length < 2) return;
    setChosenTier((current) => {
      const index = current[source.id] ?? 0;
      return { ...current, [source.id]: (index + delta + list.length) % list.length };
    });
  };
  const renderTier = (value: string, onStep?: (delta: number) => void) => {
    const colours = tierChipColors(value);
    return (
      <span
        className="pp-tier"
        data-static={onStep ? undefined : ""}
        style={{
          ...(colours
            ? {
                background: colours.background,
                boxShadow: `0 0 0 1px ${colours.border}`,
                color: colours.ink,
                textDecoration: colours.underline ? "underline" : undefined,
              }
            : {}),
          cursor: onStep ? "pointer" : "default",
        }}
        onClick={(event) => {
          if (!onStep) return;
          event.stopPropagation();
          onStep(1);
        }}
        onContextMenu={(event) => {
          if (!onStep) return;
          event.preventDefault();
          event.stopPropagation();
          onStep(-1);
        }}
      >
        {value}
      </span>
    );
  };
  return (
    <div
      className="pp-backdrop"
      style={{ paddingTop: top }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pp" role="dialog" aria-label="非配方机器" style={{ zoom: scale }}>
        <div className="pp-head">
          <PixelBolt className="pp-bolt" />
          <span className="pp-title">非配方机器</span>
          <input
            className="pp-search"
            placeholder="搜索机器或 ID…"
            value={query}
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="搜索非配方机器"
          />
          <div className="pp-filter">
            <ModPick
              value={group}
              label="机器类型"
              options={[
                { value: "all" as const, label: "所有类型" },
                ...NON_RECIPE_GROUPS.map((entry) => ({
                  value: entry.id,
                  label: entry.zh,
                })),
              ]}
              onChange={setGroup}
            />
          </div>
          <div className="pp-filter">
            <ModPick
              value={tier}
              label="电压等级"
              options={[
                { value: "all", label: "所有电压" },
                ...tiers.map((value) => ({ value, label: value })),
              ]}
              onChange={setTier}
            />
          </div>
          <button className="pp-close" aria-label="关闭非配方机器" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="pp-body">
          {error ? (
            <p className="pp-none">{error}</p>
          ) : !sources ? (
            <p className="pp-none">读取非配方机器…</p>
          ) : (
            <div className="pp-columns">
              {COLUMNS.map((column, index) => (
                <div className="pp-col" key={index}>
                  {column.map((groupId) => {
                    const info = NON_RECIPE_GROUPS.find((entry) => entry.id === groupId)!;
                    const list = visible.filter((source) => source.group === groupId);
                    const planning = groupId === "other" ? PLANNING_CARDS : [];
                    if (!list.length && !planning.length) return null;
                    return (
                      <section className="pp-group" key={groupId}>
                        <header className="pp-brass">
                          <span>{info.zh}</span>
                          <i>{list.length + planning.length}</i>
                        </header>
                        <div className="pp-results">
                          {planning.map((card) => (
                            <div
                              key={card.id}
                              className="pp-tile"
                              data-disabled=""
                              title={card.note}
                            >
                              <span className="pp-art">
                                <PixelBolt className="pp-tile-bolt" />
                              </span>
                              <span className="pp-name">{card.name}</span>
                              <span className="pp-tier">{card.note}</span>
                            </div>
                          ))}
                          {list.map((source) => {
                            const variants = variantsOf(source);
                            const index = (chosenTier[source.id] ?? 0) % variants.length;
                            const variant = variants[index];
                            const label =
                              variant.resource?.translatedName ||
                              variant.resource?.displayName ||
                              source.name;
                            const art = getPowerStructureArt(source.id);
                            const pick = () => {
                              onPick({
                                ...source,
                                itemId: variant.itemId ?? source.itemId,
                                resource: variant.resource ?? source.resource,
                                tier: variant.tier,
                              });
                              onClose();
                            };
                            return (
                              <div
                                key={source.id}
                                className="pp-tile"
                                role="button"
                                tabIndex={0}
                                title={`${label}\n${source.blurb}`}
                                onClick={pick}
                                onKeyDown={(event) => {
                                  if (event.key !== "Enter" && event.key !== " ") return;
                                  event.preventDefault();
                                  pick();
                                }}
                              >
                                <span className="pp-art">
                                  {art ? (
                                    <img
                                      className="pp-img"
                                      src={art}
                                      alt=""
                                      draggable={false}
                                    />
                                  ) : variant.resource ? (
                                    <ResourceArt
                                      resource={variant.resource}
                                      iconPixelSize={24}
                                    />
                                  ) : (
                                    <PixelBolt className="pp-tile-bolt" />
                                  )}
                                </span>
                                <span className="pp-name">{label}</span>
                                {renderTier(
                                  variant.tier,
                                  variants.length > 1
                                    ? (delta) => stepTier(source, delta)
                                    : undefined,
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
