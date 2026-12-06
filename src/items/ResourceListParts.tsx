import { cancelNativeResourceDrag, setResourceDragImage, stageResourceDrag, writeResourceDrag } from "./resource-drag";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type RefObject,
  type ReactNode,
} from "react";
import { isEditableKeyboardTarget } from "../original/keyboard";
import { McFloatingTip, itemTipLines, type McTipLine } from "./nei/McTip";
import { ResourceArt } from "./ResourceArt";
import { resourceLabel, slotKey, type IndexedResource } from "./types";
import { isRecipeBrowserOpen } from "../recipes/browser/browser-state";
import { setBookmark } from "../recipes/browser/bookmarks";
import "./nei/nei.css";
const RESOURCE_DEFAULT_PAGE_SIZE = 6;
const NEI_SLOT = 32;
const NEI_ART = 28;
const NEI_SLOT_MIN = 30;
const NEI_GRID_PAD = 6;
export function neiGridFit(width: number): { columns: number; slot: number } {
  const room = Math.max(0, width - NEI_GRID_PAD * 2);
  const columns = Math.max(1, Math.floor(room / NEI_SLOT_MIN));
  return { columns, slot: Math.max(NEI_SLOT_MIN, room / columns) };
}
export function useResourcePageSize(
  containerRef: RefObject<HTMLDivElement | null>,
  onPageSizeChange?: (pageSize: number) => void,
) {
  const [pageSize, setPageSize] = useState(RESOURCE_DEFAULT_PAGE_SIZE);
  const [gridColumns, setGridColumns] = useState(2);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") {
      return;
    }

    // As many whole slots as fit each way, as NEI fills its column.
    const updatePageSize = () => {
      const { columns: nextColumns, slot } = neiGridFit(container.clientWidth);
      const rows = Math.max(1, Math.floor(container.clientHeight / slot));
      container.style.setProperty("--nei-cell", `${slot}px`);
      const nextPageSize = nextColumns * rows;

      setPageSize((current) => (current === nextPageSize ? current : nextPageSize));
      setGridColumns((current) => (current === nextColumns ? current : nextColumns));
      onPageSizeChange?.(nextPageSize);
    };

    updatePageSize();
    const observer = new ResizeObserver(updatePageSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef, onPageSizeChange]);

  return { pageSize, gridColumns };
}

