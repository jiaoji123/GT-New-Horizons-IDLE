import { isSeedGenerator } from "../agriculture/breeding/seed-generator";
import { isLaunchPad, type LaunchFuel } from "./rocket-launch";
import { RocketLaunchCard } from "./RocketLaunchCard";
import { NASA_WORKBENCH, NASA_WORKBENCH_ART } from "../../recipes/nasa/model";
import { NasaWorkbench } from "../../recipes/nasa/NasaWorkbench";
import { SourceSlotMenu, useSourceSlotMenu } from "../power/SourceSlotMenu";
import { CraftingStationSettings } from "./CraftingStationSettings";
import { craftingStationArt, type StationAccess } from "./crafting-station-access";
import { OPEN_WITHDRAW_MACHINE, removableMachineCopies } from "./machine-stacking";
import { StructureStackChecklist } from "./construction/StructureStackChecklist";
import type { StructureStackDraft } from "./construction/structure-stack";
import { fluidInContainer } from "../../inventory/fluid-containers";
import { STEAM_INPUT, isSteamBufferSlot, isSteamConsumer, steamStored, steamRuntime } from "./steam-buffer";
import { SteamBufferBar } from "./SteamBufferBar";
import { useBatchedNodeInternals } from "../../original/virtual/batched-node-internals";
import { HatchIssueTooltip } from "./construction/HatchIssueTooltip";
import { materialHatchLimits, hatchRecipeIssue } from "./construction/hatch-capacity";
import { machineInputCapacity } from "./liquid-air-hatch";
import { machineOutputCapacity } from "./machine-recipes";
import { CraftingStationWireView, StationWireToggle } from "./CraftingStationWireView";
import { NetherPortalCard } from "./NetherPortalCard";
import { energyPortMembers, installedEnergyPorts, ownsMaterialInput } from "./construction/hatch-topology";
import { useHatchTopologyView } from "../board/world-nodes";
import { hatchEnergyView, independentHatchCount, materialHatchKind, sharedHatchPeers, sharedInputEditFits } from "./construction/hatch-runtime";
import { CLEANROOM, distillationOutputLevels } from "./construction/spatial";
import { switchMachineRecipeMode } from "./switch-recipe-mode";
import type { Wire } from "../wires/model";
import { VirtualCircuitSlot } from "./VirtualCircuitSlot";
import { recipeVirtualCircuit, suppliesVirtualCircuit } from "./virtual-circuit";
import { autoOutputPort } from "./automatic-drawers";
import type { Stack } from "../../inventory/model";
import type { IndexedResource } from "../../items/types";
import { automaticAwaitingOutput, automaticLayout, automaticInputKey, automaticPort, supportsVirtualCircuit, toggleAutomaticLock, transferAutomaticSlot, type AutomaticMachine } from "./automatic";
import { isPartBuilder } from "../../recipes/tinkers/tinkers-stations";
import { clearSourceSlot, configureSource, sourcePause, isSteamTurbine, steamTurbineItem, tuneSteamTurbine, sourceFlows, sourceInputCapacity, sourceOutputCapacity, sourceSettingsInfo, transferSourceSlot } from "../power/source-buffers";
import { getPowerStructureArt } from "../power/structure-art";
import { railcraftBoilerArt } from "../power/railcraft-art";
import { anchorOf, MenuPortal, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { HeatingCoilPick, MachineSettings, PinnedMachineSettings, type MachineSetting } from "./MachineSettings";
import type { MachineSettingId } from "./machine-setting-pins";
import { CHEMICAL_ENGINE_SOURCE, chemicalDynamo } from "../power/chemical-dynamo";
import { SourceSettings, sourceSettingControls } from "../power/SourceSettings";
import { GIANT_OUTPUT_HATCH, installGiantOutputHatch } from "./giant-output-hatch";
import { installLiquidAirHatch, isLiquidAir, LIQUID_AIR_HATCH, LIQUID_AIR_INPUT_CAPACITY } from "./liquid-air-hatch";
import { tunedMachineItem, type MachineTuning } from "../energy/machine-tuning";
import { machineStackAmount, supportsBatchMachineStack } from "./machine-stacking";
import { RecipeCopyLimitInput } from "./RecipeCopyLimitInput";
import { RecipePriorityInput } from "./RecipePriorityInput";
import { editMachineRecipes, machineRecipeMaxTier } from "./edit-machine-recipes";
import { activateImportedStack } from "./imported-stack";
import { machineSection, moveSharedRecipe, patchMachineSection, setSharedRecipePriority, setSharedRecipeCopyLimit, sharedRecipeOrder, sharedSlot, type SharedRecipes } from "./shared-recipes";
import { BlueprintPorts } from "./BlueprintPorts";
import { useDebugMode } from "../board/debug-mode";
import { submitImportedDevice } from "../../saves/community-import";
import { AUTO_FURNACE_INPUT, FURNACE_OUTPUT, legacyAutomaticInput, transferFurnaceInput } from "./furnace/furnace-auto";
import { chineseResourceName } from "../../localization/resource-names";
import { displayPower, displayRate, useBoardDisplay } from "../board/display-settings";
import { packedMachineRate } from "../packs/pack-core";
import type { BoardNode } from "../board/node-types";
import { CleanroomCard } from "./CleanroomCard";
import { recipeNeedsCleanroom } from "../../recipes/cleanroom";
import { cleanroomCoverage, cleanroomIssue, cleanroomTooSmall } from "./cleanroom";
import { ConstructionCard } from "./ConstructionCard";
import { constructionParts, requiresConstruction, type PendingConstruction, type InstalledStructure, type ConstructionQuantities } from "./construction/construction";
import { MachineAEProgress, MachinePatternPanel } from "../../ae/crafting/MachinePatternPanel";
import { emptyMachinePatterns, isPatternMachine, MAX_MACHINE_COPIES, type MachinePatterns } from "../../ae/crafting/machine-patterns";
import { ME_INTERFACE_ID } from "../../ae/crafting/assembler";
import { sharedRecipeDraw, activeAssemblyDraws, productionEnergy, productionHeaderAmps, productionInputAmps, tuneProductionPower } from "../energy/production-power";
import { EnergyControls } from "../energy/EnergyControls";
import { emptyFurnace, selectFurnaceFuel, transferFurnaceFuel, furnaceStatus, type FurnaceState } from "./furnace/furnace";
import { EnergyBar } from "../energy/EnergyBar";
import { DebugPowerCard } from "../energy/DebugPowerCard";
import { PowerDeviceCard } from "../energy/PowerDeviceCard";
import { powerDeviceKind, rocketLaserDynamo, sourceDynamoProblem, sourceInputAmps, sourceInputEnergy, sourceOutputAmps, sourceOutputEnergy, type PowerDeviceState } from "../energy/power-devices";
import { blastHeatAvailable, blastHeatRequired, isBlastCoil } from "../energy/blast-heat";
import { originalMachineRun } from "../energy/machine-rules";
import { EBF_ITEM, VOLTAGES } from "../energy/model";
import { electricRoundPreview, electricStatus } from "../energy/runtime";
import { timedStatus } from "./timed";
import { ENERGY_SLOT, isElectricMachine, type EnergyState, type DebugPower } from "../energy/model";
import { isFurnace, FURNACE_FUEL_SLOT, coalPlaceholder, fuelSeconds, furnaceFuelIds } from "./furnace/furnace-fuels";
import { PortHandle } from "../wires/PortHandle";
import { PART_BUILDER_PORT, CRAFTING_STATION_PORT, portId, wireStillFits } from "../wires/model";
import {
  nonRecipeEnergy,
  nonRecipeGenerator,
  generatorResource,
  generatorSlotKey,
} from "../power/generator";
import { ENGINE_FAULTS, boilerFlowFor, defaultBoilerState, type BoilerFuelSelection, type BoilerState } from "../power/boiler";
import { ModPick } from "../../items/chrome/ModPick";
import { memo, useContext, useState, useMemo, useLayoutEffect, type PointerEvent, type ReactNode } from "react";
import { LanGuestActions } from "../../lan/guest-actions";
import { getInventory, heldInventoryItem, setInventory } from "../../inventory/store";
import { transferCardFluid } from "./card-fluid-transfer";
import { useReactFlow, useStore, type Node, type NodeProps, type ReactFlowState } from "@xyflow/react";
import "../../original/clean/clean.css";
import { openRecipeSectionActions, openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { ResourceArt } from "../../items/ResourceArt";
import { formatStoredLitres } from "../../items/fluid-amount";
import { useMachineCatalog } from "./useMachineCatalog";
import { clearMachineSideCache, repeatsMachineInput, transferMachineSlot } from "./machine-transfer";
import { useMachinePicture } from "./useMachinePicture";
import { ToolAssembly } from "../../recipes/tinkers/ToolAssembly";
import { tinkersStationLabel } from "../../recipes/tinkers/assembly";
import { openMachineRecipeBrowser, openWorkbenchRecipeBrowser } from "../../recipes/browser/browser-state";
import { LookupRow, type LookupHandlers } from "../../recipes/browser/LookupRow";
import {
  DEFAULT_MACHINE_ITEM,
  WORKBENCH_ITEM,
  isCraftingStation,
  isManualWorkbench,
  machineProfile,
  GIANT_OUTPUT_CAPACITY,
  machinePorts,
  machineSlotKey,
  type MachineRecipeState,
} from "./machine-recipes";
export interface NonRecipeInfo {
  sourceId: string;
  group: string;
  tier?: string;
  name: string;
  settings?: Record<string, string>;
}
import { addMachinePayment, type MachinePayments } from "./machine-payments";

import { DRAWER_MANAGER_ITEM } from "../wires/drawer-manager";
import { DrawerManagerCard } from "../wires/DrawerManagerCard";
import { RcTankCard } from "./rc-tank/RcTankCard";
import type { RcTankState } from "./rc-tank/model";
import { smelteryKind, type Furnace as SmelteryState, type Caster } from "../smeltery/model";
import { CAULDRON_ITEM, type CauldronFill } from "../containers/cauldron/cauldron";
import { CauldronCard } from "../containers/cauldron/CauldronCard";
import { VENDING_ITEM, type VendingSlots } from "./vending/vending";
import { VendingCard } from "./vending/VendingCard";
import { DryingRackCard } from "./drying-rack/DryingRackCard";
import { isDryingRack, type DryingRack } from "./drying-rack/drying-rack";
import { SmelteryCard } from "../smeltery/SmelteryCard";

export type MachineNode = Node<
  {
    title: string;
    smeltery?: SmelteryState;
    caster?: Caster;
    dryingRack?: DryingRack;
    vendingSlots?: VendingSlots;
    cauldron?: CauldronFill;
    machineItemId?: string;
    stationWiresHidden?: boolean;
    drawerExclusions?: string[];
    stationAccess?: StationAccess;
    paidDevices?: MachinePayments;
    cleanroom?: import("./cleanroom").CleanroomState;
    launchRocket?: Stack;
    launchFuel?: LaunchFuel | "rocket_fuel";
    paidParts?: MachinePayments;
    rcTank?: RcTankState;
    netherPortal?: "pending" | "built";
    machineRecipe?: MachineRecipeState;
    automatic?: AutomaticMachine;
    steamBuffer?: number;
    hatchContents?: Record<string, Record<string, number>>;
    uniqueItemInputs?: boolean;
    virtualCircuit?: number;
    sharedRecipes?: SharedRecipes;
    awaitingDevice?: true;
    importedTier?: number;
    importedCopies?: number;
    pendingConstruction?: PendingConstruction;
    timeVialBoost?: import("./time-vial").TimeVialBoost;
    blastCoilId?: string;
    installedStructure?: InstalledStructure;
    constructionQuantities?: ConstructionQuantities;
    spatialBuild?: import("./construction/spatial").SpatialBuild;
    aePatterns?: MachinePatterns;
    furnace?: FurnaceState;
    energy?: EnergyState;
    debugTuning?: MachineTuning;
    liquidAirHatch?: true;
    debugPower?: DebugPower;
    powerDevice?: PowerDeviceState;
    /** A machine from the non-recipe picker: no recipe, its runtime is wired per category later. */
    nonRecipe?: NonRecipeInfo;
    nonRecipePaused?: boolean;
    pinnedSettings?: MachineSettingId[];
    powerShutdown?: true;
    sharedStructureError?: true;
    structureStack?: StructureStackDraft;
    paidStructureCopies?: number;
    boiler?: BoilerState;
    boilerFuel?: BoilerFuelSelection;
  },
  "machine"
>;
// Original card structure; recipe slots read physical buffers, independently of planner rates.
function WorkbenchCard({ id, data, selected }: NodeProps<MachineNode>) {
  const station = isCraftingStation(data.machineItemId);
  const stationWireView = useContext(CraftingStationWireView);
  const nasa = data.machineItemId === NASA_WORKBENCH;
  const tinkers = tinkersStationLabel(data.machineItemId);
  const [assemblyOpen, setAssemblyOpen] = useState(false);
  const [stationSettings, setStationSettings] = useState<MenuAnchor>();
  const loaded = useMachinePicture(station || nasa ? null : tinkers ? data.machineItemId! : WORKBENCH_ITEM);
  const picture = station ? craftingStationArt : loaded;
  const updateInternals = useBatchedNodeInternals();
  useLayoutEffect(() => updateInternals(id), [id, station, updateInternals]);
  const open = () => {
    if (tinkers || nasa) setAssemblyOpen(true);
    else openWorkbenchRecipeBrowser(station ? id : undefined);
  };
  return (
    <div className={`cc-card base-empty-card${nasa ? " nasa-workbench-card" : ""}`} data-node-glance-root="" data-selected={selected ? "" : undefined}
      onDoubleClick={(event) => {
        if (!(event.target as HTMLElement).closest(".cc-key")) open();
      }}>
      <div className="cc-head card-drag">
        <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
          aria-haspopup="menu" onClick={(event) => openCardActions(id, event.currentTarget)} />
        {station && <button type="button" className="cc-key nodrag" data-glyph="gear" aria-label="合成站设置"
          onClick={event => { const anchor = anchorOf(event.currentTarget); setStationSettings(value => value ? undefined : anchor); }}>
          <span className="cc-key-glyph" aria-hidden />
        </button>}
        <CardTitle id={id}>{data.title}</CardTitle>
        {station && <StationWireToggle hidden={data.stationWiresHidden ?? stationWireView.hidden}
          disabled={stationWireView.disabled} onToggle={() => stationWireView.toggle(id)} />}
      </div>
      <div className="cc-pic" role="button" tabIndex={0} aria-label={nasa ? "打开 NASA 工作台" : tinkers ? "打开" + tinkers : station ? "打开合成站配方" : "打开工作台配方"}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          event.stopPropagation();
          open();
        }}>
        {station && <PortHandle id={CRAFTING_STATION_PORT} side="input" />}
        {isPartBuilder(data.machineItemId) && <PortHandle id={PART_BUILDER_PORT} side="input" />}
        {nasa && assemblyOpen && <NasaWorkbench nodeId={id} close={() => setAssemblyOpen(false)} />}
        {tinkers && assemblyOpen && <ToolAssembly nodeId={id} stationId={data.machineItemId!}
          close={() => setAssemblyOpen(false)} />}
        {nasa ? <img className="cc-art" src={NASA_WORKBENCH_ART} alt="" draggable={false} /> : picture ? (
          <span className="cc-machine base-machine-art">
            <ResourceArt resource={picture} iconPixelSize={109} />
          </span>
        ) : <div className="base-machine-placeholder" aria-label="加载工作台图片" />}
        {station && <small className="crafting-station-count">×{data.aePatterns?.copies ?? 1}</small>}
      </div>
      {stationSettings && <CraftingStationSettings id={id} access={data.stationAccess} anchor={stationSettings}
        close={() => setStationSettings(undefined)} />}
      <div className="cc-glance" data-node-detail="glance" data-name={data.title}
        data-count={`×${data.aePatterns?.copies ?? 1}`} aria-hidden
        style={nasa ? { backgroundImage: `url(${NASA_WORKBENCH_ART})` } : picture?.iconPath ? { backgroundImage: `url(${JSON.stringify(picture.iconPath)})` } : undefined} />
    </div>
  );
}

