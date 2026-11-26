import { startPerformance, finishPerformance } from "../../performance/metrics";
import { stoppedResources } from "./stopped-resources";
import { meterKey } from "./production-meter";
import { createProductionSampler } from "./actual-rates";
import { PanelHandle } from "../../items/PanelHandle";
import { EnergyControls } from "../energy/EnergyControls";
import { clampOverviewWidth, OVERVIEW_DEFAULT_WIDTH, OVERVIEW_MIN_WIDTH, OVERVIEW_MAX_WIDTH } from "../../original/workspace-columns";
import { tunedMachineItem } from "../energy/machine-tuning";
import { machineProfile } from "../machines/machine-recipes";
import { tierChipColors } from "../../original/clean/tokens";
import { matchesPinyinSearch } from "../../localization/pinyin-search";
import { displayRate, powerText, useBoardDisplay } from "../board/display-settings";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { BoardNode } from "../board/node-types";
import { loadResource, useMachinePicture } from "../machines/useMachinePicture";
import { activeAssemblyDraws, productionEnergy, productionInputAmps } from "../energy/production-power";
import { isElectricMachine, TIER_NAMES } from "../energy/model";
import { electricOutput } from "../energy/power-devices";
import { ResourceArt } from "../../items/ResourceArt";
import { ASSEMBLER_ART } from "../../ae/crafting/assembler";
import { PixelBolt } from "../../items/chrome/pixel-icons";
import { resourceLabel, type IndexedResource } from "../../items/types";
import { collectTrashSinks, packedMachineRate, summarizePack, type PackFlow } from "../packs/pack-core";
import { hasPlantDefinition, plantDefinition } from "../agriculture/definitions";
import { breedingDimensions } from "../agriculture/breeding/core";
import { cropManagerDevice, cropManagerPower } from "../agriculture/breeding/crop-manager";
import { INDUSTRIAL_FARM_ART, INDUSTRIAL_FARM_ITEM, farmCycle, farmPower } from "../agriculture/breeding/industrial-farm";
import { chestById } from "../containers/chests/chests";
import type { Wire } from "../wires/model";
import "./overview.css";

const OVERVIEW_WIDTH_KEY = "fzgtnh-base.overview-width";
const OVERVIEW_LIMITS = { min: OVERVIEW_MIN_WIDTH, max: OVERVIEW_MAX_WIDTH };
type TuneMachine = (id: string, part: "tier" | "amps", value?: number) => void;

const flowKeyOf = (flow: PackFlow) => `${flow.resourceKind}:${flow.resourceId}`;