export function VirtualResourceResultList({
  resources,
  total,
  currentPage,
  isLoading,
  error,
  emptyLabel,
  activeResource,
  onPageChange,
  onPageSizeChange,
  onBrowse,
  leading,
  trailing,
}: {
  resources: IndexedResource[];
  total: number;
  currentPage: number;
  isLoading: boolean;
  error?: string;
  /** What "nothing here" means under the current filter. */
  emptyLabel?: string;
  activeResource?: IndexedResource;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onBrowse: (resource: IndexedResource, mode: "recipes" | "uses") => void;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { pageSize, gridColumns } = useResourcePageSize(containerRef, onPageSizeChange);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // NEI's page keys go round: back from the first page is the last.
  const handlePreviousPage = useCallback(() => {
    onPageChange(currentPage === 0 ? pageCount - 1 : currentPage - 1);
  }, [currentPage, onPageChange, pageCount]);
  const handleNextPage = useCallback(() => {
    onPageChange(currentPage >= pageCount - 1 ? 0 : currentPage + 1);
  }, [currentPage, onPageChange, pageCount]);

  return (
    <>
      <div className="nei-pager">
        {leading}
        <button
          type="button"
          className="nei-btn"
          onClick={handlePreviousPage}
          disabled={pageCount <= 1}
          aria-label="Previous resource page"
        >
          <NeiArrow direction="left" />
        </button>
        <span className="nei-pager-count nei-text" aria-live="polite">
          {Math.min(currentPage + 1, pageCount)}/{pageCount}
        </span>
        {trailing}
        <button
          type="button"
          className="nei-btn"
          onClick={handleNextPage}
          disabled={pageCount <= 1}
          aria-label="Next resource page"
        >
          <NeiArrow direction="right" />
        </button>
      </div>
      <div ref={containerRef} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {error ? (
          <div className="nei-empty">{error}</div>
        ) : isLoading && resources.length === 0 ? (
          <ResourceResultSkeleton pageSize={pageSize} gridColumns={gridColumns} />
        ) : resources.length === 0 ? (
          <div className="nei-empty">{emptyLabel ?? "没有匹配的物品。"}</div>
        ) : (
          <ResourceResultPage
            resources={resources}
            activeResource={activeResource}
            gridColumns={gridColumns}
            isRefreshing={isLoading}
            onBrowseResource={onBrowse}
          />
        )}
      </div>
    </>
  );
}

/** The vanilla button's pixel chevron, 4 x 7 GUI px. */
function NeiArrow({ direction }: { direction: "left" | "right" }) {
  const d = "M3 0h1v1H3zM2 1h1v1H2zM1 2h1v1H1zM0 3h1v1H0zM1 4h1v1H1zM2 5h1v1H2zM3 6h1v1H3z";
  return (
    <svg
      width={8}
      height={14}
      viewBox="0 0 4 7"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden
      style={direction === "right" ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d={d} />
    </svg>
  );
}

/** Faint empty slots while a page loads. */
function ResourceResultSkeleton({
  pageSize,
  gridColumns,
}: {
  pageSize: number;
  gridColumns: number;
}) {
  const count = Math.max(3, Math.min(pageSize, 200));
  return (
    <div
      className="nei-grid"
      style={{ gridTemplateColumns: `repeat(${gridColumns}, var(--nei-cell, ${NEI_SLOT}px))` }}
      aria-label="Loading resources"
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="nei-skel" />
      ))}
    </div>
  );
}

/**
 * NEI's search field. Typing filters the list; a right click clears it, as
 * NEI's does; Escape lets go of it. Its text turns red when nothing matches.
 */
export function NeiSearchField({
  inputRef,
  value,
  onChange,
  flashing,
  none,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  flashing: boolean;
  none: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <label
      className={["nei-search", flashing ? "search-box-flash" : ""].join(" ")}
      data-focused={focused ? "" : undefined}
      data-none={none ? "" : undefined}
      onContextMenu={(event) => {
        event.preventDefault();
        onChange("");
        inputRef.current?.focus();
      }}
    >
      {/* 16px text on a phone, deliberately: below that, iOS zooms the whole
          page in the moment the field takes focus, and the way back out is a
          pinch. */}
      <input
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.blur();
          }
        }}
        placeholder="Search..."
        aria-label="搜索物品和流体"
        spellCheck={false}
        autoComplete="off"
        className="compact:!text-base"
      />
    </label>
  );
}

function ResourceResultPage({
  resources,
  activeResource,
  gridColumns,
  isRefreshing,
  onBrowseResource,
}: {
  resources: IndexedResource[];
  activeResource?: IndexedResource;
  gridColumns: number;
  isRefreshing: boolean;
  onBrowseResource: (resource: IndexedResource, mode: "recipes" | "uses") => void;
}) {
  const [, startBrowseTransition] = useTransition();

  const browse = useCallback(
    (resource: IndexedResource, mode: "recipes" | "uses") => {
      startBrowseTransition(() => onBrowseResource(resource, mode));
    },
    [onBrowseResource, startBrowseTransition],
  );

  return (
    <div
      className="nei-grid"
      style={{
        gridTemplateColumns: `repeat(${gridColumns}, var(--nei-cell, ${NEI_SLOT}px))`,
        opacity: isRefreshing ? 0.6 : undefined,
      }}
      aria-label="Resource results"
      role="listbox"
    >
      <NeiSlots resources={resources} activeResource={activeResource} onBrowse={browse} />
    </div>
  );
}

