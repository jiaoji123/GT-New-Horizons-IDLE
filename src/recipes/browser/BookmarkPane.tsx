import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import { itemTipLines, McFloatingTip } from "../../items/nei/McTip";
import { useResourcePageSize } from "../../items/ResourceListParts";
import { openBookmarkedRecipe } from "./browser-state";
import { addBookmarkGroup, moveBookmark, selectBookmarkGroup, useBookmarks, type Bookmark } from "./bookmarks";

const bookmarkDrag = "application/x-fzgtnh-bookmark";
const resourceDrag = "application/x-fzgtnh-recipe-resource";

export function BookmarkPane({ onBrowse, onHover }: {
  onBrowse: (resource: Bookmark["resource"], mode: "recipes" | "uses") => void;
  onHover: (bookmark: Bookmark | undefined) => void;
}) {
  const { groups, entries, active } = useBookmarks();
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState<string>();
  const [tip, setTip] = useState<{ key: string; x: number; y: number }>();
  const wheel = useRef(0);
  const grid = useRef<HTMLDivElement>(null);
  const { pageSize, gridColumns } = useResourcePageSize(grid);
  const items = entries.filter((entry) => entry.group === active);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const visiblePage = Math.min(page, pages - 1);
  const hovered = items.find((entry) => entry.key === tip?.key);
  const turn = (step: number) => setPage((current) => (Math.min(current, pages - 1) + step + pages) % pages);
  useEffect(() => () => onHover(undefined), [onHover]);
  useEffect(() => { setPage((current) => Math.min(current, pages - 1)); }, [pages]);
  const leave = () => { setTip(undefined); onHover(undefined); };
  const preview = (entry: Bookmark) => {
    leave();
    if (entry.recipe) openBookmarkedRecipe(entry.recipe.id, entry.recipe.map);
    else onBrowse(entry.resource, "recipes");
  };

  return <aside className="nrw nrw-panel recipe-bookmark-pane nei" aria-label="书签区" onPointerLeave={leave}>
    <div className="nrw-band"><span className="nrw-text">书签</span></div>
    <div className="recipe-bookmark-groups" aria-label="书签分组">
      {groups.map((group) => <button type="button" key={group.id} className="nei-btn" aria-pressed={group.id === active}
        onClick={() => { selectBookmarkGroup(group.id); setPage(0); leave(); }}
        onDragOver={(event) => { if (event.dataTransfer.types.includes(bookmarkDrag)) event.preventDefault(); }}
        onDrop={(event) => {
          const key = event.dataTransfer.getData(bookmarkDrag);
          if (!key) return;
          event.preventDefault();
          moveBookmark(key, group.id);
        }}>{group.name}</button>)}
      <button type="button" className="nei-btn" aria-label="新建书签分组" title="新建书签分组"
        onClick={() => setDraft("")}><Plus size={13} /></button>
    </div>
    {draft !== undefined && <form className="recipe-bookmark-new" onSubmit={(event) => {
      event.preventDefault();
      if (!draft.trim()) return;
      addBookmarkGroup(draft);
      setPage(0);
      setDraft(undefined);
    }}><input aria-label="分组名称" value={draft} maxLength={32} autoFocus onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setDraft(undefined); } }} />
      <button type="submit" className="nei-btn">创建</button></form>}
    <div ref={grid} className="nei-grid recipe-bookmark-grid"
      style={{ gridTemplateColumns: `repeat(${gridColumns}, var(--nei-cell, var(--nei-slot)))` }}
      onDragOver={(event) => { if (event.dataTransfer.types.includes(bookmarkDrag)) event.preventDefault(); }}
      onDrop={(event) => {
        const key = event.dataTransfer.getData(bookmarkDrag);
        if (key) { event.preventDefault(); moveBookmark(key, active); }
      }} onWheel={(event) => {
      event.stopPropagation();
      if (!event.deltaY || pages < 2) return;
      const delta = event.deltaMode ? Math.sign(event.deltaY) * 80 : event.deltaY;
      if (Math.sign(delta) !== Math.sign(wheel.current)) wheel.current = 0;
      wheel.current += delta;
      if (Math.abs(wheel.current) < 80) return;
      turn(Math.sign(wheel.current));
      wheel.current = 0;
      leave();
    }}>
      {items.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).map((entry) => <button
        type="button" key={entry.key} className="nei-slot recipe-bookmark-slot" draggable
        data-recipe-bookmark={entry.recipe ? "" : undefined} aria-label={resourceLabel(entry.resource)}
        onClick={() => preview(entry)}
        onContextMenu={(event) => { event.preventDefault(); leave(); onBrowse(entry.resource, "uses"); }}
        onPointerMove={(event) => {
          if (event.buttons) return;
          onHover(entry);
          setTip({ key: entry.key, x: event.clientX, y: event.clientY });
        }} onPointerLeave={leave}
        onDragStart={(event) => {
          leave();
          event.dataTransfer.setData(bookmarkDrag, entry.key);
          event.dataTransfer.setData(resourceDrag, JSON.stringify(entry.resource));
        }} onDragOver={(event) => { if (event.dataTransfer.types.includes(bookmarkDrag)) event.preventDefault(); }}
        onDrop={(event) => {
          const key = event.dataTransfer.getData(bookmarkDrag);
          if (!key) return;
          event.preventDefault();
          event.stopPropagation();
          moveBookmark(key, active, entry.key);
          leave();
        }}>
        <span className="nrw-art"><ResourceArt resource={entry.resource} iconPixelSize={25} /></span>
        {entry.amount !== undefined && <span className="recipe-bookmark-count">{entry.amount}</span>}
      </button>)}
      {!items.length && <p>悬停物品并按 A 收藏</p>}
    </div>
    {pages > 1 && <div className="recipe-bookmark-pages">
      <button type="button" className="nei-btn" aria-label="上一页书签" onClick={() => { turn(-1); leave(); }}>‹</button>
      <span>{visiblePage + 1}/{pages}</span>
      <button type="button" className="nei-btn" aria-label="下一页书签" onClick={() => { turn(1); leave(); }}>›</button>
    </div>}
    {tip && hovered && <McFloatingTip x={tip.x} y={tip.y} lines={itemTipLines({
      name: resourceLabel(hovered.resource), id: hovered.resource.id,
      extra: [...(hovered.recipe ? [hovered.recipe.name] : []),
        ...(["inputs", "outputs"] as const).flatMap((side) =>
          (hovered.recipe?.quantities?.[side] ?? []).map((item) =>
            `${side === "inputs" ? "消耗" : "产出"} · ${resourceLabel(item)} ${item.consumed === false ? "不消耗" : item.kind === "fluid" ? `${item.amount} L` : `×${item.amount}`}`)),
        "A 移除书签", "拖动排序或移至其他分组"],
    })} />}
  </aside>;
}
