import { useContext, useEffect, useLayoutEffect, useState } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory } from "../../inventory/store";
import { LanGuestActions } from "../../lan/guest-actions";
import { dimensionNames, type SpaceDimension } from "../../exploration/world/world";
import { anchorOf, MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { McFloatingTip, itemTipLines } from "../../items/nei/McTip";
import { openRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import { useBatchedNodeInternals } from "../../original/virtual/batched-node-internals";
import { isWiringConnection } from "../../original/connection-drag";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { ModPick } from "../../items/chrome/ModPick";
import { LookupRow, type LookupHandlers } from "../../recipes/browser/LookupRow";
import { CardTitle } from "../board/CardTitle";
import { openCardActions } from "../board/BoardContextMenu";
import { EnergyBar } from "../energy/EnergyBar";
import { ENERGY_SLOT } from "../energy/model";
import { portId } from "../wires/model";
import { PortHandle } from "../wires/PortHandle";
import { MachineSettings, PinnedMachineSettings } from "./MachineSettings";
import type { MachineNode } from "./MachineCard";
import { useMachinePicture } from "./useMachinePicture";
import {
  acceptsLaunchFuel, applyLaunchAction, LAUNCH_ART, LAUNCH_ENERGY_COST, LAUNCH_FUELS, LAUNCH_OPEN_MAP, LAUNCH_PAD, LAUNCH_TANK,
  launchDestinations, launchDestinationTier, launchEnergy, launchFuelKey, launchFuelResource, launchFuelOptionLabel,
  launchVolume, mountedRocketTier, type LaunchAction,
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
  const [destination, setDestination] = useState<SpaceDimension | "">("");
  const [launching, setLaunching] = useState(false);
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
  const updateInternals = useBatchedNodeInternals();
  useLayoutEffect(() => {
    // Selecting another fuel replaces the handle ID even when the card stays the same size.
    updateInternals(id);
  }, [id, key, updateInternals]);
  const stored = data.boiler?.inputs?.[key] ?? 0;
  const energy = launchEnergy(data);
  const destinations = launchDestinations(tier);
  const target = destination && destinations.includes(destination) ? destination : "";
  const volume = launchVolume(target);
  const cost = LAUNCH_ENERGY_COST;
  const fuelMatches = !!target && acceptsLaunchFuel(launchDestinationTier(target), fuel.id);
  const pins = data.pinnedSettings ?? [];
  const fuelOptions = LAUNCH_FUELS.map((value) => ({ value, label: launchFuelOptionLabel(value) }));
  const destinationLabel = (value: SpaceDimension) => `T${launchDestinationTier(value)}·${dimensionNames[value]}`;
  const fuelPick = (pinned: boolean) => <ModPick nested={!pinned} searchable label="火箭燃料"
    value={fuel.id} disabled={stored > 0} title={stored > 0 ? "请先取出当前燃料" : undefined}
    content={<span>{launchFuelOptionLabel(fuel.id)}</span>}
    options={fuelOptions} onChange={(value) => { if (value !== "rocket_fuel") act({ kind: "fuel", fuel: value }); }} />;
  const controls = [{ id: "fuel" as const, label: "火箭燃料", control: fuelPick(false), pinnedControl: fuelPick(true) }];

  function toggleFuelPin() {
    if (guest) {
      guest({ type: "machine-pin-setting", id, setting: "fuel" });
      return;
    }
    const current = getNode(id);
    if (!current) return;
    const existing = current.data.pinnedSettings ?? [];
    updateNodeData(id, { pinnedSettings: existing.includes("fuel") ?
      existing.filter((entry) => entry !== "fuel") : [...existing, "fuel"] });
  }
  const transferRocket = (right: boolean) => { if (!right) act({ kind: "rocket" }); };
  const launchProblem = !target ? "请选择目的地" : !fuelMatches ? "当前燃料等级不足以抵达此目的地" :
    stored < volume ? "燃料不足" : energy.stored < cost ? "电量不足" : "";

  function act(action: LaunchAction) {
    if (action.kind === "launch") {
      if (launching) return;
      setLaunching(true);
    }
    function finish(ok: boolean) {
      if (action.kind === "launch") setLaunching(false);
      if (action.kind === "rocket" && ok) setDestination("");
      if (action.kind === "launch" && ok) {
        window.dispatchEvent(new Event(LAUNCH_OPEN_MAP));
      }
      if (action.kind === "fluid") return;
      setNotice(ok ? "" : action.kind === "launch" ? "发射条件已变化，请检查燃料和供电。" :
        action.kind === "rocket" ? "请手持 1～8 阶火箭装入，或空手取回已安装的火箭。" :
        "请先取出当前燃料。");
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

  return <div className="cc-card rocket-launch-card" data-node-glance-root="" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)}><span className="cc-key-glyph" aria-hidden /></button>
      <button type="button" className="cc-key nodrag" data-glyph="gear" data-menu-anchor="" aria-label="发射平台设置"
        onClick={(event) => setSettings(settings ? undefined : anchorOf(event.currentTarget))}><span className="cc-key-glyph" aria-hidden /></button>
      <CardTitle id={id}>{data.title}</CardTitle>
    </div>
    <div className="rocket-launch-grid">
      <div className="machine-buffer-rows nodrag">
        <LookupRow side="input" resource={data.launchRocket ?
          { ...rocketPicture, ...data.launchRocket.resource, iconPath: data.launchRocket.resource.iconPath ?? rocketPicture?.iconPath, amount: 1 } :
          { id: "special:rocket-launch-slot", kind: "item", displayName: "火箭", recipeCount: 0, amount: 0 }}
          placeholderIcon={data.launchRocket ? undefined : <span className="cc-icon rocket-launch-slot-plus" aria-hidden>+</span>}
          amount={{ text: data.launchRocket ? "1" : "0" }} handlers={handlers} keyboardBrowseOnly onSlotTransfer={transferRocket} />
        <LookupRow side="input" resource={{ ...fuel, amount: stored }} amount={{ text: Math.floor(stored).toLocaleString(), unit: "L" }}
          tip={`缓存上限 ${LAUNCH_TANK.toLocaleString()} L`} handlers={handlers} keyboardBrowseOnly
          handleId={portId("input", key)} onSlotTransfer={(right) => act({ kind: "fluid", right })} />
      </div>
      <div className="cc-pic rocket-launch-art" onMouseMove={(event) => setArtHover({ x: event.clientX, y: event.clientY })}
        onMouseLeave={() => setArtHover(undefined)}>
        <img src={LAUNCH_ART} alt="火箭发射平台" draggable={false} />
        {picture && artHover && !browserOpen && <McFloatingTip x={artHover.x} y={artHover.y} lines={itemTipLines({ ...picture,
          name: picture.translatedName ?? picture.displayName ?? picture.id })} />}
      </div>
      <div className="rocket-launch-actions nodrag nopan">
        <button type="button" className="pn-pick-key" aria-label="选择目的地" aria-haspopup="menu"
          aria-expanded={!!destinationMenu} data-menu-anchor="" disabled={launching}
          onClick={(event) => setDestinationMenu(destinationMenu ? undefined : anchorOf(event.currentTarget))}>
          <span>{target ? destinationLabel(target) : "选择目的地"}</span><span className="pn-pick-arrow" aria-hidden />
        </button>
        <button type="button" className="machine-settings-action" disabled={!!launchProblem || launching}
          onClick={() => { if (target) act({ kind: "launch", destination: target }); }}>发射</button>
        {target && <small>{volume.toLocaleString()} L · {cost.toLocaleString()} EU</small>}
        {target && launchProblem && <small role="status">{launchProblem}</small>}
      </div>
    </div>
    {notice && <div className="rocket-launch-notice" role="status">{notice}</div>}
    <PinnedMachineSettings controls={controls} pins={pins} />
    <EnergyBar energy={energy} inputAmps={1} notes={tier ? [`每次发射需 ${cost.toLocaleString()} EU`] : undefined}>
      <PortHandle side="input" id={portId("input", ENERGY_SLOT)} />
    </EnergyBar>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count="×1"
      data-count-on-energy={true} aria-hidden style={{ backgroundImage: `url(${LAUNCH_ART})` }} />
    <span className="machine-glance-count" data-node-detail="glance" aria-hidden>×1</span>
    {destinationMenu && <MenuPortal anchor={destinationMenu} width={220} maxHeight={320}
      label="选择目的地" onClose={() => setDestinationMenu(undefined)}>
      <div className="cm-scroll rocket-launch-destinations">
        {!destinations.length && <span>请先装入火箭</span>}
        {destinations.map((value) => <button key={value} type="button" className="machine-settings-action"
          aria-pressed={target === value} onClick={() => { setDestination(value); setDestinationMenu(undefined); setNotice(""); }}>
          {`${destinationLabel(value)}·${launchVolume(value).toLocaleString("en-US")}L`}
        </button>)}
      </div>
    </MenuPortal>}
    {settings && <MachineSettings anchor={settings} onClose={() => setSettings(undefined)}
      settingsOnly pins={pins} togglePin={toggleFuelPin} controls={controls} label="发射平台设置" />}
  </div>;
}
