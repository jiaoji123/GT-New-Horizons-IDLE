import { useBatchedNodeInternals } from "../../../original/virtual/batched-node-internals";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { Handle, Position, useReactFlow, useStore, type NodeProps } from "@xyflow/react";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import { WorldNodeAccess } from "../../board/world-nodes";
import { harvestBreedingCard } from "./field-harvest";
import type { BoardNode } from "../../board/node-types";
import type { Wire } from "../../wires/model";
import { CROP_FIELD_TARGET, cropFieldLocked } from "./crop-manager";
import { getInventory, setInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import { isWiringConnection } from "../../../original/connection-drag";
import { isEditableKeyboardTarget } from "../../../original/keyboard";
import { openRecipeBrowser } from "../../../recipes/browser/browser-state";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel } from "../../../items/types";
import { anchorOf, MenuPortal, type MenuAnchor } from "../../../items/board-menu/MenuPortal";
import type { PlantNode } from "../PlantCard";
import { BREEDING_LAYERS, MAX_BREEDING_SIZE, validBreedingSize, breedingDimensions, breedingReclaimId, clickBreedingPlot, cropName, cropSeedArt, discardBreedingSeeds, fillBreedingPlots, plotSoil, reclaimBreedingPlots, resizeBreedingField, tillBreedingField, type BreedingLayer } from "./core";
import { isBoneMeal } from "./plain-crops";
import "./field.css";

const layerNames = { crop: "作物层", soil: "土壤层", subsoil: "底土层" };
type PlotFill = {
  pointer: number; itemId: string; reclaim: boolean; discard: boolean; layer: BreedingLayer; width: number; height: number;
  indexes: Set<number>; first: DOMRect; x: number; y: number;
};

