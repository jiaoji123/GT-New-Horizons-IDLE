import { commitSharedSiteEdits, planSharedSiteEdits, type SharedSiteEdit } from "./shared-site-editor";
import { editableSharedSite } from "./spatial";
import { useDebugMode } from "../../board/debug-mode";
import { INDUSTRIAL_FARM_ITEM } from "../../agriculture/breeding/industrial-farm";
import { CleanroomDimensions } from "./CleanroomDimensions";
import { hatchDefinition } from "./hatch-data";
import { sharedHatchLabels } from "./shared-hatches";
import { lazy, Suspense, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { getInventory, setInventory, useInventorySlots } from "../../../inventory/store";
import { isEditableKeyboardTarget } from "../../../original/keyboard";
import { LanGuestActions } from "../../../lan/guest-actions";
import type { BoardMembership, BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import { EBF_ITEM, TIER_NAMES } from "../../energy/model";
import { constructionParts, constructionStock, installedVariant, hasSteamStructureTier } from "./construction";
import { swapBoardStructurePart } from "./construction-actions";
import { CLEANROOM, allowsSpatialOrientation, applyFarmSpatialAction, applySpatialAction, MACERATION_ARRAY, MACERATION_UPGRADE, spatialStructureLevels, defaultSpatialStructureTier, spatialStructureControlLabel, spatialStructureValueLabel, BRICKED_FURNACE, DISTILLATION_TOWER, NANO_FORGE, nanoCatalyst, spatialQuantityControls, spatialTierChoices, spatialCasingRole, rotateSpatialTurns, rotateSpatialVector, sharedInstalledPart, spatialNeighbors, spatialOverlap, spatialPose, spatialPosition, spatialSnapshot, structureCells,
  type SpatialAction, type SpatialBuild, type SpatialVector, type StructureCell } from "./spatial";
import type { ViewBlock } from "./StructureViewport";
import { ConstructionPartRow } from "./ConstructionPartRow";
import structureFaces from "./structure-texture-faces.json";
import structureTextures from "./structure-textures.json";
import "./construction.css";
import "./spatial.css";

const Viewport = lazy(() => import("./StructureViewport"));
type StructureMachine = MachineNode & BoardMembership;
const hatchArt: Record<string, string> = {
  fluidInput: "hatch-fluid-in", fluidOutput: "hatch-fluid-out",
  itemInput: "hatch-item-in", itemOutput: "hatch-item-out",
  maintenance: "hatch-maintenance", muffler: "hatch-muffler",
};
type BuildPart = NonNullable<ReturnType<typeof constructionParts>>[number];
type BlockFace = NonNullable<ViewBlock["overlay"]>["face"];

function outwardFaces(layout: readonly StructureCell[]) {
  const spans = [new Map<string, [number, number]>(), new Map<string, [number, number]>(),
    new Map<string, [number, number]>()];
  const lines = ({ x, y, z }: StructureCell) => [[x, y + "," + z], [y, x + "," + z], [z, x + "," + y]] as const;
  for (const cell of layout) for (const [axis, [value, key]] of lines(cell).entries()) {
    const span = spans[axis].get(key);
    if (!span) spans[axis].set(key, [value, value]);
    else { span[0] = Math.min(span[0], value); span[1] = Math.max(span[1], value); }
  }
  const priority: BlockFace[] = [2, 1, 0, 5, 4, 3];
  return (cell: StructureCell): BlockFace => {
    const axes = lines(cell);
    return priority.find(face => {
      const axis = Math.floor(face / 2);
      const [value, key] = axes[axis];
      return spans[axis].get(key)?.[face % 2 === 0 ? 1 : 0] === value;
    }) ?? 5;
  };
}

function coilArt(id?: string) {
  const metadata = Number(id?.split("@")[1] ?? 0);
  return metadata ? `coil-${metadata}` : "coil";
}

const faceVectors: SpatialVector[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function piece(cell: StructureCell, brick: boolean, state: SpatialBuild, origin: SpatialVector,
  neighbor?: "solid" | "ghost", itemId = state.cells[cell.key], tower = false, nano = false, generic = false,
  hatchSurface?: { casingId?: string; face: BlockFace }): ViewBlock {
  const [x, y, z] = spatialPosition(cell, state);
  const hatch = hatchSurface && hatchDefinition(itemId);
  const tier = hatch ? TIER_NAMES[hatch.tier]?.toLowerCase() : undefined;
  const art = hatch?.role === "energy" && tier && tier !== "max" ? "hatch-power-" + tier :
    hatch && hatchArt[hatch.role];
  const casingHatch = !!(art && hatchSurface?.casingId);
  const textureId = casingHatch ? hatchSurface?.casingId : itemId;
  const imported = textureId ? (structureFaces as Readonly<Record<string, readonly string[]>>)[textureId] : undefined;
  const overlay: ViewBlock["overlay"] = art && hatchSurface && (casingHatch || !imported) ?
    { art, face: hatchSurface.face } : cell.part === -1 && !generic && imported?.length !== 6 ?
    { art: brick ? "brick-controller" : tower ? "tower-controller" : nano ? "nano-controller" : "electric-controller", face: 5 } :
    undefined;
  if (overlay) {
    const turn = rotateSpatialVector(faceVectors[overlay.face], spatialPose(state).turns);
    overlay.face = faceVectors.findIndex((direction) => direction.every((n, i) => n === turn[i])) as typeof overlay.face;
  }
  const mapped = textureId ? (structureTextures.blocks as Readonly<Record<string, string>>)[textureId] : undefined;
  let faces: string[] | undefined;
  if (imported) {
    const [side, top, bottom] = imported;
    faces = imported.length === 6 ? [...imported] : [side, side, top, bottom, side, side];
    const turns = spatialPose(state).turns;
    const original = faces.slice();
    // Exported standalone hatches face north. Turn their own texture before the structure pose.
    const hatchTurns: SpatialVector[] = [[0, 3, 0], [0, 1, 0], [1, 0, 0], [3, 0, 0], [0, 2, 0], [0, 0, 0]];
    const nativeTurns = hatchSurface && hatch && !casingHatch ? hatchTurns[hatchSurface.face] : undefined;
    for (const [index, vector] of faceVectors.entries()) {
      const rotated = rotateSpatialVector(nativeTurns ? rotateSpatialVector(vector, nativeTurns) : vector, turns);
      const target = faceVectors.findIndex(direction => direction.every((axis, i) => axis === rotated[i]));
      if (target >= 0) faces[target] = original[index];
    }
  }
  const casing = brick ? "firebricks" : tower ? "casing-clean-stainless" :
    nano ? state.nanoTier === 4 ? "casing-nano-2" : "casing-radiant-naquadah" : "heatproof";
  return {
    key: neighbor ? "" : cell.key, x: x - origin[0], y: y - origin[1], z: z - origin[2], neighbor,
    art: mapped ?? (generic ? itemId?.startsWith("gregtech:gt.blockcasings5") ? coilArt(itemId) : "unmapped-structure" : !brick && !tower && !nano && cell.part === 1 ? coilArt(itemId) : casing),
    faces, overlay, installed: cell.part === -1 || !!state.cells[cell.key],
  };
}

export function SpatialConstructionPanel({ node, all, onClose, onStack }: {
  node: StructureMachine; all: BoardNode[]; onClose: () => void; onStack?: () => void;
}) {
  const guest = useContext(LanGuestActions);
  const debug = useDebugMode() && !guest;
  const { getNodes, getNode, setNodes, getEdges, setEdges } = useReactFlow<BoardNode>();
  const slots = useInventorySlots();
  const [layer, setLayer] = useState(-1);
  const [previewLevel, setLevel] = useState<number>();
  const [selected, setSelected] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [editNeighbors, setEditNeighbors] = useState(false);
  const [neighborEdits, setNeighborEdits] = useState<SharedSiteEdit[]>([]);
  const [neighborSite, setNeighborSite] = useState<{ owner: string; key: string }>();
  const [solidPreview, setSolidPreview] = useState(false);
  const [neighborDisplay, setNeighborDisplay] = useState<"solid" | "ghost" | "hidden">("solid");
  const [axis, setAxis] = useState(1);
  const [swapTo, setSwapTo] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [farmChanges, setFarmChanges] = useState<Extract<SpatialAction, { kind: "replace-farm-sites" }>["changes"]>([]);
  const itemId = node.data.machineItemId;
  const pending = !!node.data.pendingConstruction;
  const copies = node.data.aePatterns?.copies ?? 1;
  const brick = itemId === BRICKED_FURNACE;
  const tower = itemId === DISTILLATION_TOWER;
  const nano = itemId === NANO_FORGE;
  const state = spatialSnapshot(node);
  const steam=hasSteamStructureTier(itemId);
  const tierChoices:Record<string,string>=spatialTierChoices(itemId, state);
  const parts = constructionParts(itemId) ?? [];
  const formedFarm = !pending && itemId === INDUSTRIAL_FARM_ITEM;
  const installedLayout = structureCells(itemId, state);
  const draftBySite = new Map(farmChanges.map(change => [change.key, change]));
  const layout = installedLayout.map(site => {
    const change = draftBySite.get(site.key);
    return change ? { ...site, part: change.part } : site;
  });
  const maxLayer = Math.max(...layout.map(({ y }) => y));
  const minLayer = Math.min(...layout.map(({ y }) => y));
  const originalNeighbors = spatialNeighbors(node, all).filter(peer => !peer.data.pendingConstruction);
  const plan = neighborEdits.length ? planSharedSiteEdits(node, all, neighborEdits) : undefined;
  const previewNodes = plan && typeof plan !== "string" ? all.map(entry => plan.changed.get(entry.id) ?? entry) : all;
  const neighbors = spatialNeighbors(node, previewNodes).filter(peer => !peer.data.pendingConstruction);
  const editablePeers = pending ? originalNeighbors : [node, ...originalNeighbors];
  const originalPeer = editablePeers.find(peer => peer.id === neighborSite?.owner);
  const editSite = originalPeer && neighborSite && editableSharedSite(originalPeer, neighborSite.key);
  const editAtSite = editSite && neighborEdits.find(edit => {
    const peer = editablePeers.find(entry => entry.id === edit.owner);
    return peer && editableSharedSite(peer, edit.key)?.coordinate === editSite.coordinate;
  });
  const installedNeighborItem = editSite && editablePeers.map(peer => {
    const build = spatialSnapshot(peer);
    const site = structureCells(peer.data.machineItemId, build)
      .find(cell => spatialPosition(cell, build).join(",") === editSite.coordinate);
    return site && build.cells[site.key];
  }).find(Boolean) || "";
  const canEditNeighbors = !!state.group && editablePeers.some(peer => all.some(entry => entry.id === peer.id && entry.type === "machine"));
  const pose = spatialPose(state);
  const [viewOrigin] = useState(() => {
    const controller = installedLayout.find(cell => cell.part === -1);
    return controller ? spatialPosition(controller, state) : pose.offset;
  });
  const coilOptions = itemId === EBF_ITEM ? parts[1]?.options : undefined;
  const overlap = spatialOverlap(node, state, previewNodes, pending && previewLevel ? coilOptions?.[previewLevel - 1]?.id : undefined);
  const orientationConflict = !allowsSpatialOrientation(itemId, pose.turns);
  const hatchCandidates = orientationConflict ? [] : overlap.hatchCandidates;
  const conflict = !!overlap.blocked.size || overlap.cavityConflict || orientationConflict;
  const projectedState = plan && typeof plan !== "string" ? plan.changed.get(node.id)?.data.spatialBuild : undefined;
  const visible = { ...state, cells: { ...(projectedState?.cells ?? state.cells), ...overlap.shared } };
  const movable = pending && !!state.group && !Object.keys(state.cells).length && !state.lava?.length;
  const placedByRole = new Map(installedLayout.flatMap((cell) => visible.cells[cell.key]
    ? [[cell.part, visible.cells[cell.key]] as const] : []));
  const installedCoil = layout.map((cell) => cell.part === 1 ? state.cells[cell.key] : undefined).find(Boolean) ?? node.data.blastCoilId;
  const previewCoil = installedCoil ?? placedByRole.get(1);
  const actualLevel = Math.max(1, (coilOptions?.findIndex(({ id }) => id === previewCoil) ?? -1) + 1);
  const level = pending && installedCoil ? actualLevel : previewLevel ?? actualLevel;
  function requestedItem(part: BuildPart, role: number) {
    return tierChoices[part.id] ?? (role === 1 && coilOptions ? coilOptions?.[level - 1]?.id : choices[part.id]) ??
      (!pending && itemId === INDUSTRIAL_FARM_ITEM ? placedByRole.get(role) : undefined) ??
      node.data.installedStructure?.[part.id] ?? part.id;
  }
  const plannedItem = (part: BuildPart, role: number) => placedByRole.get(role) ?? requestedItem(part, role);
  const fillChoices = Object.fromEntries(parts.map((part, role) => [part.id, plannedItem(part, role)]));
  const drawn = new Map<string, ViewBlock>();
  const coordinate = ({ x, y, z }: ViewBlock) => [x, y, z].join(",");
  const localOutwardFace = outwardFaces(layout);
  const localSurface = (cell: StructureCell, id?: string) => {
    if (cell.part < 0 || !hatchDefinition(id)) return;
    const shell = spatialCasingRole(itemId, cell);
    return { casingId: parts[shell] && plannedItem(parts[shell], shell), face: localOutwardFace(cell) };
  };
  const view: ViewBlock[] = layout.filter((cell) => layer < 0 || cell.y === minLayer + layer).map((cell) => {
    const part = parts[cell.part];
    const selectedItem = cell.part === -1 ? itemId : draftBySite.get(cell.key)?.itemId ?? visible.cells[cell.key] ??
      (part && (cell.part === 1 && coilOptions ? requestedItem(part, cell.part) : plannedItem(part, cell.part)));
    const block = piece(cell, brick, visible, viewOrigin, undefined, selectedItem, tower, nano,
      !brick && !tower && !nano && itemId !== EBF_ITEM, localSurface(cell, selectedItem));
    block.hoverItemId = cell.part === -1 ? itemId : state.cells[cell.key];
    if (!pending || solidPreview) block.installed = true;
    block.shared = Object.hasOwn(overlap.shared, cell.key);
    block.blocked = overlap.blocked.has(cell.key) || cell.part === -1 && (orientationConflict || overlap.cavityConflict && !overlap.blocked.size);
    drawn.set(coordinate(block), block);
    return block;
  });
  function addLava(build: SpatialBuild, neighbor?: "solid" | "ghost") {
    for (const key of build.lava ?? []) {
      const y = Number(key.split(",")[1]);
      if (!neighbor && layer >= 0 && y !== minLayer + layer) continue;
      const block = piece({ key, x: 1, y, z: 1, part: 0 }, true, build, viewOrigin, neighbor, "minecraft:lava");
      if (drawn.has(coordinate(block))) continue;
      block.art = "lava";
      block.installed = true;
      view.push(block);
      drawn.set(coordinate(block), block);
    }
  }
  addLava(state);
  if (neighborDisplay !== "hidden") for (const other of neighbors) {
    const otherState = spatialSnapshot(other);
    const otherId = other.data.machineItemId;
    const otherParts = constructionParts(otherId) ?? [];
    const otherTierChoices = spatialTierChoices(otherId, otherState);
    const otherLayout = structureCells(otherId, otherState);
    const otherOutwardFace = outwardFaces(otherLayout);
    const otherPlaced = new Map<number, string>();
    for (const entry of otherLayout) {
      const installed = otherState.cells[entry.key];
      if (installed) otherPlaced.set(entry.part, installed);
    }
    const otherPart = (role: number) => {
      const id = otherParts[role]?.id;
      return id && (otherPlaced.get(role) ?? otherTierChoices[id] ?? other.data.installedStructure?.[id] ?? id);
    };
    for (const cell of otherLayout) {
      const otherItem = cell.part === -1 ? otherId : otherState.cells[cell.key] ?? otherPart(cell.part);
      const surface = cell.part >= 0 && hatchDefinition(otherItem) ? {
        casingId: otherPart(spatialCasingRole(otherId, cell)), face: otherOutwardFace(cell),
      } : undefined;
      const block = piece(cell, otherId === BRICKED_FURNACE, otherState, viewOrigin, neighborDisplay, otherItem, otherId === DISTILLATION_TOWER, otherId === NANO_FORGE,
        ![BRICKED_FURNACE, DISTILLATION_TOWER, NANO_FORGE, EBF_ITEM].includes(otherId ?? ""), surface);
      const overlapping = drawn.get(coordinate(block));
      if (overlapping) {
        overlapping.hoverItemId ??= otherItem;
        continue;
      }
      block.hoverItemId = otherItem;
      block.installed = true;
      block.key = `${other.id}:${cell.key}`;
      view.push(block);
      drawn.set(coordinate(block), block);
    }
    if (otherId === BRICKED_FURNACE) addLava(otherState, neighborDisplay);
  }
  const cell = layout.find(({ key }) => key === selected);
  const part = cell && parts[cell.part];
  const current = cell && (draftBySite.get(cell.key)?.itemId ?? visible.cells[cell.key]);
  const choice = cell && part && plannedItem(part, cell.part);
  const { eligibleRoles, removalRole, adjustable: isAdjustable, targetFor } =
    spatialQuantityControls(itemId, layout, overlap.shared, cell);
  const alternatives = cell ? eligibleRoles(cell) : [];
  function changeRole(entry: StructureCell, role: number) {
    const change = { kind: "change-site" as const, key: entry.key, part: role, itemId: plannedItem(parts[role], role) };
    if (!formedFarm) return apply(change);
    const from = installedLayout.find(site => site.key === entry.key)?.part;
    if (from === undefined) return;
    setFarmChanges(previous => {
      const rest = previous.filter(site => site.key !== entry.key);
      return role === from ? rest : [...rest, { ...change, from }];
    });
  }

  function transform(index: number, amount: number, rotate = false) {
    if (!movable) return;
    const next = { offset: [...pose.offset] as SpatialVector, turns: [...pose.turns] as SpatialVector };
    if (rotate && (tower || brick) && index !== 1) return;
    if (rotate) next.turns = rotateSpatialTurns(next.turns, index);
    else next.offset[index] += amount;
    apply({ kind: "pose", pose: next });
  }

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isEditableKeyboardTarget(event.target)) return;
      const movement = { KeyW: [2, 1], KeyS: [2, -1], KeyA: [0, 1], KeyD: [0, -1],
        Space: [1, 1], ShiftLeft: [1, -1], ShiftRight: [1, -1] };
      const step = movement[event.code as keyof typeof movement];
      if (!movable || (!step && event.code !== "KeyR")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (step) transform(step[0], step[1]);
      else if (!event.repeat) transform(axis, 1, true);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  function confirmFarmChanges() {
    if (farmChanges.length) apply({ kind: "replace-farm-sites", changes: farmChanges });
  }

  function apply(action: SpatialAction) {
    if (busy || neighborEdits.length && (action.kind === "place" || action.kind === "fill")) return;
    if (guest) {
      setBusy(true);
      guest({ type: "spatial-construction", id: node.id, action }, (ok) => {
        setBusy(false);
        if (ok && action.kind === "replace-farm-sites") setFarmChanges([]);
        setMessage(ok ? "" : "无法提交此操作");
      });
      return;
    }
    const fresh = getNode(node.id);
    if (!fresh || (fresh.type !== "machine" && fresh.type !== "plant")) return;
    const result = fresh.type === "plant"
      ? applyFarmSpatialAction(fresh, getNodes(), getInventory(), action, debug)
      : applySpatialAction(fresh, getNodes(), getInventory(), action, debug);
    if (typeof result === "string") { setMessage(result); return; }
    setNodes((nodes) => nodes.map((entry) => result.nodes.find(({ id }) => id === entry.id) ?? entry));
    setInventory(result.inventory);
    if (action.kind === "replace-farm-sites") setFarmChanges([]);
    setMessage("");
  }
  function confirmNeighborEdits() {
    if (!neighborEdits.length || busy) return;
    if (guest) {
      setBusy(true);
      guest({ type: "spatial-construction", id: node.id, action: { kind: "shared-site-edits", edits: neighborEdits } }, accepted => {
        setBusy(false);
        setMessage(accepted ? "已调整相邻结构" : "无法调整相邻结构");
        if (accepted) setNeighborEdits([]);
      });
      return;
    }
    const fresh = getNode(node.id);
    const result = fresh?.type === "machine" && commitSharedSiteEdits(fresh, getNodes(), getEdges(), getInventory(), neighborEdits, debug);
    if (!result) return;
    if (typeof result === "string") { setMessage(result); return; }
    setNodes(result.nodes);
    setEdges(result.edges);
    setInventory(result.inventory);
    setNeighborEdits([]);
    setMessage("已调整相邻结构");
  }

  function chooseViewportBlock(key: string, right: boolean) {
    if (!editNeighbors) return chooseCell(key, right);
    if (right) return;
    const local = layout.find(cell => cell.key === key);
    const point = local && spatialPosition(local, state).join(",");
    for (const peer of editablePeers) {
      if (!all.some(entry => entry.id === peer.id && entry.type === "machine")) continue;
      const build = spatialSnapshot(peer);
      const localKey = key.startsWith(peer.id + ":") ? key.slice(peer.id.length + 1) :
        point && structureCells(peer.data.machineItemId, build).find(site => spatialPosition(site, build).join(",") === point)?.key;
      if (localKey && editableSharedSite(peer, localKey)) {
        setNeighborSite({ owner: peer.id, key: localKey });
        return;
      }
    }
    setNeighborSite(undefined);
  }

  function chooseCell(key: string, right: boolean) {
    if (!key) { setSelected(""); setSwapTo(""); return; }
    if (right) { setSwapTo(selected && key !== selected ? key : ""); return; }
    setSelected(key);
    setSwapTo("");
    const held = getInventory().held;
    if (held && pending && !conflict && !visible.cells[key] && layout.some((entry) => entry.key === key && entry.part >= 0))
      apply({ kind: "place", key, itemId: held.resource.id });
  }
  function replacePart(part: BuildPart, choice: string, installedId: string) {
    const installed = installedVariant(part, formedFarm ? { [part.id]: installedId } : node.data.installedStructure, node.data.blastCoilId);
    if (!installed || installed.id === choice || busy) return;
    if (guest) {
      setBusy(true);
      guest({ type: "structure", id: node.id, key: part.id, oldId: installed.id, replacementId: choice }, (ok) => {
        setBusy(false);
        setMessage(ok ? "已更换部件" : "无法更换部件");
      });
      return;
    }
    const fresh = getNode(node.id);
    if (fresh?.type !== "machine" && fresh?.type !== "plant") return;
    const result = swapBoardStructurePart(fresh, getInventory(), getNodes(), part.id, choice,
      { id: installed.id, kind: "item", recipeCount: 0, translatedName: installed.label }, debug);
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
            <Viewport blocks={view} structureHeight={nano ? (state.nanoTier === 4 ? 86 : 48) : tower ? state.height ?? 3 : 4} selected={editNeighbors && neighborSite ? (neighborSite.owner === node.id ? neighborSite.key : `${neighborSite.owner}:${neighborSite.key}`) : selected} secondary={swapTo} onBlock={chooseViewportBlock} pickNeighbors={editNeighbors}
              previewDisplay={pending ? { solid: solidPreview, toggle: () => setSolidPreview(value => !value) } : undefined} />
          </Suspense>
          {state.group && <div className="spatial-neighbor-controls">
            <button type="button" onClick={() => setNeighborDisplay(neighborDisplay === "solid" ? "ghost" :
              neighborDisplay === "ghost" ? "hidden" : "solid")}>
              相邻机器：{{ solid: "显示", ghost: "虚化", hidden: "隐藏" }[neighborDisplay]}
            </button>
            {movable && <>
              <label>旋转轴<select aria-label="旋转轴" value={axis} onChange={(event) => {
                setAxis(Number(event.target.value));
                event.target.blur();
              }}>
                {!tower && !brick && <option value={0}>X</option>}<option value={1}>Y</option>{!tower && !brick && <option value={2}>Z</option>}
              </select></label>
              <button type="button" onClick={() => transform(axis, 1, true)}>旋转（R）</button>
              <small>WASD 平移 · 空格上升 · Shift 下降</small>
            </>}
          </div>}
          <div className="spatial-sliders">
            {itemId === CLEANROOM ? <CleanroomDimensions tier={state.structureTier ?? 1}
              disabled={!pending || !!Object.keys(state.cells).length || busy}
              onChange={tier => {
                setLayer(-1);
                setSelected("");
                setSwapTo("");
                apply({ kind: "structure-tier", tier });
              }} /> : spatialStructureLevels(itemId).length>0 ? <label><span>{spatialStructureControlLabel(itemId)} · {spatialStructureValueLabel(itemId,state.structureTier ?? defaultSpatialStructureTier(itemId))}</span>
              <input type="range" aria-label={spatialStructureControlLabel(itemId)} min={Math.min(...spatialStructureLevels(itemId))}
                max={Math.max(...spatialStructureLevels(itemId))} value={state.structureTier ?? defaultSpatialStructureTier(itemId)}
                disabled={!pending||!!Object.keys(state.cells).length||busy} onChange={event=>{setLayer(-1);setSelected("");setSwapTo("");apply({kind:"structure-tier",tier:Number(event.target.value)});}}/></label> : steam ? <label><span>结构等级 · {state.steamTier===2?"T2 钢":"T1 青铜"}</span>
              <input type="range" aria-label="蒸汽结构等级" min={1} max={2} value={state.steamTier??1} disabled={!pending||!!Object.keys(state.cells).length||busy}
                onChange={event=>apply({kind:"steam-tier",tier:Number(event.target.value)})}/></label> : nano ? <label><span>等级 · T{state.nanoTier ?? 1}</span>
              <input type="range" aria-label="纳米锻炉等级" min={1} max={4} value={state.nanoTier ?? 1}
                disabled={!pending || !!Object.keys(state.cells).length || busy}
                onChange={(event) => {
                  setLayer(-1); setSelected(""); setSwapTo("");
                  apply({ kind: "nano-tier", tier: Number(event.target.value) });
                }} /></label> : tower ? <label><span>塔高 · {state.height ?? 3} 层</span>
              <input type="range" aria-label="塔高" min={3} max={12} value={state.height ?? 3}
                disabled={!pending || !!Object.keys(state.cells).length || busy}
                onChange={(event) => {
                  setLayer(-1); setSelected(""); setSwapTo("");
                  apply({ kind: "height", height: Number(event.target.value) });
                }} /></label> : <label><span>等级 · {level}</span>
              <input type="range" aria-label="结构等级" min={1} max={coilOptions?.length ?? 1} value={level} disabled={!coilOptions || pending && !!installedCoil}
                onChange={(event) => { setLevel(Number(event.target.value)); }} /></label>}
            <label><span>层数 · {layer < 0 ? "全部" : `第 ${layer + 1} 层`}</span>
              <input type="range" aria-label="显示层数" min={-1} max={maxLayer - minLayer} value={layer}
                onChange={(event) => { setLayer(Number(event.target.value)); setSelected(""); setSwapTo(""); }} /></label>
          </div>
        </div>
        <aside>
          {canEditNeighbors && <div className="spatial-neighbor-controls">
            <button type="button" aria-pressed={editNeighbors} onClick={() => {
              setEditNeighbors(value => !value);
              if (neighborDisplay === "hidden") setNeighborDisplay("solid");
            }}>编辑相邻仓室</button>
            <button type="button" disabled={!neighborEdits.length || busy || typeof plan === "string"}
              onClick={confirmNeighborEdits}>应用仓室调整{neighborEdits.length ? ` · ${neighborEdits.length} 处` : ""}</button>
            {!!neighborEdits.length && <button type="button" disabled={busy} onClick={() => setNeighborEdits([])}>取消调整</button>}
          </div>}
          {editNeighbors && editSite && originalPeer && neighborSite && <label>
            {originalPeer.data.title} · {neighborSite.key}
            <select aria-label="相邻仓室型号" value={editAtSite?.item ?? installedNeighborItem}
              onChange={event => {
                const item = event.target.value;
                setNeighborEdits(previous => {
                  const rest = previous.filter(edit => edit !== editAtSite);
                  const old = editAtSite?.old ?? installedNeighborItem;
                  return item === old ? rest : [...rest, { ...neighborSite, old, item }];
                });
              }}>
              {!(editSite.choices.some(choice => choice.id === installedNeighborItem)) &&
                <option value={installedNeighborItem} disabled>选择替换部件</option>}
              {editSite.choices.map(choice => <option key={`${choice.role}:${choice.id}`} value={choice.id}>{choice.label}</option>)}
            </select>
          </label>}
          {typeof plan === "string" && <p role="status">{plan}</p>}
          {plan && typeof plan !== "string" && !!plan.changed.size && <p>确认后中断加工并关机：{[...plan.changed.values()]
            .map(peer => peer.data.title + (peer.data.sharedStructureError ? "（结构错误）" : "")).join("、")}</p>}
          <strong>{pending ? `已就位 ${Object.keys(visible.cells).length} / ${layout.length - 1}` : `结构已成型${copies > 1 ? ` · ×${copies}` : ""}`}</strong>
          {brick && <div className="spatial-neighbor-controls">
            {[1, 2].map((y) => {
              const key = `1,${y},1`;
              const filled = state.lava?.includes(key);
              return <button key={key} type="button" disabled={busy}
                onClick={() => apply({ kind: "cavity", key, fill: !filled })}>
                {y + 1} 层炉腔 · {filled ? "取岩浆" : "倒入岩浆"}
              </button>;
            })}
          </div>}
          {nano && pending && <ConstructionPartRow id={nanoCatalyst(state)} label="该等级所需纳米蜂群"
            remaining={1} owned={constructionStock({slots}, nanoCatalyst(state))} locked onSelect={() => {}} />}
          {!!hatchCandidates.length && <details>
            <summary>可匹配的共用仓室位置（{hatchCandidates.length}）</summary>
            <small>已重合的标准仓室只计一次搭建材料。</small>
            <ul>{hatchCandidates.map(({ coordinate, localKey, kind, owners }) =>
              <li key={coordinate}>
                <button type="button" onClick={() => { setSelected(localKey); setSwapTo(""); }}>
                  {sharedHatchLabels[kind]} · {coordinate}
                </button>
                <small>{owners.join("、")}</small>
              </li>)}</ul>
          </details>}
          <div className="spatial-parts" aria-label="所需部件">
            <div className="spatial-part-heading"><strong>所需部件</strong><span>背包／剩余需求</span></div>
            {parts.map((item, role) => {
              const matching = layout.filter((entry) => entry.part === role);
              const required = matching.filter((entry) => !visible.cells[entry.key]).length;
              const installed = placedByRole.get(role) ?? node.data.installedStructure?.[item.id] ?? item.id;
              const id = pending ? fillChoices[item.id] : requestedItem(item, role);
              const label = item.options?.find((option) => option.id === id)?.label ?? item.label;
              const sharedCoil = !!coilOptions && !pending && role === 1 && sharedInstalledPart(node, role, all);
              const adjustable = isAdjustable(role);
              if (!matching.length && !adjustable) return null;
              const staged = formedFarm && farmChanges.some(change => change.from === role || change.part === role);
              const add = adjustable && targetFor(role, true);
              const remove = adjustable && targetFor(role, false);
              return <div className="spatial-part" key={role}>
                <ConstructionPartRow id={id} label={label} options={item.options} locked={busy || conflict || Object.hasOwn(tierChoices, item.id) || pending && placedByRole.has(role)}
                  remaining={required * copies} owned={constructionStock({slots}, id)} total={matching.length * copies}
                  onSelect={(value) => {
                    if (role === 1 && coilOptions) {
                      setLevel(coilOptions.findIndex((option) => option.id === value) + 1);
                    } else setChoices((previous) => ({ ...previous, [item.id]: value }));
                  }} />
                <span className="spatial-quantity">
                  {adjustable && <>
                    <button type="button" aria-label={`减少${item.label}`} disabled={!remove || busy} onClick={() => remove && changeRole(remove, removalRole(remove))}>−</button>
                    <button type="button" aria-label={`增加${item.label}`} disabled={!add || busy} onClick={() => add && changeRole(add, role)}>＋</button>
                  </>}
                </span>
                {pending
                  ? <button type="button" disabled={!required || conflict || busy || !!neighborEdits.length || (!debug && !constructionStock({slots}, id))}
                    onClick={() => apply({ kind: "fill", choices: fillChoices, part: role })}>提交</button>
                  : <button type="button" disabled={busy || conflict || (!staged && (!matching.length || id === installed || Object.hasOwn(tierChoices, item.id)))}
                    onClick={() => staged ? confirmFarmChanges() : sharedCoil
                      ? apply({ kind: "upgrade-shared-coils", itemId: id }) : replacePart(item, id, installed)}>
                    {sharedCoil ? "整组换件" : "换件"}</button>}
              </div>;
            })}
          </div>
          {pending && itemId===MACERATION_ARRAY && state.structureTier===2 && <ConstructionPartRow id={MACERATION_UPGRADE}
            label="粉碎升级芯片" remaining={1} owned={constructionStock({slots},MACERATION_UPGRADE)} locked onSelect={()=>{}}/>}
          {cell && !part && <p>控制器 · {cell.key}</p>}
          {cell && part && <>
            <label>部件 · {cell.key}
              <select value={cell.part} disabled={!alternatives.length || busy || conflict}
                onChange={(event) => changeRole(cell, Number(event.target.value))}>
                {[cell.part, ...alternatives].map((index) => <option key={index} value={index}>{index === cell.part && current
                  ? parts[index].options?.find(option => option.id === current)?.label ?? parts[index].label
                  : parts[index].label}</option>)}
              </select>
            </label>
            {pending && <button type="button" disabled={!!current || !choice || conflict || busy}
              onClick={() => choice && apply({ kind: "place", key: cell.key, itemId: choice })}>{current ? "已安装" : "提交 1 个"}</button>}
            {formedFarm && (alternatives.length > 0 || draftBySite.has(cell.key)) && <button type="button" disabled={!draftBySite.has(cell.key) || busy || conflict}
              onClick={confirmFarmChanges}>换件</button>}
            {cell.zone && <button type="button" disabled={!swapTo || busy || farmChanges.length > 0}
              onClick={() => apply({ kind: "swap-sites", first: cell.key, second: swapTo })}>交换位置</button>}
          </>}
        </aside>
      </div>
      <footer>{onStack && <button type="button" disabled={busy} onClick={onStack}>堆叠模式</button>}
        <button type="button" disabled={!pending || conflict || busy || !!neighborEdits.length}
        onClick={() => apply({ kind: "fill", choices: fillChoices })}>一键提交</button></footer>
      {(conflict || message) && <p role="status">{orientationConflict ? "当前控制器朝向不符合结构规则" : conflict ? "结构与相邻机器冲突，请移动或旋转" : message}</p>}
    </section>
  </div>, document.body);
}
