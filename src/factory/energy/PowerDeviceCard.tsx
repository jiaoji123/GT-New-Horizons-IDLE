import { SourceSlotMenu, useSourceSlotMenu } from "../power/SourceSlotMenu";
import { SourceRuleHelp } from "../power/SourceRuleHelp";
import { emptyMachinePatterns } from "../../ae/crafting/machine-patterns";
import { machineStackAmount } from "../machines/machine-stacking";
import { addMachinePayment } from "../machines/machine-payments";
import { useBatchedNodeInternals } from "../../original/virtual/batched-node-internals";
import { displayRate, powerText, useBoardDisplay } from "../board/display-settings";
import { useContext, useLayoutEffect, useState, type CSSProperties } from "react";
import { LanGuestActions } from "../../lan/guest-actions";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import type { MachineNode } from "../machines/MachineCard";
import { useMachinePicture } from "../machines/useMachinePicture";
import { machineProfile } from "../machines/machine-recipes";
import { useMachineCatalog } from "../machines/useMachineCatalog";
import { openMachineRecipeBrowser } from "../../recipes/browser/browser-state";
import { heldInventoryItem, setInventory } from "../../inventory/store";
import { ResourceArt } from "../../items/ResourceArt";
import { LookupRow, type LookupHandlers } from "../../recipes/browser/LookupRow";
import { ModPick } from "../../items/chrome/ModPick";
import { MachineSettingRow } from "../machines/MachineSettings";
import { openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { portId } from "../wires/model";
import { PortHandle } from "../wires/PortHandle";
import { EnergyBar } from "./EnergyBar";
import { EnergyControls } from "./EnergyControls";
import { ENERGY_SLOT, TIER_NAMES, VOLTAGES } from "./model";
import { SMALL_LITHIUM_BATTERY, LITHIUM_CAPACITY } from "./battery-data";
import {
  defaultPowerDevice,
  deviceCapacity,
  electricInput,
  electricOutput,
  fuelDefinition,
  GENERATOR_FUELS,
  generatorFuelHandle,
  generatorReturnHandle,
  type PowerDeviceState,
} from "./power-devices";
import { transferPowerSlot } from "./power-transfer";
import "./energy.css";
import { usePowerNodeFlow } from "./network-status";
const handlers: LookupHandlers = {
  onBrowseResource: () => {},
  onHoverSlot: () => {},
  onChipMenu: (event) => {
    event.preventDefault();
    event.stopPropagation();
  },
};
export function PowerDeviceCard({ id, data, selected }: NodeProps<MachineNode>) {
  const guest = useContext(LanGuestActions);
  const sourceSlotMenu = useSourceSlotMenu<"fuel" | "empty">();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { showCounts, rateUnit, powerUnit } = useBoardDisplay();
  useMachineCatalog();
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const state = data.powerDevice ?? defaultPowerDevice(data.machineItemId!);
  const copies = data.aePatterns?.copies ?? 1;
  const fuel = fuelDefinition(state.fuelId)!;
  const picture = useMachinePicture(data.machineItemId),
    fuelArt = useMachinePicture(fuel.inputId),
    emptyArt = useMachinePicture(fuel.outputId),
    batteryArt = useMachinePicture(SMALL_LITHIUM_BATTERY);
  const updateInternals = useBatchedNodeInternals();
  useLayoutEffect(() => {
    updateInternals(id);
  }, [id, state.kind, state.fuelId, state.stepUp, updateInternals]);
  const update = (change: (old: PowerDeviceState) => PowerDeviceState) => {
    const node = getNode(id);
    if (!node) return;
    updateNodeData(id, {
      powerDevice: change(node.data.powerDevice ?? defaultPowerDevice(node.data.machineItemId!)),
    });
  };
  const transfer = (slot: "fuel" | "empty" | "battery", right: boolean) => {
    const node = getNode(id);
    if (!node) return;
    const current = node.data.powerDevice ?? defaultPowerDevice(node.data.machineItemId!),
      held = heldInventoryItem();
    if (guest) {
      guest({ type: "power-device-slot", id, slot, right });
      return;
    }
    const next = transferPowerSlot(current, held, slot, right, { fuelArt, emptyArt, batteryArt }, node.data.aePatterns?.copies);
    if (!next) return;
    updateNodeData(id, { powerDevice: next.state });
    setInventory((value) => ({ ...value, held: next.held }));
  };
  const capacity = deviceCapacity(state, copies),
    percent = capacity ? state.stored / capacity : 0;
  const flow = usePowerNodeFlow(id);
  const virtual = { ...getNode(id)!, data: { ...data, powerDevice: state } };
  const input = electricInput(virtual),
    output = electricOutput(virtual);
  const outputTier = state.kind === "transformer" ? (state.stepUp ? 2 : 1) : 1;
  const fuelRate = state.kind === "generator" && fuel?.eu ? 20 * copies / Math.ceil(fuel.eu / 32) : 0;
  return (
    <div
      className="cc-card base-empty-card power-device-card"
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
    >
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="设备操作"
          onClick={(e) => openCardActions(id, e.currentTarget)}
        />
        {state.kind !== "battery" && <button type="button" className="cc-key nodrag" data-glyph="gear"
          aria-label="机器设置" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((value) => !value)} />}
        <CardTitle id={id}>{data.title}</CardTitle>
        {state.kind === "generator"
          ? <EnergyControls data={data} energy={{ tier: outputTier, stored: state.stored }} inputAmps={1}
              tierOnly generatorOutput={VOLTAGES[outputTier]} />
          : <span className="power-device-grade">{TIER_NAMES[outputTier]} · {output?.amps ?? 0} A</span>}
      </div>
      <div className="cc-rail" data-side="input">
        {state.kind === "generator" ? (
          <>
            <LookupRow
              side="input"
              resource={{
                ...(fuelArt ?? {
                  kind: "item",
                  id: fuel.inputId,
                  displayName: fuel.inputName,
                  recipeCount: 0,
                }),
                amount: 1,
              }}
              amount={showCounts ? { text: String(state.fuelCount) } : displayRate(fuelRate, rateUnit)}
              handleId={portId("input", generatorFuelHandle)}
              onSlotTransfer={showCounts ? (right) => transfer("fuel", right) : undefined}
              onSlotContextMenu={(event) => sourceSlotMenu.open(event, "fuel")}
              keyboardBrowseOnly
              handlers={handlers}
            />
          </>
        ) : state.kind === "battery" ? (
          <LookupRow
            side="input"
            resource={{
              ...(batteryArt ?? {
                id: SMALL_LITHIUM_BATTERY,
                kind: "item",
                displayName: "小型锂电池",
                recipeCount: 0,
              }),
              tooltip: [
                ...(batteryArt?.tooltip ?? []).filter((line) => !line.includes("GT.ItemCharge")),
                `电量 ${state.stored.toLocaleString()} EU`,
              ],
              amount: 1,
            }}
            amount={{ text: state.batteryInstalled ? "1" : "0" }}
            tip={`1槽电池箱 · 小型锂电池容量 ${LITHIUM_CAPACITY.toLocaleString()} EU · 空手点击取出并保留电量`}
            onSlotTransfer={(right) => transfer("battery", right)}
            keyboardBrowseOnly
            handlers={handlers}
          />
        ) : (
          <div className="power-device-note">输入 {state.stepUp ? "LV · 5 A" : "MV · 2 A"}</div>
        )}
      </div>
      <div className="cc-pic" onClick={event => {
        if (state.kind !== "generator" || (event.target as HTMLElement).closest("button, input, select")) return;
        const node = getNode(id), held = heldInventoryItem();
        const itemId = node?.data.machineItemId;
        if (!node || !itemId || held?.resource.kind !== "item" || held.resource.id !== itemId) return;
        event.stopPropagation();
        const patterns = node.data.aePatterns ?? emptyMachinePatterns();
        const amount = machineStackAmount(held.count, patterns.copies, event.shiftKey);
        if (!amount) return;
        if (guest) { guest({ type: "machine-stack", id, bulk: event.shiftKey }); return; }
        updateNodeData(id, { aePatterns: { ...patterns, copies: patterns.copies + amount },
          paidDevices: addMachinePayment(node.data.paidDevices, itemId, amount) });
        setInventory(bag => ({ ...bag, held: amount < held.count ? { ...held, count: held.count - amount } : null }));
      }}>
        {picture && (
          <span className="cc-machine base-machine-art">
            <ResourceArt resource={picture} iconPixelSize={109} />
          </span>
        )}
        <div className="cc-count base-machine-count" data-run={"×" + copies} />
        <div className="power-device-settings nodrag nopan nowheel">
          {state.kind === "generator" && (
            <>
              <span>效率95% · 最大{powerText(32 * copies, powerUnit, outputTier)}</span>
              <span>内部保留 {512 * copies} EU</span>
              <span>燃料余能 {state.fuelRemaining.toLocaleString()} EU</span>
              <div className="furnace-progress">
                <span
                  className="furnace-progress-fill"
                  style={{
                    width: `${state.fuelTotal ? 100 * (1 - state.fuelRemaining / state.fuelTotal) : 0}%`,
                  }}
                />
              </div>
              <span>
                {!state.enabled
                  ? "设备已关闭"
                  : state.stored >= capacity
                    ? "电量缓存已满"
                    : state.fuelRemaining
                      ? "正在发电"
                      : state.emptyCount >= 64 * copies
                        ? "返还槽已满"
                        : "等待燃料"}
              </span>
            </>
          )}
          {state.kind === "battery" && (
            <span>{state.batteryInstalled ? "充放电 · 输入2 A／输出1 A" : "请装入小型锂电池"}</span>
          )}
          <span>
            输入 {powerText(flow.input, powerUnit, input?.tier)}／输出 {powerText(flow.output, powerUnit, output?.tier)}
          </span>
          {state.kind === "battery" && (
            <span>
              {flow.input >= flow.output ? "净充电" : "净放电"}{" "}
              {powerText(Math.abs(flow.input - flow.output), powerUnit, outputTier)}
            </span>
          )}
          {state.kind === "transformer" && <span>储能守恒 · 保留128 EU</span>}
        </div>
      </div>
      <div className="cc-rail" data-side="output">
        <div
          className="cc-row power-device-electric-output nodrag"
          data-side="output"
          data-port=""
          title={`${TIER_NAMES[outputTier]} ${VOLTAGES[outputTier]} V · 最大${output?.amps ?? 0} A`}
        >
          ⚡ {TIER_NAMES[outputTier]} · {output?.amps ?? 0} A
          <PortHandle side="output" id={portId("output", ENERGY_SLOT)} />
        </div>
        {state.kind === "generator" && (
          <LookupRow
            side="output"
            resource={{
              ...(emptyArt ?? {
                kind: "item",
                id: fuel.outputId,
                displayName: fuel.outputName,
                recipeCount: 0,
              }),
              amount: 1,
            }}
            amount={showCounts ? { text: String(state.emptyCount) } : displayRate(fuelRate, rateUnit)}
            handleId={portId("output", generatorReturnHandle)}
            onSlotTransfer={showCounts ? (right) => transfer("empty", right) : undefined}
            onSlotContextMenu={(event) => sourceSlotMenu.open(event, "empty")}
            keyboardBrowseOnly
            handlers={handlers}
          />
        )}
      </div>
      {state.kind === "generator" ? (
        <EnergyBar energy={{ tier: outputTier, stored: state.stored }} capacity={capacity} outputAmps={output?.amps ?? 0} />
      ) : <div
        className="cc-foot cc-row energy-bar nodrag"
        data-node-energy=""
        role="progressbar"
        aria-label="设备电量"
        aria-valuemin={0}
        aria-valuemax={Math.max(1, capacity)}
        aria-valuenow={state.stored}
        title={`${state.stored.toLocaleString()} / ${capacity.toLocaleString()} EU${input ? ` · 输入${TIER_NAMES[input.tier]} ≤${input.amps} A` : ""}`}
        style={{ "--fill": `calc((100% - 4px) * ${percent})` } as CSSProperties}
      >
        <span>
          ⚡ {state.stored.toLocaleString()} / {capacity.toLocaleString()} EU
        </span>
        <PortHandle side="input" id={portId("input", ENERGY_SLOT)} />
      </div>}
      {sourceSlotMenu.menu && <SourceSlotMenu anchor={sourceSlotMenu.menu.anchor} close={sourceSlotMenu.close}
        clear={() => {
          const slot = sourceSlotMenu.menu?.slot;
          if (!slot) return;
          if (guest) { guest({ type: "power-device-clear-slot", id, slot }); return; }
          update((old) => old.kind !== "generator" ? old : { ...old, [slot === "fuel" ? "fuelCount" : "emptyCount"]: 0 });
        }} />}
      {settingsOpen && <div className={"base-card-panel nodrag nopan nowheel" + (state.kind === "generator" ? " machine-settings-sheet" : "")}>
        {state.kind === "generator" && <>
            <h3 className="source-settings-heading">设置<SourceRuleHelp sourceId="combustion-generator"
              followUp="这张卡使用容器燃料。先选择燃料，再投入匹配的燃料容器。预留返还槽空间，切换燃料前须取空燃料和返还槽并耗完余燃。" /></h3>
            <MachineSettingRow setting={{ id: "power", label: "机器开关", control:
              <button type="button" className="machine-settings-action" onClick={() => guest
                ? guest({ type: "power-device-toggle", id, setting: "enabled" })
                : update((old) => ({ ...old, enabled: !old.enabled }))}>
                <span className="machine-action-full">{state.enabled ? "关闭机器" : "开启机器"}</span>
                <span className="machine-action-value">{state.enabled ? "关闭" : "开启"}</span>
              </button> }} />
            <div className="nodrag nopan nowheel">
              <ModPick
                value={state.fuelId}
                label="选择燃料"
                title="切换燃料前，请取空燃料及返还槽，并耗尽当前燃料余能"
                options={GENERATOR_FUELS.map((f) => ({ value: f.inputId, label: f.inputLabel }))}
                onChange={(fuelId) => guest ? guest({ type: "power-device-fuel", id, fuelId }) :
                  update((old) =>
                    old.fuelCount || old.emptyCount || old.fuelRemaining
                      ? old
                      : { ...old, fuelId, fuelTotal: 0 },
                  )
                }
              />
            </div>
            <button
              type="button"
              className="power-recipe-key nodrag"
              title="在配方浏览器里挑选发电配方（燃料）"
              onClick={() => {
                const profile = machineProfile(data.machineItemId!);
                if (profile) openMachineRecipeBrowser({ ...profile, nodeId: id });
              }}
            >
              发电配方…
            </button>
        </>}
          {state.kind === "transformer" && (
            <button onClick={() => guest ? guest({ type: "power-device-toggle", id, setting: "stepUp" })
              : update((old) => ({ ...old, stepUp: !old.stepUp }))}>
              {state.stepUp ? "升压 LV → MV" : "降压 MV → LV"}
            </button>
          )}
        <button type="button" onClick={() => setSettingsOpen(false)}>关闭设置</button>
      </div>}
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count={`${Math.floor(state.stored).toLocaleString()} EU`}
        data-name={data.title}
        style={
          picture?.iconPath
            ? { backgroundImage: `url(${JSON.stringify(picture.iconPath)})` }
            : undefined
        }
      />
    </div>
  );
}