const cleanroomCoverageByNodes = new WeakMap<BoardNode[], ReturnType<typeof cleanroomCoverage>>();
function canvasCleanroomCoverage(nodes: BoardNode[]) {
  const cached = cleanroomCoverageByNodes.get(nodes);
  if (cached) return cached;
  const coverage = cleanroomCoverage(nodes);
  cleanroomCoverageByNodes.set(nodes, coverage);
  return coverage;
}

export const MachineCard = memo(function MachineCard(props: NodeProps<MachineNode>) {
  if (props.data.machineItemId === DRAWER_MANAGER_ITEM) return <DrawerManagerCard {...props} />;
  if (props.data.rcTank) return <RcTankCard {...props} />;
  if (props.data.netherPortal) return <NetherPortalCard {...props} />;
  if (props.data.awaitingDevice) return <AwaitingDeviceCard {...props} />;
  if (isManualWorkbench(props.data.machineItemId)) return <WorkbenchCard {...props} />;
  if (props.data.pendingConstruction) return <ConstructionCard {...props} />;
  if (props.data.machineItemId === CLEANROOM) return <CleanroomCard {...props} />;
  if (isLaunchPad(props.data.machineItemId)) return <RocketLaunchCard {...props} />;
  if (props.data.machineItemId === CAULDRON_ITEM) return <CauldronCard {...props} />;
  if (props.data.machineItemId === VENDING_ITEM) return <VendingCard {...props} />;
  if (isDryingRack(props.data.machineItemId)) return <DryingRackCard {...props} />;
  if (smelteryKind(props.data.machineItemId)) return <SmelteryCard {...props} />;
  return props.data.debugPower ? (
    <DebugPowerCard {...props} />
  ) : !props.data.nonRecipe && powerDeviceKind(props.data.machineItemId) ? (
    <PowerDeviceCard {...props} />
  ) : (
    <ProductionCard {...props} />
  );
});
function AwaitingDeviceCard({ id, data, selected }: NodeProps<MachineNode>) {
  const { getNode, updateNodeData } = useReactFlow<MachineNode>();
  const [notice, setNotice] = useState("");
  const guest = useContext(LanGuestActions);
  const debug = useDebugMode();
  const copies = data.importedCopies ?? 1;
  const submit = () => {
    if (guest) return;
    const current = getNode(id);
    if (!current?.data.awaitingDevice) return;
    if (debug) {
      updateNodeData(id, activateImportedStack({ ...current.data, awaitingDevice: undefined }));
      return;
    }
    const bag = getInventory();
    const result = submitImportedDevice(current, bag);
    if (result.bag === bag) {
      setNotice(`需要在背包中备齐对应设备 ×${current.data.importedCopies ?? 1}`);
      return;
    }
    updateNodeData(id, result.node.data);
    setInventory(result.bag);
  };
  return <div className="cc-card base-empty-card" data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag">
      <button type="button" className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作"
        onClick={(event) => openCardActions(id, event.currentTarget)} />
      <CardTitle id={id}>{data.title} · 待放置 ×{copies}</CardTitle>
    </div>
    <div className="cc-pic">
      <div>{data.machineRecipe?.recipe.name}</div>
      <BlueprintPorts data={data} />
      <button type="button" className="nodrag" disabled={!!guest} onClick={submit}>提交设备 ×{copies}</button>
      {notice && <small role="status">{notice}</small>}
    </div>
  </div>;
}

