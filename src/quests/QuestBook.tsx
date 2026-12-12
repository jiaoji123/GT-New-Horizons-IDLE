import { matchesPinyinSearch } from "../localization/pinyin-search";
import { isEditableKeyboardTarget } from "../original/keyboard";
import { useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { LanGuestActions } from "../lan/guest-actions";
import type { QuestAction } from "../lan/protocol";
import { readBook } from "./book-data";
import { createPortal } from "react-dom";
import { BookOpen, Eye, EyeOff } from "lucide-react";
import { Background, BaseEdge, ControlButton, Controls, Handle, Position, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow, type Edge, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import { openRecipeBrowser, useRecipeBrowser } from "../recipes/browser/browser-state";
import { canCheckQuest, hasVisitedNether, huntTarget, isNetherVisitTask, claimQuest, completeQuest, confirmQuestReading, questCraftCount, questDisplayResource, questItemCount, questResource, supportsQuestTask } from "./runtime";
import { questUnlocked, useQuestProgress } from "./progress";
import { resourceLabel } from "../items/types";
import { ResourceArt } from "../items/ResourceArt";
import { McFloatingTip } from "../items/nei/McTip";
import { useInventory } from "../inventory/store";
import type { Placement, QuestChapter, QuestEntry, QuestIndex, QuestItem } from "./types";
import overrides from "./icon-overrides.json";
import requirementTypes from "./requirement-types.json";
import "./quest-book.css";

const iconOverrides: Readonly<Record<string, string | undefined>> = overrides;
const edgeTypesByQuest: Readonly<Record<string, Readonly<Record<string, string>>>> = requirementTypes;
const LAST_CHAPTER_KEY = "fzgtnh-base.quest-book.last-chapter.v1";
const labels: Record<string, string> = {
  retrieval: "持有物品",
  optional_retrieval: "可选物品",
  crafting: "合成物品",
  checkbox: "阅读并确认",
  fluid: "流体",
  hunt: "击杀",
  location: "探索",
  meeting: "会面",
  item: "物品奖励",
  choice: "奖励选一",
  questcompletion: "完成其他任务",
  xp: "经验奖励",
};

function QuestNodeIcon({ item, iconPath }: { item: QuestItem; iconPath?: string }) {
  if (iconPath) return <img src={iconPath} alt="" draggable={false} />;
  const resource = questDisplayResource(item);
  if (!resource.nbt?.includes("InfiTool")) return <>?</>;
  return <span className="qb-node-tool-icon"><ResourceArt resource={resource} iconPixelSize={40} /></span>;
}

function QuestItemButton({ item, count }: { item: QuestItem; count?: number }) {
  const resource = questDisplayResource(item);
  const browse = (mode: "recipes" | "uses") => {
    if (!item.id) return;
    // Quest exports retain registry casing; the recipe index uses lowercase IDs.
    const target = resource.id.endsWith("@32767") ? { ...resource, id: resource.id.toLowerCase() } : resource;
    openRecipeBrowser(target, mode);
  };
  return (
    <button type="button" className="qb-item" data-quest-tip={`${resourceLabel(resource)} · R 配方 / U 用途`}
      onClick={() => browse("recipes")}
      onContextMenu={(event) => { event.preventDefault(); browse("uses"); }}
      onKeyDown={(event) => {
        const key = event.key.toLowerCase();
        if (key !== "r" && key !== "u") return;
        event.preventDefault();
        browse(key === "r" ? "recipes" : "uses");
      }}>
      {resource.nbt?.includes("InfiTool")
        ? <ResourceArt resource={resource} iconPixelSize={22} />
        : resource.iconPath && <img src={resource.iconPath} alt="" />}
      <span>{resourceLabel(resource)} {count === undefined ? `×${item.count}` : `${Math.min(count, item.count)} / ${item.count}`}{item.ore && <small> · {item.ore}</small>}</span>
    </button>
  );
}

function QuestEntryDetails({ entry, count, confirmation, kills, netherVisited }: {
  entry: QuestEntry;
  kills?: Record<string, number>;
  netherVisited?: boolean;
  count?: (item: QuestItem) => number;
  confirmation?: { confirmed: boolean; locked: boolean; pending: boolean; run: () => void };
}) {
  const hunt = huntTarget(entry);
  const netherVisit = isNetherVisitTask(entry);
  const title = entry.type === "retrieval" && entry.data["consume:1"] === 1 ? "交付物品" : labels[entry.type] ?? entry.type;
  return (
    <div className="qb-condition">
      <strong>{hunt ? "击杀生物" : title}</strong>
      {hunt && <span>{({ Pig: "猪", Cow: "牛", Chicken: "鸡", Sheep: "羊", Squid: "鱿鱼" } as Record<string, string>)[hunt.id] ?? hunt.id} {Math.min(hunt.count, kills?.[hunt.id] ?? 0)} / {hunt.count}</span>}
      {netherVisit && <span>{netherVisited ? "已到访下界" : "在探索地图中进入下界"}</span>}
      {entry.data["requireOnlyOneItem:1"] === 1 && <small>满足其中一种物品即可</small>}
      {confirmation && <button type="button" disabled={confirmation.confirmed || confirmation.locked || confirmation.pending}
        onClick={confirmation.run}>{confirmation.confirmed ? "已确认" : confirmation.locked ? "前置任务未完成" : "确认已阅读"}</button>}
      {entry.items.map((item, i) => <QuestItemButton key={i} item={item} count={count?.(item)} />)}
      {entry.type !== "checkbox" && (!entry.items.length || entry.items.some((item) => item.nbt)) && (
        <details><summary>原版数据</summary><pre data-copyable-text tabIndex={0}>{JSON.stringify(entry.data, null, 2)}</pre></details>
      )}
    </div>
  );
}

type QuestGraphNode = Node<{ label: ReactNode; questId: string }>;

const directions = [Position.Top, Position.Right, Position.Bottom, Position.Left];
function QuestNode({ data }: NodeProps<QuestGraphNode>) {
  return (
    <>
      {directions.map((side) => <Handle key={`in-${side}`} type="target" id={side} position={side} />)}
      {data.label}
      {directions.map((side) => <Handle key={`out-${side}`} type="source" id={side} position={side} />)}
    </>
  );
}
const nodeTypes = { quest: QuestNode };

type QuestEdge = Edge<{
  from: { x: number; y: number };
  to: { x: number; y: number };
  main: boolean;
  implicit: boolean;
  color: string;
}>;
function QuestArrow({ id, data }: EdgeProps<QuestEdge>) {
  if (!data) return null;
  const { from, to, main, color } = data;
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const width = main ? 7 : 3.5;
  const spacing = main ? 17 : 12;
  const count = Math.max(1, Math.floor(length / spacing));
  const depth = Math.min(width * 0.65, length / (count * 4));
  const chevrons = Array.from({ length: count }, (_, index) => {
    const x = length * (index + 0.5) / count;
    return `M${x - depth},${-width / 2} L${x},0 L${x - depth},${width / 2}`;
  }).join(" ");
  return (
    <>
      <BaseEdge id={id} path={`M ${from.x},${from.y} L ${to.x},${to.y}`}
        style={{ stroke: color, strokeWidth: width }} interactionWidth={0} />
      <path d={chevrons} transform={`translate(${from.x} ${from.y}) rotate(${angle})`}
        stroke="#111418" strokeOpacity={0.45} strokeWidth={main ? 1.5 : 1}
        fill="none" pointerEvents="none" aria-hidden="true" />
    </>
  );
}
const edgeTypes = { questArrow: QuestArrow };

function QuestGraph({ chapter, selected, focus, hideLocked, toggleLocked, showImplicit, toggleImplicit, select, closeDetails }: {
  chapter: QuestChapter;
  selected?: string;
  focus?: string;
  hideLocked: boolean;
  toggleLocked: () => void;
  showImplicit: boolean;
  toggleImplicit: () => void;
  closeDetails: () => void;
  select: (id: string) => void;
}) {
  const progress = useQuestProgress();
  const [hoveredNode, setHoveredNode] = useState<string>();
  const [shiftHeld, setShiftHeld] = useState(false);
  useEffect(() => {
    const trackShift = (event: KeyboardEvent) => setShiftHeld(event.shiftKey);
    const clearShift = () => setShiftHeld(false);
    window.addEventListener("keydown", trackShift, true);
    window.addEventListener("keyup", trackShift, true);
    window.addEventListener("blur", clearShift);
    return () => {
      window.removeEventListener("keydown", trackShift, true);
      window.removeEventListener("keyup", trackShift, true);
      window.removeEventListener("blur", clearShift);
    };
  }, []);
  const { setCenter } = useReactFlow<QuestGraphNode>();
  const initialized = useNodesInitialized();
  useEffect(() => {
    if (!initialized || !focus) return;
    const position = chapter.placements.find((entry) => entry.id === focus);
    if (position) void setCenter(position.x + position.width / 2, position.y + position.height / 2, {
      zoom: 1.35, duration: 200,
    });
  }, [initialized, focus, chapter, setCenter]);
  const { nodes, edges } = useMemo(() => {
    const nodes: QuestGraphNode[] = [];
    const edges: QuestEdge[] = [];
    const completed = new Set(progress.completed);
    const claimed = new Set(progress.claimed);
    const placements = new Map<string, Array<Placement & { nodeId: string }>>();
    for (const [index, position] of chapter.placements.entries()) {
      const quest = chapter.quests[position.id];
      if (!quest || (hideLocked && !completed.has(quest.id) &&
        !questUnlocked(quest.parents, quest.flags["questLogic:8"], completed))) continue;
      const group = placements.get(position.id) ?? [];
      group.push({ ...position, nodeId: `${position.id}:${index}` });
      placements.set(position.id, group);
    }
    for (const placement of [...placements.values()].flat()) {
      const quest = chapter.quests[placement.id];
      if (!quest) continue;
      const iconPath = iconOverrides[quest.id] ?? questResource(quest.icon).iconPath;
      const hasUnclaimedRewards = quest.rewards.length > 0 && !claimed.has(quest.id);
      const state = completed.has(quest.id) ? (hasUnclaimedRewards ? "unclaimed" : "done")
        : questUnlocked(quest.parents, quest.flags["questLogic:8"], completed) ? "unlocked" : "locked";
      nodes.push({
        id: placement.nodeId,
        type: "quest",
        position: { x: placement.x, y: placement.y },
        // The chapter already supplies dimensions. Keep the hit target visible during node updates.
        width: placement.width,
        height: placement.height,
        className: `qb-node qb-${state} ${quest.main ? "qb-main" : "qb-side"} nopan`,
        data: { questId: quest.id, label: (
          <button type="button" className="qb-node-hit" data-quest-tip={quest.title} aria-label={quest.title}>
            <QuestNodeIcon item={quest.icon} iconPath={iconPath} />
          </button>
        ) },
        selected: selected === quest.id,
        ariaLabel: quest.title,
      });
      for (const parent of quest.parents) {
        const requirementType = edgeTypesByQuest[quest.id]?.[parent];
        if (requirementType === "hidden") continue;
        const source = placements.get(parent)?.[0];
        if (!source) continue;
        const dx = placement.x + placement.width / 2 - source.x - source.width / 2;
        const dy = placement.y + placement.height / 2 - source.y - source.height / 2;
        if (!dx && !dy) continue;
        const from = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
        const to = { x: placement.x + placement.width / 2, y: placement.y + placement.height / 2 };
        const main = !!(quest.main && chapter.quests[parent]?.main);
        const color = state === "locked" ? "#68717d" : state === "unlocked" ? "#e9bf48" : "#42bf62";
        edges.push({
          id: `${source.nodeId}:${placement.nodeId}`, source: source.nodeId, target: placement.nodeId,
          type: "questArrow",
          data: { from, to, main, color, implicit: requirementType === "implicit" },
        });
      }
    }
    return { nodes, edges };
  }, [chapter, selected, progress.completed, progress.claimed, hideLocked]);
  const visibleEdges = useMemo(() => showImplicit || shiftHeld ? edges : edges.filter((edge) =>
    !edge.data?.implicit || edge.source === hoveredNode || edge.target === hoveredNode
  ), [edges, showImplicit, shiftHeld, hoveredNode]);
  return (
    <ReactFlow nodes={nodes} edges={visibleEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} zoomOnScroll panOnScroll={false} fitView fitViewOptions={{ padding: 0.14, maxZoom: 1.6 }}
      minZoom={0.02} maxZoom={3} nodesDraggable={false} nodesConnectable={false}
      nodesFocusable={false} elementsSelectable={false} deleteKeyCode={null}
      onNodeMouseEnter={(_, node) => setHoveredNode(node.id)} onNodeMouseLeave={() => setHoveredNode(undefined)}
      onPaneClick={closeDetails} onNodeClick={(_, node) => select(node.data.questId)} proOptions={{ hideAttribution: true }}>
      <Background gap={20} />
      <Controls showInteractive={false} position="bottom-left">
        <ControlButton className="qb-implicit-lines" aria-pressed={showImplicit}
          aria-label={showImplicit ? "隐藏隐式前置连线" : "始终显示隐式前置连线"}
          data-quest-tip={showImplicit ? "隐藏隐式前置连线" : "始终显示隐式前置连线"} onClick={toggleImplicit}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 5Q12 1 19 5M2 13Q12 2 22 13Q12 24 2 13Z" />
            <circle cx="12" cy="13" r="3" />
            {!showImplicit && <path d="M3 21L21 3" />}
          </svg>
        </ControlButton>
        <ControlButton className="qb-hide-locked" aria-pressed={hideLocked}
          aria-label={hideLocked ? "显示锁定任务" : "隐藏锁定任务"}
          data-quest-tip={hideLocked ? "显示锁定任务" : "隐藏锁定任务"} onClick={toggleLocked}>
          {hideLocked ? <EyeOff /> : <Eye />}
        </ControlButton>
      </Controls>
    </ReactFlow>
  );
}

export function QuestBook({ close, container = document.body }: { close: () => void; container?: HTMLElement }) {
  const guest = useContext(LanGuestActions);
  const [pendingAction, setPendingAction] = useState(false);
  const [index, setIndex] = useState<QuestIndex>();
  const [chapterId, setChapterId] = useState("");
  const [loaded, setLoaded] = useState<{ id: string; chapter: QuestChapter }>();
  const [selected, setSelected] = useState<string>();
  const [focus, setFocus] = useState<string>();
  const [search, setSearch] = useState("");
  const [hideLocked, setHideLocked] = useState(false);
  const [showImplicit, setShowImplicit] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [rewardSelection, setRewardSelection] = useState<{ questId: string; choices: Record<number, number> }>();
  const progress = useQuestProgress();
  const { open: recipeOpen } = useRecipeBrowser();
  const { inventory } = useInventory();

  useEffect(() => {
    let active = true;
    void readBook<QuestIndex>("index").then((book) => {
      if (!active) return;
      setIndex(book);
      let previous: string | null = null;
      try { previous = localStorage.getItem(LAST_CHAPTER_KEY); } catch { /* Storage is optional. */ }
      setChapterId(book.chapters.find((chapter) => chapter.id === previous)?.id ?? book.chapters[0]?.id ?? "");
    }, (cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!chapterId) return;
    try { localStorage.setItem(LAST_CHAPTER_KEY, chapterId); } catch { /* Storage is optional. */ }
    let active = true;
    setError("");
    void readBook<QuestChapter>(chapterId).then((chapter) => {
      if (active) setLoaded({ id: chapterId, chapter });
    }, (cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [chapterId]);
  useEffect(() => {
    if (recipeOpen) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        if (selected) setSelected(undefined);
        else close();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close, recipeOpen, selected]);

  const [hoverTip, setHoverTip] = useState<{ text: string; x: number; y: number }>();
  const chapter = loaded?.id === chapterId ? loaded?.chapter : undefined;
  const completedIds = useMemo(() => new Set(progress.completed), [progress.completed]);
  const current = selected ? chapter?.quests[selected] : undefined;
  const quest = current && (!hideLocked || completedIds.has(current.id) ||
    questUnlocked(current.parents, current.flags["questLogic:8"], completedIds)) ? current : undefined;
  const terms = search.trim().toLocaleLowerCase();
  const results = useMemo(() => index && terms ? Object.entries(index.quests)
    .filter(([id, entry]) => (!hideLocked || completedIds.has(id) ||
      questUnlocked(entry.parents ?? [], entry.logic, completedIds)) &&
      matchesPinyinSearch(`${entry.title} ${id}`, terms)).slice(0, 80) : [], [index, terms, hideLocked, completedIds]);
  const choose = (id: string) => { setSelected(id); setMessage(""); };
  const jump = (id: string) => {
    const entry = index?.quests[id];
    if (!entry?.chapters.length) return;
    if (!entry.chapters.includes(chapterId)) setChapterId(entry.chapters[0]);
    setSearch("");
    choose(id);
    setFocus(id);
  };
  const completed = !!quest && progress.completed.includes(quest.id);
  const claimed = !!quest && progress.claimed.includes(quest.id);
  const checkable = !!quest && canCheckQuest(quest);
  const choices = rewardSelection && rewardSelection.questId === quest?.id ? rewardSelection.choices : {};
  const unlocked = !!quest && questUnlocked(quest.parents, quest.flags["questLogic:8"], completedIds);
  const run = (action: QuestAction, local: () => string) => {
    if (!guest) {
      setMessage(local());
      return;
    }
    if (!quest || pendingAction) return;
    setPendingAction(true);
    setMessage("等待房主确认…");
    guest({ type: "quest", id: quest.id, chapterId, action }, (accepted) => {
      setPendingAction(false);
      setMessage(accepted ? action.kind === "claim" ? "已领取奖励" : "任务进度已同步" : "");
    });
  };
  return createPortal(
    <div className="qb-overlay ui-zoom"
      onPointerMove={(event) => {
        const target = (event.target as Element).closest<HTMLElement>("[data-quest-tip]");
        const text = target?.dataset.questTip;
        setHoverTip(text ? { text, x: event.clientX, y: event.clientY } : undefined);
      }}
      onPointerLeave={() => setHoverTip(undefined)}
      onPointerDown={(event) => {
      event.stopPropagation();
      if (event.target === event.currentTarget) close();
    }}>
      <section className="qb-window" role="dialog" aria-label="GTNH 任务书">
        <header><strong>GTNH 任务书</strong><button type="button" onClick={close} aria-label="关闭任务书">×</button></header>
        <div className="qb-layout">
          <aside className="qb-nav">
            <input placeholder="搜索任务…" aria-label="搜索任务" value={search} onChange={(event) => setSearch(event.target.value)} />
            <div className="qb-nav-list">
              {terms ? (
                results.length ? results.map(([id, entry]) => (
                  <button key={id} type="button" onClick={() => jump(id)}>{entry.title}</button>
                )) : <small>没有匹配的任务</small>
              ) : index?.chapters.map((entry) => (
                <button key={entry.id} type="button" aria-pressed={chapterId === entry.id} onClick={() => {
                  setChapterId(entry.id); setSelected(undefined); setFocus(undefined); setMessage("");
                }}>{entry.title}</button>
              ))}
            </div>
          </aside>
          <div className="qb-graph">
            {error ? <p role="alert">{error}</p> : chapter ? (
              <ReactFlowProvider key={chapterId}>
                <QuestGraph chapter={chapter} selected={selected} focus={focus} hideLocked={hideLocked} select={choose}
                  toggleLocked={() => setHideLocked((value) => !value)}
                  showImplicit={showImplicit} toggleImplicit={() => setShowImplicit((value) => !value)}
                  closeDetails={() => setSelected(undefined)} />
              </ReactFlowProvider>
            ) : <p>正在读取任务书…</p>}
          </div>
          {quest && <aside className="qb-details" aria-label="任务详情">
              <div className="qb-details-heading">
                <h2>{quest.title}</h2>
                <button type="button" aria-label="关闭任务详情" onClick={() => setSelected(undefined)}>×</button>
              </div>
              <p className="qb-description">{quest.description}</p>
              {!!quest.parents.length && <div className="qb-condition"><strong>前置任务</strong>
                {quest.parents.map((parent) => <button key={parent} type="button" disabled={!index?.quests[parent]} onClick={() => jump(parent)}>
                  {progress.completed.includes(parent) ? "✓ " : ""}{index?.quests[parent]?.title ?? `缺少原版定义 ${parent}`}
                </button>)}
              </div>}
              {quest.tasks.map((entry, i) => <QuestEntryDetails key={i} entry={entry} kills={progress.kills}
                netherVisited={completed || hasVisitedNether(inventory.expedition)}
                confirmation={entry.type === "checkbox" ? {
                  confirmed: completed || !!progress.confirmed?.[quest.id]?.includes(i),
                  locked: !unlocked,
                  pending: pendingAction,
                  run: () => run({ kind: "confirm", index: i }, () => confirmQuestReading(quest, i)),
                } : undefined}
                count={supportsQuestTask(entry) ? (item) => completed && quest.flags["taskLogic:8"] !== "OR" && entry.data["requireOnlyOneItem:1"] !== 1 ? item.count
                  : entry.type === "crafting" ? questCraftCount(progress.crafted, item, entry.data["ignoreNBT:1"] === 1)
                    : questItemCount(inventory.slots, item, entry.data["ignoreNBT:1"] === 1) : undefined} />)}
              {quest.rewards.map((entry, i) => (
                <div key={i}>
                  <QuestEntryDetails entry={entry} />
                  {entry.type === "choice" && completed && !claimed && (
                    <select aria-label={`选择第 ${i + 1} 组奖励`} value={choices[i] ?? ""}
                      onChange={(event) => {
                        const value = event.currentTarget.value;
                        const next = { ...choices };
                        if (value === "") delete next[i];
                        else next[i] = Number(value);
                        setRewardSelection({ questId: quest.id, choices: next });
                      }}>
                      <option value="">选择一项奖励</option>
                      {entry.items.map((item, index) => <option key={index} value={index}>
                        {resourceLabel(questDisplayResource(item))} ×{item.count}
                      </option>)}
                    </select>
                  )}
                </div>
              ))}
              <div className="qb-actions">
                {checkable && <button type="button" disabled={completed || !unlocked || pendingAction}
                  onClick={() => run({ kind: "complete" }, () => completeQuest(quest))}>{completed ? "已完成" : "检测并完成"}</button>}
                {!!quest.rewards.length && (completed || checkable) &&
                  <button type="button" disabled={!completed || claimed || pendingAction}
                    onClick={() => run({ kind: "claim", choices }, () => claimQuest(quest, choices))}>{claimed ? "奖励已领取" : "领取奖励"}</button>}
              </div>
              {!completed && quest.tasks.some((task) =>
                task.type !== "checkbox" && task.type !== "optional_retrieval" && !supportsQuestTask(task)) &&
                <p>这项任务的其他完成条件暂未接入。</p>}
              {message && <p role="status">{message}</p>}
          </aside>}
        </div>
      </section>
      {hoverTip && !recipeOpen && <McFloatingTip lines={[{ text: hoverTip.text, tone: "name" }]}
        x={hoverTip.x} y={hoverTip.y} />}
    </div>, container,
  );
}

export function QuestBookButton() {
  const [open, setOpen] = useState(false);
  const { open: recipeOpen } = useRecipeBrowser();
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (
        (event.code !== "Backquote" && event.key !== "~" && event.key !== "`") ||
        event.defaultPrevented || event.isComposing || event.repeat ||
        event.ctrlKey || event.altKey || event.metaKey || isEditableKeyboardTarget(event.target) ||
        recipeOpen || (!open && document.querySelector('[role="dialog"]'))
      ) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, [open, recipeOpen]);
  return <>
    <button type="button" className="mb-key" data-icon="" aria-label="任务书" aria-haspopup="dialog" aria-expanded={open}
      aria-keyshortcuts="` Shift+`" title="任务书 · Esc 下方的 ~/` 键"
      onClick={() => setOpen((value) => !value)}><BookOpen size={14} aria-hidden="true" /></button>
    {open && <QuestBook close={() => setOpen(false)} />}
  </>;
}
