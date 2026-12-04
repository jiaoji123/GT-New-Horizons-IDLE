import { registerPerformanceGauge } from "../performance/metrics";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NeiSearchField, NeiSlots, useResourcePageSize, VirtualResourceResultList } from "./ResourceListParts";
import { type IndexedResource } from "./types";
import { loadHistory } from "./history";
import { useStackDisplay } from "../inventory/useStackDisplay";
import "./resources.css";
import { getUiScale } from "../original/ui-scale";
import { browseFromResourceIndex } from "../recipes/browser/browser-state";
import { PanelHandle } from "./PanelHandle";
import { FoldGlyph } from "./fold/FoldKey";
import { ColumnStrip } from "./ColumnStrip";
import { NeiListMenu, type ResourceSortMode, type ResourceFilterMode } from "./NeiListMenu";
import {
  ITEMS_DEFAULT_WIDTH,
  ITEMS_MIN_WIDTH,
  ITEMS_MAX_WIDTH,
  PANEL_RAIL_WIDTH,
  BOARD_MIN_WIDTH,
  clampItemsWidth,
} from "../original/workspace-columns";
type Result = { resources: IndexedResource[]; total: number; phase?: string };
const cache = new Map<string, Result>();
const RECENT_HEIGHT_KEY = "fzgtnh-base.resources.recent-height";
const RECENT_DEFAULT_HEIGHT = 39;
registerPerformanceGauge("资源索引缓存页（上限16）", () => cache.size);

function RecentPages({ resources, activeResource, onBrowse }: Parameters<typeof NeiSlots>[0]) {
  const grid = useRef<HTMLDivElement>(null);
  const wheel = useRef(0);
  const [page, setPage] = useState(0);
  const { pageSize, gridColumns } = useResourcePageSize(grid);
  const last = Math.max(0, Math.ceil(resources.length / pageSize) - 1);
  const visiblePage = Math.min(page, last);
  const newest = resources[0];
  const newestKey = newest && `${newest.kind}:${newest.id}:${newest.nbt ?? ""}`;
  useLayoutEffect(() => {
    wheel.current = 0;
    setPage(0);
  }, [newestKey]);
  useEffect(() => { setPage((current) => Math.min(current, last)); }, [last]);
  return <div ref={grid} className="nei-recent nei-grid resource-recent-grid"
    style={{ gridTemplateColumns: `repeat(${gridColumns}, var(--nei-cell, var(--nei-slot)))` }}
    role="listbox" aria-label={`最近查看的物品，第 ${visiblePage + 1} / ${last + 1} 页`}
    onWheel={(event) => {
      event.stopPropagation();
      if (!event.deltaY || !last) return;
      if (Math.sign(event.deltaY) !== Math.sign(wheel.current)) wheel.current = 0;
      wheel.current += event.deltaMode ? Math.sign(event.deltaY) * 80 : event.deltaY;
      const steps = Math.trunc(wheel.current / 80);
      if (!steps) return;
      wheel.current -= steps * 80;
      setPage((current) => Math.max(0, Math.min(last, current + steps)));
    }}>
    <NeiSlots resources={resources.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize)}
      activeResource={activeResource} onBrowse={onBrowse} hint="最近查看" />
  </div>;
}
/**
 * Warms the page after the one on screen, once it has painted, so paging forward never waits on the server. A page
 * already cached is never requested twice, and a failed prefetch is silent: the page itself fetches on demand.
 */
