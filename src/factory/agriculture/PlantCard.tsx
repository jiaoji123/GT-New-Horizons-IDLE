import { useBatchedNodeInternals } from "../../original/virtual/batched-node-internals";
import type { MachinePayments } from "../machines/machine-payments";
import { BreedingCard } from "./breeding/BreedingCard";
import { CropManagerCard } from "./breeding/CropManagerCard";
import { IndustrialFarmCard } from "./breeding/IndustrialFarmCard";
import type { IndustrialFarm } from "./breeding/industrial-farm";
import type { CropManager } from "./breeding/crop-manager";
import type { BreedingField } from "./breeding/core";
import { withdrawHarvest } from "../wires/harvest-output";
import { LanGuestActions } from "../../lan/guest-actions";
import { memo, useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import type { BoardNode } from "../board/node-types";
import { openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { loadItemResource } from "../machines/useMachinePicture";
import { getInventory, heldInventoryItem, setInventory, useHeldResource } from "../../inventory/store";
import { ResourceArt } from "../../items/ResourceArt";
import { chromeAnchorOf, ChromeMenu, type ChromeAnchor } from "../../items/chrome/ChromeMenu";
import { ModPick } from "../../items/chrome/ModPick";
import { resourceLabel, type IndexedResource } from "../../items/types";
import { LookupRow, type LookupHandlers } from "../../recipes/browser/LookupRow";
import { portId } from "../wires/model";
import { dimensionLabels } from "./dimension-resources";
import { dimensionDefinitions, PLANT_DEFINITIONS, plantDefinition } from "./definitions";
import { harvestDevice } from "./harvest-devices";
import {
  canHarvest,
  dropChance,
  harvestPlant,
  orderedDrops,
  plantBufferEmpty,
  plantDrops,
  switchPlant,
  type PlantState,
} from "./plant-core";
import "../../original/clean/clean.css";
import "./plant.css";

export type PlantNode = Node<{ title: string; paidDevices?: MachinePayments; plant: PlantState; breeding?: BreedingField; cropManager?: CropManager; industrialFarm?: IndustrialFarm }, "plant">;

const outputHandlers: LookupHandlers = {
  onBrowseResource: () => {},
  onHoverSlot: () => {},
  onChipMenu: (event) => {
    event.preventDefault();
    event.stopPropagation();
  },
};

export const PlantCard = memo(function PlantCard(props: NodeProps<PlantNode>) {
  if (props.data.cropManager) return <CropManagerCard {...props} />;
  if (props.data.industrialFarm) return <IndustrialFarmCard {...props} />;
  return props.data.breeding ? <BreedingCard {...props} /> : <HarvestPlantCard {...props} />;
});

const HarvestPlantCard = memo(function HarvestPlantCard({ id, data, selected }: NodeProps<PlantNode>) {
  const { setNodes, getNode, updateNodeData } = useReactFlow<BoardNode>();
  const heldResource = useHeldResource();
  const guest = useContext(LanGuestActions);
  const [message, setMessage] = useState("");
  const [menuAnchor, setMenuAnchor] = useState<ChromeAnchor>();
  const installedAt = useRef(0);
  const updateInternals = useBatchedNodeInternals();
  const definition = plantDefinition(data.plant.plantId);
  const dimension = definition.dimension;
  const device = harvestDevice(data.plant.harvester?.resource);
  const heldDevice = harvestDevice(heldResource);

  const [pictures, setPictures] = useState<Record<string, IndexedResource>>({});
  // Every plant's sapling is loaded up front: the tree menu draws all of them, not only the current one.
  useEffect(() => {
    let active = true;
    const ids = new Set([
      ...(!dimension ? PLANT_DEFINITIONS.map((plant) => plant.seedId) : []),
      ...definition.drops.map((drop) => drop.id),
    ]);
    for (const id of ids) {
      void loadItemResource(id).then(
        (resource) => {
          if (active) setPictures((current) => ({ ...current, [id]: resource }));
        },
        () => {},
      );
    }
    return () => {
      active = false;
    };
  }, [definition, dimension]);
  const resource = (itemId: string): IndexedResource =>
    pictures[itemId] || { id: itemId, kind: "item", displayName: dimension ? definition.label : itemId, recipeCount: 0 };

  useLayoutEffect(() => {
    updateInternals(id);
  }, [id, data.plant.outputId, data.plant.plantId, data.plant.harvester?.resource.id, updateInternals]);

  const change = (action: (plant: PlantState) => PlantState) =>
    setNodes((nodes) =>
      nodes.map((node) => {
        if (node.id !== id || node.type !== "plant") return node;
        const plant = action(node.data.plant);
        if (plant === node.data.plant) return node;
        return {
          ...node,
          data: {
            ...node.data,
            plant,
            // The title names the crop, so it follows a crop change and leaves a player's rename alone otherwise.
            title:
              plant.plantId === node.data.plant.plantId || dimension ||
              node.data.title !== plantDefinition(node.data.plant.plantId).label
                ? node.data.title
                : plantDefinition(plant.plantId).label,
          },
        };
      }),
    );

  const pick = (plantId: string) => {
    if (plantId === data.plant.plantId) return;
    if (!plantBufferEmpty(data.plant)) {
      setMessage(dimension ? "请先取空输出槽再更换资源" : "请先取空输出槽再更换作物");
      return;
    }
    setMessage("");
    // Switching goes through the card's one write path, like the filter and the harvest button.
    if (guest) guest({ type: "special-action", id, action: "crop", choice: plantId });
    else change((plant) => switchPlant(plant, plantId));
  };

  const harvest = () => guest ? guest({ type: "special-action", id, action: "produce" }) : change((plant) => harvestPlant(plant, Math.random()).plant);

  const installHarvester = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest(".plant-harvester-switch"))
      return;
    const held = heldInventoryItem();
    if (!held) return;
    const upgrade = harvestDevice(held.resource),
      node = getNode(id);
    if (!node || node.type !== "plant") return;
    if (!upgrade) {
      setMessage("请使用作物管理器");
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
    const current = harvestDevice(node.data.plant.harvester?.resource);
    if (current && upgrade.tier <= current.tier) {
      setMessage("需要更高等级的作物管理器，未消耗物品");
      return;
    }
    updateNodeData(id, {
      plant: {
        ...node.data.plant,
        harvester: {
          resource: structuredClone(held.resource),
          progress: 0,
          enabled: node.data.plant.harvester?.enabled ?? true,
        },
      },
    });
    setInventory((value) => ({
      ...value,
      held: held.count > 1 ? { ...held, count: held.count - 1 } : null,
    }));
    setMessage(`已安装 ${upgrade.label}作物管理器，消耗1台`);
  };

  const seed = resource(definition.seedId);
  return (
    <div
      className="cc-card base-empty-card plant-card"
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
      /* The crop the card actually holds, so a report can tell a stale save from a stale drawing. */
      data-plant={data.plant.plantId}
      data-harvester-ready={heldDevice && (!device || heldDevice.tier > device.tier) ? "" : undefined}
      onPointerUpCapture={installHarvester}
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
          aria-label={dimension ? "维度资源卡操作" : "植物操作"}
          onClick={(e) => openCardActions(id, e.currentTarget)}
        />
        <CardTitle id={id} title={dimension ? dimensionLabels[dimension] : definition.label}>
          {data.title}
        </CardTitle>
      </div>
      <div className="cc-pic">
        <button
          className="plant-picture-button nodrag"
          title={dimension ? "更换资源" : "更换作物"}
          aria-label={dimension ? "选择维度资源" : "选择作物"}
          aria-haspopup="menu"
          aria-expanded={menuAnchor !== undefined}
          onClick={(event) => {
            const next = chromeAnchorOf(event.currentTarget);
            setMenuAnchor((open) => (open ? undefined : next));
          }}
        >
          <span className="cc-machine base-machine-art">
            <ResourceArt key={definition.seedId} resource={seed} iconPixelSize={109} />
          </span>
        </button>
        <div className="cc-count base-machine-count plant-count" data-run="∞">
          <span>无限采集</span>
        </div>
      </div>
      <div className="cc-rail" data-side="output">
        <div className="plant-filter nodrag nowheel">
          {!dimension && <ModPick
            value={data.plant.outputId ?? "all"}
            label="选择输出掉落物"
            options={[
              { value: "all", label: "全部掉落物" },
              ...orderedDrops(definition).map((drop) => ({
                value: drop.id,
                label: resourceLabel(resource(drop.id)),
              })),
            ]}
            onChange={(value) =>
              guest ? guest({ type: "special-action", id, action: "output", choice: value === "all" ? null : value })
                : change((plant) => ({ ...plant, outputId: value === "all" ? null : value }))
            }
          />}
        </div>
        {plantDrops(data.plant).map((drop) => (
          <div className="nodrag" key={drop.id}>
            <LookupRow
              side="output"
              resource={{ ...resource(drop.id), amount: 1 }}
              amount={{ text: data.plant.buffer[drop.id].toLocaleString() }}
              tip={`输出缓存 ${data.plant.buffer[drop.id]} · 采集概率 ${(
                100 * dropChance(definition, drop)
              ).toFixed(0)}%`}
              handleId={portId("output", drop.id)}
              keyboardBrowseOnly
              onSlotTransfer={(right) => {
                  if (guest) {
                    guest({ type: "harvest-output", id, resourceId: drop.id, right });
                    return;
                  }
                  const result = withdrawHarvest(getNode(id), resource(drop.id), getInventory(), right);
                  if (!result) return;
                  updateNodeData(id, result.node.data, { replace: true });
                  setInventory(result.inventory);
                }}
                handlers={outputHandlers}
            />
          </div>
        ))}
        <button
          className="plant-harvest nodrag"
          onClick={harvest}
          disabled={!canHarvest(data.plant)}
          title={dimension ? "采集一个所选资源" : "手动采集一次：必得原木或甘蔗，另抽一个掉落物"}
        >
          采集
        </button>
      </div>
      <div className="plant-harvester-status nodrag">
        {data.plant.harvester && device ? (
          <>
            <span className="plant-harvester-icon">
              <ResourceArt resource={data.plant.harvester.resource} iconPixelSize={32} />
            </span>
            <div className="plant-harvester-words">
              <span>{resourceLabel(data.plant.harvester.resource)}</span>
              <span>
                {device.label} · {device.speed}/s ·{" "}
                {data.plant.harvester.enabled === false
                  ? "设备已关闭"
                  : !canHarvest(data.plant)
                    ? "输出缓存已满"
                    : "自动采集"}
              </span>
              <div
                className="plant-harvester-progress"
                role="progressbar"
                aria-label="采集进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(data.plant.harvester.progress * 100)}
              >
                <span style={{ width: `${data.plant.harvester.progress * 100}%` }} />
              </div>
            </div>
            <button
              className="plant-harvester-switch"
              aria-label={
                data.plant.harvester.enabled === false ? "启动采集设备" : "关闭采集设备"
              }
              aria-pressed={data.plant.harvester.enabled !== false}
              onClick={() =>
                guest ? guest({ type: "special-action", id, action: "toggle" }) : change((plant) =>
                  plant.harvester
                    ? {
                        ...plant,
                        harvester: { ...plant.harvester, enabled: plant.harvester.enabled === false },
                      }
                    : plant,
                )
              }
            >
              {data.plant.harvester.enabled === false ? "启动" : "关闭"}
            </button>
          </>
        ) : (
          <span>手动采集 · 从背包拖入作物管理器安装</span>
        )}
        {message && (
          <span className="plant-message" role="status">
            {message}
          </span>
        )}
      </div>
      {menuAnchor ? (
        <ChromeMenu
          anchor={menuAnchor}
          label={dimension ? "选择维度资源" : "选择作物"}
          searchable={!!dimension}
          zIndex={80}
          minWidth={140}
          entries={(dimension ? dimensionDefinitions(dimension) : PLANT_DEFINITIONS).map((plant) => ({
            label: plant.label,
            icon: dimension ? undefined : (
              <span className="plant-menu-icon">
                <ResourceArt resource={resource(plant.seedId)} iconPixelSize={20} />
              </span>
            ),
            current: plant.id === definition.id,
            onSelect: () => pick(plant.id),
          }))}
          onClose={() => setMenuAnchor(undefined)}
        />
      ) : null}
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count="∞"
        data-name={data.title}
        aria-hidden
        style={
          seed.iconPath ? { backgroundImage: `url(${JSON.stringify(seed.iconPath)})` } : undefined
        }
      />
    </div>
  );
});
