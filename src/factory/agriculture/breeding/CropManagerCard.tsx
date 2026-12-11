import { useBatchedNodeInternals } from "../../../original/virtual/batched-node-internals";
import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import { Handle, Position, useReactFlow, useStore, type NodeProps } from "@xyflow/react";
import { useContext, useLayoutEffect, useState } from "react";
import type { BoardNode } from "../../board/node-types";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import { displayPower, displayRate, useBoardDisplay } from "../../board/display-settings";
import { useDebugMode } from "../../board/debug-mode";
import { EnergyControls } from "../../energy/EnergyControls";
import { EnergyBar } from "../../energy/EnergyBar";
import { ENERGY_SLOT } from "../../energy/model";
import { getInventory, setInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import { browseWithinRecipeBrowser } from "../../../recipes/browser/browser-state";
import { LookupRow, type LookupHandlers } from "../../../recipes/browser/LookupRow";
import { ResourceArt } from "../../../items/ResourceArt";
import { anchorOf, MenuPortal, type MenuAnchor } from "../../../items/board-menu/MenuPortal";
import { ModPick } from "../../../items/chrome/ModPick";
import { withdrawHarvest } from "../../wires/harvest-output";
import { PortHandle } from "../../wires/PortHandle";
import { portId, type Wire } from "../../wires/model";
import type { PlantNode } from "../PlantCard";
import { CROP_FIELD_SOURCE, CROP_MANAGER_ENERGY_BUFFER, CROP_SUPPLIES, CROP_SUPPLY_RESOURCES, cropManagerDevice, cropManagerDevices, cropManagerFields, cropManagerHarvestEU, cropManagerLoad, cropManagerPower, cropSupply, cropSupplyBonus, cropSupplyCapacity, cropSupplyRate, retierCropManager, setCropSupply, type CropSupply } from "./crop-manager";
import { cropProduct } from "./harvest";
import "./field.css";
import "../../power/source-settings.css";

const handlers: LookupHandlers = {
  onBrowseResource: browseWithinRecipeBrowser,
  onChipMenu: () => {},
  onHoverSlot: () => {},
};
const supplyLabels = { water: "补水", fertilizer: "施肥" };
const switches = [{ value: "off", label: "关闭" }, { value: "on", label: "开启" }];

export function CropManagerCard({ id, data, selected }: NodeProps<PlantNode>) {
  const transferFluid = useCardFluidSlot(id);
  const manager = data.cropManager!;
  const device = cropManagerDevice(manager.itemId)!;
  const guest = useContext(LanGuestActions);
  const { getNode, getEdges, updateNodeData } = useReactFlow<BoardNode, Wire>();
  const updateInternals = useBatchedNodeInternals();
  const [settings, setSettings] = useState<MenuAnchor>();
  const [tierError, setTierError] = useState("");
  const { showCounts, rateUnit, powerUnit } = useBoardDisplay();
  const debug = useDebugMode();
  const power = cropManagerPower(manager);
  const energy = { tier: power.tier, amps: power.amps, stored: power.stored };
  const draw = manager.running ? manager.draw ?? 0 : 0;
  const powerReading = displayPower(draw, powerUnit, power.tier);
  const status = !manager.running ? "已关闭" : power.stored <= 0 ? "等待供电" : "已开启";
  const load = useStore((state) => {
    const fields = cropManagerFields(id, state.edges as Wire[], (key) => state.nodeLookup.get(key)?.internals.userNode as BoardNode | undefined);
    const { used, capacity } = cropManagerLoad(manager.itemId, fields.map((entry) => entry.field));
    return `${used.toLocaleString()} / ${capacity.toLocaleString()}`;
  });
  const ports = [...Object.keys(manager.outputs), ...CROP_SUPPLIES.filter((key) => cropSupply(manager, key).enabled)].join("|");
  useLayoutEffect(() => updateInternals(id), [id, ports, updateInternals]);
  const art = { kind: "item", id: device.id, displayName: device.label, iconPath: device.art, recipeCount: 0 };
  function changeTier(tier: number) {
    const error = "无法切换等级，降级前请先消耗超出新容量的液体";
    if (guest) { guest({ type: "crop-manager-tier", id, tier }, (ok) => setTierError(ok ? "" : error)); return; }
    const next = retierCropManager(getNode(id), tier, getEdges(), getNode);
    if (next) {
      setTierError("");
      updateNodeData(id, { cropManager: next,
        title: data.title === device.label ? cropManagerDevice(next.itemId)!.label : data.title });
    } else if (tier !== power.tier) setTierError(error);
  }
  function changeSupply(key: CropSupply, enabled: boolean) {
    if (guest) { guest({ type: "crop-manager-supply", id, key, enabled }); return; }
    const node = getNode(id);
    if (node?.type === "plant" && node.data.cropManager)
      updateNodeData(id, { cropManager: setCropSupply(node.data.cropManager, key, enabled) });
  }
  return <div className="cc-card base-empty-card crop-manager-card" data-node-glance-root=""
    data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <button type="button" className="cc-key nodrag" data-glyph="gear" aria-label="机器设置" data-menu-anchor=""
        aria-expanded={!!settings} onClick={(event) => {
          const anchor = anchorOf(event.currentTarget);
          setSettings((current) => current ? undefined : anchor);
        }} />
      <span className="cc-key crop-manager-link nodrag nopan" data-glyph="sprout" title="拖到育种田卡片上连接">
        <Handle id={CROP_FIELD_SOURCE} type="source" position={Position.Left}
          isConnectableStart={!manager.running} isConnectableEnd={false}
          onClick={(event) => event.stopPropagation()}
          className="resource-slot-handle" aria-label="拖动连接育种田" />
      </span>
      <CardTitle id={id}>{data.title}</CardTitle>
      <EnergyControls data={{ title: data.title, machineItemId: manager.itemId }}
        energy={energy} inputAmps={power.amps}
        activeDraw={{ eut: draw, batches: manager.running ? 1 : 0 }} tierOnly tierRange={[1, cropManagerDevices.length]}
        onTune={debug ? (part, value) => { if (part === "tier" && value !== undefined) changeTier(value); } : undefined} />
    </div>
    <div className="cc-rail" data-side="input">
      <div className="cc-row nodrag" data-power="" data-side="input" data-port=""
        title={`${power.stored.toLocaleString(undefined, { maximumFractionDigits: 1 })} / ${power.capacity.toLocaleString()} EU · 1 A`}>
        <span className="cc-bolt" />
        <span className="cc-num" data-unit={powerReading.unit}>{powerReading.text}</span>
        <span className="cc-pname">电力</span>
        <PortHandle side="input" id={portId("input", ENERGY_SLOT)} />
      </div>
      {CROP_SUPPLIES.map((key) => {
        const slot = cropSupply(manager, key);
        if (!slot.enabled) return null;
        const capacity = cropSupplyCapacity(manager, key);
        const rate = displayRate(cropSupplyRate(manager, key), rateUnit, true);
        return <LookupRow key={key} side="input" resource={CROP_SUPPLY_RESOURCES[key]}
          amount={showCounts ? { text: Math.floor(slot.count).toLocaleString(), unit: "L" } : rate}
          tip={`输入缓存 ${Math.floor(slot.count).toLocaleString()} / ${capacity.toLocaleString()} L · 持续供给需求 ${rate.text} ${rate.unit}`}
          handleId={portId("input", key)} keyboardBrowseOnly handlers={handlers}
          onSlotTransfer={(right) => transferFluid("inputs", key, right)} />;
      })}
    </div>
    <div className="cc-pic">
      <div className="cc-machine base-machine-art"><ResourceArt resource={art} iconPixelSize={109} /></div>
      <div className="cc-count base-machine-count" data-run="×1" aria-label="机器数量 1" />
      <small title="已连接格数 / 种子槽位">{load}</small>
      <small>{status}</small>
      {tierError && <small role="status">{tierError}</small>}
    </div>
    <div className="cc-rail" data-side="output">
      {Object.entries(manager.outputs).map(([key, slot]) => {
        const resource = cropProduct(key)!;
        const rate = manager.running ? slot.rate : 0;
        return <div key={key} className="nodrag">
          <LookupRow side="output" resource={{ ...resource, amount: 1 }}
            amount={showCounts ? { text: slot.count.toLocaleString() } : displayRate(rate, rateUnit)}
            tip={`输出缓存 ${slot.count}`} handleId={portId("output", key)}
            keyboardBrowseOnly handlers={handlers} onSlotTransfer={showCounts ? (right) => {
              if (guest) { guest({ type: "harvest-output", id, resourceId: key, right }); return; }
              const result = withdrawHarvest(getNode(id), resource, getInventory(), right);
              if (!result) return;
              updateNodeData(id, result.node.data, { replace: true });
              setInventory(result.inventory);
            } : undefined} />
        </div>;
      })}
    </div>
    <EnergyBar energy={energy} capacity={power.capacity} inputAmps={power.amps}>
      <PortHandle side="input" id={portId("input", CROP_MANAGER_ENERGY_BUFFER)} />
    </EnergyBar>
    {settings && <MenuPortal anchor={settings} width={590} maxHeight={340} label="机器设置" onClose={() => setSettings(undefined)}
      className="source-settings" keepOpenOn="[data-cm-child]">
      <div className="source-setting-columns">
        <section className="source-setting-column">
          <h3>设置</h3>
          {CROP_SUPPLIES.map((key) => <div key={key} className="source-setting-tile">
            <span>{supplyLabels[key]}</span>
            <ModPick nested label={supplyLabels[key]} options={switches} value={cropSupply(manager, key).enabled ? "on" : "off"}
              onChange={(value) => changeSupply(key, value === "on")} />
          </div>)}
        </section>
        <section className="source-setting-column source-setting-working">
          <h3>运行数据</h3>
          <div className="source-setting-fact"><span>运行状态</span><b>{status}</b></div>
          <div className="source-setting-fact"><span>育种田容量</span><b>{load}</b></div>
          <div className="source-setting-fact"><span>预计收获功率</span><b>{powerReading.text} {powerReading.unit}</b></div>
          <div className="source-setting-fact"><span>收获加成</span><b>+{device.tier * 5}%</b></div>
          <div className="source-setting-fact"><span>单株收获耗电</span><b>{cropManagerHarvestEU(power.tier).toLocaleString()} EU</b></div>
          {CROP_SUPPLIES.map((key) => <div className="source-setting-fact" key={key}>
            <span>{supplyLabels[key]}养分</span><b>{cropSupplyBonus(manager, key)} / 10</b>
          </div>)}
        </section>
      </div>
    </MenuPortal>}
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} data-count="×1" aria-hidden
      style={{ backgroundImage: `url(${device.art})` }} />
  </div>;
}
