import { useContext, useEffect, useState } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory } from "../../inventory/store";
import { LanGuestActions } from "../../lan/guest-actions";
import { dimensionNames } from "../../exploration/world/world";
import { anchorOf, MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { McFloatingTip, itemTipLines } from "../../items/nei/McTip";
import { openRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import { isWiringConnection } from "../../original/connection-drag";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { ResourceArt } from "../../items/ResourceArt";
import { LookupRow, type LookupHandlers } from "../../recipes/browser/LookupRow";
import { CardTitle } from "../board/CardTitle";
import { openCardActions } from "../board/BoardContextMenu";
import { EnergyBar } from "../energy/EnergyBar";
import { ENERGY_SLOT } from "../energy/model";
import { portId } from "../wires/model";
import { PortHandle } from "../wires/PortHandle";
import { MachineSettings } from "./MachineSettings";
import type { MachineNode } from "./MachineCard";
import { useMachinePicture } from "./useMachinePicture";
import {
  acceptsLaunchFuel, applyLaunchAction, LAUNCH_FUELS, LAUNCH_OPEN_MAP, LAUNCH_PAD, LAUNCH_TANK,
  launchDestinations, launchEnergy, launchFuelKey, launchFuelResource, launchPower,
  launchVolume, mountedRocketTier, type LaunchAction, type LaunchFuel,
} from "./rocket-launch";
import "./rocket-launch.css";

const handlers: LookupHandlers = {
  onBrowseResource: () => {}, onHoverSlot: () => {},
  onChipMenu: (event) => { event.preventDefault(); event.stopPropagation(); },
};

export function RocketLaunchCard({ id, data, selected }: NodeProps<MachineNode>) {
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const guest = useContext(LanGuestActions);
  const [settings, setSettings] = useState<MenuAnchor>();
  const [destinationMenu, setDestinationMenu] = useState<MenuAnchor>();
  const [notice, setNotice] = useState("");
  const picture = useMachinePicture(LAUNCH_PAD);
  const [artHover, setArtHover] = useState<{ x: number; y: number }>();
  const { open: browserOpen } = useRecipeBrowser();
  const rocketPicture = useMachinePicture(data.launchRocket?.resource.id ?? null);
  useEffect(() => {
    if (!artHover || !picture || browserOpen) return;
    const browse = (event: KeyboardEvent) => {
      if (isWiringConnection() || event.defaultPrevented || event.repeat || event.isComposing ||
          event.ctrlKey || event.metaKey || event.altKey || isEditableKeyboardTarget(event.target) ||
          document.querySelector('[role="dialog"],[role="menu"]')) return;
      const key = event.key.toLowerCase();
      if (key !== "r" && key !== "u") return;
      event.preventDefault();
      setArtHover(undefined);
      openRecipeBrowser(picture, key === "r" ? "recipes" : "uses");
    };
    window.addEventListener("keydown", browse);
    return () => window.removeEventListener("keydown", browse);
  }, [artHover, picture, browserOpen]);
  const tier = mountedRocketTier(data.launchRocket);
  const fuel = launchFuelResource(data);
  const key = launchFuelKey(data);
  const stored = data.boiler?.inputs?.[key] ?? 0;
  const energy = launchEnergy(data);
  const volume = launchVolume(tier);
  const cost = launchPower(volume);
  const fuelMatches = acceptsLaunchFuel(tier, fuel.id);
  const destinations = launchDestinations(tier);

  function act(action: LaunchAction) {
    function finish(ok: boolean) {
      if (action.kind === "launch" && ok) {
        setDestinationMenu(undefined);
        window.dispatchEvent(new Event(LAUNCH_OPEN_MAP));
      }
      setNotice(ok ? "" : action.kind === "launch" ? "发射条件已变化，请检查燃料和供电。" :
        action.kind === "rocket" ? "请手持 1～8 阶火箭装入，或空手取回已安装的火箭。" :
        action.kind === "fluid" ? "请使用与所选燃料匹配的容器。" : "请先取出当前燃料。");
    }
    if (guest) {
      guest({ type: "rocket-launch", id, action }, finish);
      return;
    }
    const current = getNode(id);
    const result = current && applyLaunchAction(current, getInventory(), action);
    if (result) {
      updateNodeData(id, result.node.data);
      setInventory(result.inventory);
    }
    finish(!!result);
  }

  return <div className="cc-card rocket-launch-card" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)}><span className="cc-key-glyph" aria-hidden /></button>
      <button type="button" className="cc-key nodrag" data-glyph="gear" data-menu-anchor="" aria-label="发射平台设置"
        onClick={(event) => setSettings(settings ? undefined : anchorOf(event.currentTarget))}><span className="cc-key-glyph" aria-hidden /></button>
      <CardTitle id={id}>{data.title}</CardTitle>
    </div>
    <div className="rocket-launch-grid">
      <div className="machine-buffer-rows nodrag">
        {data.launchRocket ? <LookupRow side="input" resource={{ ...rocketPicture, ...data.launchRocket.resource, iconPath: data.launchRocket.resource.iconPath ?? rocketPicture?.iconPath, amount: 1 }}
          amount={{ text: "1" }} handlers={handlers} keyboardBrowseOnly onSlotTransfer={(right) => { if (!right) act({ kind: "rocket" }); }} /> :
          <button type="button" className="cc-row nodrag" data-side="input" onClick={() => act({ kind: "rocket" })}>＋ 火箭</button>}
        <LookupRow side="input" resource={{ ...fuel, amount: stored }} amount={{ text: Math.floor(stored).toLocaleString(), unit: "L" }}
          tip={`缓存上限 ${LAUNCH_TANK.toLocaleString()} L`} handlers={handlers} keyboardBrowseOnly
          handleId={portId("input", key)} onSlotTransfer={(right) => act({ kind: "fluid", right })} />
      </div>
      <div className="cc-pic rocket-launch-art" onMouseMove={(event) => setArtHover({ x: event.clientX, y: event.clientY })}
        onMouseLeave={() => setArtHover(undefined)}>
        {picture && <ResourceArt resource={picture} iconPixelSize={90} />}
        {picture && artHover && !browserOpen && <McFloatingTip x={artHover.x} y={artHover.y} lines={itemTipLines({ ...picture,
          name: picture.translatedName ?? picture.displayName ?? picture.id })} />}
      </div>
      <div className="nodrag">
        <button type="button" className="machine-settings-action" disabled={!destinations.length} data-menu-anchor=""
          onClick={(event) => setDestinationMenu(anchorOf(event.currentTarget))}>选择目的地</button>
        {volume > 0 && <small>{volume.toLocaleString()} L · {cost.toLocaleString()} EU</small>}
      </div>
    </div>
    {notice && <div className="rocket-launch-notice" role="status">{notice}</div>}
    <EnergyBar energy={energy} inputAmps={1} notes={tier ? [`每次发射需 ${cost.toLocaleString()} EU`] : undefined}>
      <PortHandle side="input" id={portId("input", ENERGY_SLOT)} />
    </EnergyBar>
    {settings && <MachineSettings anchor={settings} onClose={() => setSettings(undefined)}
      settingsOnly pins={[]} togglePin={() => {}} controls={[]} hideEmptyMessage label="发射平台设置"
      extraAction={<label className="rocket-launch-setting">燃料
        <select className="machine-settings-action" value={fuel.id} disabled={stored > 0}
          onChange={(event) => act({ kind: "fuel", fuel: event.target.value as LaunchFuel })}>
          {LAUNCH_FUELS.map((entry) => <option key={entry} value={entry}>
            {launchFuelResource({ ...data, launchFuel: entry }).displayName}
          </option>)}
        </select>
      </label>} />}
    {destinationMenu && <MenuPortal anchor={destinationMenu} width={232} maxHeight={340}
      label="选择目的地" onClose={() => setDestinationMenu(undefined)}>
      <div className="rocket-launch-destinations">
        {!fuelMatches && <small>当前燃料不适用于这阶火箭</small>}
        {(stored < volume || energy.stored < cost) && <small>{stored < volume ? "燃料不足 " : ""}{energy.stored < cost ? "电量不足" : ""}</small>}
        {destinations.map((dimension) => <button type="button" key={dimension} className="machine-settings-action"
          disabled={!fuelMatches || stored < volume || energy.stored < cost} onClick={() => act({ kind: "launch", destination: dimension })}>
          {dimensionNames[dimension]}
        </button>)}
      </div>
    </MenuPortal>}
  </div>;
}
