import { getInventory, setInventory } from "../../inventory/store";
import { resourceLabel } from "../../items/types";
import { bufferCapacity, changeDrawerUpgrade } from "../wires/buffer-upgrades";
import { structureStackParts } from "../machines/construction/structure-stack";
import { removableMachineCopies } from "../machines/machine-stacking";
import { canEditMachineRecipes, machineRecipeMaxTier } from "../machines/edit-machine-recipes";
import { switchEmptyDrawer } from "../smeltery/drawer-deposit";
import { isSmelteryDrawerKey } from "../smeltery/ports";
import { toggleCropManager } from "../agriculture/breeding/crop-manager";
import type { Wire } from "../wires/model";
import { defaultPowerDevice } from "../energy/power-devices";
import { useDebugMode } from "./debug-mode";
import { useReactFlow } from "@xyflow/react";
import { powerDeviceKind } from "../energy/power-devices";
import { useContext, useState } from "react";
import { LanGuestActions } from "../../lan/guest-actions";
import { CANVAS_THEMES } from "../../original/canvas-themes";
import { PATTERNS, PATTERN_LABELS, type BoardBackground } from "./background";
import type { BoardNode } from "./node-types";
import { machineProfile, isManualWorkbench } from "../machines/machine-recipes";
import { constructionParts } from "../machines/construction/construction";
import { openMachineRecipeBrowser } from "../../recipes/browser/browser-state";
import { BoardMenu, MenuRow, MenuLine } from "../../items/board-menu/BoardMenu";
import { editCardTitle } from "./CardTitle";
import { GroupMenu } from "./groups/GroupMenu";
import { AnnotationMenu } from "./annotations/AnnotationMenu";
import type { AnnotationKind } from "./annotations/annotation-node";
export type ContextTarget = { kind: "pane" | "node"; x: number; y: number; id?: string; section?: number };
// Keep original menu order; recipe replacement targets the existing machine.
export function BoardContextMenu({
  target,
  onClose,
  background,
  onBackgroundChange,
  onAdjustStructure,
  onStackStructure,
  onDuplicate,
  selectedCount,
  onConfigureTrash,
  onWithdrawMachine,
  onCreateEmptyDrawer,
  onAddAnnotation,
  onGroupSelection,
}: {
  target: ContextTarget;
  onClose: () => void;
  background: BoardBackground;
  onBackgroundChange: (value: BoardBackground) => void;
  onAdjustStructure: (id: string) => void;
  onStackStructure: (id: string) => void;
  onDuplicate: (id: string) => void;
  selectedCount: number;
  onConfigureTrash: (id: string) => void;
  onWithdrawMachine: (id: string) => void;
  onCreateEmptyDrawer: () => void;
  onAddAnnotation: (kind: AnnotationKind) => void;
  onGroupSelection: () => void;
}) {
  const [choosingBackground, setChoosingBackground] = useState(false);
  const debugMode = useDebugMode();
  const guest = useContext(LanGuestActions);
  const { getNode, getNodes, getEdges, deleteElements, setNodes, updateNodeData } = useReactFlow<BoardNode, Wire>();
  const [drawerError, setDrawerError] = useState("");
  const [cropError, setCropError] = useState("");
  const node = target.id ? getNode(target.id) : undefined;
  const annotation = node?.type === "annotation" ? node.data.annotation : undefined;
  const emptyDrawer = (node?.type === "buffer" || node?.type === "tank") && isSmelteryDrawerKey(node.data.resource.id);
  const switchedDrawer = emptyDrawer ? switchEmptyDrawer(node, getEdges()) : undefined;
  const packSelection = () => {
    onClose();
    window.dispatchEvent(new Event("fzgtnh-base:pack-selection"));
  };
  const enterPack = () => {
    if (!node) return;
    onClose();
    window.dispatchEvent(
      new CustomEvent("fzgtnh-base:enter-pack", { detail: { id: node.id } }),
    );
  };
  const unpackPack = () => {
    if (!node) return;
    onClose();
    window.dispatchEvent(
      new CustomEvent("fzgtnh-base:unpack-pack", { detail: { id: node.id } }),
    );
  };
  const profile =
    node?.type === "machine" && !node.data.rcTank && !node.data.automatic && !node.data.furnace?.autoRecipe && !isManualWorkbench(node.data.machineItemId) && !node.data.pendingConstruction && node.data.aePatterns?.mode !== "ae" && !node.data.debugPower && !powerDeviceKind(node.data.machineItemId)
      ? machineProfile(node.data.machineItemId)
      : undefined;
  const replaceRecipe = () => {
    if (node?.type !== "machine" || !profile) return;
    onClose();
    if (canEditMachineRecipes(node) && node.data.machineRecipe)
      openMachineRecipeBrowser({ nodeId: node.id, ...profile, maxTier: machineRecipeMaxTier(node),
        recipeEdit: { mode: "replace", section: target.section ?? 0, expectedRecipe: target.section ? node.data.sharedRecipes?.extra[target.section - 1]?.recipe.id : node.data.machineRecipe.recipe.id } });
    else openMachineRecipeBrowser({ nodeId: node.id, ...profile, maxTier: machineRecipeMaxTier(node) });
  };
  if (node?.type === "group-frame")
    return guest ? null : <GroupMenu group={node} x={target.x} y={target.y} onClose={onClose} />;
  if (annotation)
    return guest || annotation.kind === "text" ? null : <AnnotationMenu annotation={annotation} x={target.x} y={target.y} onClose={onClose} />;
  if (choosingBackground)
    return (
      <BoardMenu x={target.x} y={target.y} label="背景菜单" title="背景" onClose={onClose}>
        {CANVAS_THEMES.map((theme) => (
          <MenuRow
            key={theme.id}
            label={theme.name}
            swatch={theme.base}
            checked={background.theme === theme.id}
            onClick={() => {
              onBackgroundChange({ ...background, theme: theme.id });
              onClose();
            }}
          />
        ))}
        <MenuLine />
        {PATTERNS.map((pattern) => (
          <MenuRow
            key={pattern}
            label={PATTERN_LABELS[pattern]}
            checked={background.pattern === pattern}
            onClick={() => {
              onBackgroundChange({ ...background, pattern });
              onClose();
            }}
          />
        ))}
      </BoardMenu>
    );
  return (
    <BoardMenu
      x={target.x}
      y={target.y}
      label={target.kind === "pane" ? "画布菜单" : "卡片菜单"}
      onClose={onClose}
    >
      {target.kind === "pane" ? (
        <>
          {!guest && <>
            <MenuRow label="添加便签" onClick={() => { onAddAnnotation("text"); onClose(); }} />
            <MenuRow label="添加方框" onClick={() => { onAddAnnotation("box"); onClose(); }} />
            <MenuRow label="添加箭头" onClick={() => { onAddAnnotation("arrow"); onClose(); }} />
            <MenuRow label="创建分组" detail="Ctrl+G" disabled={!selectedCount} onClick={() => { onGroupSelection(); onClose(); }} />
          </>}
          <MenuLine />
          <MenuRow label="新建空容器" onClick={() => { onCreateEmptyDrawer(); onClose(); }} />
          <MenuRow label="打包所选" disabled={!selectedCount} onClick={packSelection} />
          {!guest && <MenuRow label="背景" onClick={() => setChoosingBackground(true)} />}
        </>
      ) : node?.type === "loot" ? (
        <MenuRow label="删除" danger onClick={() => {
          void deleteElements({ nodes: [{ id: node.id }] });
          onClose();
        }} />
      ) : (
        <>
          {debugMode && !guest && node && <MenuRow label="复制节点" onClick={() => { onDuplicate(node.id); onClose(); }} />}
          {node?.type === "machine" && removableMachineCopies(node) > 0 && <MenuRow label="取出堆叠机器"
            onClick={() => { onClose(); onWithdrawMachine(node.id); }} />}
          {canEditMachineRecipes(node) && <MenuRow label="添加另一个配方" disabled={(node.data.sharedRecipes?.extra.length ?? 0) >= 63}
            onClick={() => {
              onClose();
              openMachineRecipeBrowser({ nodeId: node.id, ...machineProfile(node.data.machineItemId)!,
                maxTier: machineRecipeMaxTier(node), recipeEdit: { mode: "add" } });
            }} />}
          {node?.type === "trash" && <MenuRow label="过滤设置" onClick={() => {
            onClose();
            onConfigureTrash(node.id);
          }} />}
          {node && !["buffer", "tank", "power", "loot"].includes(node.type ?? "") && <MenuRow label="重命名" onClick={() => {
            onClose();
            editCardTitle(node.id, node.data.title);
          }} />}
          {node?.type === "machine" && (node.data.nonRecipe || powerDeviceKind(node.data.machineItemId)) && (() => {
            const device = powerDeviceKind(node.data.machineItemId) ? node.data.powerDevice ?? defaultPowerDevice(node.data.machineItemId!) : undefined;
            const enabled = device ? device.enabled : !node.data.nonRecipePaused;
            return <MenuRow label={enabled ? "关闭机器" : "开启机器"} onClick={() => {
              if (device) {
                if (guest) guest({ type: "power-device-toggle", id: node.id, setting: "enabled" });
                else updateNodeData(node.id, { powerDevice: { ...device, enabled: !enabled } });
              } else if (guest) guest({ type: "nonrecipe-toggle", id: node.id, paused: enabled });
              else updateNodeData(node.id, { nonRecipePaused: enabled, powerShutdown: undefined });
              onClose();
            }} />;
          })()}
          {node?.type === "water" && <MenuRow label={node.data.water.paused ? "开启机器" : "关闭机器"} onClick={() => {
            if (guest) guest({ type: "nonrecipe-toggle", id: node.id, paused: !node.data.water.paused });
            else updateNodeData(node.id, { water: { ...node.data.water, paused: !node.data.water.paused } });
            onClose();
          }} />}
          {node?.type === "plant" && node.data.cropManager && <MenuRow
            label={cropError || (node.data.cropManager.running ? "关闭机器" : "开启机器")} onClick={() => {
              const next = toggleCropManager(getNode(node.id), getEdges(), getNode);
              if (typeof next === "string") { setCropError(next); return; }
              if (guest) guest({ type: "crop-manager-toggle", id: node.id }, (ok) => ok ? onClose() : setCropError("切换失败"));
              else { updateNodeData(node.id, { cropManager: next }); onClose(); }
            }} />}
          <MenuRow label="替换配方" disabled={!profile} onClick={replaceRecipe} />
          {node && ((node.type === "machine" && !node.data.pendingConstruction &&
            constructionParts(node.data.machineItemId)) ||
            (node.type === "plant" && node.data.industrialFarm?.structure)) && (
              <MenuRow label="调整结构" onClick={() => {
                onClose();
                onAdjustStructure(node.id);
              }} />
            )}
          {node?.type === "machine" && structureStackParts(node) && <MenuRow label="堆叠机器"
            disabled={!!node.data.structureStack} onClick={() => {
              onClose();
              onStackStructure(node.id);
            }} />}
          {node?.type === "ae" && <MenuRow
            label={node.data.ae.enabled ? "关闭AE核心" : "开启AE核心"}
            onClick={() => {
              if (guest) {
                guest({ type: "special-action", id: node.id, action: "toggle" });
                onClose();
                return;
              }
              const current = getNode(node.id);
              if (current?.type === "ae") updateNodeData(current.id, {
                ae: { ...current.data.ae, enabled: !current.data.ae.enabled },
              });
              onClose();
            }}
          />}
          {emptyDrawer && node.type === "buffer" && !node.data.drawerItem && <MenuRow
            label="切换为流体抽屉"
            disabled={!switchedDrawer}
            detail={!switchedDrawer ? "需移除连线或升级" : undefined}
            onClick={() => {
              if (guest) guest({ type: "drawer-switch-kind", id: node.id });
              else setNodes((nodes) => nodes.map((entry) => entry.id === node.id
                ? switchEmptyDrawer(entry, getEdges()) ?? entry : entry));
              onClose();
            }} />}
          {node?.type === "buffer" && <>
            <MenuRow label={drawerError || ("升级 " + (node.data.drawerUpgrades?.length ?? 0) + "/5 · 容量 " + bufferCapacity(node.data).toLocaleString())} disabled onClick={() => {}} />
            {node.data.drawerUpgrades?.map((item, index) => <MenuRow
              key={index} label={"拆下 " + resourceLabel(item)}
              onClick={() => {
                if (guest) { guest({ type: "buffer-upgrade", id: node.id, remove: index }); onClose(); return; }
                const current = getNode(node.id);
                if (current?.type !== "buffer") return;
                const result = changeDrawerUpgrade(current.data, getInventory(), false, index);
                if (typeof result === "string") setDrawerError(result);
                else if (result) {
                  updateNodeData(node.id, result.patch);
                  setInventory(result.inventory);
                  setDrawerError("");
                }
              }} />)}
          </>}
          {node?.type === "tank" && <MenuRow
            label={node.data.voidOverflow ? "溢出销毁：开启" : "溢出销毁：关闭"}
            onClick={() => {
              const enabled = !node.data.voidOverflow;
              if (guest) guest({ type: "buffer-overflow", id: node.id, enabled });
              else updateNodeData(node.id, { voidOverflow: enabled });
              onClose();
            }}
          />}
          {!guest && debugMode && (node?.type === "buffer" || node?.type === "tank") && <MenuRow
            label={node.data.debugUnlimited ? "DEBUG：关闭无限供料与接收" : "DEBUG：开启无限供料与接收"}
            onClick={() => {
              const current = getNode(node.id);
              if (current?.type === "buffer" || current?.type === "tank")
                updateNodeData(current.id, { debugUnlimited: !current.data.debugUnlimited });
              onClose();
            }}
          />}
          {node?.type === "pack" ? (
            <MenuRow label="进入内部画布" onClick={enterPack} />
          ) : (
            <MenuRow label="打包所选" disabled={!selectedCount} onClick={packSelection} />
          )}
          {node?.type === "pack" && <MenuRow label="拆包" onClick={unpackPack} />}
          <MenuLine />
          <MenuRow
            label="删除节点"
            danger
            disabled={!node}
            onClick={() => {
              if (node) void deleteElements({ nodes: [{ id: node.id }] });
              onClose();
            }}
          />
        </>
      )}
    </BoardMenu>
  );
}

export function openRecipeSectionActions(id: string, section: number, x: number, y: number) {
  window.dispatchEvent(new CustomEvent<ContextTarget>(BOARD_CONTEXT_EVENT, { detail: { kind: "node", id, section, x, y } }));
}
export const BOARD_CONTEXT_EVENT = "fzgtnh-base:board-context-menu";
export function openCardActions(id: string, element: HTMLElement) {
  const box = element.getBoundingClientRect();
  window.dispatchEvent(
    new CustomEvent<ContextTarget>(BOARD_CONTEXT_EVENT, {
      detail: { kind: "node", id, x: box.left, y: box.bottom },
    }),
  );
}
