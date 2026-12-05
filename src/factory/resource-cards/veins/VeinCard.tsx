import { withdrawHarvest } from "../../wires/harvest-output";
import { LanGuestActions } from "../../../lan/guest-actions";
import { getInventory, heldInventoryItem, setInventory, useInventory } from "../../../inventory/store";
import { miningDevice, miningSpeed } from "./mining-devices";
import { portId } from "../../wires/model";
import { memo, useContext, useEffect, useLayoutEffect, useMemo, useState, useRef, type PointerEvent } from "react";
import { useReactFlow, useUpdateNodeInternals, type Node, type NodeProps } from "@xyflow/react";
import type { BoardNode } from "../../board/node-types";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import { loadItemResource } from "../../machines/useMachinePicture";
import { ResourceArt } from "../../../items/ResourceArt";
import { resourceLabel, type IndexedResource } from "../../../items/types";
import { LookupRow, type LookupHandlers } from "../../../recipes/browser/LookupRow";
import { ModPick } from "../../../items/chrome/ModPick";
import { initialAmounts } from "./definitions";
import { boundMining } from "./bound-vein";
import { veinStateDefinition, extractVein, remainingTotal, availableOutput, canMine, hasVeinOre, selectedVeinOre, type VeinState } from "./vein-core";
import "../../../original/clean/clean.css";
import "./vein.css";
export type VeinNode = Node<{ title: string; vein: VeinState }, "vein">;
const outputHandlers: LookupHandlers = {
  onBrowseResource: () => {},
  onHoverSlot: () => {},
  onChipMenu: (event) => {
    event.preventDefault();
    event.stopPropagation();
  },
};
export const VeinCard = memo(function VeinCard({ id, data, selected }: NodeProps<VeinNode>) {
  const { setNodes, getNode, updateNodeData } = useReactFlow<BoardNode>();
  const { inventory } = useInventory();
  const guest = useContext(LanGuestActions);
  const [upgradeMessage, setUpgradeMessage] = useState("");
  const installedAt = useRef(0);
  const device = miningDevice(data.vein.miner?.resource);
  const heldDevice = miningDevice(inventory.held?.resource);
  const installMiner = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest(".vein-miner-switch")) return;
    const held = heldInventoryItem();
    if (!held) return;
    const upgrade = miningDevice(held.resource),
      node = getNode(id);
    if (!node || node.type !== "vein" || node.data.vein.binding) return;
    if (!upgrade) {
      setUpgradeMessage("请使用采矿机或矿石钻井设备");
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    installedAt.current = Date.now();
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    if (guest) {
      guest({ type: "special-action", id, action: "upgrade" });
      return;
    }
    if (!remainingTotal(node.data.vein)) {
      setUpgradeMessage("矿脉已耗尽，未消耗物品");
      return;
    }
    const current = miningDevice(node.data.vein.miner?.resource);
    if (current && upgrade.tier <= current.tier) {
      setUpgradeMessage("需要更高等级设备，未消耗物品");
      return;
    }
    updateNodeData(id, {
      vein: {
        ...node.data.vein,
        miner: {
          resource: structuredClone(held.resource),
          progress: 0,
          enabled: node.data.vein.miner?.enabled ?? true,
        },
      },
    });
    setInventory((value) => ({
      ...value,
      held: held.count > 1 ? { ...held, count: held.count - 1 } : null,
    }));
    setUpgradeMessage(`已安装 ${upgrade.label} 设备，消耗1台`);
  };
  const updateInternals = useUpdateNodeInternals();
  const definition = useMemo(() => veinStateDefinition(data.vein), [data.vein.definitionId, data.vein.binding, data.vein.detachedOres]);
  const outputPorts = definition.ores.filter((ore) => hasVeinOre(data.vein, ore.id)).map((ore) => ore.id).join("|");
  useLayoutEffect(() => {
    updateInternals(id);
  }, [id, outputPorts, data.vein.outputId, data.vein.expanded, data.vein.miner?.resource.id, updateInternals]);
  const initial = initialAmounts(definition);
  const [pictures, setPictures] = useState<Record<string, IndexedResource>>({});
  useEffect(() => {
    let active = true;
    setPictures({});
    for (const ore of definition.ores) {
      void loadItemResource(ore.id).then(
        (resource) => {
          if (active) setPictures((current) => ({ ...current, [ore.id]: resource }));
        },
        () => {},
      );
    }
    return () => {
      active = false;
    };
  }, [definition]);
  const resource = (oreId: string): IndexedResource => {
    const index = definition.ores.findIndex((ore) => ore.id === oreId);
    return (
      pictures[oreId] || {
        id: oreId,
        kind: "item",
        displayName: definition.ores[index].name,
        recipeCount: 0,
      }
    );
  };
  const vein = data.vein,
    availableOres = definition.ores.filter((ore) => hasVeinOre(vein, ore.id)),
    outputId = selectedVeinOre(vein),
    total = remainingTotal(vein),
    cover = resource(
      vein.remaining[vein.coverId] > 0
        ? vein.coverId
        : definition.ores.find((ore) => vein.remaining[ore.id] > 0)?.id || vein.coverId,
    );
  const change = (action: (vein: VeinState) => VeinState) =>
    setNodes((nodes) =>
      nodes.map((node) =>
        node.id === id && node.type === "vein"
          ? { ...node, data: { ...node.data, vein: action(node.data.vein) } }
          : node,
      ),
    );
  const toggle = () => guest ? guest({ type: "special-action", id, action: "expand" }) : change((v) => ({ ...v, expanded: !v.expanded }));
  const output = () => {
    if (guest) return guest({ type: "special-action", id, action: "produce" });
    if (vein.binding) {
      const node = getNode(id);
      const bag = getInventory();
      if (node?.type !== "vein" || !bag.expedition) return;
      const stock = boundMining(bag.expedition);
      const next = stock.apply(node.data.vein);
      if (next !== node.data.vein) updateNodeData(id, { vein: next });
      if (stock.world !== bag.expedition) setInventory({ ...bag, expedition: stock.world });
      return;
    }
    const roll = Math.random();
    change((v) => extractVein(v, roll).vein);
  };
  return (
    <div
      className="cc-card base-empty-card vein-card"
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
      data-miner-ready={!vein.binding && heldDevice && (!device || heldDevice.tier > device.tier) ? "" : undefined}
      onPointerUpCapture={installMiner}
      onClickCapture={(event) => {
        if (Date.now() - installedAt.current < 500) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="矿脉操作"
          onClick={(e) => openCardActions(id, e.currentTarget)}
        />
        <button
          className="cc-key nodrag"
          data-glyph="gear"
          aria-label="矿脉详情"
          aria-expanded={vein.expanded}
          onClick={toggle}
        />
        <CardTitle id={id} title={definition.label}>
          {data.title}
        </CardTitle>
      </div>
      <div className="cc-pic">
        <button
          className="vein-picture-button nodrag"
          title="展开或收起矿物储量"
          aria-label="查看矿脉矿物储量"
          aria-expanded={vein.expanded}
          onClick={toggle}
        >
          <span className="cc-machine base-machine-art">
            <ResourceArt resource={cover} iconPixelSize={109} />
          </span>
        </button>
        <div className="cc-count base-machine-count vein-count" data-run={total.toLocaleString()}>
          <span>剩余矿物</span>
        </div>
      </div>
      <div className="cc-rail" data-side="output">
        <div className="vein-filter nodrag nowheel">
          <ModPick
            value={outputId || "all"}
            label="选择输出矿物"
            options={[
              { value: "all", label: "全部矿石（随机）" },
              ...availableOres.map((ore) => ({
                value: ore.id,
                label: resourceLabel(resource(ore.id)),
              })),
            ]}
            onChange={(value) =>
              guest ? guest({ type: "special-action", id, action: "output", choice: value === "all" ? null : value })
                : change((v) => ({ ...v, outputId: value === "all" ? null : value }))
            }
          />
        </div>
        {availableOres
          .filter((ore) => !outputId || outputId === ore.id)
          .map((ore) => (
            <div className="nodrag" key={ore.id}>
              <LookupRow
                side="output"
                resource={{ ...resource(ore.id), amount: 1 }}
                amount={{ text: vein.buffer[ore.id].toLocaleString() }}
                tip={`输出缓存 ${vein.buffer[ore.id]} · 矿脉剩余 ${vein.remaining[ore.id]}`}
                handleId={portId("output", ore.id)}
                keyboardBrowseOnly
                onSlotTransfer={(right) => {
                  if (guest) {
                    guest({ type: "harvest-output", id, resourceId: ore.id, right });
                    return;
                  }
                  const result = withdrawHarvest(getNode(id), resource(ore.id), getInventory(), right);
                  if (!result) return;
                  updateNodeData(id, result.node.data, { replace: true });
                  setInventory(result.inventory);
                }}
                handlers={outputHandlers}
              />
            </div>
          ))}
        <button
          className="vein-extract nodrag"
          onClick={output}
          disabled={!canMine(vein)}
          title="手动挖掘1个矿石，放入输出缓存"
        >
          挖掘
        </button>
      </div>
      <div className="vein-miner-status nodrag">
        {vein.miner && device ? (
          <>
            <span className="vein-miner-icon">
              <ResourceArt resource={vein.miner.resource} iconPixelSize={32} />
            </span>
            <div className="vein-miner-words">
              <span>{resourceLabel(vein.miner.resource)}</span>
              <span>
                {device.label} · {miningSpeed(device.tier)}/s ·{" "}
                {vein.miner.enabled === false
                  ? "设备已关闭"
                  : !total
                    ? "矿脉已耗尽"
                    : !availableOutput(vein)
                      ? "所选矿物已耗尽"
                      : !canMine(vein)
                        ? "输出缓存已满"
                        : "自动采掘"}
              </span>
              <div
                className="vein-miner-progress"
                role="progressbar"
                aria-label="采掘进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(vein.miner.progress * 100)}
              >
                <span style={{ width: `${vein.miner.progress * 100}%` }} />
              </div>
            </div>
            <button
              className="vein-miner-switch"
              aria-label={vein.miner.enabled === false ? "启动采掘设备" : "关闭采掘设备"}
              aria-pressed={vein.miner.enabled !== false}
              onClick={() =>
                guest ? guest({ type: "special-action", id, action: "toggle" }) : change((current) =>
                  current.miner
                    ? {
                        ...current,
                        miner: { ...current.miner, enabled: current.miner.enabled === false },
                      }
                    : current,
                )
              }
            >
              {vein.miner.enabled === false ? "启动" : "关闭"}
            </button>
          </>
        ) : (
          <span>手动采掘 · 从背包拖入采掘设备安装</span>
        )}
        {upgradeMessage && (
          <span className="vein-upgrade-message" role="status">
            {upgradeMessage}
          </span>
        )}
      </div>
      {vein.expanded && (
        <div className="vein-details nodrag nowheel">
          <div className="vein-details-title">
            {definition.label}
            <span>总量 {definition.total.toLocaleString()}</span>
          </div>
          {definition.ores.filter((ore) => vein.remaining[ore.id] > 0).map((ore) => (
            <button
              className="vein-detail-row"
              key={ore.id}
              title="设为矿脉封面"
              onClick={() => guest ? guest({ type: "special-action", id, action: "cover", choice: ore.id }) : change((v) => ({ ...v, coverId: ore.id }))}
            >
              <span className="vein-detail-icon">
                <ResourceArt resource={resource(ore.id)} />
              </span>
              <span>{resourceLabel(resource(ore.id))}</span>
              <span>
                {vein.remaining[ore.id].toLocaleString()}
                <small>
                  初始 {initial[ore.id].toLocaleString()} ·{" "}
                  {total ? ((vein.remaining[ore.id] / total) * 100).toFixed(2) : "0"}%
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count={total.toLocaleString()}
        data-name={data.title}
        aria-hidden
        style={
          cover.iconPath ? { backgroundImage: `url(${JSON.stringify(cover.iconPath)})` } : undefined
        }
      />
    </div>
  );
});
