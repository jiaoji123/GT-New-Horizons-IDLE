import { cancelNativeResourceDrag, setResourceDragImage, stageResourceDrag, writeResourceDrag } from "../../items/resource-drag";
import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import { itemTipLines, McFloatingTip } from "../../items/nei/McTip";
import { useResourcePageSize } from "../../items/ResourceListParts";
import { PanelHandle } from "../../items/PanelHandle";
import { ChromeMenu, chromeAnchorOf } from "../../items/chrome/ChromeMenu";
import { openBookmarkedRecipe } from "./browser-state";
import {
  addBookmarkGroup, clearBookmarkGroup, defaultBookmarkWidth, deleteBookmarkGroup, moveBookmark,
  renameBookmarkGroup, selectBookmarkGroup, setBookmarkWidth, setDefaultBookmarkGroup, useBookmarks, type Bookmark,
} from "./bookmarks";

const bookmarkDrag = "application/x-fzgtnh-bookmark";

export function BookmarkPane({ onBrowse, onHover }: {
  onBrowse: (resource: Bookmark["resource"], mode: "recipes" | "uses") => void;
  onHover: (bookmark: Bookmark | undefined) => void;
}) {
  const { groups, entries, active, defaultGroup, width } = useBookmarks();
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState<{ name: string; id?: string }>();
  const [menu, setMenu] = useState<{ id: string; anchor: ReturnType<typeof chromeAnchorOf> }>();
  const [groupTip, setGroupTip] = useState<{ name: string; x: number; y: number }>();
  const [groupPage, setGroupPage] = useState(0);
  const [groupCapacity, setGroupCapacity] = useState(1);
  const pane = useRef<HTMLElement>(null);
  const groupRow = useRef<HTMLDivElement>(null);
  const groupWheel = useRef(0);
  const [tip, setTip] = useState<{ key: string; x: number; y: number }>();
  const wheel = useRef(0);
  const grid = useRef<HTMLDivElement>(null);
  const { pageSize, gridColumns } = useResourcePageSize(grid);
  const items = entries.filter((entry) => entry.group === active);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const visiblePage = Math.min(page, pages - 1);
  const hovered = items.find((entry) => entry.key === tip?.key);
  const groupPages = Math.max(1, Math.ceil(groups.length / groupCapacity));
  const firstGroup = Math.min(groupPage, groupPages - 1) * groupCapacity;
  const menuGroup = groups.find((group) => group.id === menu?.id);
  const turn = (step: number) => setPage((current) => (Math.min(current, pages - 1) + step + pages) % pages);
  useEffect(() => () => onHover(undefined), [onHover]);
  useEffect(() => { setPage((current) => Math.min(current, pages - 1)); }, [pages]);
  useEffect(() => {
    const row = groupRow.current;
    if (!row) return;
    const measure = () => setGroupCapacity(Math.max(1, Math.floor(row.clientWidth / 27) - 1));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);
  const activeGroupIndex = groups.findIndex((group) => group.id === active);
  useEffect(() => { setGroupPage(Math.floor(activeGroupIndex / groupCapacity)); }, [activeGroupIndex, groupCapacity]);
  const leave = () => { setTip(undefined); onHover(undefined); };
  const preview = (entry: Bookmark) => {
    leave();
    if (entry.recipe) openBookmarkedRecipe(entry.recipe.id, entry.recipe.map, entry.resource);
    else onBrowse(entry.resource, "recipes");
  };

  const previewWidth = (value: number) => pane.current?.style.setProperty("--bookmark-width", `${value}px`);
  const commitWidth = (value: number) => { previewWidth(value); setBookmarkWidth(value); };

  return <aside ref={pane} className="nrw nrw-panel recipe-bookmark-pane nei" aria-label="书签区"
    style={{ width: `min(var(--bookmark-width, ${width}px), var(--bookmark-limit))` }} onPointerLeave={leave}>
    <PanelHandle edge="left" label="调整书签栏宽度" getWidth={() => pane.current?.offsetWidth ?? width}
      getLimits={() => {
        const available = pane.current?.parentElement?.clientWidth ?? 900;
        return { min: 94, max: Math.max(94, Math.min(540, Math.floor(available <= 650 ? available * 0.60 : available * 0.38 - 6))) };
      }}
      onDrag={previewWidth} onCommit={commitWidth} onReset={() => commitWidth(defaultBookmarkWidth)}
      onEnd={() => pane.current?.style.removeProperty("--bookmark-width")} />
    <div className="nrw-band"><span className="nrw-text">书签</span></div>
    <div ref={groupRow} className="recipe-bookmark-groups" aria-label="书签分组" onWheel={(event) => {
      event.stopPropagation();
      if (!event.deltaY || groupPages < 2) return;
      const delta = event.deltaMode ? Math.sign(event.deltaY) * 80 : event.deltaY;
      if (Math.sign(delta) !== Math.sign(groupWheel.current)) groupWheel.current = 0;
      groupWheel.current += delta;
      if (Math.abs(groupWheel.current) < 80) return;
      const step = Math.sign(groupWheel.current);
      groupWheel.current = 0;
      setGroupTip(undefined);
      setGroupPage((current) => (Math.min(current, groupPages - 1) + step + groupPages) % groupPages);
    }}>
      {groups.slice(firstGroup, firstGroup + groupCapacity).map((group, index) => <button type="button" key={group.id}
        className="nei-btn" aria-pressed={group.id === active} aria-label={group.name} data-bookmark-group=""
        onPointerMove={(event) => { if (!event.buttons && !menu && !draft) setGroupTip({ name: group.name, x: event.clientX, y: event.clientY }); }}
        onPointerLeave={() => setGroupTip(undefined)}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setGroupTip(undefined);
          setMenu({ id: group.id, anchor: chromeAnchorOf(event.currentTarget) });
        }}
        onClick={() => { selectBookmarkGroup(group.id); setPage(0); leave(); }}
        onDragOver={(event) => { if (event.dataTransfer.types.includes(bookmarkDrag)) event.preventDefault(); }}
        onDrop={(event) => {
          const key = event.dataTransfer.getData(bookmarkDrag);
          if (!key) return;
          event.preventDefault();
          moveBookmark(key, group.id);
        }}>{firstGroup + index + 1}</button>)}
      <button type="button" className="nei-btn" aria-label="新建书签分组" title="新建书签分组"
        onClick={() => setDraft({ name: "" })}><Plus size={13} /></button>
    </div>
    {groupTip && <McFloatingTip x={groupTip.x} y={groupTip.y} lines={[{ text: groupTip.name, tone: "name" }]} />}
    {menu && menuGroup && <ChromeMenu anchor={menu.anchor} label="书签分组菜单" zIndex={92}
      onClose={() => setMenu(undefined)} entries={[
        { label: "重命名分组", onSelect: () => setDraft({ id: menuGroup.id, name: menuGroup.name }) },
        { label: "清空分组内收藏", onSelect: () => {
          if (window.confirm(`清空「${menuGroup.name}」内的全部书签？`)) clearBookmarkGroup(menuGroup.id);
        } },
        { label: "替换为默认分组", disabled: menuGroup.id === defaultGroup, onSelect: () => setDefaultBookmarkGroup(menuGroup.id) },
        { label: "删除分组", tone: "red", disabled: groups.length === 1, onSelect: () => deleteBookmarkGroup(menuGroup.id) },
      ]} />}
    {draft !== undefined && <form className="recipe-bookmark-new" onSubmit={(event) => {
      event.preventDefault();
      if (!draft.name.trim()) return;
      if (draft.id) renameBookmarkGroup(draft.id, draft.name);
      else { addBookmarkGroup(draft.name); setPage(0); }
      setDraft(undefined);
    }}><input aria-label="分组名称" value={draft.name} maxLength={32} autoFocus onChange={(event) => setDraft({ ...draft, name: event.target.value })}
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setDraft(undefined); } }} />
      <button type="submit" className="nei-btn">{draft.id ? "保存" : "创建"}</button>
      <button type="button" className="nei-btn" onClick={() => setDraft(undefined)}>取消</button></form>}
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
        onPointerDownCapture={(event) => { stageResourceDrag(event, entry.resource, false, (transfer) => transfer.setData(bookmarkDrag, entry.key)); }}
        onDragStart={(event) => {
          if (cancelNativeResourceDrag(event)) return;
          leave();
          event.dataTransfer.setData(bookmarkDrag, entry.key);
          setResourceDragImage(event.dataTransfer, event.currentTarget, entry.resource);
          writeResourceDrag(event.dataTransfer, entry.resource);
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