/**
 * NEI's slots: the art alone, the grey highlight under the hovered one, its
 * tooltip at once in Minecraft's box. Left click asks for recipes, right
 * click for uses, and R or U over a slot ask the same, as in NEI. A slot drags
 * onto the board for a drawer.
 */
export function NeiSlots({
  resources,
  activeResource,
  onBrowse,
  hint,
}: {
  resources: readonly IndexedResource[];
  activeResource?: { kind: string; id: string };
  onBrowse: (resource: IndexedResource, mode: "recipes" | "uses") => void;
  /** A dim line under the tooltip's name (the recent row says what it is). */
  hint?: string;
}) {
  // The hovered slot by its place and item: a page that changes under a still
  // pointer (typing, paging with the wheel) leaves no tooltip, and no R or U,
  // for an item no longer there.
  const [hover, setHover] = useState<{ index: number; key: string; x: number; y: number }>();
  const hovered =
    hover && resources[hover.index] && slotKey(resources[hover.index]) === hover.key
      ? resources[hover.index]
      : undefined;
  const hoverRef = useRef<IndexedResource | undefined>(undefined);
  useEffect(() => {
    hoverRef.current = hovered;
  }, [hovered]);
  const dragging = useRef(false);

  // R and U over a slot: the two questions its clicks ask.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const resource = hoverRef.current;
      if (resource && !event.defaultPrevented && !event.repeat && !event.isComposing &&
          !event.metaKey && !event.altKey && !event.shiftKey && !event.ctrlKey && event.key.toLowerCase() === "a" &&
          isRecipeBrowserOpen() && !isEditableKeyboardTarget(event.target)) {
        event.preventDefault();
        setBookmark(resource);
        return;
      }
      if (!resource || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (isEditableKeyboardTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (key !== "r" && key !== "u") return;
      event.preventDefault();
      onBrowse(resource, key === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBrowse]);

  const leave = () => {
    hoverRef.current = undefined;
    setHover(undefined);
  };
  const tipLines = useMemo(() => {
    if (!hovered) return undefined;
    const lines = resourceTooltipLines(hovered);
    if (hint) lines.splice(1, 0, { text: hint, tone: "hint" });
    return lines;
  }, [hovered, hint]);

  return (
    <>
      {resources.map((resource, index) => {
        const active = activeResource?.kind === resource.kind && activeResource.id === resource.id;

        return (
          <button
            key={slotKey(resource)}
            type="button"
            className="nei-slot"
            draggable
            onPointerDownCapture={(event) => { stageResourceDrag(event, resource, true); }}
            onDragStart={(event) => {
              if (cancelNativeResourceDrag(event)) return;
              leave();
              setResourceDragImage(event.dataTransfer, event.currentTarget, resource);
              writeResourceDrag(event.dataTransfer, resource, true);
            }}
            onClick={(event) => {
              onBrowse(resource, "recipes");
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              onBrowse(resource, "uses");
            }}
            onMouseMove={(event) => {
              if (dragging.current || event.buttons !== 0) return;
              hoverRef.current = resource;
              setHover({ index, key: slotKey(resource), x: event.clientX, y: event.clientY });
            }}
            onMouseLeave={leave}
            aria-label={resourceLabel(resource)}
            role="option"
            aria-selected={active}
          >
            <span className="nei-art minecraft-pixel-art">
              <ResourceArt resource={resource} />
            </span>
          </button>
        );
      })}
      {hover && tipLines ? <McFloatingTip lines={tipLines} x={hover.x} y={hover.y} /> : null}
    </>
  );
}

function resourceTooltipLines(resource: IndexedResource): McTipLine[] {
  return itemTipLines({
    name: resourceLabel(resource),
    id: resource.id,
    tooltip: [resource.id, ...(resource.tooltip ?? [])],
    extra: resource.recipeCount > 0 ? [`${resource.recipeCount} 个相关配方`] : undefined,
  });
}