const ProductionCard = memo(function ProductionCard({
  id,
  data,
  selected,
}: NodeProps<MachineNode>) {
  const hatchLayout = useHatchTopologyView(data.spatialBuild?.group ? id : undefined);
  const groupRow = hatchLayout?.rows.get(id);
  const hatchEnergy = hatchLayout && hatchEnergyView(hatchLayout, id);
  const hiddenEnergyPorts = installedEnergyPorts(data.machineItemId, data.spatialBuild, id, data.aePatterns?.copies)
    .filter(({ key }) => !hatchEnergy?.bars.some((port) => port.key === key));
  const visibleEnergyKeys = hatchEnergy?.bars.map(({ key }) => key) ?? [];

  const materialPorts = hatchLayout?.byMachine.get(id)?.filter((hatch) => hatch.materialPort) ?? [];
  const materialPortLayout = JSON.stringify(materialPorts.map(({ materialPort }) => materialPort));
  const materialHatchAnchors = (side: "input" | "output") => aeMode ? null : materialPorts
    .filter(({ kind }) => kind.endsWith(side === "input" ? "Input" : "Output"))
    .map(({ materialPort }) => <div key={materialPort} className="machine-hidden-shared-slot">
      <PortHandle side={side} id={portId(side, materialPort!)} />
    </div>);
  const builtInputs = materialPorts.filter(({ kind }) => kind.endsWith("Input"));
  const showsRecipeInputPicker = !groupRow || !builtInputs.length ||
    builtInputs.some(({ members }) => members[0]?.id === id);
  const ownsVisibleHatch = (side: "inputs" | "outputs", kind: string, resourceId?: string) => {
    if (!hatchLayout || !groupRow) return true;
    if (side === "inputs") return ownsMaterialInput(hatchLayout, id, kind);
    const role = materialHatchKind(side, kind);
    if (!role || independentHatchCount(hatchLayout, id, role)) return true;
    const peers = sharedHatchPeers(hatchLayout, id, role);
    return !groupRow.members.slice(0, groupRow.index).some((member) => peers.has(member.id) &&
      (resourceId ? machinePorts(member.data.machineRecipe?.recipe[side] ?? [])
        .some((resource) => resource.id === resourceId && resource.kind === kind) : !!member.data.automatic));
  };
  useMachineCatalog();
  const profile = machineProfile(data.machineItemId);
  const steamTurbine = isSteamTurbine(data);
  const visualItemId = (steamTurbine ? steamTurbineItem(nonRecipeEnergy(data.nonRecipe, data.energy).tier) : undefined) ?? tunedMachineItem(data.machineItemId, data.debugTuning?.tier);
  const visualProfile = visualItemId === data.machineItemId ? profile : machineProfile(visualItemId);
  const title = visualItemId !== data.machineItemId ? visualProfile?.label ?? (visualItemId && chineseResourceName({ id: visualItemId, kind: "item" })) ?? data.title :
    data.title === "机器" ? profile?.label || "熔炉" : data.title;
  const [failedArt, setFailedArt] = useState<string>();
  const boilerArt = data.nonRecipe?.sourceId === "railcraft-boiler"
    ? railcraftBoilerArt(data.machineItemId, { size: "3x3x4", ...data.nonRecipe.settings })
    : undefined;
  const structureArt = steamTurbine ? undefined : data.nonRecipe ? boilerArt ?? getPowerStructureArt(data.nonRecipe.sourceId) ?? visualProfile?.structureArt
    : visualProfile?.structureArt;
  const art = structureArt === failedArt ? undefined : structureArt;
  const aeMode = data.aePatterns?.mode === "ae";
  const copies = data.aePatterns?.copies ?? 1;
  const runtime = aeMode ? undefined : data.machineRecipe;
  const activeRuntime = data.sharedRecipes?.extra.find((state) => state.processing) ?? runtime;
  const roomWarning = useStore((state) => {
    if (!recipeNeedsCleanroom(activeRuntime?.recipe) &&
        !(state.nodeLookup.get(id)?.internals.userNode as BoardNode | undefined)?.groupId) return;
    const coverage = canvasCleanroomCoverage(state.nodes as BoardNode[]).get(id);
    if (coverage && coverage.capacity < copies) return cleanroomTooSmall;
    return cleanroomIssue(activeRuntime?.recipe, coverage);
  });
  const currentHatchIssue = activeRuntime && !data.automatic ? hatchRecipeIssue(data,activeRuntime.recipe,activeRuntime) : undefined;
  const finishesCurrentBatch = data.machineItemId?.startsWith("gregtech:") === true;
  const pausedStatus = data.nonRecipePaused
    ? finishesCurrentBatch && activeRuntime?.processing ? "完成当前批次后关闭" : "已关闭"
    : undefined;
  const [patternsOpen, setPatternsOpen] = useState(false);
  const [installMessage, setInstallMessage] = useState("");
  const nonRecipe = data.nonRecipe;
  const boiler = nonRecipe
    ? boilerFlowFor(nonRecipe.sourceId, data.boilerFuel)
    : undefined;
  const sourcePower = nonRecipe && !boiler ? nonRecipeGenerator(nonRecipe) : undefined;
  const generator = sourcePower && sourcePower.euPerTick > 0 ? sourcePower : undefined;
  const sourceEnergy = sourceInputEnergy(data);
  const boilerState = data.boiler ?? defaultBoilerState();
  const generatorEnergy = generator ? sourceOutputEnergy(data) : nonRecipeEnergy(nonRecipe, data.energy, copies);
  const electric = !nonRecipe && isElectricMachine(data.machineItemId);
  const energy = productionEnergy(data);
  const activeDraw = useStore(
    (flow) => aeMode ? activeAssemblyDraws(flow.nodes as BoardNode[]).get(id) : undefined,
    (a, b) => a?.eut === b?.eut && a?.batches === b?.batches && a?.round === b?.round,
  );
  const { showCounts, rateUnit, powerUnit } = useBoardDisplay();
  const nominal = showCounts ? undefined : packedMachineRate(data);
  const inputAmps = data.debugTuning?.amps ?? (hatchEnergy?.amps || productionInputAmps(data, activeDraw));
  const headerAmps = productionHeaderAmps(data, inputAmps);
  const showRatedHatchAmps = !!(data.spatialBuild || data.installedStructure);
  const blast = data.machineItemId === EBF_ITEM && activeRuntime
    ? originalMachineRun(activeRuntime.recipe, energy, data.machineItemId, data.blastCoilId)?.blast : undefined;
  const availableHeat = blast ? blast.coilHeat + blast.voltageBonus
    : blastHeatAvailable(data.machineItemId, data.blastCoilId, energy.tier);
  const requiredHeat = blastHeatRequired(activeRuntime?.recipe, data.machineItemId);
  const electricStats = electric && activeRuntime
    ? electricRoundPreview(activeRuntime, energy, data.machineItemId, data.blastCoilId, copies).round
    : { eut: 0, durationTicks: 0, overclocks: 0, heatOverclocks: 0 };
  const hasGeneratorPort = !!generator && generatorEnergy.amps !== 0;
  const dynamoProblem = generator ? sourceDynamoProblem(data, generator.euPerTick * copies) : undefined;
  const [dynamoWarningTitle, dynamoWarningDetail] = (dynamoProblem ??
    (generator && !hasGeneratorPort ? "缺少可用动力仓" : "")).split(" · ", 2);
  const warningTitle = data.sharedStructureError ? "结构错误" : dynamoWarningTitle || roomWarning;
  const rocket = nonRecipe?.sourceId === "large-rocket-engine";
  const rocketLaser = rocket ? rocketLaserDynamo(data) : undefined;
  const generation = rocket ? data.boiler?.engineCycle?.generatedEUt ?? 0 : generator?.euPerTick ?? 0;
  const generatorReadout = displayPower(dynamoProblem || (rocket && data.nonRecipePaused) ? 0 : generation, powerUnit, generatorEnergy.tier);
  const furnaceMachine = isFurnace(data.machineItemId),
    furnace = data.furnace ?? emptyFurnace();
  // A machine with neither a power port nor furnace fuel still works, on the recipe's own duration.
  const timedMachine =
    !!runtime && !electric && !furnaceMachine && !data.powerDevice && !data.debugPower;
  const fuelResource = furnace.fuel?.resource;
  const coalPicture = useMachinePicture(fuelResource?.id ?? furnace.fuelId ?? "minecraft:coal");
  const visibleEnergySignature=JSON.stringify(visibleEnergyKeys);
  const legacyEnergySelector=useMemo(()=>{
    let previous:ReactFlowState["edges"]|undefined;
    let result="";
    const shown=new Set(visibleEnergyKeys);
    return (state:ReactFlowState)=>{
      if(!data.spatialBuild?.group)return "";
      if(state.edges===previous)return result;
      previous=state.edges;
      result=state.edges.map(edge=>{
        if(edge.target!==id||!edge.targetHandle?.startsWith("i:"))return "";
        try{
          const key=decodeURIComponent(edge.targetHandle.slice(2));
          return (energyPortMembers(key)?.length??0)>1&&!shown.has(key)?key:"";
        }catch{return "";}
      }).filter(Boolean).join("\n");
      return result;
    };
  },[id,data.spatialBuild?.group,visibleEnergySignature]);
  const legacyEnergyGroups=useStore(legacyEnergySelector);
  const energyPortLayout = JSON.stringify([hiddenEnergyPorts.map(({ key }) => key), visibleEnergyKeys, legacyEnergyGroups]);
  const updateInternals = useBatchedNodeInternals();
  useLayoutEffect(() => {
    updateInternals(id);
  }, [
    id,
    materialPortLayout,
    energyPortLayout,
    runtime?.recipe.id,
    data.sharedRecipes?.extra.length,
    data.sharedRecipes?.order,
    furnaceMachine,
    furnace.autoRecipe,
    !!data.automatic,
    data.virtualCircuit,
    JSON.stringify(Object.entries(data.automatic?.outputs ?? {}).map(([key, stack]) => [key, stack.count > 0])),
    aeMode,
    electric,
    nonRecipe?.settings,
    data.boilerFuel?.kind,
    data.boilerFuel?.key,
    updateInternals,
  ]);
  const { getNode, getNodes, getEdges, updateNodeData, setEdges } = useReactFlow<MachineNode, Wire>();
  const { setNodes: setBoardNodes } = useReactFlow<BoardNode, Wire>();
  const guest = useContext(LanGuestActions);
  const install = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    const held = heldInventoryItem();
    const node = getNode(id);
    if (held?.resource.id === GIANT_OUTPUT_HATCH) {
      const key = target.closest<HTMLElement>(".cc-row[data-giant-output]")?.dataset.giantOutput;
      if (!node || !key) return;
      const upgrade = installGiantOutputHatch(node, held, key);
      if (!upgrade) return;
      event.preventDefault();
      event.stopPropagation();
      window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
      if (guest) guest({ type: "giant-output-hatch", id, key });
      else {
        updateNodeData(id, upgrade.node.data);
        setInventory((bag) => ({ ...bag, held: upgrade.held }));
        setInstallMessage("巨型输出仓已安装");
      }
      return;
    }
    if (held?.resource.id === LIQUID_AIR_HATCH) {
      if (target.closest("button, input, select") || !node) return;
      const upgrade = installLiquidAirHatch(node, held);
      if (!upgrade) return;
      event.preventDefault();
      event.stopPropagation();
      window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
      if (guest) guest({ type: "liquid-air-hatch", id });
      else {
        updateNodeData(id, { liquidAirHatch: true });
        setInventory((bag) => ({ ...bag, held: upgrade.held }));
        setInstallMessage("液态空气仓已安装");
      }
      return;
    }
    if (target.closest("button, input, select, .cc-row, .machine-shared-priority")) return;
    if (!held || node?.type !== "machine") return;
    const sourceStack = !!node.data.nonRecipe && !!node.data.machineItemId &&
      supportsBatchMachineStack(node.data.machineItemId, getPowerStructureArt(node.data.nonRecipe.sourceId), node.data.nonRecipe.sourceId);
    if (sourceStack ? held.resource.kind !== "item" || held.resource.id !== node.data.machineItemId
      : !profile || !isPatternMachine(node)) return;
    const itemId = node.data.machineItemId ?? DEFAULT_MACHINE_ITEM;
    const installingInterface = held.resource.id === ME_INTERFACE_ID;
    if (!installingInterface && held.resource.id !== itemId) return;
    if (!installingInterface && !sourceStack && requiresConstruction(itemId, profile?.structureArt)) return;
    event.preventDefault();
    event.stopPropagation();
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    if (guest) {
      guest({ type: "machine-stack", id, bulk: event.shiftKey && !installingInterface && (sourceStack || supportsBatchMachineStack(itemId)) });
      return;
    }
    const settings = node.data.aePatterns ?? emptyMachinePatterns();
    if (installingInterface && node.data.automatic) {
      setInstallMessage("请退出自动配方后安装 ME 接口");
      return;
    }
    if (installingInterface && node.data.sharedRecipes) {
      setInstallMessage("共享多配方机器暂不支持安装 ME 接口");
      return;
    }
    if (installingInterface ? settings.installed : settings.copies >= MAX_MACHINE_COPIES) {
      setInstallMessage(installingInterface ? "已经安装 ME 接口" : "机器堆叠已达上限");
      return;
    }
    const amount = installingInterface ? 1 :
      machineStackAmount(held.count, settings.copies, event.shiftKey && (sourceStack || supportsBatchMachineStack(itemId)));
    updateNodeData(id, { aePatterns: installingInterface
      ? { ...settings, installed: true } : { ...settings, copies: settings.copies + amount },
      ...(installingInterface ? {} : { paidDevices: addMachinePayment(node.data.paidDevices, itemId, amount) }),
    });
    setInventory((bag) => ({ ...bag, held: held.count > amount ? { ...held, count: held.count - amount } : null }));
    setInstallMessage("");
  };
  const transfer = (side: "inputs" | "outputs", key: string, right: boolean, targetId = id, outputLimit?: number) => {
    if (targetId === id && side === "outputs" && hatchLayout && groupRow) {
      const current = getNode(id);
      const runtime = current?.data.machineRecipe;
      const resource = machinePorts(runtime?.recipe.outputs ?? []).find((entry) => machineSlotKey(entry) === key);
      const hatch = resource && materialHatchKind(side, resource.kind);
      if (hatch && !runtime?.outputs[key]) {
        const peer = [...sharedHatchPeers(hatchLayout, id, hatch)].find((peerId) =>
          (getNode(peerId)?.data.machineRecipe?.outputs[key] ?? 0) > 0);
        if (peer) return transfer(side, key, right, peer);
      }
    }
    if (guest) {
      guest({ type: "slot", id: targetId, side, key, right, outputLimit });
      return;
    }
    const current = getNode(targetId);
    if (current?.type !== "machine" || current.data.aePatterns?.mode === "ae") return;
    const accepts = (patch: Partial<MachineNode["data"]>) =>
      side !== "inputs" || !current.data.spatialBuild?.group || sharedInputEditFits(current, patch, getNodes());
    if (side === "inputs" && key === STEAM_INPUT) {
      const result = transferCardFluid(current.data, side, key, getInventory(), right);
      if (result) { updateNodeData(targetId, result.patch); setInventory(result.inventory); }
      return;
    }
    if (current.data.automatic) {
      const held = getInventory().held?.resource;
      if (side === "inputs" && isSteamConsumer(current.data.machineItemId) && held && fluidInContainer(held)?.id === "steam") return;
      const result = transferAutomaticSlot(current.data.automatic, side, key, getInventory(), right, current.data.uniqueItemInputs, outputLimit);
      if (result && accepts({ automatic: result.state })) {
        updateNodeData(targetId, { automatic: result.state });
        setInventory(result.inventory);
      }
      return;
    }
    const fluid = transferCardFluid(current.data, side, key, getInventory(), right);
    if (fluid) {
      if (!accepts(fluid.patch)) return;
      updateNodeData(targetId, fluid.patch);
      setInventory(fluid.inventory);
      return;
    }
    if (current.data.nonRecipe) {
      const result = transferSourceSlot(current.data, side, key, heldInventoryItem(), right);
      if (!result) return;
      updateNodeData(targetId, { boiler: result.state });
      setInventory((value) => ({ ...value, held: result.held }));
      return;
    }
    if (!current.data.machineRecipe) return;
    const held = heldInventoryItem();
    if (side === "inputs" && held && repeatsMachineInput(current.data, key, held.resource)) return;
    const section = machineSection(current.data, key);
    if (!section.state) return;
    const result = transferMachineSlot(section.state, side, section.key, held, right);
    if (!result) return;
    const patch = patchMachineSection(current.data, section.index, result.state);
    if (!accepts(patch)) return;
    updateNodeData(targetId, patch);
    setInventory((value) => ({ ...value, held: result.held }));
  };
  const transferAuto = (right: boolean) => {
    if (guest) {
      guest({ type: "slot", id, side: "inputs", key: AUTO_FURNACE_INPUT, right });
      return;
    }
    const current = getNode(id);
    const result = current?.data.furnace && transferFurnaceInput(current.data.machineRecipe, current.data.furnace, heldInventoryItem(), right);
    if (!result) return;
    updateNodeData(id, { furnace: result.furnace, machineRecipe: result.state });
    setInventory((value) => ({ ...value, held: result.held }));
  };
  const setRecipeMode = (enabled: boolean) => {
    if (guest) {
      if (furnaceMachine) guest({ type: "furnace-mode", id, automatic: enabled });
      else guest({ type: "machine-automatic", id, enabled });
      return;
    }
    const current = getNode(id);
    const next = current && switchMachineRecipeMode(current, enabled, getEdges(), getNodes().length);
    if (!next) { setInstallMessage("无法切换配方模式"); return; }
    setBoardNodes((nodes) => [...nodes.map((node) => node.id === id ? next.node : node), ...next.drops]);
    setEdges(next.edges);
    setInstallMessage("");
  };
  const changeFurnaceFuel = (fuelId: string) => {
    if (guest) {
      guest({ type: "furnace-fuel", id, fuelId }, (accepted) =>
        setInstallMessage(accepted ? "" : "请先取出槽内原燃料"));
      return;
    }
    const node = getNode(id);
    if (!node) return;
    const next = selectFurnaceFuel(node.data.furnace ?? emptyFurnace(), fuelId);
    if (!next) {
      setInstallMessage("请先取出槽内原燃料");
      return;
    }
    const updated = { ...node, data: { ...node.data, furnace: next } };
    updateNodeData(id, updated.data);
    setEdges((edges) => edges.filter((edge) => edge.target !== id ||
      edge.targetHandle !== portId("input", FURNACE_FUEL_SLOT) ||
      wireStillFits(edge, (key) => key === id ? updated : getNode(key))));
    setInstallMessage("");
  };
  const transferFuel = (right: boolean) => {
    if (guest) {
      guest({ type: "slot", id, side: "fuel", key: FURNACE_FUEL_SLOT, right });
      return;
    }
    const current = getNode(id);
    if (!current || !isFurnace(current.data.machineItemId)) return;
    const result = transferFurnaceFuel(
      current.data.furnace ?? emptyFurnace(),
      heldInventoryItem(),
      right,
    );
    if (!result) return;
    updateNodeData(id, { furnace: result.furnace });
    setInventory((value) => ({ ...value, held: result.held }));
  };
  const selectRecipe = (side: "input" | "output") => {
    if (furnace.autoRecipe) return;
    if (!profile || runtime || aeMode) return;
    const held = heldInventoryItem();
    const current = getNode(id);
    openMachineRecipeBrowser(
      { nodeId: id, ...profile, maxTier: current?.type === "machine" ? machineRecipeMaxTier(current) : undefined },
      held ? { ...held.resource, role: side === "input" ? "takes" : "makes" } : undefined,
    );
  };
  const handlers: LookupHandlers = {
    onBrowseResource: () => {},
    onHoverSlot: () => {},
    onChipMenu: (event) => {
      event.preventDefault();
      event.stopPropagation();
    },
  };
  const automatic = data.automatic;
  const [automaticSlotMenu, setAutomaticSlotMenu] = useState<{ index: number; anchor: MenuAnchor }>();
  const menuSlot = automaticSlotMenu && automatic?.inputs[automaticSlotMenu.index];
  const closeAutomaticSlotMenu = () => setAutomaticSlotMenu(undefined);
  const automaticRows = (side: "inputs" | "outputs") => {
    if (!automatic) return null;
    let rows: { key: string; displayKey?: string; capacity?: number; kind: string; stack?: Stack; lock?: IndexedResource; circuit?: true; overflow?: true; handle?: string; anchorHandles?: string[] }[] =
      side === "inputs" ? automatic.inputs.map((slot, i) => ({
      key: String(i), capacity:slot.capacity, stack: slot.stack, lock: slot.lock, kind: slot.kind, circuit: slot.circuit, overflow: slot.overflow,
      handle: !slot.overflow && automatic.inputs.findIndex((entry) => !entry.overflow && entry.kind === slot.kind) === i ? automaticInputKey(slot.kind) : undefined,
    })) : Object.entries(automatic.outputs)
      .filter(([key, stack]) => stack.count > 0 ||
        getEdges().some((edge) => edge.source === id && edge.sourceHandle === portId("output", key)))
      .map(([key, stack]) => ({
      key, stack, lock: undefined, kind: stack.resource.kind, circuit: undefined, overflow: undefined, handle: key,
    }));
    const direction = side === "inputs" ? "input" : "output";
    if (side === "outputs") {
      const [, , , itemSlots, fluidSlots] = automaticLayout(data);
      for (const [kind, limit] of [["item", itemSlots], ["fluid", fluidSlots]] as const) {
        const physical=materialHatchLimits(data,kind==="item"?"itemOutput":"fluidOutput");
        if(physical) {
          const original=rows.filter(row=>row.kind===kind);
          rows=rows.filter(row=>row.kind!==kind);
          const slots=physical.slice(0,limit);
          let cursor=0;
          for(const row of original){
            const stock=row.stack!;
            let left=stock.count, part=0;
            // One logical transfer key can occupy several physical slots. Keep its existing wire ID
            // on the first visible portion and make every portion individually inspectable.
            while(left>0 && cursor<slots.length){
              const cap=slots[cursor++], count=Math.min(left,cap);
              if(count<=0) break;
              rows.push({...row,displayKey:row.key+":"+part,capacity:cap,stack:{...stock,count},handle:part===0?row.handle:undefined});
              left-=count;part++;
            }
            if(left>0 || !part) rows.push({...row,displayKey:row.key+":remaining",stack:{...stock,count:left},
              overflow:left>0?true:undefined,handle:part===0?row.handle:undefined});
          }
          const first=cursor;
          for(;cursor<slots.length;cursor++) rows.push({key:kind+":empty:"+cursor,kind,
            capacity:slots[cursor],handle:cursor===first?autoOutputPort(kind):undefined});
          continue;
        }
        // A linked resource at zero count needs an anchor, not an additional
        // physical slot. Existing generic outputs likewise keep their anchor
        // on the real occupied slot when no empty slot remains.
        const emptyLinked = limit > 0 ? rows.filter((row) => row.kind === kind && !row.stack?.count)
          .flatMap((row) => row.handle ? [row.handle] : []) : [];
        if (limit > 0) rows = rows.filter((row) => row.kind !== kind || !!row.stack?.count);
        const occupied = rows.filter((row) => row.kind === kind);
        const used = occupied.length;
        let anchor = occupied[0];
        for (let i = used; i < limit; i++) {
          const row = { key: kind + ":empty:" + i, kind, handle: i === used ? autoOutputPort(kind) : undefined };
          rows.push(row);
          anchor ??= row;
        }
        if (anchor && limit > 0) {
          const aliases = [...emptyLinked, ...(used >= limit ? [autoOutputPort(kind)] : [])];
          if (aliases.length) anchor.anchorHandles = aliases;
        }
      }
    }
    return <div className="machine-buffer-rows nodrag nopan">
      {rows.map(({ key, displayKey, capacity, stack, lock, kind, circuit, overflow, handle, anchorHandles }) => <div key={displayKey ?? key}
        className={(side === "inputs" || !stack?.count) && !ownsVisibleHatch(side, kind, stack?.resource.id ?? lock?.id) ? "machine-hidden-shared-slot" : undefined}
        onContextMenuCapture={side === "inputs" && !overflow ? (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (kind === "fluid" && getInventory().held) {
            transfer(side, key, true);
            return;
          }
          setAutomaticSlotMenu({ index: Number(key), anchor: {
            left: event.clientX, top: event.clientY, bottom: event.clientY,
          } });
        } : undefined}>
        {!stack && !lock ? <div className="cc-row machine-recipe-picker nodrag" data-side={direction}
          data-port={handle ? "" : undefined}
          title={circuit ? "集成电路" : (kind === "fluid" ? "流体槽" : "物品槽") + (capacity!==undefined ? " · 容量 "+capacity.toLocaleString()+(kind==="fluid"?" L":"") : "")}
          onPointerDown={side === "inputs" ? (event) => {
            if (event.button !== 0 || (event.target as HTMLElement).closest(".resource-slot-handle")) return;
            event.stopPropagation();
            transfer(side, key, false);
          } : undefined}
          onContextMenu={side === "inputs" ? (event) => event.preventDefault() : undefined}>
          <span className="machine-recipe-plus" aria-hidden>＋</span>
          {anchorHandles?.map((anchor) => <PortHandle key={anchor} side={direction} id={portId(direction, anchor)} anchorOnly />)}
          {handle && <PortHandle side={direction} id={portId(direction, handle)} />}
        </div> : <LookupRow side={direction} resource={{ ...(stack?.resource ?? lock ??
          automaticPort(automatic, side, handle ?? "") ??
          { id: "special:empty-auto-slot", kind, recipeCount: 0, displayName: circuit ? "集成电路" : kind === "fluid" ? "流体槽" : "物品槽" }), amount: 1 }}
          amount={{ text: kind === "fluid" ? formatStoredLitres(stack?.count ?? 0) : stack?.count.toLocaleString() ?? "0" }} handlers={handlers} keyboardBrowseOnly
          handleId={handle ? portId(direction, handle) : undefined}
          anchorIds={anchorHandles?.map((anchor) => portId(direction, anchor))}
          tip={capacity!==undefined ? "缓存上限 "+capacity.toLocaleString()+(kind==="fluid"?" L":"") : undefined}
          onSlotTransfer={side === "inputs" || stack ? (right) => transfer(side, key, right,id,side==="outputs"&&capacity!==undefined?stack?.count:undefined) : undefined} />}
        {overflow && <small>旧槽库存 · 仅取出</small>}
      </div>)}
      {side === "inputs" && automaticSlotMenu && menuSlot && !menuSlot.overflow && (
        <MenuPortal anchor={automaticSlotMenu.anchor} width={155} maxHeight={110} label="AUTO 槽位" onClose={closeAutomaticSlotMenu}>
          <button type="button" className="cm-row" role="menuitem"
            disabled={!!menuSlot.fixed || (!menuSlot.lock && !menuSlot.stack && !heldInventoryItem())}
            onClick={() => {
              const index = automaticSlotMenu.index;
              if (guest) guest({ type: "machine-auto-lock-slot", id, index });
              else {
                const current = getNode(id)?.data.automatic;
                const next = current && toggleAutomaticLock(current, index, heldInventoryItem());
                if (next) updateNodeData(id, { automatic: next });
              }
              closeAutomaticSlotMenu();
            }}>{menuSlot.lock ? "解锁槽位" : "锁定槽位"}</button>
          {heldInventoryItem() && <button type="button" className="cm-row" role="menuitem" onClick={() => {
            transfer("inputs", String(automaticSlotMenu.index), true);
            closeAutomaticSlotMenu();
          }}>{menuSlot.kind === "fluid" ? "转移流体" : "放入一个"}</button>}
        </MenuPortal>
      )}
      {side === "outputs" && !rows.length && <small>等待产出</small>}
    </div>;
  };
  const queuedInput = furnace.autoRecipe ? legacyAutomaticInput(runtime) ?? furnace.autoInput : undefined;
  const displayedInput = queuedInput?.resource;
  const cachedInput = displayedInput;
  const cachedPicture = useMachinePicture(
    furnaceMachine && cachedInput?.kind === "item" && (!cachedInput.iconPath || !cachedInput.displayName || cachedInput.displayName === cachedInput.id) ? cachedInput.id : null,
  );
  const cachedDetails = cachedInput && cachedPicture?.id === cachedInput.id
    ? {
        iconPath: cachedInput.iconPath || cachedPicture.iconPath,
        displayName: chineseResourceName(cachedPicture) || cachedPicture.displayName || cachedInput.displayName,
      }
    : undefined;
  const sourceSlotMenu = useSourceSlotMenu<{ side: "inputs" | "outputs"; key: string }>();
  const sourceModel = sourceFlows(data);
  const solidBoilerFuel = boiler && sourceModel?.inputs.find((flow) => flow.unit === "item");
  const sourceSlots = (side: "inputs" | "outputs") => (
    <div className="machine-buffer-rows nodrag">
      {sourceModel?.[side].map((flow) => {
        const key = generatorSlotKey(flow.resource);
        const direction = side === "inputs" ? "input" : "output";
        const count = Math.floor((boilerState[side]?.[key] ?? 0) + 1e-9);
        return <LookupRow key={key} side={direction}
          resource={{ ...generatorResource(flow), amount: count }}
          amount={showCounts ? { text: count.toLocaleString() } : displayRate(flow.perSecond, rateUnit, flow.unit === "L")}
          handleId={portId(direction, key)} keyboardBrowseOnly handlers={handlers}
          tip={flow.unit === "L" && (side === "outputs" || steamTurbine)
            ? `缓存上限 ${(side === "inputs" ? sourceInputCapacity(data, flow) : sourceOutputCapacity(data, flow)).toLocaleString()} L` : undefined}
          onSlotContextMenu={(event) => sourceSlotMenu.open(event, { side, key })}
          onSlotTransfer={(showCounts || flow.unit === "L") ? (right) => transfer(side, key, right) : undefined}
        />;
      })}
    </div>
  );
  const requiredCircuit = runtime && !automatic && !aeMode
    ? recipeVirtualCircuit(data.machineItemId ?? "", runtime.recipe, data.virtualCircuit) : undefined;
  const slots = (side: "inputs" | "outputs", state = runtime, section = 0) => {
    if (!state) return null;
    const levels = side === "outputs" ? distillationOutputLevels(data, state.recipe.outputs) : undefined;
    const circuit = data.sharedRecipes ? recipeVirtualCircuit(data.machineItemId ?? "", state.recipe, state.virtualCircuit ?? data.virtualCircuit) : requiredCircuit;
    return machinePorts(state.recipe[side]).filter((resource) => side !== "inputs" || (!isSteamBufferSlot(state.recipe, resource) && !suppliesVirtualCircuit(circuit, resource)))
        .map((resource, index) => (
          <div key={machineSlotKey(resource)} className={(side === "inputs" || !state[side][machineSlotKey(resource)]) && !ownsVisibleHatch(side, resource.kind, resource.id)
            ? "machine-hidden-shared-slot" : "machine-hatch-slot"}>
          <LookupRow
            side={side === "inputs" ? "input" : "output"}
            resource={
              side === "inputs" && state.inputs[machineSlotKey(resource)] > 0
                ? { ...resource, ...state.inputItems?.[machineSlotKey(resource)],
                    ...(index === 0 ? cachedDetails : undefined) }
                : resource
            }
            amount={showCounts || section > 0
              ? { text: resource.kind === "fluid"
                ? formatStoredLitres(state[side][machineSlotKey(resource)] || 0, resource.amount < 1)
                : (state[side][machineSlotKey(resource)] || 0).toLocaleString() }
              : displayRate(
                  (nominal?.rate ?? 0) * resource.amount * (side === "inputs"
                    ? resource.consumed === false ? 0 : resource.consumeChance ?? 1
                    : resource.chance ?? 1),
                  rateUnit,
                  resource.kind === "fluid",
                )}
            onSlotTransfer={(showCounts || section > 0 || resource.kind === "fluid") ? (right) => transfer(side, sharedSlot(section, machineSlotKey(resource)), right) : undefined}
            handleId={portId(side === "inputs" ? "input" : "output", furnaceMachine && index === 0 ? (side === "outputs" ? FURNACE_OUTPUT : AUTO_FURNACE_INPUT) : sharedSlot(section, machineSlotKey(resource)))}
            giantOutputSlot={side === "outputs" && resource.kind === "fluid"
              ? sharedSlot(section, machineSlotKey(resource)) : undefined}
            tip={state.hatchLimits?.[side][machineSlotKey(resource)] !== undefined ? `缓存上限 ${(side==="inputs"?machineInputCapacity(resource,data.liquidAirHatch,state):machineOutputCapacity(state,resource)).toLocaleString()}${resource.kind==="fluid"?" L":""}` : side === "outputs" && resource.kind === "fluid"
              ? levels?.has(resource.id)
                ? `第 ${levels.get(resource.id)} 层流体输出仓`
                : state.giantOutputs?.includes(machineSlotKey(resource))
                ? `巨型输出仓 · 缓存上限 ${GIANT_OUTPUT_CAPACITY.toLocaleString()} L`
                : "可拖入巨型输出仓升级缓存"
              : side === "inputs" && isLiquidAir(resource)
              ? data.liquidAirHatch
                ? `液态空气仓 · 缓存上限 ${LIQUID_AIR_INPUT_CAPACITY.toLocaleString()} L`
                : "可拖入液态空气仓升级缓存"
              : undefined}
            keyboardBrowseOnly
            handlers={handlers}
          />
          </div>
        ));
  };
  const shared = runtime ? data.sharedRecipes : undefined;
  const deleteRecipe = (section: number) => {
    if (!window.confirm("移除此配方及其连线？")) return;
    if (guest) {
      guest({ type: "shared-recipe-remove", id, section });
      return;
    }
    const current = getNode(id);
    const result = current && editMachineRecipes(current, { mode: "remove", section }, undefined, getEdges(), getNodes());
    if (!result || typeof result === "string") { setInstallMessage(typeof result === "string" ? result : "无法移除配方"); return; }
    setBoardNodes(nodes => [...nodes.map(node => node.id === id ? result.node : node), ...result.drops]);
    setEdges(result.edges);
  };
  const moveRecipe = (section: number, direction: -1 | 1) => {
    if (guest) {
      guest({ type: "shared-recipe-move", id, section, direction });
      return;
    }
    const current = getNode(id)?.data.sharedRecipes;
    if (!current) return;
    const next = moveSharedRecipe(current, section, direction);
    if (next) updateNodeData(id, { sharedRecipes: next });
  };
  const changePriority = (section: number, priority: number, expectedRecipe: string) => {
    if (guest) {
      guest({ type: "shared-recipe-priority", id, section, priority, expectedRecipe });
      return;
    }
    const current = getNode(id);
    const next = current && setSharedRecipePriority(current.data, section, priority, expectedRecipe);
    if (next && next !== current?.data) updateNodeData(id, next);
  };
  const changeCopyLimit = (section: number, limit: number | null, expectedRecipe: string) => {
    if (guest) {
      guest({ type: "shared-recipe-copy-limit", id, section, limit, expectedRecipe });
      return;
    }
    const current = getNode(id);
    const next = current && setSharedRecipeCopyLimit(current.data, section, limit, expectedRecipe);
    if (next && next !== current?.data) updateNodeData(id, next);
  };
  const emptyAutoSlot = (side: "input" | "output") => (
    <div className="cc-row machine-recipe-picker nodrag" data-side={side} data-port=""
      onPointerDown={side === "input" ? (event) => {
        if ((event.button !== 0 && event.button !== 2) || (event.target as HTMLElement).closest(".resource-slot-handle")) return;
        if (!heldInventoryItem()) return;
        event.stopPropagation();
        transferAuto(event.button === 2);
      } : undefined}
      onContextMenu={side === "input" ? (event) => event.preventDefault() : undefined}>
      <span className="machine-recipe-plus" aria-hidden>＋</span>
      <PortHandle side={side} id={portId(side, side === "input" ? AUTO_FURNACE_INPUT : FURNACE_OUTPUT)} />
    </div>
  );
  const emptySlot = (side: "input" | "output") => (
    <button
      type="button"
      className="cc-row machine-recipe-picker nodrag"
      data-side={side}
      data-port=""
      disabled={!profile}
      aria-label={`${side === "input" ? "输入" : "输出"}槽：选择机器配方`}
      title={profile ? "选择当前机器的配方" : "该机器的配方配置尚未接入"}
      onClick={(event) => {
        event.stopPropagation();
        selectRecipe(side);
      }}
    >
      <span className="machine-recipe-plus" aria-hidden>＋</span>
      {furnaceMachine && <PortHandle side={side} id={portId(side, side === "output" ? FURNACE_OUTPUT : AUTO_FURNACE_INPUT)} />}
    </button>
  );
  const picture = useMachinePicture(visualItemId);
  const canTunePower = useDebugMode() && !guest;
  const [panel, setPanel] = useState<MenuAnchor>();
  const pins = data.pinnedSettings ?? [];
  const controls: MachineSetting[] = [];
  const dedicatedDynamo = nonRecipe?.sourceId === CHEMICAL_ENGINE_SOURCE ? chemicalDynamo(data) : undefined;
  if ((panel || pins.length > 0) && (nonRecipe || electric)) {
      const paused = !!data.nonRecipePaused;
      controls.push({ id: "power", label: "机器开关", control: <button type="button" className="machine-settings-action"
        onClick={() => {
          if (guest) guest({ type: "nonrecipe-toggle", id, paused: !paused });
          else if (!data.sharedStructureError) updateNodeData(id, sourcePause(data, !paused));
        }}><span className="machine-action-full">{paused ? "开启机器" : "关闭机器"}</span>
        <span className="machine-action-value">{paused ? "开启" : "关闭"}</span></button> });
    }
  if ((panel || pins.length > 0) && !nonRecipe) {
    if (data.machineItemId === EBF_ITEM) {
      const part = constructionParts(EBF_ITEM)?.find((entry) => isBlastCoil(entry.id));
      if (part?.options) {
        const selected = data.blastCoilId ?? data.installedStructure?.[part.id] ?? "";
        const options = part.options.filter((option) => isBlastCoil(option.id)).sort((a, b) =>
              (blastHeatAvailable(EBF_ITEM, a.id, 2) ?? 0) - (blastHeatAvailable(EBF_ITEM, b.id, 2) ?? 0))
              .map((option) => ({ value: option.id, label: option.label.replace(/线圈方块$/, "") }));
        const change = canTunePower ? (value: string) => {
            const current = getNode(id);
            if (!canTunePower || !isBlastCoil(value) || !current || current.data.machineItemId !== EBF_ITEM || current.data.pendingConstruction) return;
            updateNodeData(id, { blastCoilId: value,
              installedStructure: { ...current.data.installedStructure, [part.id]: value } });
        } : undefined;
        controls.unshift({ id: "heating-coil", label: "加热线圈",
          control: <HeatingCoilPick value={selected} options={options} onChange={change} />,
          pinnedControl: <HeatingCoilPick value={selected} options={options} onChange={change} pinned /> });
      }
    }
    if (!aeMode && !furnaceMachine && !nonRecipe && profile?.recipeMaps.length) {
      controls.push({ id: "unique-inputs", label: "输入去重", control: <button type="button" className="machine-settings-action"
        aria-pressed={!!data.uniqueItemInputs} title="相同物品只占一个进料槽"
        onClick={() => {
          const current = getNode(id);
          if (!current) return;
          const enabled = !current.data.uniqueItemInputs;
          if (guest) guest({ type: "machine-unique-inputs", id, enabled });
          else updateNodeData(id, { uniqueItemInputs: enabled });
        }}><span className="machine-action-full">输入去重 · {data.uniqueItemInputs ? "开启" : "关闭"}</span>
        <span className="machine-action-value">{data.uniqueItemInputs ? "开启" : "关闭"}</span></button> });
    }
    if (!aeMode) {
      for (const [side, label] of [["inputs", "清空输入"], ["outputs", "清空输出"]] as const) {
        controls.push({ id: side, label, control: <button type="button" className="machine-settings-action"
          title="丢弃该侧槽位的缓存" onClick={() => {
            if (guest) { guest({ type: "machine-clear-cache", id, side }); return; }
            const current = getNode(id);
            const next = current && clearMachineSideCache(current.data, side);
            if (next) updateNodeData(id, next);
          }}><span className="machine-action-full">{label}</span><span className="machine-action-value">清空</span></button> });
      }
    }
    if (!isSeedGenerator(data.machineItemId) && !furnaceMachine && !aeMode && !nonRecipe && profile?.recipeMaps.length && !data.aePatterns?.installed) {
      controls.push({ id: "automatic", label: "自动配方", control: <button type="button"
        className="machine-settings-action" aria-pressed={!!automatic}
        onClick={() => setRecipeMode(!automatic)}><span className="machine-action-full">自动配方 · {automatic ? "开启" : "关闭"}</span>
        <span className="machine-action-value">{automatic ? "开启" : "关闭"}</span></button> });

    }
    if (furnaceMachine) {
      if (!aeMode) controls.push({ id: "automatic", label: "自动配方", control: <button type="button"
        className="machine-settings-action" aria-pressed={!!furnace.autoRecipe}
        onClick={() => setRecipeMode(!furnace.autoRecipe)}><span className="machine-action-full">自动配方 · {furnace.autoRecipe ? "开启" : "关闭"}</span>
        <span className="machine-action-value">{furnace.autoRecipe ? "开启" : "关闭"}</span></button> });
      controls.push({ id: "fuel", label: "燃料", control: <ModPick nested searchable value={furnace.fuelId ?? ""} label="熔炉燃料"
        options={[{ value: "", label: "自动接受燃料" }, ...furnaceFuelIds.map((fuelId) => ({
          value: fuelId, label: chineseResourceName({ id: fuelId, kind: "item" }) ?? fuelId,
        }))]} onChange={changeFurnaceFuel} /> });
    } else if (electric) {
      controls.push({ id: "energy", label: "清空电量", control: <button type="button" className="machine-settings-action"
        onClick={() => {
          if (guest) { guest({ type: "machine-clear-energy", id }); return; }
          const current = getNode(id);
          if (!current) return;
          const stored = productionEnergy(current.data);
          if (stored.stored > 0) updateNodeData(id, { energy: { ...stored, stored: 0, hatchStored: undefined } });
        }}><span className="machine-action-full">清空电量</span><span className="machine-action-value">清空</span></button> });
    }
  }
  const sourceInfo = (panel || pins.length) && nonRecipe && !furnaceMachine ? sourceSettingsInfo(data) ?? nonRecipe : undefined;
  const sourceControls = sourceInfo ? [
    ...controls.filter(({ id }) => id === "power"),
    ...sourceSettingControls(sourceInfo, (key, value) => {
      const current = getNode(id);
      if (!current) return;
      const next = configureSource(current.data, key, value);
      if (!next) {
        setInstallMessage("无法应用此设置。请清空受影响的槽位，或选择有游戏资源的选项");
        return;
      }
      if (guest) {
        guest({ type: "nonrecipe-setting", id, key, value });
        setInstallMessage("");
        return;
      }
      updateNodeData(id, next);
      setInstallMessage("");
    }),
  ] : [];
  const togglePin = (setting: MachineSettingId) => {
    if (guest) { guest({ type: "machine-pin-setting", id, setting }); return; }
    const current = getNode(id);
    if (!current) return;
    const existing = current.data.pinnedSettings ?? [];
    updateNodeData(id, { pinnedSettings: existing.includes(setting)
      ? existing.filter((entry) => entry !== setting) : [...existing, setting] });
  };
  const machinePicture = (sharedProgress?: ReactNode) => (
      <div className="cc-pic">
        {!shared && !aeMode && supportsVirtualCircuit(data.machineItemId, runtime?.recipe) && (
          <VirtualCircuitSlot value={requiredCircuit ?? data.virtualCircuit} onChange={requiredCircuit ? undefined : (value) => {
            if (guest) guest({ type: "machine-virtual-circuit", id, value });
            else updateNodeData(id, { virtualCircuit: value });
          }} />
        )}
        {art ? (
          <img
            className="cc-art"
            src={art}
            alt=""
            draggable={false}
            onError={() => setFailedArt(art)}
          />
        ) : picture ? (
          <span className="cc-machine base-machine-art">
            <ResourceArt resource={picture} iconPixelSize={109} />
          </span>
        ) : (
          <div className="base-machine-placeholder" aria-label="加载机器图片" />
        )}
        <div className="cc-count base-machine-count" data-run={`×${copies}`} aria-label={`机器数量 ${copies}`} />
        {(nonRecipe?.sourceId === "large-combustion-engine" || nonRecipe?.sourceId === "extreme-combustion-engine" ||
          nonRecipe?.sourceId === "large-semifluid-generator") &&
          <div className="furnace-work nodrag"><span className="furnace-status">
            {data.nonRecipePaused ? "已关闭" : ((boilerState.engine?.efficiency ?? 0) < 2000 ? "启动 " : "效率 ") +
              ((boilerState.engine?.efficiency ?? 0) / 100).toFixed(1) + "%"}
          </span></div>}
        {boilerState.engineCycle && nonRecipe && !dynamoProblem && <div className="furnace-work nodrag">
          <span className="furnace-status">
            {boilerState.engineCycle.fault && !(nonRecipe.sourceId === "large-rocket-engine" && boilerState.engineCycle.fault === "dynamo")
              ? ENGINE_FAULTS[boilerState.engineCycle.fault] : data.nonRecipePaused
              ? nonRecipe.sourceId === CHEMICAL_ENGINE_SOURCE && boilerState.engineCycle.left ? "本批完成后关闭" : "已关闭"
              : nonRecipe.sourceId === "large-neutralization-engine" ? "有毒残渣 " + boilerState.engineCycle.residue.toLocaleString()
              : nonRecipe.sourceId === "universal-chemical-fuel-engine" && boilerState.engineCycle.heat < 200
                ? "启动 " + boilerState.engineCycle.heat + " / 200 刻"
                : (boilerState.engineCycle.boosted ? "增压 · " : "") + "燃烧余 " + boilerState.engineCycle.left + " 刻"}
          </span>
        </div>}
        {(nonRecipe?.sourceId === "solid-oxide-fuel-cell-1" || nonRecipe?.sourceId === "solid-oxide-fuel-cell-2") &&
          <div className="furnace-work nodrag"><span className="furnace-status">
            {data.nonRecipePaused ? "已关闭" : (boilerState.sofcWarmup ?? 0) >= 10_000
              ? "已预热" : "预热 " + ((boilerState.sofcWarmup ?? 0) / 100).toFixed(1) + "%"}
          </span></div>}
        {steamTurbine && data.nonRecipePaused && <div className="furnace-work nodrag"><span className="furnace-status">已关闭</span></div>}
        {boiler && (
          <div className="furnace-work nodrag">
            {solidBoilerFuel && (
              <div
                className="furnace-progress"
                role="progressbar"
                aria-label="燃烧进度"
                aria-valuemin={0}
                aria-valuemax={boilerState.fuelTotal}
                aria-valuenow={boilerState.fuelRemaining}
              >
                <span
                  className="furnace-progress-fill"
                  style={{
                    width: `${
                      boilerState.fuelTotal
                        ? Math.min(100, (boilerState.fuelRemaining / boilerState.fuelTotal) * 100)
                        : 0
                    }%`,
                  }}
                />
                <span className="furnace-progress-time">
                  {boilerState.fuelRemaining.toFixed(1)} /{" "}
                  {boilerState.fuelTotal.toFixed(1)} 秒
                </span>
              </div>
            )}
            <span className="furnace-status">
              {solidBoilerFuel
                ? boilerState.fuelRemaining > 0
                  ? "燃烧中"
                  : "等待燃料"
                : "运行中"}
            </span>
          </div>
        )}
        {furnaceMachine && !aeMode && (
          <div className="furnace-work nodrag">
            <div
              className="furnace-progress"
              role="progressbar"
              aria-label="熔炉加工进度"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, runtime?.recipe.durationTicks ?? 0) / 20}
              aria-valuenow={runtime?.processing?.progressSeconds ?? 0}
            >
              <span
                className="furnace-progress-fill"
                style={{
                  width: `${runtime?.recipe.durationTicks ? Math.min(100, (((runtime.processing?.progressSeconds ?? 0) * 20) / runtime.recipe.durationTicks) * 100) : 0}%`,
                }}
              />
              <span className="furnace-progress-time">
                {(runtime?.processing?.progressSeconds ?? 0).toFixed(1)} /{" "}
                {((runtime?.recipe.durationTicks ?? 0) / 20).toFixed(1)} 秒
              </span>
            </div>
            <span className="furnace-status">{furnaceStatus(runtime, furnace)}</span>
            <span className="furnace-burn">燃烧剩余 {furnace.burnRemaining.toFixed(1)} 秒</span>
          </div>
        )}
        {electric && !aeMode && !shared && (
          <div className="furnace-work nodrag nopan nowheel">
            <div
              className="furnace-progress"
              role="progressbar"
              aria-label="电力加工进度"
              aria-valuemin={0}
              aria-valuemax={Math.max(1, electricStats.durationTicks)}
              aria-valuenow={(activeRuntime?.processing?.progressSeconds ?? 0) * 20}
            >
              <span
                className="furnace-progress-fill"
                style={{
                  width: `${electricStats.durationTicks ? Math.min(100, (((activeRuntime?.processing?.progressSeconds ?? 0) * 20) / electricStats.durationTicks) * 100) : 0}%`,
                }}
              />
              <span className="furnace-progress-time">
                {(activeRuntime?.processing?.progressSeconds ?? 0).toFixed(1)} /{" "}
                {((electricStats.durationTicks ?? 0) / 20).toFixed(1)} 秒
              </span>
            </div>
            <HatchIssueTooltip className="furnace-status" issue={currentHatchIssue}>
              {currentHatchIssue?.message ?? (data.powerShutdown ? "电量不足，已关机" : pausedStatus ?? (automaticAwaitingOutput(data) ? "输出缓存已满" : electricStatus(activeRuntime, energy, data.machineItemId, data.blastCoilId, copies, data.liquidAirHatch)))}
            </HatchIssueTooltip>
          </div>
        )}
        {sharedProgress}
        {data.machineItemId === EBF_ITEM && (
          <div className="furnace-work">
            <span>{availableHeat === undefined ? "线圈未记录" : `可用炉温 ${availableHeat.toLocaleString()} K`}</span>
            {requiredHeat !== undefined && <span>最低炉温 {requiredHeat.toLocaleString()} K</span>}
          </div>
        )}
        {aeMode && <MachineAEProgress id={id} availableHeat={availableHeat} tier={energy.tier} paused={data.nonRecipePaused} shutdown={data.powerShutdown} finishOnPause={finishesCurrentBatch} />}
        {installMessage && <small role="status">{installMessage}</small>}
        {timedMachine && !shared && (
          <div className="furnace-work nodrag nopan nowheel">
            <div
              className="furnace-progress"
              role="progressbar"
              aria-label="加工进度"
              aria-valuemin={0}
              aria-valuemax={Math.max(0, activeRuntime?.recipe.durationTicks ?? 0) / 20}
              aria-valuenow={activeRuntime?.processing?.progressSeconds ?? 0}
            >
              <span
                className="furnace-progress-fill"
                style={{
                  width: `${activeRuntime?.recipe.durationTicks ? Math.min(100, (((activeRuntime.processing?.progressSeconds ?? 0) * 20) / activeRuntime.recipe.durationTicks) * 100) : 0}%`,
                }}
              />
              <span className="furnace-progress-time">
                {(activeRuntime?.processing?.progressSeconds ?? 0).toFixed(1)} /{" "}
                {((activeRuntime?.recipe.durationTicks ?? 0) / 20).toFixed(1)} 秒
              </span>
            </div>
            <HatchIssueTooltip className="furnace-status" issue={currentHatchIssue}>{currentHatchIssue?.message ?? ((finishesCurrentBatch ? pausedStatus : undefined) ?? (automaticAwaitingOutput(data) ? "输出缓存已满" : timedStatus(steamRuntime(activeRuntime, steamStored(data)), data.liquidAirHatch)))}</HatchIssueTooltip>
            <span className="furnace-burn">按配方时间 · 不耗电</span>
          </div>
        )}
      </div>
  );
  return (
    <div
      className="cc-card base-empty-card production-machine-card"
      data-hatch-scroll={data.installedStructure || data.spatialBuild ? "" : undefined}
      onScrollCapture={(event)=>{if((event.target as HTMLElement).classList.contains("cc-rail")) updateInternals(id);}}
      data-hatch-group-row={groupRow ? (groupRow.index === 0 ? "first" :
        groupRow.index === groupRow.members.length - 1 ? "last" : "middle") : undefined}
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
      onPointerUpCapture={install}
    >
      {warningTitle && <div className="machine-structure-error"
        data-cleanroom-warning={!!roomWarning && !data.sharedStructureError && !dynamoWarningTitle || undefined} role="status">
        <strong>{warningTitle}</strong>
        {data.sharedStructureError ? <span>请调整仓室后手动开机</span>
          : dynamoWarningDetail && <span>{dynamoWarningDetail}</span>}
      </div>}
      <div className="cc-head card-drag">
        <button
          type="button"
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="卡片操作"
          aria-haspopup="menu"
          onClick={(event) => openCardActions(id, event.currentTarget)}
        ><span className="cc-key-glyph" aria-hidden /></button>
        <button
          type="button"
          className="cc-key nodrag"
          data-glyph="gear"
          aria-label="机器设置"
          aria-expanded={!!panel}
          data-menu-anchor=""
          onClick={(event) => setPanel(panel ? undefined : anchorOf(event.currentTarget))}
        ><span className="cc-key-glyph" aria-hidden /></button>
        <CardTitle id={id}>{title}{data.sharedRecipes ? ` · ${1 + data.sharedRecipes.extra.length} 个配方` : ""}</CardTitle>
        {data.aePatterns?.installed && <button className="cc-chip nodrag nopan" type="button"
          onClick={() => setPatternsOpen(true)} title="打开机器样板">样板</button>}
        {electric && !steamTurbine && <EnergyControls data={data} energy={showRatedHatchAmps ? { ...energy, amps: headerAmps } : energy} runtime={activeRuntime} inputAmps={headerAmps}
          activeDraw={activeDraw} onTune={canTunePower ? (part, value) => {
            const current = getNode(id);
            if (!current) return;
            const currentCopies = current.data.aePatterns?.copies ?? 1;
            const total = part === "amps" && value !== undefined && (current.data.spatialBuild || current.data.installedStructure)
              ? value * currentCopies : value;
            const patch = tuneProductionPower(current.data, part, total);
            if (patch) updateNodeData(id, patch);
          } : undefined} />}
        {hasGeneratorPort && <EnergyControls data={data} energy={generatorEnergy} inputAmps={1} tierOnly tierRange={steamTurbine ? [1, 3] : undefined}
          generatorOutput={generator?.euPerTick ?? 0} onTune={steamTurbine && canTunePower ? (part, value) => {
            if (part !== "tier" || value === undefined) return;
            const current = getNode(id);
            const next = current && tuneSteamTurbine(current.data, value);
            if (!current || !next) return;
            updateNodeData(id, next);
          } : undefined} />}
        <span className="cc-head-divider" aria-hidden />
      </div>
      {shared ? (
        <div className="machine-shared-rails">
          {sharedRecipeOrder(shared).map((section, position, order) => {
            const state = section ? shared.extra[section - 1] : runtime!;
            const last = position === order.length - 1;
            const circuit = recipeVirtualCircuit(data.machineItemId ?? "", state.recipe, state.virtualCircuit ?? data.virtualCircuit);
            const duration = (state.processing?.round?.durationTicks ?? state.processing?.durationTicks ?? (electric
              ? electricRoundPreview(state, energy, data.machineItemId, data.blastCoilId, 1).round.durationTicks
              : state.recipe.durationTicks)) / 20;
            const progress = state.processing?.progressSeconds ?? 0;
            const usedCopies = state.processing ? Math.min(copies, Math.max(1, state.processing.reservedCopies ?? 1)) : 0;
            const usedPct = copies > 0 ? Math.round(usedCopies / copies * 1000) / 10 : 0;
            const occupied = [runtime!, ...shared.extra].reduce((sum, entry) => sum + (entry.processing ? entry.processing.reservedCopies ?? 1 : 0), 0);
            const status = data.powerShutdown ? "电量不足，已关机" : data.nonRecipePaused && !state.processing ? "已关闭"
              : !state.processing && state.copyLimit === 0 ? "已禁止配方"
              : !state.processing && occupied >= copies ? "等待空闲机器"
              : electric ? electricStatus(state, energy, data.machineItemId, data.blastCoilId, copies, data.liquidAirHatch)
                : timedStatus(steamRuntime(state, steamStored(data)), data.liquidAirHatch);
            const issue = hatchRecipeIssue(data,state.recipe,state);
            const sharedProgress = (
              <div className="furnace-work nodrag nopan nowheel">
                <div className="furnace-progress" role="progressbar" aria-label="配方加工进度" aria-valuemin={0}
                  aria-valuemax={duration} aria-valuenow={progress}>
                  <span className="furnace-progress-fill" style={{ width: `${duration > 0 ? Math.min(100, progress / duration * 100) : 0}%` }} />
                  <span className="furnace-progress-time">{progress.toFixed(1)} / {duration.toFixed(1)} 秒</span>
                </div>
                <HatchIssueTooltip className="furnace-status" issue={issue}>{issue?.message ?? status}</HatchIssueTooltip>
              </div>
            );
            return (
              <section key={section} className="machine-shared-section" onContextMenuCapture={event => {
                if (heldInventoryItem() || (event.target as HTMLElement).closest(".virtual-circuit-slot, .resource-slot-handle, .machine-shared-controls, .machine-shared-priority, .machine-shared-copy-limit")) return;
                event.preventDefault(); event.stopPropagation();
                openRecipeSectionActions(id, section, event.clientX, event.clientY);
              }}>
                <div className="machine-shared-input-heading">
                  <span className="machine-shared-usage" title={`当前加工占用 ${usedCopies} / ${copies} 台机器（${usedPct}%）`}>
                    <span>{usedPct}%</span><i aria-hidden />
                    <RecipeCopyLimitInput key={state.recipe.id} used={usedCopies} total={copies} limit={state.copyLimit}
                      onCommit={limit => changeCopyLimit(section, limit, state.recipe.id)} />
                  </span>
                  <RecipePriorityInput key={state.recipe.id} value={state.priority ?? 0}
                    onCommit={priority => changePriority(section, priority, state.recipe.id)} />
                </div>
                <div className="machine-shared-heading">
                  {supportsVirtualCircuit(data.machineItemId, state.recipe) && <span className="machine-shared-circuit">
                    <VirtualCircuitSlot value={circuit} />
                  </span>}
                  <div className="machine-shared-controls nodrag nopan">
                    <button type="button" data-kind="up" title="上移配方" aria-label="上移配方"
                      disabled={position === 0} onClick={event => { event.stopPropagation(); moveRecipe(section, -1); }} />
                    <button type="button" data-kind="down" title="下移配方" aria-label="下移配方"
                      disabled={last} onClick={event => { event.stopPropagation(); moveRecipe(section, 1); }} />
                    <button type="button" data-kind="off" aria-label="移除配方"
                      title={state.processing ? "请先完成当前批次" : "移除配方及其连线，缓存变为掉落物"}
                      disabled={!!state.processing} onClick={event => { event.stopPropagation(); deleteRecipe(section); }} />
                  </div>
                </div>
                <div className={data.installedStructure || data.spatialBuild ? "cc-rail nowheel" : "cc-rail"} data-side="input">
                  {slots("inputs", state, section)}
                </div>
                <div className="machine-shared-center">
                  {position === 0 ? machinePicture(sharedProgress) : sharedProgress}
                </div>
                <div className={data.installedStructure || data.spatialBuild ? "cc-rail nowheel" : "cc-rail"} data-side="output">{slots("outputs", state, section)}</div>
              </section>
            );
          })}
        </div>
      ) : (<>
        <div className={data.installedStructure || data.spatialBuild ? "cc-rail nowheel" : "cc-rail"} data-side="input">
          {materialHatchAnchors("input")}
          {automatic ? automaticRows("inputs") : sourceModel ? sourceSlots("inputs") : runtime ? (
            <div className="machine-buffer-rows nodrag">{!furnace.autoRecipe && slots("inputs")}</div>
          ) : nonRecipe || aeMode || furnace.autoRecipe ? null : (
            showsRecipeInputPicker ? emptySlot("input") : null
          )}
          {furnaceMachine && !aeMode && furnace.autoRecipe && (
            <div className="machine-buffer-rows nodrag nopan">
              {displayedInput ? <LookupRow side="input" resource={{ ...displayedInput,
                  ...cachedDetails, amount: 1 }}
                amount={{ text: String(queuedInput?.count ?? 0) }} handlers={handlers} keyboardBrowseOnly
                handleId={portId("input", AUTO_FURNACE_INPUT)} onSlotTransfer={transferAuto}
                tip="自动烧制进料槽。左键放一组，右键放一个，空手可取回" /> : emptyAutoSlot("input")}
              {furnace.autoMissing && <small role="status">该物品没有可用的烧制配方</small>}
            </div>
          )}
          {furnaceMachine && (
            <div className="machine-buffer-rows furnace-fuel-row nodrag nopan nowheel">
              <LookupRow
                side="input"
                resource={fuelResource ? {
                  ...fuelResource,
                  iconPath: fuelResource.iconPath ?? (coalPicture?.id === fuelResource.id ? coalPicture.iconPath : undefined),
                  translatedName: chineseResourceName(fuelResource) ?? fuelResource.translatedName,
                  amount: 1,
                } : { ...coalPlaceholder, displayName: "燃料", translatedName: "燃料" }}
                placeholderIcon={!fuelResource ? (
                  <span className="cc-icon recipe-resource-art furnace-fuel-ghost" aria-hidden="true">
                    <ResourceArt resource={coalPlaceholder} />
                  </span>
                ) : undefined}
                amount={showCounts
                  ? { text: String(furnace.fuel?.count ?? 0) }
                  : displayRate(runtime ? copies / (fuelSeconds(furnace.fuel?.resource ?? coalPicture, data.machineItemId) || 80) : 0, rateUnit)}
                tip={showCounts ? "燃料槽 · 左键放整组，右键放一个；空手可取回" : "连续加工时的额定燃料速率"}
                onSlotTransfer={showCounts ? transferFuel : undefined}
                handleId={portId("input", FURNACE_FUEL_SLOT)}
                keyboardBrowseOnly
                handlers={handlers}
              />
            </div>
          )}
        </div>
        {machinePicture()}
        <div className={data.installedStructure || data.spatialBuild ? "cc-rail nowheel" : "cc-rail"} data-side="output">
          {sourceModel && sourceSlots("outputs")}
          {hasGeneratorPort && (
            <div className="cc-row" data-power="" data-side="output" data-port="">
              <span className="cc-bolt" />
              <span className="cc-num" data-unit={generatorReadout.unit}>
                {copies > 1 ? `${copies} × ` : ""}{generatorReadout.text}
              </span>
              <span className="cc-pname">电力</span>
              <PortHandle side="output" id={portId("output", ENERGY_SLOT)} />
            </div>
          )}
          {materialHatchAnchors("output")}
          {automatic ? automaticRows("outputs") : runtime ? (
            <div className="machine-buffer-rows nodrag">{slots("outputs")}</div>
          ) : furnaceMachine && !aeMode ? (
            furnace.autoRecipe ? (
              emptyAutoSlot("output")
            ) : emptySlot("output")
          ) : (nonRecipe && !generator) || aeMode ? null : !generator ? (
            emptySlot("output")
          ) : null}
        </div>
      </>)}
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count={`×${copies}`}
        data-count-on-energy={electric || generator || sourceEnergy || isSteamConsumer(data.machineItemId) || undefined}
        data-name={title}
        aria-hidden
        style={
          art || picture?.iconPath
            ? { backgroundImage: `url(${JSON.stringify(art || picture?.iconPath)})` }
            : undefined
        }
      />
      {isSteamConsumer(data.machineItemId) && <SteamBufferBar data={data} runtime={activeRuntime}
        transfer={(right) => transfer("inputs", STEAM_INPUT, right)} />}
      {sourceEnergy && <EnergyBar energy={sourceEnergy} inputAmps={sourceInputAmps(data, sourceEnergy)}
        recipeDraw={-(sourcePower?.euPerTick ?? 0)}>
        <PortHandle side="input" id={portId("input", ENERGY_SLOT)} />
      </EnergyBar>}
      {electric && !hatchEnergy && <EnergyBar energy={energy} inputAmps={inputAmps}
        recipeDraw={shared ? sharedRecipeDraw(data) : activeRuntime ? electricStats.eut : null}>
        <PortHandle side="input" id={portId("input", ENERGY_SLOT)} />
      </EnergyBar>}
      {electric && hatchEnergy && <div className={hatchEnergy.bars.length ? "machine-common-energy" : "machine-hidden-shared-slot"}>
        {hatchEnergy.bars.map(({ key, tier, cap, stored, using, amps }) => (
          <div key={key} title={using.length ? `共用能源仓 · ${using.join("、")}` : "独立能源仓"}>
            <EnergyBar energy={{ tier, stored }} capacity={cap} inputAmps={amps}
              recipeDraw={shared ? sharedRecipeDraw(data) : activeRuntime ? electricStats.eut : null}>
              <PortHandle side="input" id={portId("input", key)} />
            </EnergyBar>
          </div>
        ))}
        <div className="machine-hidden-shared-slot"><PortHandle side="input" id={portId("input", ENERGY_SLOT)} /></div>
      </div>}
      {electric && (hiddenEnergyPorts.length > 0 || legacyEnergyGroups) && <div className="machine-hidden-shared-slot">
        {hiddenEnergyPorts.map(({ key }) => <PortHandle key={key} side="input" id={portId("input", key)} />)}
        {[...new Set(legacyEnergyGroups.split("\n").filter(Boolean))].map((key) =>
          <PortHandle key={key} side="input" id={portId("input", key)} />)}
      </div>}
      {generator && hasGeneratorPort && <EnergyBar energy={generatorEnergy}
        notes={rocket ? [
          `实际入仓 ${(data.nonRecipePaused ? 0 : generation * copies).toLocaleString()} EU/t`,
          rocketLaser
            ? `激光仓每 20 刻耗电 ${rocketLaser.ratedAmps.toLocaleString()} EU，无连线时也扣除`
            : `普通线缆每包 ${VOLTAGES[generatorEnergy.tier].toLocaleString()} EU，攒够一包后送出`,
        ] : undefined}
        outputVoltage={nonRecipe?.sourceId === "rtg" ? generator.euPerTick : undefined}
        outputAmps={dedicatedDynamo?.amps ??
          (nonRecipe?.sourceId === "rtg" ? copies : rocket ? generatorEnergy.amps ?? 1 : sourceOutputAmps(generatorEnergy, generator.euPerTick * copies))} />}
      {data.timeVialBoost && <small style={{ gridColumn: "1 / -1", textAlign: "center", color: "#9bd9ff" }} title="时间之瓶目标加工倍率">
        ◷ ×{data.timeVialBoost.rate} · {Math.ceil(data.timeVialBoost.remainingMs / 1000)} 秒
      </small>}
      {(electric || generator || sourceEnergy || isSteamConsumer(data.machineItemId)) && <span className="machine-glance-count" data-node-detail="glance" aria-hidden>
        ×{copies}
      </span>}
      {data.structureStack && <StructureStackChecklist id={id} data={data} />}
      {sourceSlotMenu.menu && <SourceSlotMenu anchor={sourceSlotMenu.menu.anchor} close={sourceSlotMenu.close}
        clear={() => {
          const slot = sourceSlotMenu.menu?.slot;
          const current = getNode(id);
          if (!slot || !current) return;
          if (guest) { guest({ type: "nonrecipe-clear-slot", id, ...slot }); return; }
          const boiler = clearSourceSlot(current.data, slot.side, slot.key);
          if (boiler) updateNodeData(id, { boiler });
        }} />}
      {pins.length > 0 && <PinnedMachineSettings controls={sourceInfo ? sourceControls : controls} pins={pins} />}
      {patternsOpen && <MachinePatternPanel id={id} data={data} close={() => setPatternsOpen(false)} />}
      {panel && nonRecipe && !furnaceMachine ? (
        <SourceSettings anchor={panel} info={sourceInfo ?? nonRecipe} onClose={() => setPanel(undefined)}
          message={installMessage}
          controls={sourceControls} pins={pins} togglePin={togglePin} dynamoProblem={dynamoProblem}
          dynamo={nonRecipe.sourceId === CHEMICAL_ENGINE_SOURCE ? dedicatedDynamo ?? null : undefined}
          />
      ) : panel && (
        <MachineSettings anchor={panel} onClose={() => setPanel(undefined)}
          extraAction={(data.spatialBuild || data.installedStructure) && removableMachineCopies(getNode(id)) > 0
            ? <button type="button" className="machine-settings-action" onClick={() => {
              setPanel(undefined);
              window.dispatchEvent(new CustomEvent(OPEN_WITHDRAW_MACHINE, { detail: id }));
            }}>取出堆叠机器</button> : undefined}
          energy={electric ? energy : undefined}
          inputAmps={inputAmps} itemId={data.machineItemId} coilId={data.blastCoilId} runtime={activeRuntime}
          controls={controls} pins={pins} togglePin={togglePin} message={installMessage} />
      )}
    </div>
  );
});
