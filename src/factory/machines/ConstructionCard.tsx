import { BlueprintPorts } from "./BlueprintPorts";
import { ModPick } from "../../items/chrome/ModPick";
import { moltenCapacity, smelteryChoices, smelteryComponentLimit, smelteryKind, smelteryLayout, slotCount } from "../smeltery/model";
import { railcraftFirebox, railcraftLayout, RAILCRAFT_BOILER_SIZES, RAILCRAFT_PRESSURES } from "../power/railcraft-structure";
import { useDebugMode } from "../board/debug-mode";
import { useContext, useRef, useState } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { LanGuestActions } from "../../lan/guest-actions";
import { buildMachine } from "./construction/construction-actions";
import { OPEN_SPATIAL_CONSTRUCTION, structureCells, supportsSpatialBuild } from "./construction/spatial";
import {
  constructionParts,
  constructionStock,
  resolveConstructionPart,
  submittedPartCount,
} from "./construction/construction";
import type { MachineNode } from "./MachineCard";
import type { BoardNode } from "../board/node-types";
import { WATER_TANK_ART, WATER_TANK_WALL_ITEM } from "../resource-cards/water/water-core";
import { useMachinePicture } from "./useMachinePicture";
import { ConstructionPartRow } from "./construction/ConstructionPartRow";
import "./construction/construction.css";

export function ConstructionCard({ id, data, selected }: NodeProps<MachineNode>) {
  const guest = useContext(LanGuestActions);
  const { getNode, updateNode } = useReactFlow<BoardNode>();
  const { inventory } = useInventory();
  const [message, setMessage] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const submitted = useRef(false);
  const copies = data.importedCopies ?? 1;
  const railcraft = !!railcraftFirebox(data.machineItemId);
  const locked = data.pendingConstruction !== true;
  const structure = railcraft ? railcraftLayout(locked ? data.nonRecipe?.settings : choices) : undefined;
  const smeltery = smelteryKind(data.machineItemId) === "furnace"
    ? data.smeltery?.layout ?? smelteryLayout(choices) : undefined;
  const parts = constructionParts(data.machineItemId, copies, smeltery ? smelteryChoices(smeltery) : structure && {
    size: structure.size.key, pressure: structure.pressure.key,
  });
  const spatial = data.spatialBuild && structureCells(data.machineItemId, data.spatialBuild);
  const rows = parts?.map((part, index) => ({
    key: part.id,
    part: resolveConstructionPart(spatial ? { ...part, count: spatial.filter((cell) => cell.part === index).length } : part,
      data.pendingConstruction, choices[part.id]),
  })).filter(({ part }) => part.count > 0);
  const debug = useDebugMode() && !guest;
  const canSubmit = (debug && !!rows?.length) || rows?.some(
    ({ part }) =>
      submittedPartCount(data.pendingConstruction, part.id) < part.count &&
      constructionStock(inventory, part.id) > 0,
  );
  const picture = useMachinePicture(data.machineItemId);
  const picturePath = data.machineItemId === WATER_TANK_WALL_ITEM ? WATER_TANK_ART : picture?.iconPath;
  const finish = () => {
    const current = getNode(id);
    if (submitted.current || current?.type !== "machine" || !current.data.pendingConstruction) return;
    if (guest) {
      guest({ type: "construction", id, choices });
      return;
    }
    const next = buildMachine(current, getInventory(), choices, debug);
    if (typeof next === "string") {
      setMessage(next);
      return;
    }
    submitted.current = next.complete;
    updateNode(id, next.node);
    setInventory(next.inventory);
    setMessage(next.complete ? "" : "已提交材料");
  };
  return (
    <div
      className="cc-card base-empty-card construction-card"
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
    >
      <BlueprintPorts data={data} />
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="卡片操作"
          onClick={(event) => openCardActions(id, event.currentTarget)}
        />
        <CardTitle id={id}>{data.title} · 待搭建{copies > 1 ? ` ×${copies}` : ""}</CardTitle>
      </div>
      <div className="construction-body nodrag">
        {structure && <div className="railcraft-construction-options">
          <label>锅炉规格</label>
          <ModPick label="锅炉规格" value={structure.size.key} disabled={locked}
            options={RAILCRAFT_BOILER_SIZES.map((size) => ({ value: size.key, label: size.label }))}
            onChange={(size) => setChoices((previous) => ({ ...previous, size }))} />
          <label>罐体类型</label>
          <ModPick label="罐体类型" value={structure.pressure.key} disabled={locked}
            options={RAILCRAFT_PRESSURES.map((pressure) => ({ value: pressure.key, label: pressure.label }))}
            onChange={(pressure) => setChoices((previous) => ({ ...previous, pressure }))} />
          <span>蒸汽缓存</span>
          <span>{structure.steamCapacity.toLocaleString()} L</span>
        </div>}
        {smeltery && <div className="railcraft-construction-options">
          {([["width", "内宽", 5], ["length", "内长", 5], ["height", "有效层数", 16],
            ["drains", "排液口", Math.min(smelteryComponentLimit(smeltery.width, smeltery.length), smelteryComponentLimit(smeltery.width, smeltery.length) * smeltery.height - 1) - smeltery.tanks],
            ["tanks", "储罐", Math.min(smelteryComponentLimit(smeltery.width, smeltery.length), smelteryComponentLimit(smeltery.width, smeltery.length) * smeltery.height - 1) - smeltery.drains]] as const)
            .map(([key, label, max]) => <label key={key}>{label}
              <input type="number" min={1} max={max} value={smeltery[key]} disabled={locked}
                onChange={(event) => setChoices((previous) => ({ ...previous, ...smelteryChoices(smeltery), [key]: event.target.value }))} />
            </label>)}
          <span>熔炼槽 {slotCount(smeltery)}</span><span>熔液 {moltenCapacity(smeltery).toLocaleString()} L</span>
        </div>}
        {rows ? (
          <>
            <div className="construction-list">
              <div className="construction-row">
                <strong>所需部件</strong>
                <span>背包 / 剩余需求</span>
              </div>
              {rows.map(({ key, part }) => (
                <ConstructionPartRow
                  key={key}
                  {...part}
                  owned={constructionStock(inventory, part.id)}
                  remaining={part.count - submittedPartCount(data.pendingConstruction, part.id)}
                  onSelect={(id) => setChoices((previous) => ({ ...previous, [key]: id }))}
                />
              ))}
            </div>
            <div className="construction-footer">
              {message && <small role="status">{message}</small>}
              {supportsSpatialBuild(data.machineItemId) && copies === 1 &&
                <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SPATIAL_CONSTRUCTION, { detail: id }))}>三维搭建</button>}
              {!data.spatialBuild && <button type="button" disabled={!canSubmit} onClick={finish}>
                提交搭建
              </button>}
            </div>
          </>
        ) : (
          <p>搭建清单未配置</p>
        )}
      </div>
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count={copies > 1 ? `待搭建 ×${copies}` : "待搭建"}
        data-name={data.title}
        style={
          picturePath
            ? { backgroundImage: `url(${JSON.stringify(picturePath)})` }
            : undefined
        }
      />
    </div>
  );
}