export function BreedingCard({ id, data, selected }: NodeProps<PlantNode>) {
  const field = data.breeding!;
  const { width, height } = breedingDimensions(field);
  const guest = useContext(LanGuestActions);
  const { getNode, getNodes, getEdges, setNodes, updateNodeData } = useReactFlow<BoardNode, Wire>();
  const world = useContext(WorldNodeAccess);
  const [harvestError, setHarvestError] = useState<string>();
  const locked = useStore((state) => cropFieldLocked(id, state.edges as Wire[],
    (key) => state.nodeLookup.get(key)?.internals.userNode as BoardNode | undefined));
  const updateInternals = useBatchedNodeInternals();
  const expanded = !field.collapsed;
  const [layerIndex, setLayerIndex] = useState(0);
  const layer = BREEDING_LAYERS[layerIndex];
  const [trashEnabled, setTrashEnabled] = useState(false);
  const discarding = trashEnabled && layer === "crop";
  const [hoveredPlot, setHoveredPlot] = useState<number>();
  const fill = useRef<PlotFill | undefined>(undefined);
  const suppressFillClick = useRef(false);
  const [pendingPlots, setPendingPlots] = useState<ReadonlySet<number>>();
  const [settings, setSettings] = useState<{ anchor: MenuAnchor; width: string; height: string; error?: string }>();
  useLayoutEffect(() => updateInternals(id), [id, updateInternals, width, height, expanded]);
  useEffect(() => {
    if (hoveredPlot === undefined || !expanded || layer !== "crop") return;
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((key !== "r" && key !== "u") || event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey || event.altKey || event.metaKey || isEditableKeyboardTarget(event.target) ||
        isWiringConnection() || document.querySelector('[role="dialog"], [role="menu"]')) return;
      const node = getNode(id);
      const seed = node?.type === "plant" ? node.data.breeding?.plots[hoveredPlot]?.seed : undefined;
      const resource = seed && cropSeedArt(seed);
      if (!resource) return;
      event.preventDefault();
      setHoveredPlot(undefined);
      openRecipeBrowser(resource, key === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded, getNode, hoveredPlot, id, layer]);

  function discard(indexes: number[]) {
    if (cropFieldLocked(id, getEdges(), getNode)) return;
    if (guest) {
      guest({ type: "breeding-discard", id, indexes });
      return;
    }
    const current = getNode(id);
    if (current?.type !== "plant" || !current.data.breeding) return;
    const breeding = discardBreedingSeeds(current.data.breeding, indexes);
    if (breeding) updateNodeData(id, { breeding });
  }

  function interact(index: number, remove = false) {
    if (cropFieldLocked(id, getEdges(), getNode)) return;
    if (discarding) {
      if (!remove) discard([index]);
      return;
    }
    if (guest) {
      guest({ type: "breeding-plot", id, index, remove, layer });
      return;
    }
    const current = getNode(id);
    if (current?.type !== "plant" || !current.data.breeding) return;
    const result = clickBreedingPlot(current.data.breeding, index, getInventory(), remove, layer);
    if (!result) return;
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    updateNodeData(id, { breeding: result.field });
    setInventory(result.inventory);
  }

  function startFill(event: PointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    suppressFillClick.current = false;
    const held = getInventory().held;
    if (!discarding && layer === "crop" && held && isBoneMeal(held.resource.id)) return;
    const plot = (event.target as HTMLElement).closest<HTMLElement>("[data-breeding-index]");
    const first = event.currentTarget.firstElementChild?.getBoundingClientRect();
    if (event.button !== 0 || !event.isPrimary || (!discarding && held && held.resource.kind !== "item") ||
      !plot || !first?.width || !first.height || locked || isWiringConnection()) return;
    const index = Number(plot.dataset.breedingIndex);
    const itemId = held ? held.resource.id : breedingReclaimId(field, index, layer);
    if (!discarding && !itemId) return;
    const indexes = new Set([index]);
    event.currentTarget.setPointerCapture(event.pointerId);
    fill.current = { pointer: event.pointerId, itemId: itemId ?? "", reclaim: !discarding && !held,
      discard: discarding, layer, width, height,
      indexes, first, x: event.clientX, y: event.clientY };
    suppressFillClick.current = true;
    setPendingPlots(new Set(indexes));
  }

  function traceFill(event: PointerEvent<HTMLDivElement>) {
    const current = fill.current;
    if (!current || current.pointer !== event.pointerId) return;
    const { first, indexes, x, y } = current;
    const dx = event.clientX - x, dy = event.clientY - y;
    const strideX = first.width * 68 / 64, strideY = first.height * 68 / 64;
    const steps = Math.max(1, Math.min(160, Math.ceil(4 * Math.max(Math.abs(dx) / strideX, Math.abs(dy) / strideY))));
    const before = indexes.size;
    for (let step = 1; step <= steps; step++) {
      const localX = x + dx * step / steps - first.left;
      const localY = y + dy * step / steps - first.top;
      const column = Math.floor(localX / strideX), row = Math.floor(localY / strideY);
      if (column >= 0 && column < current.width && row >= 0 && row < current.height &&
        localX - column * strideX < first.width && localY - row * strideY < first.height)
        indexes.add(row * current.width + column);
    }
    current.x = event.clientX;
    current.y = event.clientY;
    if (indexes.size !== before) setPendingPlots(new Set(indexes));
  }

  function endFill(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = fill.current;
    if (current?.pointer !== event.pointerId) return;
    if (!cancelled) traceFill(event);
    fill.current = undefined;
    setPendingPlots(undefined);
    if (cancelled || current.layer !== layer || current.discard !== discarding || current.width !== width || current.height !== height ||
      cropFieldLocked(id, getEdges(), getNode)) return;
    const indexes = [...current.indexes];
    if (current.discard) {
      discard(indexes);
      return;
    }
    if (current.reclaim && indexes.length === 1) {
      if (!getInventory().held) interact(indexes[0]);
      return;
    }
    if (guest) {
      guest({ type: current.reclaim ? "breeding-reclaim" : "breeding-fill", id, indexes, layer, itemId: current.itemId });
      return;
    }
    const node = getNode(id);
    if (node?.type !== "plant" || !node.data.breeding) return;
    const edit = current.reclaim ? reclaimBreedingPlots : fillBreedingPlots;
    const result = edit(node.data.breeding, indexes, getInventory(), layer, current.itemId);
    if (!result) return;
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    updateNodeData(id, { breeding: result.field });
    setInventory(result.inventory);
  }

  function resize(width: number, height: number) {
    if (cropFieldLocked(id, getEdges(), getNode)) return;
    const current = getNode(id);
    if (current?.type !== "plant" || !current.data.breeding) return;
    const next = resizeBreedingField(current.data.breeding, width, height);
    if (!next) {
      const error = validBreedingSize(width) && validBreedingSize(height)
        ? "缩小前请先清空将移除的格子。" : `长和宽都必须是 1 至 ${MAX_BREEDING_SIZE} 的整数。`;
      setSettings((value) => value && { ...value, error });
      return;
    }
    if (guest) {
      guest({ type: "breeding-resize", id, width, height }, (ok) => {
        if (ok) setSettings(undefined);
        else setSettings((value) => value && { ...value, error: "尺寸未更改，请检查将移除的格子。" });
      });
      return;
    }
    updateNodeData(id, { breeding: next });
    setSettings(undefined);
  }

  const toggle = expanded ? "收起育种田" : "展开育种田";
  const fieldWidth = width * 64 + (width - 1) * 4 + 16 + 8;
  return <div className="cc-card base-empty-card breeding-card" style={{ width: expanded ? Math.max(244, fieldWidth) : 244 }}
    data-collapsed={!expanded ? "" : undefined}
    data-node-glance-root={expanded ? "" : undefined}
    data-selected={selected ? "" : undefined}>
    <Handle id={CROP_FIELD_TARGET} type="target" position={Position.Left} isConnectableStart={false}
      className="resource-slot-handle crop-field-target" aria-label="连接作物管理器" />
    <div className="cc-head card-drag" title={`双击${toggle}`} onDoubleClick={(event) => {
      event.stopPropagation();
      if ((event.target as HTMLElement).closest("button")) return;
      setSettings(undefined);
      setTrashEnabled(false);
      const node = getNode(id);
      if (node?.type !== "plant" || !node.data.breeding) return;
      const collapsed = !node.data.breeding.collapsed;
      if (guest) guest({ type: "breeding-collapse", id, collapsed });
      else updateNodeData(id, { breeding: { ...node.data.breeding, collapsed } });
    }}>
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <button type="button" className="cc-key nodrag" data-glyph="gear" data-menu-anchor="" aria-label="育种田设置" disabled={locked}
        aria-expanded={!!settings} onClick={(event) => {
          const anchor = anchorOf(event.currentTarget);
          setSettings((open) => open ? undefined : { anchor, width: String(width), height: String(height) });
        }} />
      <button type="button" className="cc-key nodrag" data-glyph="till" aria-label="一键耕地" title="一键耕地" disabled={locked}
        onClick={() => {
          if (cropFieldLocked(id, getEdges(), getNode)) return;
          if (guest) {
            guest({ type: "breeding-till", id });
            return;
          }
          const current = getNode(id);
          if (current?.type !== "plant" || !current.data.breeding) return;
          const breeding = tillBreedingField(current.data.breeding);
          if (breeding) updateNodeData(id, { breeding });
        }} />
      <button type="button" className="cc-key nodrag" data-glyph="seed-trash" aria-label="删除种子"
        title="删除种子：在作物层单击或按住左键拖动" aria-pressed={discarding} disabled={locked || !expanded || layer !== "crop"}
        onClick={() => setTrashEnabled((enabled) => !enabled)} />
      <CardTitle id={id}>{data.title}{locked ? " · 管理中" : ""}</CardTitle>
      {expanded && <button type="button" className="cc-key nodrag breeding-harvest" data-glyph="harvest"
        aria-label="一键收获" title={harvestError ?? "一键收获成熟作物"} disabled={locked || !field.plots.some((plot) => plot.seed?.age === 1)}
        onClick={() => {
          if (cropFieldLocked(id, getEdges(), getNode)) return;
          if (guest) { guest({ type: "breeding-harvest", id }); return; }
          const result = harvestBreedingCard(getNode(id), getInventory(), world?.read().length ?? getNodes().length);
          if (typeof result === "string") { setHarvestError(result); return; }
          if (!result) return;
          setHarvestError(undefined);
          flushSync(() => {
            setNodes((nodes) => nodes.flatMap((node) => node.id === id
              ? result.drop ? [result.node, result.drop] : [result.node] : [node]));
            setInventory(result.inventory);
          });
        }} />}
      {expanded && <button type="button" className="cc-key nodrag breeding-toggle"
        aria-label={`${layerNames[layer]}，左键下一层，右键上一层`} title={`${layerNames[layer]}，左键下一层，右键上一层`}
        onClick={() => {
          setTrashEnabled(false);
          setLayerIndex((index) => (index + 1) % BREEDING_LAYERS.length);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setTrashEnabled(false);
          setLayerIndex((index) => (index + BREEDING_LAYERS.length - 1) % BREEDING_LAYERS.length);
        }}>
        {layerIndex + 1}
      </button>}
    </div>
    {expanded && <div className="breeding-body nodrag nopan">
      <div className="breeding-grid" style={{ gridTemplateColumns: `repeat(${width}, 64px)` }}
        onPointerDown={startFill} onPointerMove={traceFill} onPointerUp={endFill}
        onPointerCancel={(event) => endFill(event, true)} onLostPointerCapture={(event) => endFill(event, true)}
        onClickCapture={(event) => {
          if (event.detail && suppressFillClick.current) { event.preventDefault(); event.stopPropagation(); }
        }}>
        {field.plots.map((plot, index) => {
          const seed = layer === "crop" ? plot.seed : undefined;
          const block = layer === "soil" ? plotSoil(plot) : layer === "subsoil" ? plot.subsoil : undefined;
          const art = seed ? cropSeedArt(seed) : block;
          const label = layer === "crop" ? seed ? cropName(seed) : plot.sticks === 2 ? "双作物架" :
            plot.sticks === 1 ? "作物架" : plot.soil ? "空作物位" : "缺少土壤" :
            block ? resourceLabel(block) : layer === "soil" ? "空土壤" : "空底土";
          return <button key={index} type="button"
          className="breeding-plot" data-double-sticks={layer === "crop" && !seed && plot.sticks === 2 ? "" : undefined}
          data-planted={seed ? "" : undefined}
          data-breeding-index={index}
          data-discard-pending={discarding && seed && pendingPlots?.has(index) ? "" : undefined}
          data-fill-pending={!discarding && pendingPlots?.has(index) &&
            (!fill.current?.reclaim || breedingReclaimId(field, index, layer) === fill.current.itemId) ? "" : undefined}
          title={seed?.age === 1 ? "空手左键取种到手上，产物进背包；右键只收获" : undefined}
          onMouseEnter={() => setHoveredPlot(seed ? index : undefined)}
          onMouseLeave={() => setHoveredPlot(undefined)}
          onClick={(event) => { event.stopPropagation(); interact(index); }}
          onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); interact(index, true); }}>
          {art && <ResourceArt resource={art} iconPixelSize={24} />}
          <strong>{label}</strong>
          {seed && <small>{seed.plain ? "" : seed.stats.join("/") + " · "}{Math.floor(seed.age * 100)}%</small>}
          {layer === "crop" && plot.fertilizer > 0 && <small>肥料 {plot.fertilizer}</small>}
          </button>;
        })}
      </div>
    </div>}
    {expanded && <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count="×1" aria-hidden
      style={{ backgroundImage: "url(/power-art/crop-breeding-field.png)" }} />}
    {settings && !locked && <MenuPortal anchor={settings.anchor} width={244} maxHeight={220} label="育种田设置" onClose={() => setSettings(undefined)}>
      <form className="breeding-settings" onSubmit={(event) => { event.preventDefault(); resize(Number(settings.width), Number(settings.height)); }}>
        <label>宽（列）<input type="number" min={1} max={MAX_BREEDING_SIZE} required value={settings.width}
          onChange={(event) => setSettings({ ...settings, width: event.target.value, error: undefined })} /></label>
        <label>长（行）<input type="number" min={1} max={MAX_BREEDING_SIZE} required value={settings.height}
          onChange={(event) => setSettings({ ...settings, height: event.target.value, error: undefined })} /></label>
        <button type="submit">应用</button>
        {settings.error && <small role="status">{settings.error}</small>}
      </form>
    </MenuPortal>}
  </div>;
}
