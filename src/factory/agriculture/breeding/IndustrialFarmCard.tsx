import { MachineSettingRow, PinnedMachineSettings, type MachineSetting } from "../../machines/MachineSettings";
import { chineseResourceName } from "../../../localization/resource-names";
import { useBatchedNodeInternals } from "../../../original/virtual/batched-node-internals";
import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import { formatStoredLitres } from "../../../items/fluid-amount";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { useContext, useLayoutEffect, useState } from "react";
import { openCardActions } from "../../board/BoardContextMenu";
import { useDebugMode } from "../../board/debug-mode";
import { CardTitle } from "../../board/CardTitle";
import { displayPower, displayRate, useBoardDisplay } from "../../board/display-settings";
import type { BoardNode } from "../../board/node-types";
import { EnergyBar } from "../../energy/EnergyBar";
import { useMachinePicture } from "../../machines/useMachinePicture";
import { EnergyControls } from "../../energy/EnergyControls";
import { ENERGY_SLOT, TIER_NAMES } from "../../energy/model";
import { getInventory, setInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import { LookupRow, type LookupHandlers } from "../../../recipes/browser/LookupRow";
import { browseWithinRecipeBrowser } from "../../../recipes/browser/browser-state";
import { ResourceArt } from "../../../items/ResourceArt";
import { MenuPortal, anchorOf, type MenuAnchor } from "../../../items/board-menu/MenuPortal";
import { ModPick } from "../../../items/chrome/ModPick";
import { portId, type Wire } from "../../wires/model";
import { PortHandle } from "../../wires/PortHandle";
import { withdrawHarvest } from "../../wires/harvest-output";
import type { PlantNode } from "../PlantCard";
import { CROP_SUPPLIES } from "./crop-manager";
import { cropProduct } from "./harvest";
import { cropsNhSeedForCrop } from "./seed-resources";
import {
  FARM_CYCLE, FARM_MODES, FARM_UNITS, FARM_SEED_PORT, FARM_SUBSOIL_PORT, INDUSTRIAL_FARM_ART, INDUSTRIAL_FARM_ITEM,
  editIndustrialFarm, farmCapacity, farmCycle, farmFluid, farmInputCount, farmParts, farmPower, farmRates, farmUnitLabels,
  type FarmAction, type IndustrialFarm,
} from "./industrial-farm";
import "./industrial-farm.css";
import "../../power/source-settings.css";

const handlers: LookupHandlers = { onBrowseResource: browseWithinRecipeBrowser, onChipMenu: () => {}, onHoverSlot: () => {} };
const modes = { input: "输入", farm: "农场", output: "输出" };
const modeOptions = FARM_MODES.map((value) => ({ value, label: modes[value] }));
const labels = { seed: "种子", subsoil: "底土", module1: "环境模块 1", module2: "环境模块 2" };
const seedPlaceholder = cropsNhSeedForCrop("cropsnh:wheat")!;
const subsoilPlaceholder = {
  kind: "item", id: "minecraft:diamond_block", recipeCount: 0,
  iconPath: "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/block_of_diamond-c2fcf9f7b1d0.png",
};

export function IndustrialFarmCard({ id, data, selected }: NodeProps<PlantNode>) {
  const transferFluid = useCardFluidSlot(id);
  const farm = data.industrialFarm!;
  const guest = useContext(LanGuestActions);
  const canTunePower = useDebugMode() && !guest;
  const { getNode, updateNodeData } = useReactFlow<BoardNode, Wire>();
  const updateInternals = useBatchedNodeInternals();
  const [settings, setSettings] = useState<MenuAnchor>();
  const [notice, setNotice] = useState("");
  const { showCounts, rateUnit, powerUnit } = useBoardDisplay();
  const fluidPorts = CROP_SUPPLIES.filter(key => farmFluid(farm, key));
  const ports = [...Object.keys(farm.outputs), ...fluidPorts].join("|");
  useLayoutEffect(() => updateInternals(id), [farm.built, farm.modePinned, farm.clearFluidPinned, farm.units.environmentalenhancementunit, id, ports, updateInternals]);
  const environmentSlots = farm.units.environmentalenhancementunit;
  const blankModuleId = "cropsnh:environmentalmodule";
  const blankModule = useMachinePicture(farm.built && environmentSlots > 0 ? blankModuleId : null);
  const power = farmPower(farm);
  const energy = { tier: power.tier, amps: power.amps, stored: power.stored };
  const cycle = farmCycle(farm);
  const status = cycle.problem || (!farm.stored ? "等待供电" : "正在种植");
  const powerReading = displayPower(power.draw, powerUnit, power.tier);
  const rates = showCounts || !cycle.outputs ? [] : farmRates(farm, Object.keys(cycle.fluids).some((id) => id.includes("fertilizer")));

  function act(edit: FarmAction, error = "") {
    setNotice("");
    if (guest) {
      guest({ type: "industrial-farm", id, edit }, (accepted) => { if (!accepted) setNotice(error); });
      return;
    }
    const node = getNode(id);
    if (node?.type !== "plant" || !node.data.industrialFarm) return;
    const bag = getInventory();
    const result = editIndustrialFarm(node.data.industrialFarm, bag, edit);
    if (!result) { setNotice(error); return; }
    updateNodeData(id, { industrialFarm: result.farm });
    if (result.inventory !== bag) {
      window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
      setInventory(result.inventory);
    }
  }

  function take(key: string, right: boolean) {
    if (guest) { guest({ type: "harvest-output", id, resourceId: key, right }); return; }
    const resource = cropProduct(key);
    const result = resource && withdrawHarvest(getNode(id), resource, getInventory(), right);
    if (!result) return;
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    updateNodeData(id, result.node.data, { replace: true });
    setInventory(result.inventory);
  }

  const modeSetting: MachineSetting<"farm-mode"> = {
    id: "farm-mode",
    label: "模式",
    control: <ModPick nested label="模式" options={modeOptions} value={farm.mode}
      onChange={mode => act({ action: "mode", mode })} />,
    pinnedControl: <ModPick label="农场模式" options={modeOptions} value={farm.mode}
      content={`模式 · ${modes[farm.mode]}`} onChange={mode => act({ action: "mode", mode })} />,
  };

  const clearFluidSetting: MachineSetting<"clear-fluid"> = {
    id: "clear-fluid",
    label: "清空流体",
    control: <button type="button" className="machine-settings-action"
      title="丢弃输入槽内缓存的全部流体" onClick={() => act({ action: "clear-fluid-input" })}>
      <span className="machine-action-full">清空流体</span><span className="machine-action-value">清空</span>
    </button>,
  };
  const pinnedSettings: Array<"farm-mode" | "clear-fluid"> = [];
  if (farm.modePinned) pinnedSettings.push("farm-mode");
  if (farm.clearFluidPinned) pinnedSettings.push("clear-fluid");

  function inventorySlot(slot: keyof typeof labels, stack: IndustrialFarm["seed"]) {
    const handle = slot === "seed" ? FARM_SEED_PORT : slot === "subsoil" ? FARM_SUBSOIL_PORT : undefined;
    const placeholder = slot === "seed" ? seedPlaceholder : slot === "subsoil" ? subsoilPlaceholder : blankModule;
    const resource = stack ? { ...stack.resource, amount: 1,
      translatedName: stack.resource.translatedName ?? chineseResourceName(stack.resource) } :
      { id: handle ?? blankModuleId, translatedName: labels[slot], kind: "item" as const, amount: 1, recipeCount: 0 };
    const interact = (right: boolean) => act({ action: "slot", slot, right }, "当前模式或物品不匹配");
    return <LookupRow side="input" resource={resource} amount={{ text: String(stack?.count ?? 0) }}
      tip={slot === "seed" && stack && farm.mode === "output" ? "取出最后一粒种子会清空产物缓存" : labels[slot]}
      handleId={handle ? portId("input", handle) : undefined}
      placeholderIcon={!stack ? (
        <span className="cc-icon recipe-resource-art industrial-farm-slot-ghost" aria-hidden="true">
          {placeholder && <ResourceArt resource={placeholder} />}
        </span>
      ) : undefined}
      keyboardBrowseOnly handlers={handlers} onSlotTransfer={interact} />;
  }

  return <div className="cc-card base-empty-card industrial-farm-card" data-node-glance-root="" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <button type="button" className="cc-key nodrag" data-glyph="gear" aria-label="工业农场设置"
        onClick={(event) => { const anchor = anchorOf(event.currentTarget); setSettings((open) => open ? undefined : anchor); }} />
      <CardTitle id={id}>{data.title}</CardTitle>
      {farm.built && <EnergyControls data={{ title: data.title, machineItemId: INDUSTRIAL_FARM_ITEM }}
        energy={energy} inputAmps={power.amps} activeDraw={{ eut: power.draw, batches: 1 }} tierRange={[0, 13]}
        onTune={canTunePower ? (part, value) => act({ action: "tune-power", part, value }) : undefined} />}
    </div>
    {!farm.built ? <div className="industrial-farm-construction nodrag nopan">
      <label>苗床 <select value={farm.tier} disabled={!!farm.submitted} onChange={(event) => act({ action: "configure", settings: {
        tier: Number(event.target.value), energyTier: farm.energyTier, units: Object.fromEntries(FARM_UNITS.map((key) => [key, 0])) as IndustrialFarm["units"],
      } })}>{TIER_NAMES.slice(2, 14).map((tier, index) => <option key={tier} value={index + 2}>{tier}</option>)}</select></label>
      <label>能源仓 <select value={farm.energyTier} disabled={!!farm.submitted} onChange={(event) => act({ action: "configure", settings: {
        tier: farm.tier, energyTier: Number(event.target.value), units: farm.units,
      } })}>{TIER_NAMES.slice(2, 14).map((tier, index) => <option key={tier} value={index + 2}>{tier}</option>)}</select></label>
      {FARM_UNITS.map((key) => <label key={key}>{farmUnitLabels[key]} <select value={farm.units[key]} disabled={!!farm.submitted}
        onChange={(event) => act({ action: "configure", settings: {
          tier: farm.tier, energyTier: farm.energyTier, units: { ...farm.units, [key]: Number(event.target.value) },
        } }, "升级位置不足，或当前苗床不支持该组合")}>
        {Array.from({ length: farm.tier }, (_, count) => <option key={count} value={count}>{count}</option>)}
      </select></label>)}
      {farmParts(farm).map((part) => <div key={part.id}>
        {farm.submitted?.[part.id] === part.count ? "✓ " : ""}{part.label} ×{part.count}
      </div>)}
      <button type="button" onClick={() => act({ action: "build" }, "背包没有可提交的搭建材料")}>提交搭建</button>
    </div> : <>
      <div className="cc-rail" data-side="input">
        {inventorySlot("seed", farm.seed)}
        {inventorySlot("subsoil", farm.subsoil)}
        {fluidPorts.map((key) => <LookupRow key={key} side="input" resource={farmFluid(farm, key)!}
          amount={{ text: formatStoredLitres(farmInputCount(farm, key)), unit: "L" }}
          handleId={portId("input", key)} keyboardBrowseOnly handlers={handlers}
          onSlotTransfer={(right) => transferFluid("inputs", key, right)} />)}
      </div>
      <div className="cc-pic" data-environment-slots={environmentSlots > 0 ? "" : undefined}>
        {environmentSlots > 0 && <div className="industrial-farm-environment nodrag nopan">
          {inventorySlot("module1", farm.modules[0])}
          {environmentSlots > 1 && inventorySlot("module2", farm.modules[1])}
        </div>}
        <img className="cc-art" src={INDUSTRIAL_FARM_ART} alt="" draggable={false} />
        <small>{farm.seed?.count ?? 0} / {farmCapacity(farm.tier)}</small>
        <progress value={farm.elapsed} max={FARM_CYCLE} aria-label="生产进度" />
        <small>{status}</small>
      </div>
      <div className="cc-rail" data-side="output">
        {Object.entries(farm.outputs).map(([key, slot]) => <LookupRow key={key} side="output"
          resource={{ ...cropProduct(key)!, amount: 1 }}
          amount={showCounts ? { text: slot.count.toLocaleString() } :
            displayRate((rates.find((entry) => entry.id === key)?.amount ?? 0) / FARM_CYCLE, rateUnit)}
          handleId={portId("output", key)} keyboardBrowseOnly handlers={handlers}
          onSlotTransfer={showCounts ? (right) => take(key, right) : undefined} />)}
      </div>
      <PinnedMachineSettings controls={[modeSetting, clearFluidSetting]} pins={pinnedSettings} />
      <EnergyBar energy={energy} capacity={power.capacity} inputAmps={power.amps}>
        <PortHandle side="input" id={portId("input", ENERGY_SLOT)} />
      </EnergyBar>
    </>}
    {notice && <div className="industrial-farm-note" role="status">{notice}</div>}
    {settings && <MenuPortal anchor={settings} width={590} maxHeight={320} label="工业农场设置"
      onClose={() => setSettings(undefined)} className="source-settings machine-settings-sheet" keepOpenOn="[data-cm-child]">
      <div className="source-setting-columns">
        <section className="source-setting-column">
          <h3>设置</h3>
          {farm.built && <MachineSettingRow setting={modeSetting} pinned={!!farm.modePinned}
            onTogglePin={() => act({ action: "pin-mode", pinned: !farm.modePinned })} />}
          {farm.built && <MachineSettingRow setting={clearFluidSetting} pinned={!!farm.clearFluidPinned}
            onTogglePin={() => act({ action: "pin-clear-fluid", pinned: !farm.clearFluidPinned })} />}
        </section>
        <section className="source-setting-column source-setting-working">
          <h3>运行数据</h3>
          <div className="source-setting-fact"><span>运行状态</span><b>{status}</b></div>
          <div className="source-setting-fact"><span>苗床规格</span><b>{TIER_NAMES[farm.tier]} · {farm.tier - 1} 段</b></div>
          <div className="source-setting-fact"><span>种子容量</span><b>{farm.seed?.count ?? 0} / {farmCapacity(farm.tier)}</b></div>
          <div className="source-setting-fact"><span>额定功率</span><b>{powerReading.text} {powerReading.unit}</b></div>
          <div className="source-setting-fact"><span>超频次数</span><b>{power.overclocks}</b></div>
        </section>
      </div>
    </MenuPortal>}
    <div className="cc-glance" data-node-detail="glance" data-count="×1" data-count-on-energy={farm.built || undefined} data-name={data.title} aria-hidden
      style={{ backgroundImage: "url(" + INDUSTRIAL_FARM_ART + ")" }} />
    {farm.built && <span className="machine-glance-count" data-node-detail="glance" aria-hidden>×1</span>}
  </div>;
}