/** The resource's icon, loaded from the index: item art, or the fluid's swatch. */
function ResourceGlyph({ flow }: { flow: PackFlow }) {
  const [resource, setResource] = useState<IndexedResource>();
  useEffect(() => {
    let active = true;
    void loadResource(flow.resourceKind, flow.resourceId).then(
      (loaded) => {
        if (active) setResource(loaded);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [flow.resourceKind, flow.resourceId]);
  return (
    <span className="ovl-icon">
      {resource ? (
        <ResourceArt resource={resource} iconPixelSize={40} />
      ) : (
        <span className="ovl-icon-blank" />
      )}
    </span>
  );
}

/** A card's own picture, for the machine list. */
export function MachineGlyph({ node, overview }: { node: BoardNode; overview?: boolean }) {
  const art =
    node.type === "chest"
      ? chestById(node.data.chestId).art
      : node.type === "pack"
        ? "/power-art/factory-pack.png"
        : node.type === "assembler" ? ASSEMBLER_ART
        : node.type === "plant" && node.data.industrialFarm ? INDUSTRIAL_FARM_ART
        : node.type === "plant" && node.data.cropManager ? cropManagerDevice(node.data.cropManager.itemId)?.art
        : node.type === "plant" && node.data.breeding && overview
          ? "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/farmland-2fb0dde3b447.png" : undefined;
  const itemId =
    node.type === "machine"
      ? tunedMachineItem(node.data.machineItemId, node.data.debugTuning?.tier)
      : node.type === "pack"
        ? "minecraft:furnace"
        : node.type === "buffer"
          ? node.data.resource.id
          : node.type === "water"
          ? "minecraft:water_bucket"
          : node.type === "plant"
            ? hasPlantDefinition(node.data.plant.plantId)
              ? plantDefinition(node.data.plant.plantId).drops[0]?.id
              : undefined
            : node.type === "oil"
              ? "minecraft:lava_bucket"
              : undefined;
  const picture = useMachinePicture(art ? undefined : itemId);
  return (
    <span className={overview ? "ovl-icon ovl-overview-machine-icon" : "ovl-icon"}>
      {art ? (
        <img className="ovl-icon-art" src={art} alt="" draggable={false} />
      ) : node.type === "power" ? (
        <PixelBolt />
      ) : picture ? (
        <ResourceArt resource={picture} iconPixelSize={overview ? 33 : 40} />
      ) : (
        <span className="ovl-icon-blank" />
      )}
    </span>
  );
}

type Row = { key: string; label: string; flow: PackFlow };

function machinePowerCurrent(node: BoardNode, active?: { eut: number }) {
  if (node.type === "plant" && node.data.industrialFarm) {
    const farm = node.data.industrialFarm;
    return farm.stored > 0 ? farmCycle(farm).draw ?? 0 : 0;
  }
  if (node.type === "plant" && node.data.cropManager)
    return node.data.cropManager.running ? node.data.cropManager.actualDraw ?? 0 : 0;
  if (node.type !== "machine" || node.data.awaitingDevice || node.data.pendingConstruction) return 0;
  if (active) return active.eut;
  const states = [node.data.machineRecipe, ...(node.data.sharedRecipes?.extra ?? [])];
  const running = states.find((state) => state?.processing);
  return running ? packedMachineRate({ ...node.data, machineRecipe: running }, true)?.eut ?? 0 : 0;
}

function machinePower(node: BoardNode, active?: { eut: number }) {
  if (node.type === "pack") return { peak: Math.max(0, node.data.pack.euT), current: 0 };
  if (node.type === "plant" && node.data.industrialFarm)
    return { peak: node.data.industrialFarm.built ? farmPower(node.data.industrialFarm).draw : 0, current: machinePowerCurrent(node) };
  if (node.type === "plant" && node.data.cropManager) {
    const current = machinePowerCurrent(node);
    const peak = Math.max(current, node.data.cropManager.draw ?? 0);
    return { peak, current };
  }
  if (node.type !== "machine" || !isElectricMachine(node.data.machineItemId) ||
    node.data.awaitingDevice || node.data.pendingConstruction) return { peak: 0, current: 0 };
  const states = [node.data.machineRecipe, ...(node.data.sharedRecipes?.extra ?? [])];
  const current = machinePowerCurrent(node, active);
  const peak = Math.max(current, ...states.map((state) =>
    packedMachineRate({ ...node.data, machineRecipe: state })?.eut ?? 0));
  return { peak, current };
}

/**
 * The overview as a column left of the board, after the original project's rail: sections for what the board takes
 * in and hands out plus the cards that do it, a filter, and a fold to a named strip. A resource row walks the camera
 * to the card that makes or uses it; a machine row walks to that card.
 */
export function OverviewRail(
  props: {
    open: boolean;
    onToggle: () => void;
    nodes: readonly BoardNode[];
    worldNodes: readonly BoardNode[];
    edges: readonly Wire[];
    onLocate: (nodeId: string) => void;
    onTuneMachine?: TuneMachine;
    onHoverResource: (kind: "item" | "fluid", id: string) => void;
    onClearHover: () => void;
    onPickResource: (kind: "item" | "fluid", id: string) => void;
  },
) {
  const [productionSampler] = useState(() => createProductionSampler());
  const [width, setWidth] = useState(() => {
    try {
      return clampOverviewWidth(Number(localStorage.getItem(OVERVIEW_WIDTH_KEY)) || OVERVIEW_DEFAULT_WIDTH);
    } catch {
      return OVERVIEW_DEFAULT_WIDTH;
    }
  });
  const saveWidth = (next: number) => {
    setWidth(next);
    try {
      localStorage.setItem(OVERVIEW_WIDTH_KEY, String(next));
    } catch {}
  };
  if (!props.open)
    return (
      <div
        className="ovl-strip"
        role="button"
        tabIndex={0}
        aria-label="展开工厂概览"
        onClick={props.onToggle}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") props.onToggle();
        }}
      >
        <span className="ovl-strip-arrow" aria-hidden>
          »
        </span>
        <span className="ovl-strip-label">工厂概览</span>
      </div>
    );
  return <OpenRail {...props} width={width} setWidth={saveWidth} productionSampler={productionSampler} />;
}

/** The open column. Its sums only run while it is open, so a folded rail can never slow or break a load. */
function OpenRail({
  productionSampler,
  onToggle,
  nodes,
  worldNodes,
  edges,
  onLocate,
  onTuneMachine,
  width,
  setWidth,
  onHoverResource,
  onClearHover,
  onPickResource,
}: {
  open: boolean;
  onToggle: () => void;
  nodes: readonly BoardNode[];
  worldNodes: readonly BoardNode[];
  edges: readonly Wire[];
  onLocate: (nodeId: string) => void;
  onTuneMachine?: TuneMachine;
  width: number;
  productionSampler: ReturnType<typeof createProductionSampler>;
  setWidth: (value: number) => void;
  onHoverResource: (kind: "item" | "fluid", id: string) => void;
  onClearHover: () => void;
  onPickResource: (kind: "item" | "fluid", id: string) => void;
}) {
  const { rateUnit, powerUnit } = useBoardDisplay();
  const [peakMode, setPeakMode] = useState(false);
  type FlowMode = "theory" | "realtime" | "recent";
  const [actualMode, setActualMode] = useState<{ inputs: FlowMode; outputs: FlowMode }>({ inputs: "theory", outputs: "theory" });
  const [actualFlows, setActualFlows] = useState<PackFlow[]>([]);
  const [recentFlows, setRecentFlows] = useState<PackFlow[]>([]);
  const [productionStatus, setProductionStatus] = useState(new Map<string, string>());
  const [meanDraw, setMeanDraw] = useState({ total: 0, byId: new Map<string, number>() });
  const rail = useRef<HTMLElement>(null);
  const lastLocated = useRef(new Map<string, string>());
  const latestWorld = useRef(worldNodes);
  latestWorld.current = worldNodes;
  const [filter, setFilter] = useState("");
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const latest = useRef({ nodes, edges });
  if (latest.current.nodes !== nodes || latest.current.edges !== edges) latest.current = { nodes, edges };
  const [statistics, setStatistics] = useState(latest.current);
  useEffect(() => {
    const samples: Array<Map<string, number>> = [];
    const sampleProduction = productionSampler;
    const timer = window.setInterval(() => {
      const performanceStart = startPerformance();
      const snapshot = latest.current;
      setStatistics(snapshot);
      const production = sampleProduction.sample(snapshot.nodes, performance.now());
      setActualFlows(production.realtime);
      setRecentFlows(production.recent);
      setProductionStatus(production.status);
      const draws = activeAssemblyDraws(latestWorld.current);
      const sample = new Map<string, number>();
      for (const node of snapshot.nodes) {
        const power = machinePowerCurrent(node, draws.get(node.id));
        if (power > 0) sample.set(node.id, power);
      }
      samples.push(sample);
      if (samples.length > 20) samples.shift();
      const byId = new Map<string, number>();
      let total = 0;
      for (const values of samples) for (const [id, value] of values) {
        const meanShare = value / samples.length;
        byId.set(id, (byId.get(id) ?? 0) + meanShare);
        total += meanShare;
      }
      setMeanDraw((previous) => previous.total === total && previous.byId.size === byId.size &&
        [...byId].every(([id, value]) => previous.byId.get(id) === value) ? previous : { total, byId });
      finishPerformance("overview", performanceStart);
    }, 250);
    return () => window.clearInterval(timer);
  }, [productionSampler]);
  const summary = useMemo(
    () => summarizePack(statistics.nodes, collectTrashSinks(statistics.nodes, statistics.edges), { useRunningRound: true }),
    [statistics.nodes, statistics.edges],
  );
  // Live rates change every sample; only a changed set of resources needs new names.
  const resourceKeys = JSON.stringify([...new Set([...summary.flows, ...actualFlows, ...recentFlows].map(flowKeyOf))].sort());
  useEffect(() => {
    let active = true;
    const keys = JSON.parse(resourceKeys) as string[];
    const next: Record<string, string> = {};
    let cursor = 0;
    const worker = async () => {
      while (active && cursor < keys.length) {
        const key = keys[cursor++];
        const divider = key.indexOf(":");
        const kind = key.slice(0, divider) as "item" | "fluid";
        try {
          next[key] = resourceLabel(await loadResource(kind, key.slice(divider + 1)));
        } catch {
          next[key] = key.slice(divider + 1);
        }
      }
    };
    void Promise.all(Array.from({ length: Math.min(4, keys.length) }, worker)).then(() => {
      if (active) setNames(next);
    });
    return () => { active = false; };
  }, [resourceKeys]);
  const cards = useMemo(
    () =>
      statistics.nodes.filter((node) =>
        ["machine", "pack", "water", "plant", "oil"].includes(node.type),
      ),
    [statistics.nodes],
  );
  const terms = filter.trim().toLocaleLowerCase();
  const shown = (text: string) => matchesPinyinSearch(text, terms);

  const assemblyDraws = activeAssemblyDraws(worldNodes);
  const resourceRows = (flows: PackFlow[]): Row[] =>
    flows
      .filter((flow) => shown(names[flowKeyOf(flow)] ?? flow.resourceId))
      .map((flow) => ({
        key: flowKeyOf(flow),
        label: names[flowKeyOf(flow)] ?? flow.resourceId,
        flow,
      }));

  const stopped = useMemo(() => stoppedResources(statistics.nodes), [statistics.nodes]);
  const modeLabels = { theory: "理论", realtime: "实时", recent: "近期实际" };
  const modeNext = { theory: "realtime", realtime: "recent", recent: "theory" } as const;
  const resetProduction = () => {
    productionSampler.reset(latest.current.nodes, performance.now());
    setActualFlows([]); setRecentFlows([]); setProductionStatus(new Map());
  };
  const section = (id: "inputs" | "outputs", title: string, rows: Row[], count: number) => {
    const isFolded = folded[id];
    return (
      <section className="ovl-section" key={id} data-section={id}>
        <div className="ovl-machine-header ovl-resource-header">
        <button
          className="ovl-sec"
          data-section={id}
          aria-expanded={!isFolded}
          onClick={() => setFolded((current) => ({ ...current, [id]: !current[id] }))}
        >
          <span className="ovl-tri" />
          <span className="ovl-sec-name">{title}</span>
          <span className="ovl-sec-count">{count}</span>
        </button>
        <button type="button" className="ovl-fold ovl-power-mode" onClick={() => setActualMode(current => ({ ...current, [id]: modeNext[current[id]] }))}
          title={actualMode[id] === "theory" ? "理论净速率，点击切换实时" : actualMode[id] === "realtime" ? "最近 5 秒实际净速率，点击切换近期实际" : "最近 5 次生产的总产量 ÷ 总间隔时间，等待期间保持数值，点击切换理论"}>
          {modeLabels[actualMode[id]]}
        </button>
        </div>
        {!isFolded && (
          <ul className="ovl-rows">
            {rows.length ? (
              rows.map((row) => {
                const stoppedState = actualMode[id] === "recent" ? (stopped.get(meterKey(row.flow.direction, row.flow.resourceKind, row.flow.resourceId)) ?? productionStatus.get(meterKey(row.flow.direction, row.flow.resourceKind, row.flow.resourceId)) ?? "采样中") : undefined;
                const rate = row.flow && displayRate(row.flow.rate, rateUnit, row.flow.resourceKind === "fluid");
                return (
                  <li key={row.key}>
                    <button
                      className="ovl-row"
                      onMouseEnter={() =>
                        row.flow && onHoverResource(row.flow.resourceKind, row.flow.resourceId)
                      }
                      onMouseLeave={onClearHover}
                      onFocus={() =>
                        row.flow && onHoverResource(row.flow.resourceKind, row.flow.resourceId)
                      }
                      onBlur={onClearHover}
                      onClick={() => onPickResource(row.flow.resourceKind, row.flow.resourceId)}
                    >
                      <ResourceGlyph flow={row.flow} />
                      <span className="ovl-name" title={row.label}>
                        {row.label}
                      </span>
                      {stoppedState && <small className="ovl-sec-count">{stoppedState}</small>}
                      {rate && (
                        <span className="ovl-rate">
                          {rate.text}<small> {rate.unit}</small>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })
            ) : (
              <li className="ovl-empty">没有</li>
            )}
          </ul>
        )}
      </section>
    );
  };

  const shownFlows = (direction: "input" | "output", mode: FlowMode) => {
    const theoretical = summary.flows.filter(flow => flow.direction === direction);
    if (mode === "theory") return theoretical;
    const combined = new Map(theoretical.map(flow => [flowKeyOf(flow), { ...flow, rate: 0 }]));
    for (const flow of (mode === "recent" ? recentFlows : actualFlows).filter(flow => flow.direction === direction)) combined.set(flowKeyOf(flow), flow);
    return [...combined.values()];
  };
  const inputs = shownFlows("input", actualMode.inputs), outputs = shownFlows("output", actualMode.outputs);
  type MachineRow = { node: BoardNode; energy?: ReturnType<typeof productionEnergy>; tier?: number; amps?: number; copies: number; peak: number; current: number };
  const machineGroups = new Map<string, { label: string; rows: MachineRow[] }>();
  let count = 0;
  let peakDraw = 0;
  for (const node of cards) {
    const { peak } = machinePower(node, assemblyDraws.get(node.id));
    const current = meanDraw.byId.get(node.id) ?? 0;
    peakDraw += peak;
    const copies = node.type === "pack" ? node.data.pack.machines :
      node.type === "machine" ? node.data.aePatterns?.copies ?? node.data.importedCopies ?? 1 : 1;
    count += copies;
    const manager = node.type === "plant" ? node.data.cropManager : undefined;
    const farm = node.type === "plant" ? node.data.industrialFarm : undefined;
    const id = node.type === "machine" ? tunedMachineItem(node.data.machineItemId, node.data.debugTuning?.tier) :
      farm ? INDUSTRIAL_FARM_ITEM : manager?.itemId;
    const source = node.type === "machine" ? electricOutput(node) : undefined;
    const energy = node.type === "machine" && isElectricMachine(node.data.machineItemId) ? productionEnergy(node.data) : undefined;
    const managerPower = farm?.built ? farmPower(farm) : manager ? cropManagerPower(manager) : undefined;
    const tier = energy?.tier ?? source?.tier ?? managerPower?.tier;
    const amps = node.type === "machine" && energy ? productionInputAmps(node.data) : source?.amps ?? managerPower?.amps;
    const label = node.type === "machine" && id !== node.data.machineItemId ? machineProfile(id)?.label ?? node.data.title : node.data.title;
    if (!shown(label) && !shown(node.data.title)) continue;
    const key = JSON.stringify([node.type, id ?? label]);
    let group = machineGroups.get(key);
    if (!group) {
      group = { label, rows: [] };
      machineGroups.set(key, group);
    }
    group.rows.push({ node, energy, tier, amps, copies, peak, current });
  }
  const machines = (
    <section className="ovl-section" data-section="machines">
      <div className="ovl-machine-header">
        <button type="button" className="ovl-sec" aria-expanded={!folded.machines}
          onClick={() => setFolded((current) => ({ ...current, machines: !current.machines }))}>
          <span className="ovl-tri" />
          <span className="ovl-sec-name">机器</span>
          <span className="ovl-sec-count">{count}</span>
        </button>
        <span className="ovl-machine-total">{powerText(peakMode ? peakDraw : meanDraw.total, powerUnit)}</span>
        <button type="button" className="ovl-fold ovl-power-mode" onClick={() => setPeakMode((value) => !value)}
          title={peakMode ? "额定峰值耗电，点击切换平均" : "最近约 5 秒的平均运行耗电，点击切换峰值"}>
          {peakMode ? "峰值" : "平均"}
        </button>
      </div>
      {!folded.machines && (
        <ul className="ovl-rows">
          {!machineGroups.size && <li className="ovl-empty">没有</li>}
          {[...machineGroups].map(([key, { label, rows }]) => {
            const locateNext = () => {
              const previous = rows.findIndex(({ node }) => node.id === lastLocated.current.get(key));
              const next = rows[(previous + 1) % rows.length].node.id;
              lastLocated.current.set(key, next);
              onLocate(next);
            };
            return (
              <li key={key} className="ovl-machine-entry">
                <button type="button" className="ovl-row ovl-machine-title" title="依次定位此类机器"
                  onClick={locateNext}
                  onAuxClick={(event) => { if (event.button === 1) locateNext(); }}
                  onMouseDown={(event) => { if (event.button === 1) event.preventDefault(); }}>
                  <MachineGlyph node={rows[0].node} overview />
                  <span className="ovl-name" title={label}>{label}</span>
                </button>
                {rows.map(({ node, energy, tier, amps, copies, peak, current }) => {
                  const field = node.type === "plant" ? node.data.breeding : undefined;
                  const dimensions = field && breedingDimensions(field);
                  const colors = tier === undefined ? (field ? tierChipColors("LV") : undefined) : tierChipColors(TIER_NAMES[tier]);
                  const chipStyle = colors && ({
                    "--chip-bg": colors.background, "--chip-border": colors.border, "--chip-ink": colors.ink,
                    "--chip-hover": colors.hover, "--chip-pressed": colors.pressed,
                  } as CSSProperties);
                  return (
                    <div className="ovl-row ovl-machine-variant" key={node.id}
                      onClick={(event) => {
                        if (!(event.target as Element).closest("button, input")) onLocate(node.id);
                      }}
                      onAuxClick={(event) => {
                        if (event.button === 1 && !(event.target as Element).closest(".energy-controls")) onLocate(node.id);
                      }}
                      onMouseDown={(event) => {
                        if (event.button === 1 && !(event.target as Element).closest(".energy-controls")) event.preventDefault();
                      }}>
                      {node.type === "machine" && energy ? (
                        <EnergyControls data={node.data} energy={energy} runtime={node.data.machineRecipe}
                          inputAmps={amps ?? 1} activeDraw={assemblyDraws.get(node.id)}
                          onTune={onTuneMachine ? (part, value) => onTuneMachine(node.id, part, value) : undefined} />
                      ) : tier !== undefined && (
                        <div className="energy-controls">
                          {amps !== undefined && <span className="cc-chip" data-fixed="" style={chipStyle}>{amps}A</span>}
                          <span className="cc-chip" data-fixed="" style={chipStyle}>{TIER_NAMES[tier]}</span>
                        </div>
                      )}
                      {tier !== undefined && <span className="ovl-machine-draw" title={powerText(peakMode ? peak : current, powerUnit, tier)}>
                        {powerText(peakMode ? peak : current, powerUnit, tier)}
                      </span>}
                      {field && dimensions ? <>
                        <span className="ovl-field-size" title="田地规格">
                          <span className="cc-chip" data-fixed="" style={chipStyle}>{dimensions.width}</span>
                          <span>×</span>
                          <span className="cc-chip" data-fixed="" style={chipStyle}>{dimensions.height}</span>
                        </span>
                        <span title="已种植数量 / 格子总数量">{field.plots.filter((plot) => !!plot.seed).length} / {field.plots.length}</span>
                      </> : <button type="button" className="ovl-machine-count" onClick={() => onLocate(node.id)}
                        title="定位这张机器卡">×{copies}</button>}
                    </div>
                  );
                })}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <aside ref={rail} className="ovl-rail" style={{ width }} role="region" aria-label="工厂概览">
      <PanelHandle label="调整工厂概览宽度" edge="right" getWidth={() => width}
        getLimits={() => OVERVIEW_LIMITS}
        onDrag={(next) => rail.current?.style.setProperty("width", `${next}px`)}
        onCommit={setWidth} onReset={() => setWidth(OVERVIEW_DEFAULT_WIDTH)}
        onEnd={() => rail.current?.style.setProperty("width", `${width}px`)} />
      <div className="ovl-head">
        <strong>工厂概览</strong>
        {(actualMode.inputs === "recent" || actualMode.outputs === "recent") && <button type="button" className="ovl-fold" aria-label="重置实际统计" title="重置输入、输出的实际统计" onClick={resetProduction}>↺</button>}
        <button className="ovl-fold" aria-label="收起工厂概览" onClick={onToggle}>
          «
        </button>
      </div>
      <input
        className="ovl-filter"
        placeholder="筛选资源…"
        value={filter}
        spellCheck={false}
        onChange={(event) => setFilter(event.target.value)}
        aria-label="筛选资源"
      />
      <div className="ovl-list">
        {section("inputs", "输入", resourceRows(inputs), inputs.length)}
        {section("outputs", "输出", resourceRows(outputs), outputs.length)}
        {machines}
      </div>
      <div className="ovl-foot">按当前画布统计</div>
    </aside>
  );
}
