import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { getInventory, setInventory, useInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import type { BoardMembership, BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import { TIER_NAMES } from "../../energy/model";
import { energyHatchTier } from "../../energy/production-power";
import { constructionParts, constructionStock, installedVariant } from "./construction";
import { swapMachinePart } from "./construction-actions";
import { applySpatialAction, BRICKED_FURNACE, replaceableRoles, sharingPreview, spatialSnapshot, structureCells,
  type SpatialAction, type SpatialBuild, type StructureCell } from "./spatial";
import type { ViewBlock } from "./StructureViewport";
import "./spatial.css";

const Viewport = lazy(() => import("./StructureViewport"));
type StructureMachine = MachineNode & BoardMembership;
// Indices follow the industrial blast furnace construction parts.
const hatchArt: Record<number, string> = {
  2: "hatch-fluid-in", 3: "hatch-fluid-out", 4: "hatch-item-in", 5: "hatch-item-out",
  6: "hatch-maintenance", 8: "hatch-muffler",
};
type BuildPart = NonNullable<ReturnType<typeof constructionParts>>[number];
function tierChoice(part: BuildPart, level: number) {
  const options = (part.options ?? []).flatMap((option) => {
    const tier = TIER_NAMES.findIndex((name) => option.label.endsWith(`（${name}）`));
    return tier >= 0 ? [{ id: option.id, tier }] : [];
  });
  const base = options.find(({ id }) => id === part.id)?.tier ?? 0;
  return (options.find(({ tier }) => tier >= Math.max(base, level)) ?? options.at(-1))?.id ?? part.id;
}
function overlayFor(cell: StructureCell, brick: boolean, itemId?: string): ViewBlock["overlay"] {
  if (cell.part === -1) return { art: brick ? "brick-controller" : "electric-controller", face: 5 };
  if (brick || cell.part < 2) return;
  const art = cell.part === 7 ? `hatch-power-${TIER_NAMES[energyHatchTier(itemId) ?? 2].toLowerCase()}` : hatchArt[cell.part];
  return { art, face: cell.y === 3 ? 2 : cell.x === 0 ? 1 : cell.x === 2 ? 0 : cell.z === 0 ? 5 : 4 };
}
const piece = (cell: StructureCell, brick: boolean, state: SpatialBuild, offset = 0, passive = false,
  itemId = state.cells[cell.key]): ViewBlock => ({
  ...cell, key: passive ? "" : cell.key, x: cell.x + offset, passive,
  art: brick ? "firebricks" : cell.part === 1 ? "coil" : "heatproof",
  overlay: overlayFor(cell, brick, itemId),
  installed: cell.part === -1 || !!state.cells[cell.key],
});

export function SpatialConstructionPanel({ node, all, onClose }: {
  node: StructureMachine; all: BoardNode[]; onClose: () => void;
}) {
  const guest = useContext(LanGuestActions);
  const { getNodes, getNode, setNodes } = useReactFlow<BoardNode>();
  const { inventory } = useInventory();
  const [layer, setLayer] = useState(-1);
  const [level, setLevel] = useState(0);
  const [selected, setSelected] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [peerId, setPeerId] = useState("");
  const [side, setSide] = useState<-1 | 1>(1);
  const [swapTo, setSwapTo] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const dragStart = useRef<{ x: number; side: -1 | 1 } | undefined>(undefined);
  const itemId = node.data.machineItemId;
  const pending = !!node.data.pendingConstruction;
  const brick = itemId === BRICKED_FURNACE;
  const state = spatialSnapshot(node);
  const parts = constructionParts(itemId) ?? [];
  const layout = structureCells(itemId, state);
  const candidates = brick && pending ? all.filter((entry): entry is StructureMachine => entry.type === "machine" &&
    (sharingPreview(node, entry, -1, all) || sharingPreview(node, entry, 1, all)) !== undefined) : [];
  const peer = candidates.find(({ id }) => id === peerId);
  const preview = peer && sharingPreview(node, peer, side, all);
  const visible = preview?.state ?? state;
  const placedByRole = new Map(layout.flatMap((cell) => visible.cells[cell.key]
    ? [[cell.part, visible.cells[cell.key]] as const] : []));
  const plannedItem = (part: BuildPart, role: number) => placedByRole.get(role) ??
    choices[part.id] ?? (pending ? tierChoice(part, level) : node.data.installedStructure?.[part.id] ?? tierChoice(part, level));
  const fillChoices = Object.fromEntries(parts.map((part, role) => [part.id, plannedItem(part, role)]));
  const neighbors = preview && peer ? [peer] : all.filter((entry): entry is StructureMachine => entry.type === "machine" &&
    entry.id !== node.id && !!state.group && entry.data.spatialBuild?.group === state.group &&
    Math.abs(entry.data.spatialBuild.column! - state.column!) === 2);
  const view: ViewBlock[] = layout.filter((cell) => layer < 0 || cell.y === layer).map((cell) => {
    const part = parts[cell.part];
    const selectedItem = part && plannedItem(part, cell.part);
    const block = piece(cell, brick, visible, 0, false, selectedItem);
    if (!pending) block.installed = true;
    return { ...block, shared: preview ? !!preview.state.cells[cell.key] :
      neighbors.some((other) => {
        const otherState = spatialSnapshot(other);
        const x = cell.x + state.column! - otherState.column!;
        return !!state.cells[cell.key] && !!otherState.cells[[x, cell.y, cell.z].join(",")];
      }) };
  });
  for (const other of neighbors) {
    const otherState = spatialSnapshot(other);
    const offset = (otherState.column ?? 0) - (visible.column ?? 0);
    for (const cell of structureCells(BRICKED_FURNACE)) {
      if ((layer >= 0 && cell.y !== layer) || (cell.x + offset >= 0 && cell.x + offset < 3)) continue;
      view.push(piece(cell, true, otherState, offset, true));
    }
  }
  const cell = layout.find(({ key }) => key === selected);
  const part = cell && parts[cell.part];
  const current = cell && state.cells[cell.key];
  const options = part && [part, ...(part.options ?? []).filter(({ id }) => id !== part.id)];
  const installed = part && installedVariant(part, node.data.installedStructure, node.data.blastCoilId);
  const savedChoice = cell && layout.find((entry) => entry.part === cell.part && state.cells[entry.key]);
  const choice = part && (pending && savedChoice ? state.cells[savedChoice.key]
    : choices[part.id] ?? (pending || level ? tierChoice(part, level) : installed?.id ?? part.id));
  const alternatives = cell ? replaceableRoles(layout, cell) : [];
  const targetFor = (role: number, add: boolean) => {
    const fits = (entry: StructureCell) => replaceableRoles(layout, entry).includes(add ? role : 0) &&
      (add ? entry.part === 0 : entry.part === role);
    return cell && fits(cell) ? cell : layout.find(fits);
  };
  const changeRole = (entry: StructureCell, role: number) =>
    apply({ kind: "change-site", key: entry.key, part: role, itemId: plannedItem(parts[role], role) });

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  function apply(action: SpatialAction) {
    if (busy) return;
    if (guest) {
      setBusy(true);
      guest({ type: "spatial-construction", id: node.id, action }, (ok) => {
        setBusy(false);
        setMessage(ok ? "" : "无法提交此操作");
        if (ok && action.kind === "share") setPeerId("");
      });
      return;
    }
    const fresh = getNode(node.id);
    if (fresh?.type !== "machine") return;
    const result = applySpatialAction(fresh, getNodes(), getInventory(), action);
    if (typeof result === "string") { setMessage(result); return; }
    setNodes((nodes) => nodes.map((entry) => result.nodes.find(({ id }) => id === entry.id) ?? entry));
    setInventory(result.inventory);
    setMessage("");
    if (action.kind === "share") setPeerId("");
  }
  function chooseCell(key: string, right: boolean) {
    if (!key) { setSelected(""); setSwapTo(""); return; }
    if (right) { setSwapTo(selected && key !== selected ? key : ""); return; }
    setSelected(key);
    setSwapTo("");
    const held = getInventory().held;
    if (held && pending && !preview && !state.cells[key] && layout.some((entry) => entry.key === key && entry.part >= 0))
      apply({ kind: "place", key, itemId: held.resource.id });
  }
  function replacePart() {
    if (!part || !choice || !installed || installed.id === choice || busy) return;
    if (guest) {
      setBusy(true);
      guest({ type: "structure", id: node.id, key: part.id, oldId: installed.id, replacementId: choice }, (ok) => {
        setBusy(false);
        setMessage(ok ? "已更换部件" : "无法更换部件");
      });
      return;
    }
    const fresh = getNode(node.id);
    if (fresh?.type !== "machine") return;
    const result = swapMachinePart(fresh, getInventory(), getNodes(), part.id, choice,
      { id: installed.id, kind: "item", recipeCount: 0, translatedName: installed.label });
    if (typeof result === "string") return setMessage(result);
    setNodes((nodes) => nodes.map((entry) => entry.id === node.id ? result.node : entry));
    setInventory(result.inventory);
    setMessage("已更换部件");
  }

  return createPortal(<div className="ae-overlay ui-zoom" onPointerDown={(event) => {
    event.stopPropagation();
    if (event.target === event.currentTarget) onClose();
  }}>
    <section className="ae-window spatial-construction" role="dialog" aria-label="三维搭建"
      onClick={(event) => event.stopPropagation()} onContextMenu={(event) => event.preventDefault()}>
      <header><strong>{node.data.title} · 三维搭建</strong><button type="button" onClick={onClose}>关闭</button></header>
      <div className="spatial-layout">
        <div className="spatial-preview">
          <Suspense fallback={<p>加载三维视图…</p>}>
            <Viewport blocks={view} selected={selected} secondary={swapTo} onBlock={chooseCell} />
          </Suspense>
          {peer && <button type="button" className="spatial-drag-preview" aria-label="拖动蓝图切换共壁侧"
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              dragStart.current = { x: event.clientX, side };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const start = dragStart.current;
              if (!start) return;
              const distance = event.clientX - start.x;
              setSide(Math.abs(distance) < 20 ? start.side : distance < 0 ? 1 : -1);
            }}
            onLostPointerCapture={() => { dragStart.current = undefined; }}>
            拖动蓝图
          </button>}
          <div className="spatial-sliders">
            <label><span>等级 · {level ? TIER_NAMES[level] : "1（默认）"}</span>
              <input type="range" aria-label="结构等级" min={0} max={brick ? 0 : 13} value={level} disabled={brick}
                onChange={(event) => { setLevel(Number(event.target.value)); setChoices({}); }} /></label>
            <label><span>层数 · {layer < 0 ? "全部" : `第 ${layer + 1} 层`}</span>
              <input type="range" aria-label="显示层数" min={-1} max={3} value={layer}
                onChange={(event) => { setLayer(Number(event.target.value)); setSelected(""); setSwapTo(""); }} /></label>
          </div>
        </div>
        <aside>
          <strong>{pending ? `已就位 ${Object.keys(visible.cells).length} / ${layout.length - 1}` : "结构已成型"}</strong>
          <div className="spatial-parts" aria-label="所需部件">
            <div className="spatial-part"><strong>部件</strong><span>背包／需求</span></div>
            {parts.map((item, role) => {
              const matching = layout.filter((entry) => entry.part === role);
              const required = matching.filter((entry) => !visible.cells[entry.key]).length;
              const id = fillChoices[item.id];
              const label = item.options?.find((option) => option.id === id)?.label ?? item.label;
              const add = role >= 2 && role <= 7 && targetFor(role, true);
              const remove = role >= 2 && role <= 7 && targetFor(role, false);
              return <div className="spatial-part" key={item.id}>
                <span title={label}>{label} ×{matching.length}</span>
                <span>{constructionStock(inventory, id)}／{pending ? required : 0}</span>
                <span className="spatial-quantity">
                  {role >= 2 && role <= 7 && <>
                    <button type="button" aria-label={`减少${item.label}`} disabled={!remove || busy} onClick={() => remove && changeRole(remove, 0)}>−</button>
                    <button type="button" aria-label={`增加${item.label}`} disabled={!add || busy} onClick={() => add && changeRole(add, role)}>＋</button>
                  </>}
                </span>
                <button type="button" disabled={!pending || !required || !!preview || busy || !constructionStock(inventory, id)}
                  onClick={() => apply({ kind: "fill", choices: fillChoices, part: role })}>提交</button>
              </div>;
            })}
          </div>
          {brick && pending && <>
            <label>共用炉墙 <select value={peerId} onChange={(event) => setPeerId(event.target.value)}>
              <option value="">选择已完成的砖高炉</option>
              {candidates.map((entry) => <option key={entry.id} value={entry.id}>{entry.data.title}</option>)}
            </select></label>
            {peer && <>
              <label>新炉位置 <select value={side} onChange={(event) => setSide(event.target.value === "1" ? 1 : -1)}>
                <option value={1}>目标左侧</option><option value={-1}>目标右侧</option>
              </select></label>
              {preview ? <p>共用 {Object.keys(preview.state.cells).length} 块 · 还需 {32 - Object.keys(preview.state.cells).length} 块</p> : <p>该侧无法共用</p>}
              <button type="button" disabled={!preview || busy} onClick={() => apply({ kind: "share", peer: peer.id, side })}>确认共壁</button>
            </>}
            {state.group && <button type="button" disabled={busy} onClick={() => apply({ kind: "detach" })}>解除共壁</button>}
          </>}
          {cell && !part && <p>控制器 · {cell.key}</p>}
          {cell && part && options && <>
            <label>部件 · {cell.key}
              <select value={cell.part} disabled={!alternatives.length || busy || !!preview}
                onChange={(event) => changeRole(cell, Number(event.target.value))}>
                {[cell.part, ...alternatives].map((index) => <option key={index} value={index}>{parts[index].label}</option>)}
              </select>
            </label>
            {options.length > 1 && <label>型号 <select value={choice} onChange={(event) => setChoices({ ...choices, [part.id]: event.target.value })}
              disabled={pending && !!savedChoice}>
              {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select></label>}
            {pending ? <button type="button" disabled={!!current || !choice || !!preview || busy}
              onClick={() => choice && apply({ kind: "place", key: cell.key, itemId: choice })}>{current ? "已安装" : "提交 1 个"}</button>
              : <button type="button" disabled={!installed || installed.id === choice || busy} onClick={replacePart}>更换部件</button>}
            {cell.zone && <button type="button" disabled={!swapTo || busy}
              onClick={() => apply({ kind: "swap-sites", first: cell.key, second: swapTo })}>交换位置</button>}
          </>}
        </aside>
      </div>
      <footer><button type="button" disabled={!pending || !!preview || busy}
        onClick={() => apply({ kind: "fill", choices: fillChoices })}>一键提交</button></footer>
      {message && <p role="status">{message}</p>}
    </section>
  </div>, document.body);
}
