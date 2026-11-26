import { useCallback, useState } from "react";
import {
  ChromeMenu,
  chromeAnchorOf,
  MENU_ANCHOR_ATTR,
  type ChromeAnchor,
} from "./chrome/ChromeMenu";
export type ResourceSortMode = "relevance" | "popular" | "name" | "mod" | "made" | "uses";

const RESOURCE_SORT_CHOICES: ReadonlyArray<{ value: ResourceSortMode; label: string }> = [
  { value: "popular", label: "最常用" },
  { value: "relevance", label: "最佳匹配" },
  { value: "name", label: "名称 A–Z" },
  { value: "mod", label: "按模组" },
  { value: "made", label: "合成途径最多" },
  { value: "uses", label: "用途最多" },
];

/**
 * The list's filter: six mutually exclusive answers, because the kind and
 * source filters never usefully combine. "Board" is answered from the
 * project in memory rather than the server.
 */
export type ResourceFilterMode = "all" | "item" | "fluid" | "board" | "plants" | "bees";

const RESOURCE_FILTER_CHOICES: Array<{
  mode: ResourceFilterMode;
  label: string;
  title: string;
  /** The row in the list menu. */
  menu: string;
}> = [
  { mode: "all", label: "All", title: "全部", menu: "全部" },
  { mode: "item", label: "Items", title: "Items", menu: "仅物品" },
  { mode: "fluid", label: "Fluids", title: "Fluids", menu: "仅流体" },
  { mode: "board", label: "Placed", title: "当前画布", menu: "当前画布" },
  { mode: "plants", label: "CropsNH", title: "Grown", menu: "作物产出" },
  { mode: "bees", label: "Bees", title: "From bees", menu: "蜜蜂产出" },
];

export function NeiListMenu({
  filter,
  sort,
  onFilter,
  onSort,
}: {
  filter: ResourceFilterMode;
  sort: ResourceSortMode;
  onFilter: (filter: ResourceFilterMode) => void;
  onSort: (sort: ResourceSortMode) => void;
}) {
  const [anchor, setAnchor] = useState<ChromeAnchor>();
  const close = useCallback(() => setAnchor(undefined), []);
  const changed = filter !== "all" || sort !== "popular";
  const filterLabel =
    RESOURCE_FILTER_CHOICES.find((choice) => choice.mode === filter)?.title ?? filter;
  const sortLabel = RESOURCE_SORT_CHOICES.find((choice) => choice.value === sort)?.label ?? sort;
  return (
    <>
      <button
        type="button"
        className="nei-btn"
        aria-label="显示与排序"
        aria-haspopup="menu"
        aria-expanded={anchor !== undefined}
        title={`Showing ${filterLabel.toLowerCase()}, ${sortLabel.toLowerCase()}`}
        data-on={changed ? "" : undefined}
        {...{ [MENU_ANCHOR_ATTR]: "" }}
        onClick={(event) => {
          const next = chromeAnchorOf(event.currentTarget);
          setAnchor((open) => (open ? undefined : next));
        }}
      >
        <svg
          width={10}
          height={10}
          viewBox="0 0 5 5"
          shapeRendering="crispEdges"
          fill="currentColor"
          aria-hidden
        >
          <path d="M0 0h5v1H0zM0 2h5v1H0zM0 4h5v1H0z" />
        </svg>
      </button>
      {anchor ? (
        <ChromeMenu
          anchor={anchor}
          label="显示与排序"
          align="right"
          zIndex={80}
          minWidth={170}
          entries={[
            ...RESOURCE_FILTER_CHOICES.map((choice, index) => ({
              label: choice.menu,
              detail: index === 0 ? "显示" : undefined,
              current: filter === choice.mode,
              onSelect: () => onFilter(choice.mode),
            })),
            ...RESOURCE_SORT_CHOICES.map((choice, index) => ({
              label: choice.label,
              detail: index === 0 ? "排序" : undefined,
              ruleAbove: index === 0,
              current: sort === choice.value,
              onSelect: () => onSort(choice.value),
            })),
          ]}
          onClose={close}
        />
      ) : null}
    </>
  );
}
