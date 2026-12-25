import { useContext, useEffect, useState } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { LanGuestActions } from "../../lan/guest-actions";
import { anchorOf, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { itemTipLines, McFloatingTip } from "../../items/nei/McTip";
import { openRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import { isWiringConnection } from "../../original/connection-drag";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { EnergyBar } from "../energy/EnergyBar";
import { ENERGY_SLOT } from "../energy/model";
import { PortHandle } from "../wires/PortHandle";
import { portId } from "../wires/model";
import { CLEANROOM } from "./construction/spatial";
import { CLEANROOM_ART, cleanroomCycle, cleanroomEnergy, roomCapacity, roomDimensions } from "./cleanroom";
import { MachineSettings, PinnedMachineSettings } from "./MachineSettings";
import type { MachineNode } from "./MachineCard";
import { useMachinePicture } from "./useMachinePicture";
import "./cleanroom.css";

export function CleanroomCard({ id, data, selected }: NodeProps<MachineNode>) {
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const guest = useContext(LanGuestActions);
  const [settings, setSettings] = useState<MenuAnchor>();
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const { open: browserOpen } = useRecipeBrowser();
  const art = useMachinePicture(CLEANROOM);
  const energy = cleanroomEnergy(data);
  const cycle = energy && cleanroomCycle(data, energy);
  const room = roomDimensions(data);
  const cleanness = data.cleanroom?.cleanness ?? 0;
  const paused = !!data.nonRecipePaused;
  const status = data.sharedStructureError ? "结构错误" : paused ? "已关闭" : !energy || energy.tier < 1
    ? "需要 LV 或更高等级能源仓" : !data.cleanroom?.running ? "等待供电" : cleanness < 10000 ? "正在净化" : "正在运行";
  useEffect(() => {
    if (!art || !hover || browserOpen) return;
    const browse = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
          isWiringConnection() || isEditableKeyboardTarget(event.target) || document.querySelector('[role="dialog"],[role="menu"]')) return;
      const key = event.key.toLowerCase();
      if (key !== "r" && key !== "u") return;
      event.preventDefault();
      setHover(undefined);
      openRecipeBrowser(art, key === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", browse);
    return () => window.removeEventListener("keydown", browse);
  }, [art, hover, browserOpen]);
  function toggle() {
    if (data.sharedStructureError) return;
    if (guest) guest({ type: "nonrecipe-toggle", id, paused: !paused });
    else updateNodeData(id, { nonRecipePaused: !paused, ...(paused ? {} : { cleanroom: undefined }) });
  }
  const controls = [{ id: "power" as const, label: "机器开关",
    control: <button type="button" className="machine-settings-action" disabled={!!data.sharedStructureError}
      onClick={toggle}>{paused ? "开启机器" : "关闭机器"}</button>,
  }];
  const pins = data.pinnedSettings ?? [];
  function togglePowerPin() {
    if (guest) { guest({ type: "machine-pin-setting", id, setting: "power" }); return; }
    const current = getNode(id);
    if (!current) return;
    const existing = current.data.pinnedSettings ?? [];
    updateNodeData(id, { pinnedSettings: existing.includes("power") ?
      existing.filter((setting) => setting !== "power") : [...existing, "power"] });
  }
  return <div className="cc-card base-empty-card cleanroom-card" data-node-glance-root="" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)}><span className="cc-key-glyph" aria-hidden /></button>
      <button type="button" className="cc-key nodrag" data-glyph="gear" aria-label="超净间设置" data-menu-anchor=""
        onClick={(event) => setSettings(settings ? undefined : anchorOf(event.currentTarget))}><span className="cc-key-glyph" aria-hidden /></button>
      <CardTitle id={id}>{data.title}</CardTitle>
    </div>
    <div className="cc-pic" onMouseMove={(event) => setHover({ x: event.clientX, y: event.clientY })} onMouseLeave={() => setHover(undefined)}>
      <img className="cleanroom-art" src={CLEANROOM_ART} alt="超净间控制器" draggable={false} />
      {art && hover && !browserOpen && <McFloatingTip x={hover.x} y={hover.y}
        lines={itemTipLines({ ...art, name: art.translatedName ?? art.displayName ?? art.id })} />}
      <span>{room.width} × {room.depth} × {room.height}</span>
      <span>容量 {roomCapacity(data)} 台</span>
      <span>洁净度 {cleanness / 100}%</span>
      <span role="status">{status}</span>
    </div>
    <PinnedMachineSettings controls={controls} pins={pins} />
    {energy && <EnergyBar energy={energy} inputAmps={energy.amps} recipeDraw={cycle?.eut}>
      <PortHandle side="input" id={portId("input", ENERGY_SLOT)} />
    </EnergyBar>}
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count="×1"
      data-count-on-energy={!!energy || undefined} data-cleanroom-art="" aria-hidden style={{ backgroundImage: `url(${CLEANROOM_ART})` }} />
    {energy && <span className="machine-glance-count" data-node-detail="glance" aria-hidden>×1</span>}
    {settings && <MachineSettings anchor={settings} onClose={() => setSettings(undefined)}
      settingsOnly pins={pins} togglePin={togglePowerPin} controls={controls} label="超净间设置" />}
  </div>;
}