function prefetchPage(url: string, key: string, signal: AbortSignal) {
  if (signal.aborted || cache.has(key)) return;
  const cancel = () => window.clearTimeout(timer);
  const timer = window.setTimeout(() => {
    signal.removeEventListener("abort", cancel);
    if (signal.aborted || cache.has(key)) return;
    void fetch(url, { signal })
      .then(async (response) => (response.ok ? ((await response.json()) as Result) : undefined))
      .then((data) => {
        if (!data || signal.aborted) return;
        cache.set(key, data);
        if (cache.size > 16) cache.delete(cache.keys().next().value!);
      })
      .catch(() => {});
  }, 400);
  signal.addEventListener("abort", cancel, { once: true });
}
function ResourceIndexPaneInner({
  open,
  onToggle,
  pickerMode = false,
  onPick,
  resourceKind,
}: {
  open: boolean;
  onToggle: () => void;
  pickerMode?: boolean;
  resourceKind?: "item" | "fluid";
  onPick?: (resource: IndexedResource) => void;
}) {
  const [sort, setSort] = useState<ResourceSortMode>("popular");
  const [chosenFilter, setFilter] = useState<ResourceFilterMode>("all");
  const filter = resourceKind ?? chosenFilter;
  const shellRef = useRef<HTMLDivElement>(null);
  const widthRef = useRef(
    (() => {
      try {
        return clampItemsWidth(
          Number(localStorage.getItem("fzgtnh-base.items-width")) || ITEMS_DEFAULT_WIDTH,
        );
      } catch {
        return ITEMS_DEFAULT_WIDTH;
      }
    })(),
  );
  const setWidth = (width: number) => {
    widthRef.current = width;
    if (shellRef.current) shellRef.current.style.width = `${width}px`;
  };
  const saveWidth = (width: number) => {
    setWidth(width);
    try {
      localStorage.setItem("fzgtnh-base.items-width", String(width));
    } catch {}
  };
  const limits = () => ({
    min: ITEMS_MIN_WIDTH,
    max: Math.max(
      ITEMS_MIN_WIDTH,
      Math.min(ITEMS_MAX_WIDTH, window.innerWidth / getUiScale() - BOARD_MIN_WIDTH),
    ),
  });
  const [search, setSearch] = useState(() => {
    if (pickerMode) return "";
    try {
      return sessionStorage.getItem("fzgtnh-base.resource-search") || "";
    } catch {
      return "";
    }
  });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(6);
  const [result, setResult] = useState<Result>({ resources: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);
  const [recent, setRecent] = useState(loadHistory);
  const displayRecent = useStackDisplay(recent.map((resource) => ({ resource, count: 1 })));
  const recentResources = recent.filter((resource) => !resourceKind || resource.kind === resourceKind).map(displayRecent);
  const recentRef = useRef<HTMLDivElement>(null);
  const recentShelfRef = useRef<HTMLDivElement>(null);
  const [recentHeight, setRecentHeight] = useState(() => {
    try {
      const stored = Number(localStorage.getItem(RECENT_HEIGHT_KEY));
      return Number.isFinite(stored) ? Math.max(RECENT_DEFAULT_HEIGHT, stored) : RECENT_DEFAULT_HEIGHT;
    }
    catch { return RECENT_DEFAULT_HEIGHT; }
  });
  const resizeRecent = (height: number) => {
    if (recentShelfRef.current) recentShelfRef.current.style.height = `${height}px`;
  };
  const saveRecentHeight = (height: number) => {
    resizeRecent(height);
    setRecentHeight(height);
    try { localStorage.setItem(RECENT_HEIGHT_KEY, String(height)); } catch {}
  };
  const recentLimits = () => {
    const max = Math.floor((recentShelfRef.current?.parentElement?.clientHeight ?? RECENT_DEFAULT_HEIGHT * 2) / 2);
    return { min: Math.min(RECENT_DEFAULT_HEIGHT, max), max };
  };
  useLayoutEffect(() => {
    recentRef.current?.scrollTo(0, 0);
  }, [recent, open]);
  const [selected, setSelected] = useState<IndexedResource>();
  const inputRef = useRef<HTMLInputElement>(null);
  const wheel = useRef(0);
  useEffect(() => {
    if (pickerMode) inputRef.current?.focus();
  }, [pickerMode]);
  useEffect(() => {
    if (pickerMode) return;
    try {
      sessionStorage.setItem("fzgtnh-base.resource-search", search);
    } catch {}
  }, [search, sort, filter]);
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(0);
    }, 125);
    return () => clearTimeout(t);
  }, [search, sort, filter]);
  useEffect(() => {
    if (!open) return;
    const key = JSON.stringify([query, page, pageSize, sort, filter]);
    const hit = cache.get(key);
    if (hit) {
      setResult(hit);
      setError(undefined);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    fetch(
      `/api/resources?query=${encodeURIComponent(query)}&offset=${page * pageSize}&limit=${pageSize}&sort=${sort}&filter=${filter}`,
      { signal: controller.signal },
    )
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "资源索引加载失败");
        return data as Result;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        cache.set(key, data);
        if (cache.size > 16) cache.delete(cache.keys().next().value!);
        setResult(data);
        setLoading(false);
        if (data.total > (page + 1) * pageSize)
          prefetchPage(
            `/api/resources?query=${encodeURIComponent(query)}&offset=${(page + 1) * pageSize}&limit=${pageSize}&sort=${sort}&filter=${filter}`,
            JSON.stringify([query, page + 1, pageSize, sort, filter]),
            controller.signal,
          );
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [open, query, page, pageSize, retry, sort, filter]);
  useEffect(() => {
    const last = Math.max(0, Math.ceil(result.total / pageSize) - 1);
    if (!loading && !error && page > last) setPage(last);
  }, [result.total, pageSize, page, loading, error]);
  useEffect(() => {
    const sync = () => setRecent(loadHistory());
    window.addEventListener("fzgtnh-resource-history", sync);
    return () => window.removeEventListener("fzgtnh-resource-history", sync);
  }, []);
  const browse = useCallback(
    (resource: IndexedResource, mode: "recipes" | "uses") => {
      if (pickerMode) {
        onPick?.(resource);
        return;
      }
      setSelected(resource);
      browseFromResourceIndex(resource, mode);
    },
    [pickerMode, onPick],
  );
  if (!open)
    return (
      <div className="resource-shell" style={{ width: PANEL_RAIL_WIDTH }}>
        <ColumnStrip label="物品" open="展开物品面板 [N]" side="right" onOpen={onToggle} />
      </div>
    );
  return (
    <div
      ref={shellRef}
      className="resource-shell"
      style={{
        width: pickerMode ? "100%" : widthRef.current,
        height: pickerMode ? "100%" : undefined,
      }}
    >
      {!pickerMode && (
        <PanelHandle
          label="物品面板宽度"
          edge="left"
          getWidth={() => widthRef.current}
          getLimits={limits}
          onDrag={setWidth}
          onCommit={saveWidth}
          onReset={() => saveWidth(ITEMS_DEFAULT_WIDTH)}
        />
      )}
      <aside
        className="resource-panel nei"
        aria-label="资源索引面板"
        onWheel={(event) => {
          if ((event.target as HTMLElement).closest(".nowheel, input, .nei-recent")) return;
          if (Math.sign(event.deltaY) !== Math.sign(wheel.current)) wheel.current = 0;
          wheel.current += event.deltaY;
          const steps = Math.trunc(wheel.current / 80);
          if (!steps) return;
          wheel.current -= steps * 80;
          setPage((p) =>
            Math.max(0, Math.min(p + steps, Math.max(0, Math.ceil(result.total / pageSize) - 1))),
          );
        }}
      >
        {pickerMode && (
          <div className="nei-search-foot">
            <NeiSearchField
              inputRef={inputRef}
              value={search}
              onChange={setSearch}
              flashing={false}
              none={!loading && !error && query !== "" && result.total === 0}
            />
          </div>
        )}
        <VirtualResourceResultList
          resources={result.resources}
          total={result.total}
          currentPage={page}
          isLoading={loading}
          error={error}
          activeResource={selected}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          onBrowse={browse}
          leading={
            pickerMode ? undefined : (
              <button
                className="fold-key"
                title="收起物品面板 [N]"
                aria-label="收起物品面板 [N]"
                onClick={onToggle}
              >
                <FoldGlyph direction="right" />
              </button>
            )
          }
          trailing={
            !resourceKind && <NeiListMenu filter={filter} sort={sort} onFilter={setFilter} onSort={setSort} />
          }
        />
        {error && <button onClick={() => setRetry((r) => r + 1)}>重新加载</button>}
        {result.phase === "corrected" && <p className="nei-note">包含拼写修正的匹配结果</p>}
        {result.phase === "partial" && <p className="nei-note">没有完全匹配，显示部分匹配结果</p>}
        {recentResources.length > 0 && (
          <div ref={recentShelfRef} className={pickerMode ? undefined : "resource-recent-shelf"}
            style={pickerMode ? { display: "contents" } : { height: recentHeight }}>
            {!pickerMode && <PanelHandle edge="top" label="最近查看区域高度"
              getWidth={() => recentShelfRef.current?.offsetHeight ?? recentHeight}
              getLimits={recentLimits} onDrag={resizeRecent} onCommit={saveRecentHeight}
              onReset={() => saveRecentHeight(RECENT_DEFAULT_HEIGHT)} />}
            {pickerMode ? <div ref={recentRef} className="nei-recent" role="listbox" aria-label="最近查看的物品">
              <NeiSlots
                resources={recentResources}
                activeResource={selected}
                onBrowse={browse}
                hint="最近查看"
              />
            </div> : <RecentPages resources={recentResources} activeResource={selected} onBrowse={browse} />}
          </div>
        )}
        {!pickerMode &&
          createPortal(
            <div className="nei-dock">
              <div className="nei ui-zoom">
                <NeiSearchField
                  inputRef={inputRef}
                  value={search}
                  onChange={setSearch}
                  flashing={false}
                  none={!loading && !error && query !== "" && result.total === 0}
                />
              </div>
            </div>,
            document.body,
          )}
      </aside>
    </div>
  );
}

// The items column never changes when a card moves: only its own stores or props can redraw it.
export const ResourceIndexPane = memo(ResourceIndexPaneInner);
