import { LAUNCH_PAD, FUEL_LOADER, isLaunchPad } from "../machines/rocket-launch";
import { NASA_WORKBENCH } from "../../recipes/nasa/model";
import { LASER_TUNNEL, laserTunnelRate, laserTunnelConflict } from "../power/laser-tunnel";
import { readDeviceSettings } from "../../original/device-settings";
import { initializePlacedMachineMode } from "../machines/switch-recipe-mode";
import { DrawerManagerWindow } from "../wires/DrawerManagerCard";
import { DRAWER_MANAGER_ITEM, isDrawerManager, managedDrawer, managerLinks } from "../wires/drawer-manager";
import { DrawerUpgradeDialog } from "../wires/DrawerUpgradeDialog";
import { StationAccessSettings } from "../machines/CraftingStationSettings";
import { updateStationAccess, type StationAccess } from "../machines/crafting-station-access";
import { openWorkbenchRecipeBrowser } from "../../recipes/browser/browser-state";
import { debugCopyCard } from "./debug-copy-card";
import { applyStructureStack, structureStackParts } from "../machines/construction/structure-stack";
import { replacementController } from "../machines/construction/retired-controllers";
import { WireSettings } from "../wires/WireSettings";
import { trashAccepts, trashData, trashKindForItem, trashVariants } from "../containers/trash/model";
import { isPortalItem, portalTitle } from "../machines/nether-portal";
import { isDrawerItem, takeDrawerForPlacement } from "../wires/buffer-upgrades";
import { automaticDrawerResource, automaticInputKind } from "../machines/automatic";
import { GameMenu } from "../../app/shell/GameMenu";
import { createBreedingField } from "../agriculture/breeding/core";
import { CROP_FIELD_SOURCE, CROP_FIELD_TARGET, cropLinkAllowed, cropManagerDevice, cropManagerDevices, createCropManager, isCropFieldWire } from "../agriculture/breeding/crop-manager";
import { INDUSTRIAL_FARM_ART, INDUSTRIAL_FARM_ITEM, INDUSTRIAL_FARM_NAME } from "../agriculture/breeding/industrial-farm";
import { RenderBoundary } from "../../performance/RenderBoundary";
import { clearPerformanceInteractions, markPerformanceInteraction, measurePerformance } from "../../performance/metrics";
import { performanceScene } from "../../performance/PerformanceMonitor";
import { WireTransportInstaller } from "../wires/WireTransportInstaller";
import { FactoryLinkCard } from "../links/FactoryLinkCard";
import { LINK_ADD, linkKey, type FactoryLinkNode } from "../links/model";
import { registerFactoryLinkWorld } from "../links/runtime";
import { createPortal, flushSync } from "react-dom";
import { useCanvasKeyboardLock, useFactoryCanvasLoad } from "./useFactoryCanvasLoad";
import { tuneProductionPower } from "../energy/production-power";
import { Combine, Maximize, Minus, Plus } from "lucide-react";
import { CraftingStationWireView } from "../machines/CraftingStationWireView";
import { wireDisplayCategory, type WireCategory, type SavedWireCategory } from "./wire-display";
import { combineCandidates, combineMachineCards } from "../machines/combine-machines";
import type { ArrangeInput, ArrangeResult } from "../../original/routing/board-arrange";
import type { ArrangePhase, ArrangeReply, ArrangeRequest } from "./arrange.worker.ts";
import { pruneDisconnectedWires, rcTankReconnectRate } from "../wires/transport-devices";
import { refundRemovedCards } from "../machines/machine-refund";
import { debugSubmitBlueprint } from "../machines/construction/construction-actions";
import { toggleDebugMode, useDebugMode } from "./debug-mode";
import { DebugWrench } from "./DebugWrench";
import { TimeVialButton } from "../machines/TimeVialButton";
import { applyTimeVial, formatVialTime } from "../machines/time-vial";
import { isFurnace } from "../machines/furnace/furnace-fuels";
import { BoardEquipment } from "../../exploration/character/BoardEquipment";
import { BoardFps } from "./BoardFps";
import { BoardTps } from "./BoardTps";
import { getQuestProgress } from "../../quests/progress";
import { useLanHost } from "../../lan/use-lan-host";
import { packBoard, unpackBoard } from "../packs/board-actions";
import type { LanCommand } from "../../lan/protocol";
import { LanGuestActions } from "../../lan/guest-actions";
import type { HostRoom } from "../../lan/protocol";
import type { WorldSnapshot } from "../../saves/codec";
import { ExplorationButton } from "../../exploration/ExplorationButton";
import { LootGamesButton } from "../../loot-games/LootGamesButton";
import { ProductionDiagnosticsMenu } from "./ProductionDiagnosticsMenu";
import { WireDisplayMenu } from "./WireDisplayMenu";
import { BoardDisplayTools } from "./BoardDisplayTools";
import { AddCardMenu, type CardChoice } from "./AddCardMenu";
import { defaultSource, ENERGY_SLOT, isElectricMachine } from "../energy/model";
import { electricOutput, powerDeviceKind } from "../energy/power-devices";
import type { MenuAnchor } from "../../items/board-menu/MenuPortal";
import { findConnectionSnap, isPointOverCard, nodePorts } from "../wires/snap";
import { WireVisibilityProvider } from "../wires/WireVisibility";
import type { FactoryCanvasCache } from "../wires/factory-canvas-cache";
import { WireRoutes, WireRouteSubscriptions, useRoutes } from "../wires/routes";
import { ResourceWire, ResourceConnectionLine } from "../wires/ResourceWire";
import { CHEST_PORT, PART_BUILDER_PORT, PATTERN_CHEST_PORT, CRAFTING_STATION_PORT, isAccessWire, isCraftingStationWire, isPatternChestWire, normalizeConnection, readPort, wireStillFits, portId, type Wire } from "../wires/model";
import { TransportController } from "../wires/transport";
import { WireMenu, type WireMenuTarget } from "../wires/WireMenu";
import { BufferCard } from "../wires/BufferCard";
import { setWiringConnection, markWireDrop, WIRING_BOARD_CLASS } from "../../original/connection-drag";
import { PortFlowHighlight } from "../wires/PortFlowHighlight";
import "../wires/wires.css";
import "../../recipes/crafting/crafting.css";
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useState, useRef, useMemo } from "react";
import {
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useEdgesState,
  applyNodeChanges,
  applyEdgeChanges,
  ConnectionMode,
  useStoreApi,
  type Connection,
  useReactFlow,
  type Viewport,
  type ReactFlowInstance,
  useKeyPress,
  type NodeChange,
  type EdgeChange,
} from "@xyflow/react";
import { useMachineCatalog } from "../machines/useMachineCatalog";
import { PART_BUILDER, STENCIL_TABLE } from "../../recipes/tinkers/tinkers-stations";
import { TOOL_FORGE, TOOL_STATION, tinkersStationLabel } from "../../recipes/tinkers/assembly";
import { CRAFTING_STATION_ITEM, DEFAULT_MACHINE_ITEM, WORKBENCH_ITEM, isCraftingStation, machineProfile } from "../machines/machine-recipes";
import { machineRecipeMaxTier } from "../machines/edit-machine-recipes";
import { openMachineRecipeBrowser } from "../../recipes/browser/browser-state";
import { MachineCard, type MachineNode } from "../machines/MachineCard";
import { AUTO_FURNACE_INPUT, furnaceDrawerResource, FURNACE_OUTPUT } from "../machines/furnace/furnace-auto";
import { coalPlaceholder, FURNACE_FUEL_RESOURCE } from "../machines/furnace/furnace-fuels";
import type { BoardSave } from "./persistence";
import { registerWorldReader } from "../../saves/store";
import { bumpWorldRevision } from "../../saves/world-revision";
import { emptyMachinePatterns } from "../../ae/crafting/machine-patterns";
import { WithdrawMachineDialog } from "../machines/WithdrawMachineDialog";
import { OPEN_WITHDRAW_MACHINE, machineStackAmount, supportsBatchMachineStack, removableMachineCopies, withdrawMachineCopies } from "../machines/machine-stacking";
import { requiresConstruction } from "../machines/construction/construction";
import { StructurePanel } from "../machines/StructurePanel";
import { SpatialConstructionPanel } from "../machines/construction/SpatialConstructionPanel";
import { preserveSharedHatchWires, retainSharedMachineBuffers } from "../machines/construction/hatch-runtime";
import { createHatchTopologyCache, ownsMaterialInput } from "../machines/construction/hatch-topology";
import { newRcTank, rcTankMaterial, rcTankWireRate } from "../machines/rc-tank/model";
import { asSpatialMachine, attachSpatialMachine, OPEN_SPATIAL_CONSTRUCTION, supportsSpatialBuild } from "../machines/construction/spatial";
import { getInventory, setInventory, useHasHeldItem } from "../../inventory/store";
import { getInventoryPosition } from "../../inventory/position-store";
import { useBoardCameraControls } from "../../original/board-camera-controls";
import { GrainBackground, TiledBackground, RuledBackground } from "../../original/board-pattern";
import { DEFAULT_BACKGROUND, type BoardBackground } from "./background";
import { getCanvasTheme } from "../../original/canvas-themes";
import { BOARD_MIN_ZOOM, boardMaxZoom } from "../../original/board-camera";
import { emitBoardCameraMove } from "../../original/board-camera-signal";
import { BOARD_GRID } from "../../original/board-grid";
import { useResourcePaneVisibility } from "../../items/useResourcePaneVisibility";
import { ResourceIndexPane } from "../../items/ResourceIndexPane";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { RecipeBrowser } from "../../recipes/browser/RecipeBrowser";
import { PixelIcon, PixelBolt } from "../../items/chrome/pixel-icons";
import { PowerPicker, type PickedPowerSource } from "../power/PowerPicker";
import { loadPowerPlacementChoices, powerChoiceForItem, powerPlacementData } from "../power/placement";
import { getPowerStructureArt } from "../power/structure-art";
import { drawerResourceKey, isSmelteryDrain, isSmelteryDrawerKey } from "../smeltery/ports";
import { isDryingRack } from "../machines/drying-rack/drying-rack";
import { CAULDRON_ITEM } from "../containers/cauldron/cauldron";
import { SMELTERY, CASTING_BASIN, CASTING_BASIN_NAME, CASTING_TABLE, smelteryKind } from "../smeltery/model";
import { RAILCRAFT_BOILER_ID } from "../power/railcraft-structure";
import { useUiScale } from "../../original/ui-scale";
import { BoardContextMenu, BOARD_CONTEXT_EVENT, type ContextTarget } from "./BoardContextMenu";
import { AnnotationCard, annotationPresentation, createAnnotation } from "./annotations/annotation-node";
import { requestNoteEdit } from "./annotations/note-model";
import { GroupCard } from "./groups/GroupCard";
import { GroupCanvas, useGroupViews } from "./groups/group-view";
import { useDecorationHistory } from "./groups/useDecorationHistory";
import { collapsedOwners, createGroup, fitGroups, groupInput, groupMembers, groupOutput, groupParents, groupUnder, groupSwatch, isGroup,
  keepGroupMembersTogether, nodeSize, projectGroupWires } from "./groups/group-model";
import { SelectionHandoffController } from "../../original/SelectionHandoffController";
import { NodeDetailController } from "../../original/NodeDetailController";
import { VeinCard } from "../resource-cards/veins/VeinCard";
import { VEIN_DEFINITIONS, UNAVAILABLE_VEINS, veinDefinition } from "../resource-cards/veins/definitions";
import { pruneBoundVeins } from "../resource-cards/veins/bound-vein";
import { createVein } from "../resource-cards/veins/vein-core";
import { PlantCard } from "../agriculture/PlantCard";
import { createPlant } from "../agriculture/plant-core";
import { dimensionLabels, type ResourceDimension } from "../agriculture/dimension-resources";
import { DEFAULT_PLANT, dimensionDefinitions } from "../agriculture/definitions";
import { OilCard } from "../resource-cards/oil/OilCard";
import { createOil } from "../resource-cards/oil/oil-core";
import { FluidBufferCard } from "../containers/fluids/FluidBufferCard";
import { PowerBufferCard } from "../power/PowerBufferCard";
import { WaterCard } from "../resource-cards/water/WaterCard";
import { WATER_TANK_ART, WATER_TANK_CHOICE, WATER_TANK_WALL_ITEM } from "../resource-cards/water/water-core";
import { PackCard } from "../packs/PackCard";
import { TrashCard, TrashGlance } from "../containers/trash/TrashCard";
import { OverviewRail } from "../overview/OverviewRail";
import {
  MAIN_BOARD,
  refreshFactories,
  type PackState,
} from "../packs/pack-core";
import type { BoardNode } from "./node-types";
import { useStableRows, sameMembership, sameGeometry, samePortData, sameAERouteData } from "./presentation-selectors";
import type { BufferNode } from "../wires/BufferCard";
import type { TankNode } from "../containers/fluids/FluidBufferCard";
import type { VeinNode } from "../resource-cards/veins/VeinCard";
import type { PlantNode } from "../agriculture/PlantCard";
import type { OilNode } from "../resource-cards/oil/OilCard";
import type { PowerBufferNode } from "../power/PowerBufferCard";
import type { WaterNode } from "../resource-cards/water/WaterCard";
import type { PackNode } from "../packs/PackCard";
import type { TrashNode } from "../containers/trash/TrashCard";
import type { ChestNode } from "../containers/chests/ChestCard";
import { InventoryPanel } from "../../inventory/InventoryPanel";
import { CanvasChestView, ChestCard } from "../containers/chests/ChestCard";
import { CHESTS, chestForItem } from "../containers/chests/chests";
import { WorldHatchTopology, WorldNodeAccess, WorldNodes, WorldHatchViewsProvider, useHatchViews } from "./world-nodes";
import { aeTargetIds } from "../../ae/networks/factory-links";
import { LocateBoardNode } from "./locate-node";
import { AssemblerCard } from "../../ae/crafting/AssemblerCard";
import { emptyAssemblyGroup, orderUses, type AssemblerNode } from "../../ae/crafting/assembler";
import { AECard } from "../../ae/networks/AECard";
import { AEOverlay } from "../../ae/networks/AEOverlay";
import { aeRouteWires, AECableController } from "../../ae/networks/cables";
import { AERecoveryPanel } from "../../ae/storage/AERecoveryPanel";
import { createAE, type AENode } from "../../ae/storage/model";
import { archiveCores } from "../../ae/storage/recovery";
import { MachineGlance, supportsMachineGlance, supportsPlantGlance, SimpleCardGlance, PowerBufferGlance, BufferGlance, TankGlance, supportsDrawerGlance } from "./virtual/CardGlances";
import { withOffscreenShell } from "../../original/virtual/OffscreenCard";
import { canOpenLootBag } from "../../inventory/loot-bag";
import { LootCard } from "../containers/loot/LootCard";
import { transferLootIntoChest, openHeldLootBag, takeSelectedLoot, type LootNode } from "../containers/loot/loot-card";

const nodeTypes = {
  machine: withOffscreenShell<MachineNode>(MachineCard, undefined, { Card: MachineGlance, supports: supportsMachineGlance }),
  vein: withOffscreenShell<VeinNode>(VeinCard, undefined, { Card: SimpleCardGlance, supports: () => true }),
  buffer: withOffscreenShell<BufferNode>(BufferCard, undefined, { Card: BufferGlance, supports: supportsDrawerGlance }),
  plant: withOffscreenShell<PlantNode>(PlantCard, undefined, { Card: SimpleCardGlance, supports: supportsPlantGlance }),
  oil: withOffscreenShell<OilNode>(OilCard, undefined, { Card: SimpleCardGlance, supports: () => true }),
  tank: withOffscreenShell<TankNode>(FluidBufferCard, undefined, { Card: TankGlance, supports: supportsDrawerGlance }),
  power: withOffscreenShell<PowerBufferNode>(PowerBufferCard, undefined, { Card: PowerBufferGlance, supports: () => true }),
  water: withOffscreenShell<WaterNode>(WaterCard, undefined, { Card: SimpleCardGlance, supports: () => true }),
  pack: withOffscreenShell<PackNode>(PackCard, undefined, { Card: SimpleCardGlance, supports: () => true }),
  factoryLink: withOffscreenShell<FactoryLinkNode>(FactoryLinkCard, undefined, { Card: SimpleCardGlance, supports: () => true }),
  trash: withOffscreenShell<TrashNode>(TrashCard, undefined, { Card: TrashGlance, supports: () => true }),
  chest: withOffscreenShell<ChestNode>(ChestCard, undefined, { Card: SimpleCardGlance, supports: () => true }),
  loot: withOffscreenShell<LootNode>(LootCard),
  ae: withOffscreenShell<AENode>(AECard, undefined, { Card: SimpleCardGlance, supports: () => true }),
  assembler: withOffscreenShell<AssemblerNode>(AssemblerCard, undefined, { Card: SimpleCardGlance, supports: () => true }),
  annotation: AnnotationCard,
  "group-frame": GroupCard,
};
const edgeTypes = { resource: ResourceWire };
const GRID: [number, number] = [BOARD_GRID, BOARD_GRID];
const FLOW_PRO_OPTIONS = { hideAttribution: true };
const INITIAL: BoardNode[] = [
  {
    id: "first-machine",
    type: "machine",
    position: { x: 240, y: 180 },
    data: { title: "熔炉", machineItemId: DEFAULT_MACHINE_ITEM },
    dragHandle: undefined,
  },
];
type BoardProps = { initial: BoardSave; canvasCache?: FactoryCanvasCache; saveId: string; factoryId?: string; factoryName?: string; room?: HostRoom; lanControl?: React.ReactNode; onManageRoom?: () => void;
  lanInventories?: WorldSnapshot["lanInventories"]; remoteWorld?: BoardSave };

function Canvas({ initial, canvasCache, saveId, factoryId, factoryName, room, lanControl, onManageRoom, lanInventories, remoteWorld }: BoardProps) {
  const guest = useContext(LanGuestActions);
  const factoryScope = factoryId && factoryId !== "main" ? `${saveId}:${factoryId}` : saveId;
  const flowStore = useStoreApi<BoardNode, Wire>();
  const [hoveredWirePort, setHoveredWirePort] = useState<{ node: string; handle: string }>();
  const ghostTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(ghostTimer.current), []);
  const [wireMenu, setWireMenu] = useState<WireMenuTarget>();
  const wireStart = useRef<{ x: number; y: number } | null>(null);
  const cameraSettle = useRef<number | undefined>(undefined);
  const wireOrigin = useRef<{ nodeId: string; handleId: string } | null>(null);
  const { machines, error: machineError } = useMachineCatalog();
  const [powerChoices, setPowerChoices] = useState<PickedPowerSource[]>();
  useEffect(() => {
    let mounted = true;
    void loadPowerPlacementChoices().then((choices) => { if (mounted) setPowerChoices(choices); }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  const [machineItemId, setMachineItemId] = useState(DEFAULT_MACHINE_ITEM);
  const [veinId, setVeinId] = useState("magnetite");
  // A single owner prevents machine and vein pickers from remaining open together.
  const debugMode = useDebugMode();
  const [debugOpen, setDebugOpen] = useState(false);
  const debugRef = useRef<HTMLDivElement>(null);
  const [addMenu, setAddMenu] = useState<{ kind: "machine" | "vein"; anchor: MenuAnchor }>();
  const changeAddMenu = (kind: "machine" | "vein", anchor?: MenuAnchor) =>
    setAddMenu((current) =>
      anchor ? { kind, anchor } : current?.kind === kind ? undefined : current,
    );
  const machineChoices = useMemo<readonly CardChoice[]>(
    () => [
      { id: WORKBENCH_ITEM, itemId: WORKBENCH_ITEM, label: "工作台" },
      ...[LAUNCH_PAD, FUEL_LOADER].map((itemId) => ({ id: itemId, itemId, label: "火箭发射平台" })),
      { id: NASA_WORKBENCH, itemId: NASA_WORKBENCH, label: "NASA 工作台" },
      { id: CRAFTING_STATION_ITEM, itemId: CRAFTING_STATION_ITEM, label: "合成站" },
      { id: SMELTERY, itemId: SMELTERY, label: "冶炼炉控制器" },
      { id: CASTING_TABLE, itemId: CASTING_TABLE, label: "浇铸台" },
      { id: CASTING_BASIN, itemId: CASTING_BASIN, label: CASTING_BASIN_NAME },
      { id: CAULDRON_ITEM, itemId: CAULDRON_ITEM, label: "炼药锅" },
      { id: PART_BUILDER, itemId: PART_BUILDER, label: "部件加工台" },
      { id: STENCIL_TABLE, itemId: STENCIL_TABLE, label: "模具加工台" },
      { id: TOOL_STATION, itemId: TOOL_STATION, label: "工具组装台" },
      { id: TOOL_FORGE, itemId: TOOL_FORGE, label: "工具装配台" },
      ...cropManagerDevices.map((device) => ({ ...device, itemId: device.id, searchText: `Crop Manager ${device.voltage}` })),
      { id: INDUSTRIAL_FARM_ITEM, itemId: INDUSTRIAL_FARM_ITEM, label: INDUSTRIAL_FARM_NAME, art: INDUSTRIAL_FARM_ART, searchText: "Industrial Farm" },
      {
        id: WATER_TANK_CHOICE,
        itemId: WATER_TANK_WALL_ITEM,
        label: "集水器",
        art: WATER_TANK_ART,
        searchText: "集水器 water tank 水 无限",
      },
      ...CHESTS.map((chest) => ({
        id: chest.id,
        label: chest.label,
        art: chest.art,
        searchText: `箱子 chest ${chest.searchText} ${chest.slots}`,
      })),
      ...(machines.length
        ? machines.filter((machine) => !isLaunchPad(machine.itemId) && machine.itemId !== NASA_WORKBENCH && machine.itemId !== CAULDRON_ITEM && machine.itemId !== CRAFTING_STATION_ITEM && !tinkersStationLabel(machine.itemId) && machine.itemId !== INDUSTRIAL_FARM_ITEM && !cropManagerDevice(machine.itemId)).map((machine) => ({
            id: machine.itemId,
            itemId: machine.itemId,
            label: machine.label,
            art: machine.structureArt,
            searchText: [machine.resource.displayName, ...machine.recipeMaps].join(" "),
          }))
        : [{ id: DEFAULT_MACHINE_ITEM, itemId: DEFAULT_MACHINE_ITEM, label: "熔炉" }]),
    ],
    [machines],
  );
  const veinChoices = useMemo<readonly CardChoice[]>(
    () => [
      ...VEIN_DEFINITIONS.map((vein) => ({
        id: vein.id,
        label: vein.label,
        itemId: vein.coverId,
        searchText: vein.ores.map((ore) => ore.name).join(" "),
      })),
      ...UNAVAILABLE_VEINS.map((vein) => ({ id: vein.id, label: vein.label, disabled: true })),
    ],
    [],
  );
  const [boardMenu, setBoardMenu] = useState<ContextTarget>();
  const [structureId, setStructureId] = useState<string>();
  const [drawerLinksId, setDrawerLinksId] = useState<string>();
  const [drawerSettingsId, setDrawerSettingsId] = useState<string>();
  const [trashSettingsId, setTrashSettingsId] = useState<string>();
  const [withdrawMachineId, setWithdrawMachineId] = useState<string>();
  useEffect(() => {
    const open = (event: Event) => setWithdrawMachineId((event as CustomEvent<string>).detail);
    window.addEventListener(OPEN_WITHDRAW_MACHINE, open);
    return () => window.removeEventListener(OPEN_WITHDRAW_MACHINE, open);
  }, []);
  const pendingSpatialPlacement = useRef<{ id: string; previous: Set<string> } | undefined>(undefined);
  const [stackPlacement, setStackPlacement] = useState<{ incoming: string; target: string }>();
  const closeStructure = useCallback(() => {
    setStructureId(undefined);
    setStackPlacement(undefined);
  }, []);
  function openStructureStack(id: string, from?: string) {
    if (guest) {
      guest({ type: "structure-stack", id, action: { kind: "open", from } }, accepted => {
        if (accepted && from) closeStructure();
        if (!accepted) setBoardNotice("无法打开堆叠清单");
      });
      return;
    }
    const current = getNodes();
    const target = current.find(entry => entry.id === id);
    if (target?.type !== "machine") return;
    const result = applyStructureStack(target, current, getInventory(), { kind: "open", from });
    if (typeof result === "string") { setBoardNotice(result); return; }
    setNodes(result.nodes);
    if (from) closeStructure();
  }
  useEffect(() => {
    const open = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (typeof id === "string") setStructureId(id);
    };
    window.addEventListener(OPEN_SPATIAL_CONSTRUCTION, open);
    return () => window.removeEventListener(OPEN_SPATIAL_CONSTRUCTION, open);
  }, []);
  useEffect(() => {
    const onOpen = (event: Event) => setBoardMenu((event as CustomEvent<ContextTarget>).detail);
    window.addEventListener(BOARD_CONTEXT_EVENT, onOpen);
    return () => window.removeEventListener(BOARD_CONTEXT_EVENT, onOpen);
  }, []);
  const closeBoardMenu = useCallback(() => {
    setBoardMenu(undefined);
    setWireMenu(undefined);
  }, []);
  const [selectionEpoch, setSelectionEpoch] = useState(0);
  const showMenu = useCallback(
    (
      event: {
        defaultPrevented: boolean;
        preventDefault: () => void;
        clientX: number;
        clientY: number;
      },
      kind: "pane" | "node",
      id?: string,
    ) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      setBoardMenu({ kind, id, x: event.clientX, y: event.clientY });
    },
    [],
  );
  useUiScale();
  const { resourcesOpen, toggleResources } = useResourcePaneVisibility();
  const boardRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<ReactFlowInstance<BoardNode, Wire> | null>(null);
  const shiftHeld = useKeyPress("Shift");
  const hasHeldItem = useHasHeldItem();
  const [timeVialHeld, setTimeVialHeld] = useState(false);
  useEffect(() => {
    if (hasHeldItem) setTimeVialHeld(false);
  }, [hasHeldItem]);
  useEffect(() => {
    if (!timeVialHeld) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setTimeVialHeld(false);
    };
    window.addEventListener("keydown", cancel, true);
    return () => window.removeEventListener("keydown", cancel, true);
  }, [timeVialHeld]);
  // The pane drag starts only with an empty hand. Do not switch Flow's
  // internal key watcher on/off: it can retain a pressed Shift across changes.
  useLayoutEffect(() => {
    const state = flowStore.getState();
    if (state.userSelectionRect && (hasHeldItem || (!shiftHeld && !state.userSelectionActive)))
      flowStore.setState({ userSelectionRect: null, userSelectionActive: false });
  }, [hasHeldItem, shiftHeld, flowStore]);
  const [background, setBackground] = useState<BoardBackground>(
    initial.background ?? DEFAULT_BACKGROUND,
  );
  const theme = getCanvasTheme(background.theme);
  useBoardCameraControls({ boardRef, instanceRef });
  const saved = initial;
  const [nodes, writeNodes] = useState<BoardNode[]>(() => {
    const initialNodes = (saved?.nodes ?? INITIAL).map((node) => {
      const data = node.type === "ae" ? {
        ...node.data,
        ae: { ...node.data.ae, links: node.data.ae.links.map((link) => ({ ...link, power: "off" as const })) },
      } : undefined;
      return { ...node, ...(data ? { data } : {}), selected: false,
        ...(node.type === "loot" ? { deletable: true, dragHandle: ".card-drag" } : { dragHandle: undefined }) } as BoardNode;
    });
    return guest ? initialNodes : refreshFactories(initialNodes, saved?.edges ?? [], aeTargetIds(initialNodes));
  });
  const [edges, writeEdges, applyEdges] = useEdgesState<Wire>(saved?.edges ?? []);
  const setNodes = useCallback<typeof writeNodes>((update) => {
    if (!guest) writeNodes(current => measurePerformance("publication", () => typeof update === "function" ? update(current) : update));
  }, [guest, writeNodes]);
  const nextLootExpiry = useMemo(() => nodes.reduce((next, node) =>
    node.type === "loot" && node.data.expiresAt !== Number.MAX_SAFE_INTEGER ? Math.min(next, node.data.expiresAt) : next, Infinity), [nodes]);
  useEffect(() => {
    if (guest || !Number.isFinite(nextLootExpiry)) return;
    const expire = () => {
      const now = Date.now();
      if (now < nextLootExpiry) {
        schedule();
        return;
      }
      setNodes((current) => current.filter((node) => node.type !== "loot" || node.data.expiresAt > now));
    };
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(expire, Math.min(2_147_483_647, Math.max(0, nextLootExpiry - Date.now())));
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [guest, nextLootExpiry, setNodes]);
  const setEdges = useCallback<typeof writeEdges>((update) => {
    if (!guest) writeEdges(current => measurePerformance("publication", () => typeof update === "function" ? update(current) : update));
  }, [guest, writeEdges]);
  // Only one board is drawn at a time: a pack card's sub-canvas replaces the view, so every other board's cards are
  // rendered while it is open. AE-connected devices retain their live simulation across factory boundaries.
  const [activeBoard, setActiveBoard] = useState<string>(MAIN_BOARD);
  const [chestViews, setChestViews] = useState(() => new Map<string, {
    expanded: boolean;
    overrides: Map<string, boolean>;
  }>());
  const toggleChest = useCallback((id?: string) => {
    setChestViews((views) => {
      const current = views.get(activeBoard);
      const expanded = current?.expanded ?? false;
      const overrides = new Map(current?.overrides);
      if (id === undefined) {
        return new Map(views).set(activeBoard, { expanded: !expanded, overrides: new Map() });
      }
      if (overrides.has(id)) overrides.delete(id);
      else overrides.set(id, !expanded);
      return new Map(views).set(activeBoard, { expanded, overrides });
    });
  }, [activeBoard]);
  const chestView = useMemo(() => {
    const current = chestViews.get(activeBoard);
    return { expanded: current?.expanded ?? false, overrides: current?.overrides ?? new Map<string, boolean>(), toggle: toggleChest };
  }, [chestViews, activeBoard, toggleChest]);
  useEffect(() => { window.dispatchEvent(new CustomEvent("fzgtnh:virtual-layout", { detail: { type: "chest" } })); }, [chestView]);
  // The factory default applies to new stations too; individual cards may override it.
  const [stationWiresHidden, setStationWiresHidden] = useState(initial.stationWiresHidden ?? false);
  const [hiddenWireKinds, setHiddenWireKinds] = useState<SavedWireCategory[]>(initial.hiddenWireKinds ?? []);
  const toggleStationWires = useCallback((id?: string) => {
    if (guest) return;
    if (id === undefined) setStationWiresHidden((hidden) => !hidden);
    setNodes((current) => current.map((node) => {
      if (node.type !== "machine" || !isCraftingStation(node.data.machineItemId) ||
          (id !== undefined && node.id !== id)) return node;
      const hidden = id === undefined ? undefined : !(node.data.stationWiresHidden ?? stationWiresHidden);
      return node.data.stationWiresHidden === hidden ? node : { ...node, data: { ...node.data, stationWiresHidden: hidden } };
    }));
    setEdges((current) => current.map((edge) => edge.selected && isCraftingStationWire(edge) &&
      (id === undefined || edge.target === id) ? { ...edge, selected: false } : edge));
  }, [guest, setNodes, setEdges, stationWiresHidden]);
  const toggleWireKind = (kind: WireCategory) => {
    if (guest) return;
    if (kind === "crafting") { toggleStationWires(); return; }
    const hiding = !hiddenWireKinds.includes(kind);
    setHiddenWireKinds((current) => hiding ? [...current, kind] : current.filter((entry) => entry !== kind));
    if (hiding) {
      const byId = new Map(nodes.map((node) => [node.id, node]));
      setEdges((current) => current.map((edge) => edge.selected &&
        wireDisplayCategory(edge, (id) => byId.get(id)) === kind ? { ...edge, selected: false } : edge));
    }
  };
  const stationWireView = useMemo(() => ({ hidden: stationWiresHidden, toggle: toggleStationWires, disabled: !!guest }),
    [stationWiresHidden, toggleStationWires, guest]);
  const boardOf = useCallback((item: { board?: string }) => item.board ?? MAIN_BOARD, []);
  const boardNodes = useStableRows(useMemo(()=>nodes.filter((node) => boardOf(node) === activeBoard),[nodes,boardOf,activeBoard]));
  const membership = useStableRows(boardNodes, sameMembership);
  const hiddenByGroup = useMemo(() => collapsedOwners(membership), [membership]);
  const visibleNodes = useStableRows(useMemo(()=>boardNodes.filter((node) => !hiddenByGroup.has(node.id)),[boardNodes,hiddenByGroup]));
  const hatchNodes = useStableRows(useMemo(()=>boardNodes.filter((node) => node.type === "machine" && !!node.data.spatialBuild?.group),[boardNodes]),
    (a,b)=>samePortData(a,b)&&sameGeometry(a,b)&&a.measured?.height===b.measured?.height);
  const resolveHatches = useMemo(createHatchTopologyCache, []);
  const sharedHatches = useMemo(() => resolveHatches(hatchNodes), [hatchNodes, resolveHatches]);
  const hatchViews = useHatchViews(sharedHatches,hatchNodes);
  const geometry = useStableRows(useMemo(()=>nodes.some(isGroup)?nodes:[],[nodes]),sameGeometry);
  const portNodes = useStableRows(boardNodes,samePortData);
  const allPortNodes = useStableRows(nodes,samePortData);
  const aeRouteNodes = useStableRows(nodes,sameAERouteData);
  const hasAENetwork=useMemo(()=>aeRouteNodes.some(node=>node.type==="ae"),[aeRouteNodes]);
  const presentationCache=useRef(new WeakMap<BoardNode,{key:string;node:BoardNode}>());
  const presentedNodes = useStableRows(useMemo(() => boardNodes.map((node): BoardNode => {
    const hidden = hiddenByGroup.has(node.id);
    const row=sharedHatches.rows.get(node.id);
    let x:number|undefined,y:number|undefined;
    if(row&&row.index>0&&!hidden&&!hiddenByGroup.has(row.root)){
      const head=row.members[0];
      x=head.position.x;y=row.members.slice(0,row.index).reduce((offset,above)=>offset+(above.measured?.height??210),head.position.y);
    }
    if(node.type!=="annotation"&&!isGroup(node)&&x===undefined&&!hidden&&!node.hidden)return node;
    const key=JSON.stringify([hidden,!!guest,x,y]);
    const old=presentationCache.current.get(node);
    if(old?.key===key)return old.node;
    let presented:BoardNode;
    if(node.type==="annotation")presented={...node,...annotationPresentation(node),hidden,draggable:!guest,selected:hidden?false:node.selected};
    else if(isGroup(node))presented={...node,hidden,draggable:!guest,selected:hidden?false:node.selected,
      dragHandle:node.data.collapsed?".cg-sum":".cg-strip",zIndex:node.data.collapsed?0:node.selected?-1006:-6,
      style:{pointerEvents:node.data.collapsed?"auto":"none"}};
    else if(x!==undefined&&y!==undefined)presented={...node,position:{x,y},draggable:false};
    else presented={...node,hidden,selected:hidden?false:node.selected};
    presentationCache.current.set(node,{key,node:presented});
    return presented;
  }), [boardNodes, hiddenByGroup, guest, sharedHatches]));
  const boardEdges = useMemo(() => {
    const visibleIds = new Set(membership.map((node) => node.id));
    return edges.filter((edge) =>
      boardOf(edge) === activeBoard && visibleIds.has(edge.source) && visibleIds.has(edge.target),
    );
  }, [edges, membership, activeBoard, boardOf]);
  const visibleEdges = useStableRows(useMemo(() => {
    const hiddenStations = new Set(portNodes.filter((node) => node.type === "machine" &&
      isCraftingStation(node.data.machineItemId) && (node.data.stationWiresHidden ?? stationWiresHidden)).map(({ id }) => id));
    const hiddenKinds = new Set<WireCategory>(hiddenWireKinds);
    const byId = new Map(portNodes.map((node) => [node.id, node]));
    const managers = new Map<string, Extract<BoardNode, { type: "machine" }>[]>();
    for (const edge of boardEdges) {
      const source = byId.get(edge.source);
      if (!source || !isDrawerManager(source) || !isCraftingStationWire(edge)) continue;
      const linked = managers.get(edge.target) ?? [];
      linked.push(source);
      managers.set(edge.target, linked);
    }
    const shown = boardEdges.flatMap((edge) => {
      const source = byId.get(edge.source);
      if (source && managedDrawer(source) && isCraftingStationWire(edge) &&
        managers.get(edge.target)?.some((manager) => managerLinks(manager, source))) return [];
      const category = hiddenKinds.size ? wireDisplayCategory(edge, (id) => byId.get(id)) : undefined;
      const hidden = edge.data?.hidden || (isCraftingStationWire(edge) ? hiddenStations.has(edge.target) : category && hiddenKinds.has(category));
      if (!hidden) return [edge];
      if (wireMenu?.id === edge.id || (hoveredWirePort &&
        (edge.source === hoveredWirePort.node && (hoveredWirePort.handle === "*" || edge.sourceHandle === hoveredWirePort.handle) ||
          edge.target === hoveredWirePort.node && (hoveredWirePort.handle === "*" || edge.targetHandle === hoveredWirePort.handle)))) {
        return [{ ...edge, selected: false, className: [edge.className, "wire-hover-ghost"].filter(Boolean).join(" ") }];
      }
      return [];
    });
    return hiddenByGroup.size ? projectGroupWires(shown, hiddenByGroup) : shown;
  }, [boardEdges, portNodes, hiddenByGroup, stationWiresHidden, hiddenWireKinds, hoveredWirePort, wireMenu?.id]));
  const groupCanvas = useGroupViews(boardNodes,boardEdges);
  /** Cards and wires made while a sub-canvas is open belong to that board. */
  const boardField = useCallback(
    () => (activeBoard === MAIN_BOARD ? {} : { board: activeBoard }),
    [activeBoard],
  );
  const onNodesChange = useCallback(
    (changes: NodeChange<BoardNode>[]) => {
      if (guest) {
        writeNodes((current) => measurePerformance("nodeChanges", () => applyNodeChanges(changes.filter((change) =>
          change.type === "select" || change.type === "position" || change.type === "dimensions"), current)));
        return;
      }
      setNodes((current) => {
        const changedPositions = new Set(changes.flatMap((change) =>
          change.type === "position" && change.position ? [change.id] : []));
        const next = measurePerformance("nodeChanges", () =>
          keepGroupMembersTogether(current, applyNodeChanges(changes, current), changedPositions));
        if (!changes.some((change) => change.type === "remove")) return next;
        // Deleting a pack card takes its sub-canvas with it, so no orphan cards are kept in the save forever.
        const removedBoards = new Set(
          current
            .filter(
              (node) =>
                node.type === "pack" &&
                changes.some((change) => change.type === "remove" && change.id === node.id),
            )
            .map((node) => (node.type === "pack" ? node.data.pack.boardId : "")),
        );
        let expanded = true;
        while (expanded) {
          expanded = false;
          for (const node of current) {
            if (node.type === "pack" && removedBoards.has(node.board ?? "") &&
                !removedBoards.has(node.data.pack.boardId)) {
              removedBoards.add(node.data.pack.boardId);
              expanded = true;
            }
          }
        }
        return removedBoards.size
          ? next.filter((node) => !removedBoards.has(node.board ?? ""))
          : next;
      });
    },
    [guest, setNodes, writeNodes],
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChange<Wire>[]) => setEdges((current) => measurePerformance("edgeChanges", () => {
      const edits = changes.map((change): EdgeChange<Wire> => {
        if (change.type !== "replace" || (change.item.sourceHandle !== groupOutput && change.item.targetHandle !== groupInput))
          return change;
        const original = current.find((edge) => edge.id === change.id);
        return original ? { ...change, item: { ...original, data: change.item.data, selected: change.item.selected } } : change;
      });
      return applyEdgeChanges(edits, current);
    })),
    [setEdges],
  );
  // Keep the settled routes while cards are moving and re-route once they are dropped.
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!guest && !dragging && geometry.length) setNodes(fitGroups);
  }, [guest, dragging, geometry, setNodes]);
  const guestDragging = useRef(false);
  const lootDropTarget = useRef<HTMLElement | null>(null);
  const showLootDropTarget = (target: HTMLElement | null) => {
    if (lootDropTarget.current === target) return;
    lootDropTarget.current?.removeAttribute("data-loot-drop-target");
    lootDropTarget.current = target;
    target?.setAttribute("data-loot-drop-target", "");
  };
  const chestUnderLoot = (event: { clientX: number; clientY: number }, node: BoardNode, moved: BoardNode[]) => {
    if (node.type !== "loot" || moved.length > 1) return null;
    const target = document.elementsFromPoint(event.clientX, event.clientY)
      .map((element) => element.closest<HTMLElement>(".react-flow__node[data-id]"))
      .find((element) => element && element.dataset.id !== node.id);
    return target?.dataset.id && getNode(target.dataset.id)?.type === "chest" ? target : null;
  };
  const dragStartPositions = useRef<Map<string, BoardNode["position"]> | undefined>(undefined);
  const pendingGuestMoves = useRef(new Map<string, BoardNode["position"]>());
  const appliedRemoteNodes = useRef<BoardSave["nodes"]>();
  const latestRemoteWorld = useRef(remoteWorld);
  latestRemoteWorld.current = remoteWorld;
  useLayoutEffect(() => {
    if (!remoteWorld) return;
    const previousNodes = appliedRemoteNodes.current;
    appliedRemoteNodes.current = remoteWorld.nodes;
    writeNodes((current) => {
      const byId = new Map(current.map((node) => [node.id, node]));
      const previousById = new Map(previousNodes?.map((node) => [node.id, node]));
      const next = remoteWorld.nodes.map((node) => {
        const previous = byId.get(node.id);
        const position = guestDragging.current && previous ? previous.position
          : pendingGuestMoves.current.get(node.id) ?? node.position;
        if (previous && node === previousById.get(node.id) && position === previous.position) return previous;
        return { ...node, selected: previous?.selected ?? false, measured: previous?.measured, position } as BoardNode;
      });
      return next.length === current.length && next.every((node, index) => node === current[index]) ? current : next;
    });
    writeEdges(remoteWorld.edges ?? []);
    setBackground(remoteWorld.background ?? DEFAULT_BACKGROUND);
    setStationWiresHidden(remoteWorld.stationWiresHidden ?? false);
    setHiddenWireKinds(remoteWorld.hiddenWireKinds ?? []);
  }, [remoteWorld, writeNodes, writeEdges]);
  const waitingIds=useStableRows(useMemo(()=>visibleNodes.filter((node)=>node.type==="machine"&&
    (node.data.awaitingDevice||node.data.pendingConstruction)).map(node=>node.id),[visibleNodes]));
  const previewSources = useRef<Wire[]>([]);
  const previousPreviewEdges = useRef<Wire[]>([]);
  const previewEdges = useMemo(() => {
    const waiting = new Set(waitingIds);
    const previous = previousPreviewEdges.current;
    const next = visibleEdges.map((edge, index) => {
      if (!edge.data || (!waiting.has(edge.source) && !waiting.has(edge.target))) return edge;
      const old = previous[index];
      if (old?.data?.awaitingDevice && old.id === edge.id) {
        // Reuse the preview only when the underlying edge has not changed.
        if (previewSources.current[index] === edge) return old;
      }
      return { ...edge, data: { ...edge.data, awaitingDevice: true } };
    });
    previewSources.current = visibleEdges;
    if (previous.length === next.length && next.every((edge, index) => edge === previous[index])) return previous;
    previousPreviewEdges.current = next;
    return next;
  }, [visibleEdges, waitingIds]);
  const allRouteEdges = useMemo(() => [
    ...previewEdges, ...(hiddenWireKinds.includes("ae") ? [] : projectGroupWires(aeRouteWires(aeRouteNodes, activeBoard), hiddenByGroup)),
  ], [previewEdges, aeRouteNodes, activeBoard, hiddenByGroup, hiddenWireKinds]);
  const [viewport] = useState<Viewport>(saved?.viewport ?? { x: 0, y: 0, zoom: 1 });
  const cameraViewport = useRef(viewport);
  const [warmCanvas] = useState(() => !!factoryId && !!canvasCache?.has(factoryId));
  const [cachedRoutes] = useState(() => factoryId ? canvasCache?.routes(factoryId) : undefined);
  const loading = useFactoryCanvasLoad(!!factoryId && !guest && !warmCanvas, presentedNodes, boardRef, viewport);
  const [arrangeStage, setArrangeStage] = useState<"collecting" | "layout" | "drawing">();
  const [arrangePhase, setArrangePhase] = useState<ArrangePhase>("columns");
  const arrangeJob = useRef<Worker | null>(null);
  const arrangeFrame = useRef(0);
  const arrangeMeter = useRef<HTMLDivElement>(null);
  const arrangeScoreCount = useRef<HTMLSpanElement>(null);
  const canvasLocked = loading.running || !!arrangeStage;
  const backpackStation = boardNodes.find(node => node.type === "machine" &&
    isCraftingStation(node.data.machineItemId) && node.data.stationAccess?.backpack);
  const stationHotkeys = useMemo(() => new Map(boardNodes.flatMap(node => node.type === "machine" &&
    isCraftingStation(node.data.machineItemId) && node.data.stationAccess?.key
    ? [[node.data.stationAccess.key, node.id] as const] : [])), [boardNodes]);
  const stationSettings = useMemo(() => ({
    configure(id: string, access: StationAccess, complete: (error?: string) => void) {
      const next = updateStationAccess(nodes, id, access);
      if (typeof next === "string") { complete(next); return; }
      if (guest) {
        guest({ type: "station-access", id, access }, accepted => complete(accepted ? undefined : "合成站设置未保存"));
        return;
      }
      setNodes(current => {
        const updated = updateStationAccess(current, id, access);
        return typeof updated === "string" ? current : updated;
      });
      complete();
    },
  }), [guest, nodes, setNodes]);
  useEffect(() => {
    if (canvasLocked || !stationHotkeys.size) return;
    const open = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.shiftKey || event.ctrlKey ||
          event.metaKey || event.altKey || isEditableKeyboardTarget(event.target) ||
          document.querySelector('[role="dialog"], [role="menu"], [data-mod-settings]')) return;
      const station = stationHotkeys.get(event.key.toUpperCase());
      if (!station) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      openWorkbenchRecipeBrowser(station);
    };
    window.addEventListener("keydown", open, true);
    return () => window.removeEventListener("keydown", open, true);
  }, [canvasLocked, stationHotkeys]);

  const decorationNodes=useStableRows(boardNodes,(a,b)=>sameMembership(a,b)&&a.position.x===b.position.x&&a.position.y===b.position.y&&
    ((a.type!=="annotation"&&a.type!=="group-frame")||a.data===b.data));
  useDecorationHistory(decorationNodes, activeBoard, !!guest || canvasLocked, dragging, setNodes);
  useCanvasKeyboardLock(canvasLocked);
  useEffect(() => () => {
    arrangeJob.current?.terminate();
    cancelAnimationFrame(arrangeFrame.current);
  }, []);
  // Submit one complete route request once all cards are available. The router
  // can estimate unmeasured bounds, then settle with actual measurements.
  const routedEdges = useMemo(() => loading.running ? [] : allRouteEdges, [allRouteEdges, loading.running]);
  // Keep hidden physical connections in the flow store for crafting, machine settings
  // and duplicate checks. Only their presentation and route requests are omitted.
  const hiddenEdgeCache = useRef(new WeakMap<Wire, Wire>());
  const previousRenderedEdges = useRef<Wire[]>([]);
  const renderedEdges = useMemo(() => {
    if (loading.running) return previousRenderedEdges.current;
    const visibleIds = new Set(previewEdges.map(({ id }) => id));
    const concealed = boardEdges.filter((edge) => !visibleIds.has(edge.id))
      .map((edge) => {
        if (edge.hidden && !edge.selected) return edge;
        const old = hiddenEdgeCache.current.get(edge);
        if (old) return old;
        const next = { ...edge, hidden: true, selected: false };
        hiddenEdgeCache.current.set(edge, next);
        return next;
      });
    const next = [...previewEdges.map((edge) => edge.hidden ? { ...edge, hidden: false } : edge), ...concealed];
    const previous = previousRenderedEdges.current;
    if (previous.length === next.length && next.every((edge, index) => edge === previous[index])) return previous;
    previousRenderedEdges.current = next;
    return next;
  }, [previewEdges, boardEdges, loading.running]);
  const routed = useRoutes(routedEdges, dragging, cachedRoutes);
  useEffect(() => {
    if (!factoryId || guest || loading.running || !canvasCache) return;
    if (!allRouteEdges.length || routed.settled) canvasCache.remember(factoryId, routed.settled);
  }, [factoryId, guest, loading.running, canvasCache, allRouteEdges.length, routed.settled]);
  const {
    screenToFlowPosition,
    fitView,
    zoomIn,
    zoomOut,
    getNode,
    getNodes,
    getEdges,
    getInternalNode,
    deleteElements,
    setCenter,
  } = useReactFlow<BoardNode, Wire>();
  const validConnection = useCallback((candidate: {
    source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null;
  }) => !!normalizeConnection({ ...candidate, sourceHandle: candidate.sourceHandle ?? null,
    targetHandle: candidate.targetHandle ?? null }, getNode, sharedHatches), [getNode, sharedHatches]);
  const initializeFlow = useCallback((instance: ReactFlowInstance<BoardNode, Wire>) => { instanceRef.current = instance; }, []);
  const connect = useCallback(
    (candidate: Connection) => {
      const connection = normalizeConnection(candidate, getNode, sharedHatches);
      if (!connection) return;
      const laser = laserTunnelRate(getNode(connection.source));
      if (laser && laserTunnelConflict(connection, edges)) {
        setBoardNotice("激光隧道只能点对点连接");
        return;
      }
      if (isSmelteryDrain(connection.sourceHandle) && edges.some((edge) =>
        edge.source === connection.source && edge.sourceHandle === connection.sourceHandle)) {
        setBoardNotice("该排液口已连接");
        return;
      }
      if (isCropFieldWire(connection) && !cropLinkAllowed(connection.source, connection.target, edges, getNode)) {
        setBoardNotice("育种田已连接、管理器正在运行，或连接后超过槽位上限");
        return;
      }
      if (guest) {
        if (connection.sourceHandle && connection.targetHandle)
          guest({ type: "wire", ...connection, sourceHandle: connection.sourceHandle, targetHandle: connection.targetHandle });
        return;
      }
      const from = readPort(getNode(connection.source), connection.sourceHandle)!;
      const sourceNode = getNode(connection.source);
      const powerSource = sourceNode?.type === "machine" ? electricOutput(sourceNode) : undefined;
      if (from.resource.kind === "power" && !powerSource && sourceNode?.type !== "power" && sourceNode?.type !== "pack") return;
      const targetNode = getNode(connection.target);
      const existing = edges.find((edge) => edge.source === connection.source && edge.target === connection.target &&
        edge.sourceHandle === connection.sourceHandle && edge.targetHandle === connection.targetHandle);
      if (existing) {
        if (!isPatternChestWire(existing)) void deleteElements({ edges: [existing] });
        return;
      }
      if (targetNode?.type === "trash") {
        if (!trashAccepts(targetNode.data, from.resource.kind)) return;
        const recipe = `trash:${targetNode.id}`;
        setEdges((current) => {
          return [
            ...current,
            {
              ...connection,
              id: crypto.randomUUID(),
              type: "resource",
              data: {
                rate: rcTankWireRate(from.recipe),
                unit: from.resource.kind === "power" || rcTankWireRate(from.recipe) ? "/t" : "/s",
                sourceRecipe: from.recipe,
                targetRecipe: recipe,
              },
              ...boardField(),
            },
          ];
        });
        return;
      }
      if (targetNode?.type === "factoryLink" && connection.targetHandle === portId("input", LINK_ADD)) {
        const resource = { ...from.resource, kind: from.resource.kind as "item" | "fluid" };
        const key = linkKey(resource);
        connection.targetHandle = portId("input", key);
        const slot = targetNode.data.inputs[key] ?? { resource, count: 0 };
        setNodes((current) => current.map((node) => node.id === targetNode.id && node.type === "factoryLink"
          ? { ...node, data: { ...node.data, inputs: { ...node.data.inputs, [key]: slot } } } : node));
        const to = { ...targetNode, data: { ...targetNode.data, inputs: { ...targetNode.data.inputs, [key]: slot } } };
        const targetPort = readPort(to, connection.targetHandle)!;
        setEdges((current) => current.some((edge) => edge.source === connection.source && edge.target === connection.target &&
          edge.sourceHandle === connection.sourceHandle && edge.targetHandle === connection.targetHandle) ? current : [
          ...current, { ...connection, id: crypto.randomUUID(), type: "resource",
            data: { rate: rcTankWireRate(from.recipe), unit: rcTankWireRate(from.recipe) ? "/t" : "/s", sourceRecipe: from.recipe, targetRecipe: targetPort.recipe },
            ...boardField() },
        ]);
        return;
      }
      const to = readPort(targetNode, connection.targetHandle)!;
      setEdges((current) => {
        return [
          ...current,
          {
            ...connection,
            id: crypto.randomUUID(),
            type: "resource",
            data: {
              rate: from.recipe.startsWith(LASER_TUNNEL) ? laser : rcTankWireRate(from.recipe),
              unit: from.resource.kind === "power" || rcTankWireRate(from.recipe) ? "/t" : "/s",
              sourceRecipe: from.recipe,
              targetRecipe: to.recipe,
            },
            ...(activeBoard === MAIN_BOARD ? {} : { board: activeBoard }),
          },
        ];
      });
    },
    [guest, getNode, getEdges, deleteElements, edges, setEdges, activeBoard, setNodes, boardField, sharedHatches],
  );
  const latestBoardNodes=useRef(nodes);
  latestBoardNodes.current=nodes;
  const latestVisibleNodes=useRef(visibleNodes);
  latestVisibleNodes.current=visibleNodes;
  /** Walks the camera to a card and selects it, which is what an overview row does. */
  const locateNode = useCallback(
    (nodeId: string) => {
      const lookup = new Map(latestBoardNodes.current.map((item) => [item.id, item]));
      const target = lookup.get(nodeId);
      if (!target) return;
      const collapsed = groupParents(target, lookup).filter((group) => group.data.collapsed);
      const node = guest && collapsed.length ? collapsed.at(-1) : target;
      if (!node) return;
      const width = node.measured?.width ?? 200,
        height = node.measured?.height ?? 140;
      const open = new Set(collapsed.map((group) => group.id));
      writeNodes(current=>{
        let changed=false;
        const next=current.map(item=>{
          const selected=item.id===node.id;
          const expand=item.type==="group-frame"&&!guest&&open.has(item.id)&&item.data.collapsed;
          if(!!item.selected===selected&&!expand)return item;
          changed=true;
          return {...item,selected,...(expand?{data:{...item.data,collapsed:false}}:{})} as BoardNode;
        });
        return changed?next:current;
      });
      const center = () => void setCenter(node.position.x + width / 2, node.position.y + height / 2, {
        zoom: 1,
        duration: 300,
      });
      if (boardOf(node) === activeBoard) center();
      else {
        setActiveBoard(boardOf(node));
        requestAnimationFrame(center);
      }
    },
    [writeNodes, setCenter, activeBoard, boardOf, guest],
  );
  const [diagnosticFocus, setDiagnosticFocus] = useState<{ id: string }>();
  useEffect(() => {
    if (!diagnosticFocus) return;
    const timer = window.setTimeout(() => setDiagnosticFocus(undefined), 2400);
    return () => window.clearTimeout(timer);
  }, [diagnosticFocus]);
  const locateDiagnosticNode = useCallback((id: string) => {
    locateNode(id);
    setDiagnosticFocus({ id });
  }, [locateNode]);
  /** Whether a card has a port for this resource, on either side. Trash is a sink, not a holder. */
  const nodeCarries = useCallback((node: BoardNode, kind: string, id: string) => {
    if (node.type === "trash") return false;
    return [...nodePorts(node, "input"), ...nodePorts(node, "output")].some((handle) => {
      const port = readPort(node, handle);
      return !!port && port.resource.kind === kind && port.resource.id === id;
    });
  }, []);
  const resourceNodes = useCallback(
    (kind: string, id: string) =>
      latestVisibleNodes.current.filter((node) => nodeCarries(node, kind, id)).map((node) => node.id),
    [nodeCarries],
  );
  const [hoverResource, setHoverResource] = useState<{
    kind: "item" | "fluid";
    id: string;
  } | null>(null);
  const hoverCycle = useRef(0);
  const hoverResourceOn = useCallback((kind: "item" | "fluid", id: string) => {
    hoverCycle.current = 0;
    setHoverResource({ kind, id });
  }, []);
  const hoverResourceOff = useCallback(() => setHoverResource(null), []);
  /** Clicking an overview row walks the cards that carry the resource, one press per card. */
  const pickResource = useCallback(
    (kind: "item" | "fluid", id: string) => {
      const ids = resourceNodes(kind, id);
      if (!ids.length) return;
      locateNode(ids[hoverCycle.current % ids.length]);
      hoverCycle.current += 1;
    },
    [resourceNodes, locateNode],
  );
  // The board lights every slot, wire and holder of the hovered resource, drawn as one generated rule set so a
  // hover never re-renders the cards.
  const visiblePortNodes=useStableRows(useMemo(()=>portNodes.filter(node=>!hiddenByGroup.has(node.id)),[portNodes,hiddenByGroup]),samePortData);
  const highlightCss = useMemo(() => {
    if (!hoverResource) return "";
    const rules: string[] = [],
      SLOT_RING =
        `{ outline:2px solid #ffd166 !important; outline-offset:1px;` +
        ` box-shadow:0 0 0 3px rgba(255,209,102,.32) !important; border-radius:4px; }`,
      nodeRing = (nodeId: string) =>
        `.factory-flow-board[data-hover-resource] .react-flow__node[data-id="${nodeId}"] .cc-card,` +
        `.factory-flow-board[data-hover-resource] .react-flow__node[data-id="${nodeId}"] .cd` +
        `{ outline:2px solid #ffd166; outline-offset:2px; }`;
    // Card slots: a machine keys its slots by recipe row, a container by its resource, so the matching handles
    // are read off the card rather than rebuilt from the resource id.
    for (const node of visiblePortNodes) {
      if (node.type === "trash") continue;
      const handles = [...nodePorts(node, "input"), ...nodePorts(node, "output")].filter((handle) => {
        const port = readPort(node, handle);
        return (
          !!port &&
          port.resource.kind === hoverResource.kind &&
          port.resource.id === hoverResource.id
        );
      });
      if (!handles.length) continue;
      rules.push(
        handles
          .map(
            (handle) =>
              `.factory-flow-board[data-hover-resource] .react-flow__handle[data-handleid="${handle}"]`,
          )
          .join(",") + SLOT_RING,
        nodeRing(node.id),
      );
    }
    const nodeById = new Map(visiblePortNodes.map((node) => [node.id, node]));
    for (const edge of visibleEdges) {
      const from = nodeById.get(edge.source),
        to = nodeById.get(edge.target);
      if (!from || !to) continue;
      const source = readPort(from, edge.sourceHandle);
      if (
        !source ||
        source.resource.kind !== hoverResource.kind ||
        source.resource.id !== hoverResource.id
      )
        continue;
      rules.push(
        `.factory-flow-board[data-hover-resource] .react-flow__edge[data-id="${edge.id}"] path` +
          `{ stroke:#ffd166 !important; stroke-width:2.5px !important; }`,
      );
      if (to.type === "trash") rules.push(nodeRing(to.id));
    }
    return rules.join("\n");
  }, [hoverResource, visiblePortNodes, visibleEdges, nodeCarries]);
  const insertBuffer = (edge: Wire, screen: { x: number; y: number }) => {
    if (guest) {
      const at = screenToFlowPosition(screen);
      guest({ type: "wire-insert", id: edge.id,
        x: Math.round(at.x / BOARD_GRID) * BOARD_GRID, y: Math.round(at.y / BOARD_GRID) * BOARD_GRID });
      return;
    }
    const source = readPort(getNode(edge.source), edge.sourceHandle);
    if (!source || !["item", "fluid", "power"].includes(source.resource.kind)) return;
    const id = crypto.randomUUID(),
      at = screenToFlowPosition(screen),
      resource = source.resource,
      position = { x: Math.round(at.x / 20) * 20, y: Math.round(at.y / 20) * 20 };
    const drawer = resource.kind === "item" ? takeDrawerForPlacement(getInventory()) : undefined;
    if (resource.kind === "item" && !drawer) { setBoardNotice("需要一个全尺寸 1×1 物品抽屉"); return; }
    const node: BoardNode =
      resource.kind === "power"
        ? {
            id,
            type: "power",
            position,
            data: { title: "电量容器", tier: 1, stored: 0 },
            selected: true,
            ...boardField(),
          }
        : resource.kind === "fluid"
        ? {
            id,
            type: "tank",
            position,
            data: { title: "流体容器", resource, count: 0 },
            selected: true,
            ...boardField(),
          }
        : {
            id,
            type: "buffer",
            position,
            data: { ...drawer!.data, title: "容器", resource },
            selected: true,
            ...boardField(),
          };
    const recipe =
        resource.kind === "power"
          ? `power:${id}`
          : `${resource.kind === "fluid" ? "tank" : "buffer"}:${resource.kind}:${resource.id}`,
      handleKey = resource.kind === "power" ? ENERGY_SLOT : resource.id;
    if (drawer) setInventory(drawer.inventory);
    setNodes((current) => [...current.map((node) => ({ ...node, selected: false })), node]);
    setEdges((current) =>
      current.flatMap((wire) =>
        wire.id !== edge.id
          ? [wire]
          : [
              {
                ...wire,
                id: crypto.randomUUID(),
                target: id,
                targetHandle: portId("input", handleKey),
                data: { ...wire.data!, targetRecipe: recipe, waypoints: [] },
              },
              {
                ...wire,
                id: crypto.randomUUID(),
                source: id,
                sourceHandle: portId("output", handleKey),
                data: { ...wire.data!, rate: 0, transport: undefined, powerLimit: undefined, sourceRecipe: recipe, waypoints: [] },
              },
            ],
      ),
    );
  };
  const [boardNotice, setBoardNoticeState] = useState<{ message: string }>();
  const setBoardNotice = useCallback((message: string) => setBoardNoticeState(message ? { message } : undefined), []);
  useEffect(() => {
    if (!boardNotice) return;
    const timer = window.setTimeout(() => setBoardNoticeState(undefined), 6000);
    return () => window.clearTimeout(timer);
  }, [boardNotice]);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const overviewSnapshot=useRef({nodes:boardNodes,worldNodes:nodes,edges:boardEdges});
  overviewSnapshot.current={nodes:boardNodes,worldNodes:nodes,edges:boardEdges};
  const readOverview=useCallback(()=>overviewSnapshot.current,[]);
  const toggleOverview=useCallback(()=>setOverviewOpen(open=>!open),[]);
  const tuneOverviewMachine=useCallback((id:string,part:"tier"|"amps",value?:number)=>{
    setNodes(current=>current.map(node=>{
      if(node.id!==id||node.type!=="machine")return node;
      const patch=tuneProductionPower(node.data,part,value);
      return patch?{...node,data:{...node.data,...patch}}:node;
    }));
  },[setNodes]);
  const [minimapOpen, setMinimapOpen] = useState(true);
  const [powerPickerOpen, setPowerPickerOpen] = useState(false);
  const selectedNodes=useStableRows(useMemo(()=>visibleNodes.filter(node=>node.selected),[visibleNodes]));
  const selectedMachines = useMemo(() => guest || activeBoard !== MAIN_BOARD ? undefined :
    combineCandidates(selectedNodes, aeTargetIds(aeRouteNodes)),
    [guest, activeBoard, selectedNodes, aeRouteNodes]);
  const combineSelection = () => {
    if (!selectedMachines) return;
    const result = combineMachineCards(selectedMachines, edges, getInventory(), nodes.length);
    if ("error" in result) {
      setBoardNotice(result.error ?? "");
      return;
    }
    setInventory(result.inventory);
    setNodes((current) => [...current.flatMap((node) => node.id === result.machine.id
      ? [result.machine] : result.removed.has(node.id) ? [] : [node]), ...result.drops]);
    setEdges(result.wires);
    if (result.drops.length) setBoardNotice("合并成功，多余缓存与重复升级已转为机器掉落物");
    setSelectionEpoch((n) => n + 1);
  };
  const packSelection = useCallback(() => {
    const ids = visibleNodes.filter((node) => node.selected).map((node) => node.id);
    if (guest) {
      if (ids.length) guest({ type: "pack", ids });
      return;
    }
    try {
      const next = packBoard(nodes, edges, ids);
      setNodes(next.nodes);
      setEdges(next.edges);
      setBoardNotice(next.message);
    } catch (error) {
      if (error instanceof Error) setBoardNotice(error.message);
    }
  }, [guest, nodes, edges, visibleNodes, setNodes, setEdges]);

  const unpackPack = useCallback((id: string) => {
    if (guest) {
      guest({ type: "unpack", id });
      return;
    }
    const next = unpackBoard(nodes, edges, id);
    setNodes(next.nodes);
    setEdges(next.edges);
    setBoardNotice(next.message);
  }, [guest, nodes, edges, setNodes, setEdges]);

  const enterPack = useCallback(
    (packId: string) => {
      const node = nodes.find((item) => item.id === packId && item.type === "pack");
      if (!node || node.type !== "pack") return;
      setActiveBoard(node.data.pack.boardId);
      setBoardNotice("正在查看打包内部，Esc 或「返回上级」退出");
      requestAnimationFrame(() => void fitView({ padding: 0.25, duration: 200 }));
    },
    [nodes, fitView],
  );

  const exitPack = useCallback(() => {
    if (activeBoard === MAIN_BOARD) return;
    const packNode = nodes.find(
      (node) => node.type === "pack" && node.data.pack.boardId === activeBoard,
    );
    if (packNode?.type === "pack") {
      if (!guest) setNodes((current) => refreshFactories(current, edges, aeTargetIds(current)));
      setActiveBoard(packNode.data.pack.parentBoard);
    } else setActiveBoard(MAIN_BOARD);
    setBoardNotice("");
    requestAnimationFrame(() => void fitView({ padding: 0.25, duration: 200 }));
  }, [activeBoard, nodes, edges, guest, setNodes, fitView]);

  useEffect(() => {
    const enter = (event: Event) =>
      enterPack((event as CustomEvent<{ id: string }>).detail.id);
    const unpack = (event: Event) =>
      unpackPack((event as CustomEvent<{ id: string }>).detail.id);
    window.addEventListener("fzgtnh-base:enter-pack", enter);
    window.addEventListener("fzgtnh-base:unpack-pack", unpack);
    window.addEventListener("fzgtnh-base:pack-selection", packSelection);
    return () => {
      window.removeEventListener("fzgtnh-base:enter-pack", enter);
      window.removeEventListener("fzgtnh-base:unpack-pack", unpack);
      window.removeEventListener("fzgtnh-base:pack-selection", packSelection);
    };
  }, [guest, enterPack, unpackPack, packSelection]);

  useEffect(() => {
    if (guest && activeBoard !== MAIN_BOARD &&
      !nodes.some((node) => node.type === "pack" && node.data.pack.boardId === activeBoard)) exitPack();
  }, [guest, activeBoard, nodes, exitPack]);

  useEffect(() => {
    if (activeBoard === MAIN_BOARD) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat) return;
      if (isEditableKeyboardTarget(event.target)) return;
      if (document.querySelector('[role="dialog"], [data-cm]')) return;
      // Capture phase and stopped here: React Flow also listens for Escape and would otherwise cancel a selection
      // or a drag on the level above before this one closes.
      event.preventDefault();
      event.stopPropagation();
      exitPack();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [activeBoard, exitPack]);

  // Wire validity depends on what a node ports, not on where it stands: dragging a card moves the same data from
  // frame to frame, so the whole edge list is only checked when a node's data or identity actually changed.
  const validatedNodes = useRef<BoardNode[]>([]);
  useEffect(() => {
    if (guest) return;
    const previous = validatedNodes.current;
    if (previous === allPortNodes) return;
    const before = new Map(previous.map(node=>[node.id,node]));
    const byId = new Map(allPortNodes.map(node=>[node.id,node]));
    const changed = new Set<string>();
    for(const node of allPortNodes){
      const old=before.get(node.id);
      if(!old||!samePortData(old,node))changed.add(node.id);
    }
    for(const node of previous)if(!byId.has(node.id))changed.add(node.id);
    validatedNodes.current = allPortNodes;
    if(!changed.size)return;
    const inventory = getInventory();
    const pipeDrops: BoardNode[] = [];
    const result = pruneDisconnectedWires(edges, inventory, (edge) =>
      (!changed.has(edge.source) && !changed.has(edge.target)) || wireStillFits(edge, (id) => byId.get(id)), (edge, stack) => {
      const anchor = byId.get(edge.source) ?? before.get(edge.source) ?? byId.get(edge.target);
      const existing = pipeDrops.find((drop) => drop.type === "loot" && drop.board === edge.board && drop.data.prizes.length < 4096);
      if (existing?.type === "loot") { existing.data.prizes.push(stack); return true; }
      if (saveSnapshot.current.nodes.length + pipeDrops.length >= 2000) return false;
      pipeDrops.push({ id: crypto.randomUUID(), type: "loot", dragHandle: ".card-drag", board: edge.board,
        position: { x: (anchor?.position.x ?? 0) + 32, y: (anchor?.position.y ?? 0) + 32 + pipeDrops.length * 24 },
        data: { title: "返还管道", prizes: [stack], expiresAt: Number.MAX_SAFE_INTEGER } });
      return true;
    });
    if (pipeDrops.length) setNodes((current) => [...current, ...pipeDrops]);
    if (result.edges !== edges) {
      const kept = new Set(result.edges.map((edge) => edge.id));
      const removed = new Set(edges.filter((edge) => !kept.has(edge.id)).map((edge) => edge.id));
      setEdges((current) => current.filter((edge) => !removed.has(edge.id)));
    }
    if (result.inventory !== inventory) setInventory(result.inventory);
    if (result.cableBlocked) setBoardNotice("没有空间放置返还物，请清出背包或画布空间后删除断开的连线");
  }, [allPortNodes, edges, guest, setEdges, setNodes, setBoardNotice]);
  useEffect(() => {
    const menu = (event: Event) => {
      setBoardMenu(undefined);
      setWireMenu((event as CustomEvent<WireMenuTarget>).detail);
    };
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        flowStore.getState().cancelConnection();
        setWiringConnection(false);
        wireStart.current = null;
        wireOrigin.current = null;
        boardRef.current?.classList.remove(WIRING_BOARD_CLASS);
      }
    };
    window.addEventListener("fzgtnh-base:wire-menu", menu);
    window.addEventListener("keydown", cancel);
    return () => {
      window.removeEventListener("fzgtnh-base:wire-menu", menu);
      window.removeEventListener("keydown", cancel);
    };
  }, [flowStore]);
  const saveSnapshot = useRef({ nodes, edges, viewport, background, stationWiresHidden, hiddenWireKinds });
  saveSnapshot.current = { nodes, edges, viewport: cameraViewport.current, background, stationWiresHidden, hiddenWireKinds };
  const rememberViewport = useCallback((_event: unknown, view: Viewport) => {
    const previous = cameraViewport.current;
    if (previous.x === view.x && previous.y === view.y && previous.zoom === view.zoom) return;
    // Eased camera writes run every frame. Keep the live save view without repainting the board tree.
    cameraViewport.current = view;
    saveSnapshot.current = { ...saveSnapshot.current, viewport: view };
    bumpWorldRevision();
  }, []);
  const beginCameraMove = useCallback(() => {
    markPerformanceInteraction("camera", true);
    emitBoardCameraMove();
    window.clearTimeout(cameraSettle.current);
    boardRef.current?.setAttribute("data-camera-moving", "");
  }, []);
  const endCameraMove = useCallback((event: unknown, view: Viewport) => {
    rememberViewport(event, view);
    markPerformanceInteraction("camera", false);
    // Restore effects only after the camera rests, including between eased zoom steps.
    window.clearTimeout(cameraSettle.current);
    cameraSettle.current = window.setTimeout(() => boardRef.current?.removeAttribute("data-camera-moving"), 160);
  }, [rememberViewport]);
  useEffect(() => () => {
    clearPerformanceInteractions();
    window.clearTimeout(cameraSettle.current);
  }, []);
  const startCardDrag = () => {
    markPerformanceInteraction("cardDrag", true);
    dragStartPositions.current ??= new Map(saveSnapshot.current.nodes.map(({ id, position }) => [id, position]));
    setDragging(true);
  };
  const stopCardDrag = () => {
    markPerformanceInteraction("cardDrag", false);
    dragStartPositions.current = undefined;
    setDragging(false);
    bumpWorldRevision();
  };
  const groupSelection = useCallback(() => {
    if (guest || canvasLocked) return;
    const selected = new Set(visibleNodes.filter((node) => node.selected).map((node) => node.id));
    if (!selected.size || nodes.length >= 2000) return;
    const id = crypto.randomUUID();
    setNodes((current) => createGroup(current, selected, id));
  }, [guest, canvasLocked, visibleNodes, nodes.length, setNodes]);
  useEffect(() => {
    if (guest) return;
    const handle = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.shiftKey ||
          !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "g" ||
          isEditableKeyboardTarget(event.target) || document.querySelector('[role="dialog"]')) return;
      if (!visibleNodes.some((node) => node.selected)) return;
      event.preventDefault();
      groupSelection();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [guest, visibleNodes, groupSelection]);
  const clearGroupAim = () => {
    for (const element of boardRef.current?.querySelectorAll("[data-factory-group][data-drop], [data-factory-group][data-leaving]") ?? []) {
      element.removeAttribute("data-drop");
      element.removeAttribute("data-leaving");
    }
  };
  const aimGroup = (node: BoardNode) => {
    if (guest || isGroup(node) || !boardNodes.some(isGroup)) return;
    clearGroupAim();
    const target = groupUnder(node, node.position, boardNodes);
    for (const [id, attr] of [[target, "data-drop"], [target !== node.groupId ? node.groupId : undefined, "data-leaving"]]) {
      if (id) boardRef.current?.querySelector(`[data-factory-group="${CSS.escape(id)}"]`)?.setAttribute(attr!, "");
    }
  };
  const finishGroupDrop = (dropped: readonly BoardNode[]) => {
    clearGroupAim();
    if (guest || !boardNodes.some(isGroup)) return;
    const positions = new Map(dropped.map((node) => [node.id, node.position]));
    const before = dragStartPositions.current;
    if (!before) return;
    setNodes((current) => {
      const lookup = new Map(current.map((node) => [node.id, node]));
      return fitGroups(current.map((node) => {
        const position = positions.get(node.id);
        const was = before.get(node.id);
        if (isGroup(node) || !position || (was && was.x === position.x && was.y === position.y) ||
            groupParents(node, lookup).some((parent) => positions.has(parent.id))) return node;
        const groupId = groupUnder(node, position, current);
        return groupId === node.groupId ? node : { ...node, groupId };
      }));
    });
  };
  const aeTargetKey = useMemo(() => JSON.stringify([...aeTargetIds(aeRouteNodes)].sort()),[aeRouteNodes]);
  const previousAETargetKey = useRef(aeTargetKey);
  useEffect(() => {
    if (previousAETargetKey.current === aeTargetKey) return;
    previousAETargetKey.current = aeTargetKey;
    const snapshot = saveSnapshot.current;
    if (snapshot.nodes.some((node) => node.type === "pack"))
      setNodes((current) => refreshFactories(current, snapshot.edges, aeTargetIds(current)));
  }, [aeTargetKey, setNodes]);
  const readWorld = useCallback(() => saveSnapshot.current, []);
  useEffect(() => factoryId && !guest ? registerFactoryLinkWorld(factoryId, {
    read: () => readWorld().nodes,
    write: (patches) => setNodes((current) => current.map((node) => {
      const data = patches.get(node.id);
      return data && node.type === "factoryLink" ? { ...node, data } : node;
    })),
  }) : undefined, [factoryId, guest, readWorld, setNodes]);
  const guestBags = useLanHost(saveId, room, lanInventories, readWorld, setNodes, setEdges);
  const worldNodeAccess = useMemo(() => ({
    read: () => readWorld().nodes,
    readEdges: () => readWorld().edges,
    apply: (updates: ReadonlyMap<string, BoardNode>) =>
      setNodes((current) => current.map((node) => updates.get(node.id) ?? node)),
    update: (id: string, edit: (node: BoardNode, nodes: readonly BoardNode[]) => BoardNode) =>
      setNodes((current) => current.map((node) => node.id === id ? edit(node, current) : node)),
  }), [readWorld, setNodes]);
  // Marks the world dirty for the autosave, which then skips packing an unchanged board on its two-second check.
  useEffect(() => {
    bumpWorldRevision();
  }, [nodes, edges, background, stationWiresHidden, hiddenWireKinds]);
  useEffect(
    () =>
      registerWorldReader(saveId, () => {
        const current = saveSnapshot.current;
        const positions = dragStartPositions.current;
        return {
          board: {
            version: 1,
            nodes: positions ? current.nodes.map((node) => {
              const position = positions.get(node.id);
              return position && position !== node.position ? { ...node, position } : node;
            }) : current.nodes,
            edges: current.edges,
            viewport: current.viewport,
            background: current.background,
            stationWiresHidden: current.stationWiresHidden,
            hiddenWireKinds: current.hiddenWireKinds,
          },
          inventory: getInventory(),
          lanInventories: lanInventories === undefined ? undefined : guestBags.current,
          quests: getQuestProgress(),
          inventoryPosition: getInventoryPosition(),
        };
      }),
    [saveId, guestBags, lanInventories],
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.key !== "Escape" ||
        isEditableKeyboardTarget(event.target) ||
        document.querySelector('[role="dialog"], [data-cm]')
      )
        return;
      setNodes((current) => current.map((n) => (n.selected ? { ...n, selected: false } : n)));
      setSelectionEpoch((n) => n + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setNodes]);
  const focusNewCard = useRef<string | undefined>(undefined);
  const emptyCardPosition = useCallback((current: BoardNode[]) => {
    const bounds = boardRef.current?.getBoundingClientRect();
    const point = screenToFlowPosition(bounds
      ? { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 }
      : { x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const width = 440, height = 300, gap = 24;
    const x = Math.round((point.x - width / 2) / BOARD_GRID) * BOARD_GRID;
    const y = Math.round((point.y - height / 2) / BOARD_GRID) * BOARD_GRID;
    const occupied = current.filter((node) => boardOf(node) === activeBoard);
    const fits = (left: number, top: number) => occupied.every((node) =>
      left + width + gap <= node.position.x ||
      top + height + gap <= node.position.y ||
      left >= node.position.x + (node.measured?.width ?? width) + gap ||
      top >= node.position.y + (node.measured?.height ?? height) + gap);
    if (fits(x, y)) return { x, y };
    for (let ring = 1; ring <= 6; ring++) {
      for (let row = -ring; row <= ring; row++) {
        for (let col = -ring; col <= ring; col++) {
          if (Math.max(Math.abs(row), Math.abs(col)) !== ring) continue;
          const left = x + col * (width + gap), top = y + row * (height + gap);
          if (fits(left, top)) return { x: left, y: top };
        }
      }
    }
    return { x: occupied.reduce((right, node) =>
      Math.max(right, node.position.x + (node.measured?.width ?? width) + gap), x), y };
  }, [activeBoard, boardOf, screenToFlowPosition]);
  const takeSelectedLootCards = () => {
    const selected = visibleNodes.filter((node): node is LootNode => node.type === "loot" && node.selected === true);
    const inventory = getInventory();
    if (inventory.held) {
      setBoardNotice("请先放下手上的物品");
      return;
    }
    if (guest) {
      guest({ type: "loot-take-selected", ids: selected.map((node) => node.id) }, (accepted) => {
        if (!accepted) setBoardNotice("未能拾取战利品，请检查背包空间");
      });
      return;
    }
    const result = takeSelectedLoot(selected, inventory);
    if (!result?.received) {
      setBoardNotice(result?.remaining ? "背包空间不足" : "没有可拾取的战利品");
      return;
    }
    setNodes((current) => current.flatMap<BoardNode>((node) => {
      if (node.type !== "loot") return [node];
      const prizes = result.updates.get(node.id);
      if (!prizes) return [node];
      return prizes.length ? [{ ...node, data: { ...node.data, prizes } }] : [];
    }));
    setInventory(result.inventory);
    setBoardNotice(result.remaining ? "背包空间不足，剩余战利品已留在画布" : "");
  };
  const addPlacedCard = useCallback((card: BoardNode, explicitPosition = false) => {
    if (!explicitPosition) focusNewCard.current = card.id;
    setNodes((current) => {
      const position = explicitPosition ? card.position : emptyCardPosition(current);
      const groupId = explicitPosition ? groupUnder(card, position, current) : undefined;
      return [...current.map((node) => node.selected ? { ...node, selected: false } : node),
        { ...card, selected: true, position, groupId }];
    });
  }, [emptyCardPosition, setNodes]);
  useEffect(() => {
    const id = focusNewCard.current;
    if (!id || !visibleNodes.some((node) => node.id === id)) return;
    const frame = requestAnimationFrame(() => {
      if (focusNewCard.current !== id) return;
      focusNewCard.current = undefined;
      locateNode(id);
    });
    return () => cancelAnimationFrame(frame);
  }, [visibleNodes, locateNode]);
  const placeMachine = useCallback((choice: CardChoice, click?: { x: number; y: number }, free = false, source?: PickedPowerSource, adjacentTo?: string, bulk = false) => {
    if (!source && choice.itemId && powerDeviceKind(choice.itemId) === "generator")
      source = powerChoiceForItem(choice.itemId, powerChoices);
    if (replacementController(choice.itemId)) {
      setBoardNotice("该控制器已弃用，请使用新版控制器");
      return;
    }
    const defaultAutoRecipe = readDeviceSettings().defaultAutoRecipe;
    const chest = CHESTS.find((kind) => kind.id === choice.id);
    const trashKind = trashKindForItem(choice.itemId);
    const batchPlacement = !!click && !free && !chest && !trashKind && !adjacentTo && bulk &&
      !!choice.itemId && supportsBatchMachineStack(choice.itemId, source ? getPowerStructureArt(source.id) : choice.art, source?.id);
    const adjacent = adjacentTo ? nodes.find((entry) => entry.id === adjacentTo) : undefined;
    const beside = adjacent && {
      x: adjacent.position.x + (adjacent.measured?.width ?? adjacent.width ?? 280) + 2 * BOARD_GRID,
      y: adjacent.position.y,
    };
    if (guest) {
      const position = beside ?? (click ? screenToFlowPosition(click) : emptyCardPosition(nodes));
      const x = Math.round(position.x / BOARD_GRID) * BOARD_GRID;
      const y = Math.round(position.y / BOARD_GRID) * BOARD_GRID;
      const focus = (accepted: boolean) => {
        if (accepted && !click) void setCenter(x + 150, y + 100, { zoom: 1, duration: 300 });
      };
      if (chest)
        guest({ type: "place-chest", chestId: chest.id, fromHand: !!click, ...boardField(), x, y }, focus);
      else if (choice.itemId && (trashKind || choice.itemId === DRAWER_MANAGER_ITEM || isPortalItem(choice.itemId) || choice.itemId === INDUSTRIAL_FARM_ITEM || choice.itemId === WATER_TANK_WALL_ITEM || cropManagerDevice(choice.itemId) || machineProfile(choice.itemId) || source)) {
        if (adjacentTo) pendingSpatialPlacement.current = { id: adjacentTo, previous: new Set(nodes.map(({ id }) => id)) };
        guest({ type: "place", defaultAutoRecipe, ...(click ? {} : { itemId: choice.itemId, ...(free ? { free: true } : {}) }), ...boardField(), x, y, ...(adjacentTo ? { adjacentTo } : {}), ...(batchPlacement ? { bulk: true } : {}) }, (ok) => {
          if (!ok && adjacentTo) pendingSpatialPlacement.current = undefined;
          focus(ok);
        });
      }
      return;
    }
    if (nodes.length >= 2000) {
      setBoardNotice("画布卡片已达存档上限");
      return;
    }
    const inventory = getInventory();
    let nextInventory = inventory;
    let amount = 1;
    if (choice.itemId && !free) {
      if (click) {
        const held = inventory.held;
        if (!held || held.resource.kind !== "item" || held.resource.id !== choice.itemId) return;
        amount = isLaunchPad(choice.itemId) ? 1 : machineStackAmount(held.count, 0, batchPlacement);
        nextInventory = {
          ...inventory,
          held: held.count === amount ? null : { ...held, count: held.count - amount },
        };
      } else {
        const index = inventory.slots.findIndex(
          (item) => item?.resource.kind === "item" && item.resource.id === choice.itemId,
        );
        if (index < 0) {
          const material = choice.itemId === WATER_TANK_WALL_ITEM ? "集水器壁板" : choice.label;
          setBoardNotice(`背包缺少 ${material} ×1`);
          return;
        }
        const slots = inventory.slots.slice();
        const item = slots[index]!;
        slots[index] = item.count === 1 ? null : { ...item, count: item.count - 1 };
        nextInventory = { ...inventory, slots };
      }
    }

    const point = beside ?? screenToFlowPosition(click ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const base = { id: crypto.randomUUID(), position: {
      x: Math.round(point.x / BOARD_GRID) * BOARD_GRID, y: Math.round(point.y / BOARD_GRID) * BOARD_GRID,
    }, ...boardField() };
    const paidDevices = choice.itemId && !free ? { [choice.itemId]: amount } : undefined;
    let card: BoardNode;
    const manager = cropManagerDevice(choice.itemId);
    if (trashKind) {
      card = { ...base, type: "trash", data: trashData(trashKind, paidDevices) };
    } else if (manager) {
      card = { ...base, type: "plant", data: {
        title: manager.label, paidDevices, plant: createPlant(), cropManager: createCropManager(manager.id),
      } };
    } else if (chest) {
      card = { ...base, type: "chest", data: {
        title: chest.label, chestId: chest.id, paidDevices, slots: Array(chest.slots).fill(null),
      } };
    } else if (choice.itemId) {
      card = { ...base, type: "machine", data: {
        ...(source ? powerPlacementData(source) : { title: choice.label, machineItemId: choice.itemId }),
        paidDevices,
        ...(amount > 1 ? { aePatterns: { ...emptyMachinePatterns(), copies: amount } } : {}),
        ...(rcTankMaterial(choice.itemId) ? { rcTank: newRcTank() } : {}),
        ...(isPortalItem(choice.itemId) ? { netherPortal: "pending" as const } : {}),
        ...(!rcTankMaterial(choice.itemId) && requiresConstruction(choice.itemId, source ? getPowerStructureArt(source.id) : choice.art) ? { pendingConstruction: true as const } : {}),
      } };
    } else return;
    if (adjacentTo) {
      const result = card.type === "machine" && attachSpatialMachine(card, adjacent, nodes);
      if (!result) {
        setBoardNotice("该机器没有可用的相邻位置，或缺少完整搭建记录");
        return;
      }
      const updates = result.peer;
      setNodes((current) => current.map((entry) => entry.id === updates.id ? updates : entry));
      card = result.node;
      setStructureId(card.id);
      setStackPlacement({ incoming: card.id, target: adjacentTo });
    }
    addPlacedCard(initializePlacedMachineMode(card, defaultAutoRecipe), !!click);
    if (nextInventory !== inventory) {
      window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
      setInventory(nextInventory);
    }
    setSelectionEpoch((n) => n + 1);
    setBoardNotice("");
  }, [guest, nodes, screenToFlowPosition, addPlacedCard, boardField, emptyCardPosition, setCenter, setNodes, powerChoices]);
  const addMachine = () => {
    const choice = machineChoices.find((item) => item.id === machineItemId);
    if (choice) placeMachine(choice, undefined, true);
  };
  const guestPlaceSpecial = useCallback((card: Extract<LanCommand, { type: "special-place" }>["card"],
    choice?: string, tier?: string) => {
    if (!guest) return false;
    const { x, y } = emptyCardPosition(nodes);
    guest({ type: "special-place", card, choice, tier, ...boardField(), x, y }, (accepted) => {
      if (accepted) void setCenter(x + 150, y + 100, { zoom: 1, duration: 300 });
    });
    return true;
  }, [guest, nodes, emptyCardPosition, setCenter, boardField]);
  const addVein = useCallback(() => {
    // A finite-deposit card belongs on the main board; a sub-canvas is a packed factory, not a second world.
    if (activeBoard !== MAIN_BOARD) {
      setBoardNotice("矿脉只能放在主画布");
      return;
    }
    if (guestPlaceSpecial("vein", veinId)) return;
    setSelectionEpoch((n) => n + 1);
    addPlacedCard({
          id: crypto.randomUUID(),
          type: "vein",
          position: { x: 0, y: 0 },
          selected: true,
          data: { title: veinDefinition(veinId).label, vein: createVein(veinId) },
          ...boardField(),
    });
  }, [guestPlaceSpecial, addPlacedCard, veinId, activeBoard, boardField]);
  const addTrash = useCallback(() => {
    if (guestPlaceSpecial("trash")) return;
    setSelectionEpoch((n) => n + 1);
    addPlacedCard({
          id: crypto.randomUUID(),
          type: "trash",
          position: { x: 0, y: 0 },
          selected: true,
          data: { title: "垃圾桶", destroyed: 0, destroyedEu: 0, resources: {} },
          ...boardField(),
    });
  }, [guestPlaceSpecial, addPlacedCard, boardField]);
  const addPowerSourceCard = useCallback(
    (source: PickedPowerSource) => {
      const cropManager = cropManagerDevice(source.itemId);
      if (cropManager) {
        placeMachine({ id: cropManager.id, itemId: cropManager.id, label: cropManager.label }, undefined, true);
        setPowerPickerOpen(false);
        return;
      }
      if (source.id === RAILCRAFT_BOILER_ID) {
        setBoardNotice("手持固态或液态燃料燃烧室，点击画布放置 Railcraft 锅炉");
        setPowerPickerOpen(false);
        return;
      }
      if (source.id === WATER_TANK_CHOICE) {
        placeMachine({ id: WATER_TANK_CHOICE, itemId: WATER_TANK_WALL_ITEM, label: source.name });
        return;
      }
      if (guestPlaceSpecial("non-recipe", source.id, source.tier)) return;
      setSelectionEpoch((n) => n + 1);
      addPlacedCard({
            id: crypto.randomUUID(),
            type: "machine",
            position: { x: 0, y: 0 },
            selected: true,
            data: powerPlacementData(source),
            ...boardField(),
      });
      setPowerPickerOpen(false);
    },
    [addPlacedCard, boardField, placeMachine, guestPlaceSpecial],
  );
  const addBreedingField = () => {
    setDebugOpen(false);
    if (guestPlaceSpecial("plant", "breeding")) return;
    addPlacedCard({ id: crypto.randomUUID(), type: "plant", position: { x: 0, y: 0 },
      data: { title: "作物育种田", plant: createPlant(), breeding: createBreedingField() },
      ...boardField() });
  };
  const addPlant = useCallback((dimension?: ResourceDimension) => {
    if (guestPlaceSpecial("plant", dimension)) return;
    const definition = dimension ? dimensionDefinitions(dimension)[0] : DEFAULT_PLANT;
    setSelectionEpoch((n) => n + 1);
    addPlacedCard({
          id: crypto.randomUUID(),
          type: "plant",
          position: { x: 0, y: 0 },
          selected: true,
          data: { title: dimension ? dimensionLabels[dimension] : definition.label, plant: createPlant(definition.id) },
          ...boardField(),
    });
  }, [guestPlaceSpecial, addPlacedCard, boardField]);
  const addOil = useCallback(() => {
    if (guestPlaceSpecial("oil")) return;
    setSelectionEpoch((n) => n + 1);
    addPlacedCard({
          id: crypto.randomUUID(),
          type: "oil",
          position: { x: 0, y: 0 },
          selected: true,
          data: { title: "油田", oil: createOil() },
          ...boardField(),
    });
  }, [guestPlaceSpecial, addPlacedCard, boardField]);
  const closeDebug = useCallback(() => {
    setDebugOpen(false);
    setAddMenu(undefined);
  }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey || event.altKey || event.metaKey || isEditableKeyboardTarget(event.target)) return;
      if (event.code === "KeyO" && !document.querySelector('[role="dialog"], [data-cm]')) {
        event.preventDefault();
        if (debugOpen) closeDebug();
        else setDebugOpen(true);
      } else if (debugOpen && event.key === "Escape" &&
        !document.querySelector('[role="dialog"], [data-cm]')) {
        event.preventDefault();
        closeDebug();
      }
    };
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (debugOpen && target instanceof Element && !debugRef.current?.contains(target) &&
        !target.closest('.add-card-menu, .ae-overlay')) closeDebug();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", outside);
    };
  }, [debugOpen, closeDebug]);
  const submitBlueprints = () => {
    const replacements = new Map<string, BoardNode>();
    const failures: string[] = [];
    let submittedCopies = 0;
    const inventory = getInventory();
    for (const node of visibleNodes) {
      if (node.type !== "machine" || (!node.data.awaitingDevice &&
        !(node.data.machineRecipe && node.data.pendingConstruction))) continue;
      const result = debugSubmitBlueprint(node, inventory);
      if (typeof result === "string") failures.push(result);
      else {
        replacements.set(node.id, result);
        submittedCopies += node.data.importedCopies ?? 1;
      }
    }
    if (replacements.size) setNodes((current) => current.map((node) => replacements.get(node.id) ?? node));
    setBoardNotice(`已提交 ${submittedCopies} 台设备${failures.length ? `，${failures.length} 张卡片待处理：${failures[0]}` : ""}`);
    closeDebug();
  };
  const arrangeVisible = () => {
    const layoutNodes = visibleNodes.filter((node) => !node.groupId && node.type !== "annotation");
    if (canvasLocked || arrangeJob.current || layoutNodes.length < 2 ||
        !window.confirm("重新整理当前画布？分组作为整体移动，卡片位置和连线转折点将重新计算。")) return;
    const layoutIds = new Set(layoutNodes.map((node) => node.id));
    const lookup = new Map(boardNodes.map((node) => [node.id, node]));
    const root = (id: string) => {
      const node = lookup.get(id);
      return (node && groupParents(node, lookup).at(-1)?.id) ?? id;
    };
    const layoutEdges = projectGroupWires(boardEdges, hiddenByGroup).flatMap((edge) => {
      const source = root(edge.source), target = root(edge.target);
      return source !== target && layoutIds.has(source) && layoutIds.has(target) ? [{ ...edge, source, target }] : [];
    });
    const fail = (reason: string) => {
      cancelAnimationFrame(arrangeFrame.current);
      arrangeJob.current?.terminate();
      arrangeJob.current = null;
      setArrangeStage(undefined);
      setBoardNotice(`整理失败：${reason}`);
    };
    setArrangePhase("columns");
    setArrangeStage("collecting");
    // Paint the progress panel before collecting the worker's input.
    arrangeFrame.current = requestAnimationFrame(() => {
      arrangeFrame.current = requestAnimationFrame(() => {
        try {
          const worker = new Worker(new URL("./arrange.worker.ts", import.meta.url), { type: "module" });
          arrangeJob.current = worker;
          worker.onerror = (event) => fail(event.message || "布局计算无法启动");
          worker.onmessageerror = () => fail("无法读取布局结果");
          const updateProgress = (fraction: number) => {
            const meter = arrangeMeter.current;
            if (!meter) return;
            meter.style.setProperty("--arrange-progress", String(fraction));
            meter.setAttribute("aria-valuenow", String(Math.round(100 * fraction)));
          };
          worker.onmessage = ({ data }: MessageEvent<ArrangeReply>) => {
            if ("error" in data) {
              fail(data.error);
              return;
            }
            if ("progress" in data) {
              updateProgress(data.progress);
              setArrangePhase(data.phase);
              if (arrangeScoreCount.current) arrangeScoreCount.current.textContent = String(data.scores);
              return;
            }
            worker.terminate();
            arrangeJob.current = null;
            setArrangeStage("drawing");
            arrangeFrame.current = requestAnimationFrame(() => {
              arrangeFrame.current = requestAnimationFrame(() => {
                applyArrangement(data.layout);
                arrangeFrame.current = requestAnimationFrame(() => {
                  arrangeFrame.current = requestAnimationFrame(() => setArrangeStage(undefined));
                });
              });
            });
          };
          const total = layoutNodes.length + layoutEdges.length;
          const batchSize = 128;
          let collected = 0;
          const collect = () => {
            try {
              const cards: ArrangeInput["cards"][number][] = [];
              const wires: ArrangeInput["wires"][number][] = [];
              const end = Math.min(collected + batchSize, total);
              for (; collected < end; collected++) {
                if (collected < layoutNodes.length) {
                  const node = layoutNodes[collected];
                  const { width, height } = nodeSize(node);
                  cards.push({
                    id: node.id, x: node.position.x, y: node.position.y,
                    width, height,
                    role: ["buffer", "tank", "trash", "chest"].includes(node.type) ? "storage" : "machine",
                  });
                } else {
                  const edge = layoutEdges[collected - layoutNodes.length];
                  wires.push({ id: edge.id, source: edge.source, target: edge.target });
                }
              }
              worker.postMessage({ type: "batch", cards, wires } satisfies ArrangeRequest);
              updateProgress(0.12 * collected / Math.max(1, total));
              if (collected < total) {
                arrangeFrame.current = requestAnimationFrame(collect);
              } else {
                setArrangeStage("layout");
                worker.postMessage({ type: "run" } satisfies ArrangeRequest);
              }
            } catch (error) {
              fail(error instanceof Error ? error.message : String(error));
            }
          };
          collect();
        } catch (error) {
          fail(error instanceof Error ? error.message : String(error));
        }
      });
    });
  };
  const applyArrangement = (layout: ArrangeResult) => {
    const positions = new Map(layout.moves.map((move) => [move.id, move.position]));
    const routes = new Map(layout.wireRoutes.map((route) => [route.id, route.waypoints]));
    const arranged = new Set(edges.filter((edge) => positions.has(edge.source) && positions.has(edge.target) &&
      !boardNodes.some((node) => isGroup(node) && (node.id === edge.source || node.id === edge.target))).map((edge) => edge.id));
    setNodes((current) => keepGroupMembersTogether(current, current.map((node) => {
      const position = positions.get(node.id);
      return position && (position.x !== node.position.x || position.y !== node.position.y)
        ? { ...node, position } : node;
    }), new Set(positions.keys())));
    setEdges((current) => current.map((edge) => {
      if (!edge.data || !arranged.has(edge.id)) return edge;
      const previous = edge.data.waypoints;
      const next = routes.get(edge.id);
      if (previous === next || (previous && next && previous.length === next.length &&
        previous.every((point, index) => point.x === next[index].x && point.y === next[index].y))) return edge;
      return { ...edge, data: { ...edge.data, waypoints: next } };
    }));
  };
  useEffect(() => {
    const placement = pendingSpatialPlacement.current;
    if (!placement) return;
    const peer = nodes.find(({ id }) => id === placement.id);
    if (peer?.type !== "machine" || !peer.data.spatialBuild?.group) return;
    const group = peer.data.spatialBuild.group;
    const added = nodes.find((entry) => entry.type === "machine" && !placement.previous.has(entry.id) &&
      entry.data.pendingConstruction && entry.data.spatialBuild?.group === group);
    if (!added) return;
    pendingSpatialPlacement.current = undefined;
    setStructureId(added.id);
    setStackPlacement({ incoming: added.id, target: placement.id });
  }, [nodes]);
  const drawerSettingsNode = drawerSettingsId ? visibleNodes.find(node => node.id === drawerSettingsId) : undefined;
  const trashSettingsNode = trashSettingsId ? visibleNodes.find(node => node.id === trashSettingsId) : undefined;
  const structureNode = structureId ? asSpatialMachine(visibleNodes.find((node) => node.id === structureId)) : undefined;
  return (
    <>
    <main className="app ui-scale-shell" inert={canvasLocked}>
      <GameMenu page="board" guest={!!guest} onManageRoom={onManageRoom}
        exploration={!guest && !room ? <ExplorationButton key={saveId} canvasNodes={nodes}
          onResetMining={(worldId) => {
            const snapshot = readWorld();
            const next = pruneBoundVeins(snapshot, worldId, getInventory().expedition);
            if (next !== snapshot) { setNodes(next.nodes); setEdges(next.edges ?? []); }
          }}
          onPlaceStructureChest={(itemId, slots, title) => {
            const chest = chestForItem(itemId);
            if (!chest || nodes.length >= 2000 || slots.length !== chest.slots) return false;
            addPlacedCard({ id: crypto.randomUUID(), type: "chest", position: { x: 0, y: 0 },
              data: { title, chestId: chest.id, slots, paidDevices: { [itemId]: 1 } }, ...boardField() });
            return true;
          }}
          onPlaceFluid={(oil, title) => {
            if (nodes.length >= 2000) return false;
            addPlacedCard({ id: crypto.randomUUID(), type: "oil", position: { x: 0, y: 0 },
              data: { title, oil }, ...boardField() });
            return true;
          }}
          onPlaceMining={(vein, title) => {
            if (nodes.length >= 2000) return false;
            addPlacedCard({ id: crypto.randomUUID(), type: "vein", position: { x: 0, y: 0 },
              data: { title, vein }, ...boardField() });
            return true;
          }} /> : undefined}
        readScene={() => performanceScene("画布 · 当前工厂（含打包内部）", [readWorld()])}>
        <div className="game-menu-group">
          {activeBoard !== MAIN_BOARD && <button onClick={exitPack}>← 返回上级</button>}
          <span className="game-menu-stat" role="status">{nodes.length} 张卡片</span>
          {lanControl}
        </div>
      </GameMenu>
      <div className="workspace">
        <RenderBoundary section="reactOverview">
        <OverviewRail
          open={overviewOpen}
          onToggle={toggleOverview}
          readSnapshot={readOverview}
          onLocate={locateNode}
          onTuneMachine={debugMode&&!guest?tuneOverviewMachine:undefined}
          onHoverResource={hoverResourceOn}
          onClearHover={hoverResourceOff}
          onPickResource={pickResource}
        />
        </RenderBoundary>
        <div
          ref={boardRef}
          className="canvas factory-flow-board"
          onPointerCancelCapture={() => {
            if (flowStore.getState().userSelectionRect)
              flowStore.setState({ userSelectionRect: null, userSelectionActive: false });
          }}
          onClickCapture={(event) => {
            if (!timeVialHeld || guest || canvasLocked || getInventory().held || event.button !== 0) return;
            const target = event.target as Element;
            if (target.closest("button,input,select,textarea,[data-port],.react-flow__handle")) return;
            const id = target.closest(".react-flow__node[data-id]")?.getAttribute("data-id");
            if (!id) return;
            const node = latestVisibleNodes.current.find((entry) => entry.id === id);
            if (node?.type !== "machine") return;
            event.preventDefault();
            event.stopPropagation();
            const data = node.data;
            if (data.awaitingDevice || data.pendingConstruction || data.debugPower || data.aePatterns?.mode === "ae" ||
                (!data.nonRecipe && !data.dryingRack && !data.smeltery && !data.caster && !data.machineRecipe &&
                  !isElectricMachine(data.machineItemId) && !isFurnace(data.machineItemId ?? "") && powerDeviceKind(data.machineItemId) !== "generator")) {
              setBoardNotice("这张卡片没有可加速的机器运行逻辑");
              return;
            }
            const bag = getInventory();
            const result = applyTimeVial(bag.timeVial, data.timeVialBoost);
            if ("error" in result) { setBoardNotice(result.error); return; }
            setNodes((current) => current.map((entry) => entry.id === id && entry.type === "machine"
              ? { ...entry, data: { ...entry.data, timeVialBoost: result.boost } } : entry));
            setInventory({ ...bag, timeVial: result.ledger });
            setBoardNotice(`时间之瓶 ×${result.boost.rate} · 消耗 ${formatVialTime(result.cost)}`);
          }}
          data-hover-resource={hoverResource ? "" : undefined}
          style={
            {
              backgroundColor: theme.base,
              backgroundImage: theme.vignette,
              "--canvas": theme.base,
              "--canvas-dot": theme.patternColor,
            } as React.CSSProperties
          }
        >
          {highlightCss && <style>{highlightCss}</style>}
          {diagnosticFocus && <style>{`
            .factory-flow-board .react-flow__node[data-id="${CSS.escape(diagnosticFocus.id)}"] {
              outline: 2px solid #ffd166;
              outline-offset: 3px;
            }
          `}</style>}
          <PortFlowHighlight boardRef={boardRef} />
          <WireTransportInstaller notice={setBoardNotice} />
          <WorldNodeAccess.Provider value={worldNodeAccess}>
          <WorldNodes.Provider value={nodes}>
          <WorldHatchTopology.Provider value={sharedHatches}>
          <WorldHatchViewsProvider value={hatchViews}>
          <LocateBoardNode.Provider value={locateNode}>
          {!guest &&
            <TransportController readWorld={readWorld} activeBoard={activeBoard} setNodes={setNodes} />}
          <WireRoutes.Provider value={routed}>
            <WireRouteSubscriptions value={routed}>
            <WireVisibilityProvider edges={routedEdges}>
            <RenderBoundary section="reactFlow">
            <GroupCanvas.Provider value={groupCanvas}>
            <StationAccessSettings.Provider value={stationSettings}>
            <CraftingStationWireView.Provider value={stationWireView}>
            <CanvasChestView.Provider value={chestView}>
            <ReactFlow<BoardNode, Wire>
              nodes={loading.renderedNodes}
              edges={renderedEdges}
              edgeTypes={edgeTypes}
              onEdgesChange={onEdgesChange}
              connectionMode={ConnectionMode.Loose}
              connectOnClick={false}
              connectionDragThreshold={5}
              connectionLineComponent={ResourceConnectionLine}
              isValidConnection={validConnection}
              onConnect={(connection) => {
                if (wireOrigin.current) connect(connection);
              }}
              onConnectStart={(event, params) => {
                wireOrigin.current =
                  params.nodeId && params.handleId
                    ? { nodeId: params.nodeId, handleId: params.handleId }
                    : null;
                const point = "touches" in event ? event.touches[0] : event;
                if (point) wireStart.current = { x: point.clientX, y: point.clientY };
                setWiringConnection(true);
                boardRef.current?.classList.add(WIRING_BOARD_CLASS);
              }}
              onConnectEnd={(event, connectionState) => {
                const dragOrigin = wireOrigin.current;
                const point = event.type === "touchend" && "changedTouches" in event ? event.changedTouches[0]
                  : event.type === "mouseup" && !("changedTouches" in event) ? event : undefined;
                if (
                  point &&
                  wireStart.current &&
                  Math.hypot(
                    point.clientX - wireStart.current.x,
                    point.clientY - wireStart.current.y,
                  ) > 5
                )
                  markWireDrop();
                if (
                  point &&
                  wireStart.current &&
                  dragOrigin &&
                  !connectionState.isValid &&
                  Math.hypot(
                    point.clientX - wireStart.current.x,
                    point.clientY - wireStart.current.y,
                  ) > 5
                ) {
                  // A line dropped on empty canvas leaves its container there, wired in the drag's direction.
                  const dropElement = document.elementFromPoint(point.clientX, point.clientY);
                  const dropOriginNode = getNode(dragOrigin.nodeId);
                  const dropOriginPort = readPort(dropOriginNode, dragOrigin.handleId);
                  if (isSmelteryDrain(dragOrigin.handleId) && edges.some((edge) =>
                    edge.source === dropOriginNode?.id && edge.sourceHandle === dragOrigin.handleId)) {
                    setBoardNotice("该排液口已连接");
                    wireOrigin.current = null;
                    wireStart.current = null;
                    setWiringConnection(false);
                    boardRef.current?.classList.remove(WIRING_BOARD_CLASS);
                    return;
                  }
                  const overNode = dropElement?.closest(".react-flow__node");
                  if ([CROP_FIELD_SOURCE, CRAFTING_STATION_PORT, PATTERN_CHEST_PORT, PART_BUILDER_PORT].some((handle) => handle === dragOrigin.handleId)) {
                    const target = overNode?.getAttribute("data-id");
                    if (target) {
                      const sourceHandle = dragOrigin.handleId;
                      connect({ source: dragOrigin.nodeId, sourceHandle, target,
                        targetHandle: sourceHandle === CRAFTING_STATION_PORT ? (() => {
                          const drawer = getNode(target);
                          return portId("output", drawer?.type === "buffer" ? drawerResourceKey(drawer.data) : CHEST_PORT);
                        })() :
                          sourceHandle === PATTERN_CHEST_PORT ? PART_BUILDER_PORT :
                          sourceHandle === PART_BUILDER_PORT ? PATTERN_CHEST_PORT : CROP_FIELD_TARGET });
                    }
                    wireStart.current = null;
                    wireOrigin.current = null;
                    setWiringConnection(false);
                    boardRef.current?.classList.remove(WIRING_BOARD_CLASS);
                    return;
                  }
                  const onCanvas =
                    !!dropElement?.closest(".react-flow") &&
                    !dropElement.closest(".inventory-panel, .game-menu");
                  if (
                    !guest && dropOriginNode &&
                    dropOriginPort && (dropOriginPort.side !== "inputs" || ownsMaterialInput(sharedHatches, dropOriginNode.id, dropOriginPort.resource.kind)) && dropOriginPort.resource.id !== CHEST_PORT &&
                    ["item", "fluid", "power"].includes(dropOriginPort.resource.kind) &&
                    !overNode &&
                    onCanvas
                  ) {
                    const id = crypto.randomUUID(),
                      at = screenToFlowPosition({ x: point.clientX, y: point.clientY }),
                      position = {
                        x: Math.round(at.x / 20) * 20,
                        y: Math.round(at.y / 20) * 20,
                      },
                      resource = automaticDrawerResource({
                        ...dropOriginPort,
                        resource: furnaceDrawerResource(dropOriginPort, dropOriginNode.type === "machine" ? dropOriginNode.data : undefined),
                      }),
                      kind = resource.kind,
                      containerResource =
                        resource.id === FURNACE_FUEL_RESOURCE ? coalPlaceholder : isSmelteryDrawerKey(resource.id)
                          ? { ...resource, translatedName: resource.kind === "fluid" ? "选择流体" : "选择物品" } : resource,
                      handleKey = kind === "power" ? ENERGY_SLOT : containerResource.id,
                      recipe =
                        kind === "power"
                          ? `power:${id}`
                          : `${kind === "fluid" ? "tank" : "buffer"}:${kind}:${containerResource.id}`,
                      data =
                        kind === "power"
                          ? { title: "电量容器", tier: 1, stored: 0 }
                          : kind === "fluid"
                            ? { title: "流体容器", resource: containerResource, count: 0 }
                            : { title: "容器", resource: containerResource, count: 0 },
                      type = kind === "power" ? "power" : kind === "fluid" ? "tank" : "buffer";
                    setNodes((current) => [
                      ...current.map((node) => ({ ...node, selected: false })),
                      {
                        id,
                        type,
                        position,
                        selected: true,
                        data,
                        ...boardField(),
                      } as BoardNode,
                    ]);
                    const output = dropOriginPort.side === "outputs";
                    setEdges((current) => [
                      ...current,
                      {
                        id: crypto.randomUUID(),
                        type: "resource",
                        source: output ? dropOriginNode.id : id,
                        sourceHandle: output
                          ? dragOrigin.handleId
                          : portId("output", handleKey),
                        target: output ? id : dropOriginNode.id,
                        targetHandle: output
                          ? portId("input", handleKey)
                          : dragOrigin.handleId,
                        data: {
                          rate: output ? rcTankWireRate(dropOriginPort.recipe) : 0,
                          unit: kind === "power" || (output && rcTankWireRate(dropOriginPort.recipe)) ? "/t" : "/s",
                          sourceRecipe: output ? dropOriginPort.recipe : recipe,
                          targetRecipe: output ? recipe : dropOriginPort.recipe,
                        },
                        ...boardField(),
                      } as Wire,
                    ]);
                    wireStart.current = null;
                    wireOrigin.current = null;
                    setWiringConnection(false);
                    boardRef.current?.classList.remove(WIRING_BOARD_CLASS);
                    return;
                  }
                  // Only the empty recipe slot accepts a deferred connection; the fuel slot remains physical.
                  const emptySlot = document
                    .elementFromPoint(point.clientX, point.clientY)
                    ?.closest<HTMLElement>(".machine-recipe-picker");
                  const destination =
                    emptySlot?.closest<HTMLElement>(".react-flow__node")?.dataset.id;
                  const machine = destination ? getNode(destination) : undefined;
                  const originNode = getNode(dragOrigin.nodeId);
                  const side = emptySlot?.dataset.side;
                  // A container exposes both directions for the same stock. The destination decides
                  // its direction, regardless of which half of the container started the drag.
                  const originHandle =
                    originNode?.type === "buffer" && (side === "input" || side === "output")
                      ? portId(side === "input" ? "output" : "input", drawerResourceKey(originNode.data))
                      : dragOrigin.handleId;
                  const originPort = readPort(originNode, originHandle);
                  const profile =
                    machine?.type === "machine"
                      ? machineProfile(machine.data.machineItemId)
                      : undefined;
                  if (
                    machine?.type === "machine" &&
                    !machine.data.machineRecipe && !machine.data.automatic &&
                    profile &&
                    originPort &&
                    (side !== "input" || ownsMaterialInput(sharedHatches, machine.id, originPort.resource.kind)) &&
                    originPort.resource.kind !== "power" &&
                    ![CHEST_PORT, FURNACE_OUTPUT].includes(originPort.resource.id) &&
                    !machine.data.debugPower && !machine.data.rcTank && !smelteryKind(machine.data.machineItemId) &&
                    machine.id !== dragOrigin.nodeId &&
                    (side === "input" || side === "output")
                  ) {
                    openMachineRecipeBrowser(
                      {
                        ...profile,
                        nodeId: machine.id,
                        maxTier: machineRecipeMaxTier(machine),
                        // Same-direction drops still select/filter recipes, but cannot carry stock.
                        pendingWire:
                          (side === "input" && originPort.side === "outputs") ||
                          (side === "output" && originPort.side === "inputs")
                            ? {
                                nodeId: dragOrigin.nodeId,
                                handleId: originHandle,
                                recipe: originPort.recipe,
                                side,
                              }
                            : undefined,
                      },
                      { ...originPort.resource, role: side === "input" ? "takes" : "makes" },
                    );
                    wireStart.current = null;
                    wireOrigin.current = null;
                    setWiringConnection(false);
                    boardRef.current?.classList.remove(WIRING_BOARD_CLASS);
                    return;
                  }
                  const snap = findConnectionSnap(
                    screenToFlowPosition({ x: point.clientX, y: point.clientY }),
                    dragOrigin,
                    getNodes(),
                    getInternalNode,
                    sharedHatches,
                  );
                  if (snap) connect(snap.connection);
                  else if (guest && dropOriginNode && dropOriginPort && (dropOriginPort.side !== "inputs" || ownsMaterialInput(sharedHatches, dropOriginNode.id, dropOriginPort.resource.kind)) && dropOriginPort.resource.id !== CHEST_PORT && !overNode && onCanvas &&
                    ["item", "fluid", "power"].includes(dropOriginPort.resource.kind)) {
                    const at = screenToFlowPosition({ x: point.clientX, y: point.clientY });
                    guest({ type: "wire-container", id: dropOriginNode.id, handle: dragOrigin.handleId,
                      x: Math.round(at.x / BOARD_GRID) * BOARD_GRID, y: Math.round(at.y / BOARD_GRID) * BOARD_GRID });
                  }
                  else if (!guest) {
                    const at = screenToFlowPosition({ x: point.clientX, y: point.clientY });
                    const port = readPort(getNode(dragOrigin.nodeId), dragOrigin.handleId);
                    if (
                      port && port.key !== AUTO_FURNACE_INPUT && !automaticInputKind(port.key) && ![CHEST_PORT, FURNACE_OUTPUT].includes(port.resource.id) &&
                      (port?.resource.kind === "item" || port?.resource.kind === "fluid") &&
                      !isPointOverCard(at, getNodes(), getInternalNode)
                    ) {
                      const resource =
                        port.side === "inputs" && port.resource.alternatives?.length
                          ? port.resource.alternatives[0]
                          : port.resource;
                      const id = crypto.randomUUID(),
                        recipe = `${port.resource.kind === "fluid" ? "tank" : "buffer"}:${resource.kind}:${resource.id}`,
                        output = port.side === "outputs",
                        position = {
                          x: Math.round(at.x / 20) * 20,
                          y: Math.round(at.y / 20) * 20,
                        };
                      // A fluid port gets the blue fluid container; anything solid gets the item container.
                      const drawer = resource.kind === "item" ? takeDrawerForPlacement(getInventory()) : undefined;
                      if (resource.kind === "item" && !drawer) { setBoardNotice("需要一个全尺寸 1×1 物品抽屉"); return; }
                      const created: BoardNode =
                        resource.kind === "fluid"
                          ? {
                              id,
                              type: "tank",
                              position,
                              data: { title: "流体容器", resource, count: 0 },
                              selected: true,
                              ...boardField(),
                            }
                          : {
                              id,
                              type: "buffer",
                              position,
                              data: { ...drawer!.data, title: "容器", resource },
                              selected: true,
                              ...boardField(),
                            };
                      if (drawer) setInventory(drawer.inventory);
                      setNodes((current) => [
                        ...current.map((node) => ({ ...node, selected: false })),
                        created,
                      ]);
                      setEdges((current) => [
                        ...current,
                        {
                          id: crypto.randomUUID(),
                          type: "resource",
                          source: output ? dragOrigin.nodeId : id,
                          target: output ? id : dragOrigin.nodeId,
                          sourceHandle: output ? dragOrigin.handleId : portId("output", resource.id),
                          targetHandle: output ? portId("input", resource.id) : dragOrigin.handleId,
                          data: {
                            rate: 0,
                            unit: "/s",
                            sourceRecipe: output ? port.recipe : recipe,
                            targetRecipe: output ? recipe : port.recipe,
                          },
                          ...boardField(),
                        },
                      ]);
                    }
                  }
                }
                wireStart.current = null;
                wireOrigin.current = null;
                setWiringConnection(false);
                boardRef.current?.classList.remove(WIRING_BOARD_CLASS);
              }}
              edgesReconnectable
              onReconnectStart={(event) => {
                wireStart.current = { x: event.clientX, y: event.clientY };
                setWiringConnection(true);
                boardRef.current?.classList.add(WIRING_BOARD_CLASS);
              }}
              onReconnectEnd={(event) => {
                const point = event.type === "touchend" && "changedTouches" in event ? event.changedTouches[0]
                  : event.type === "mouseup" && !("changedTouches" in event) ? event : undefined;
                if (
                  point &&
                  wireStart.current &&
                  Math.hypot(
                    point.clientX - wireStart.current.x,
                    point.clientY - wireStart.current.y,
                  ) > 5
                )
                  markWireDrop();
                wireStart.current = null;
                setWiringConnection(false);
                boardRef.current?.classList.remove(WIRING_BOARD_CLASS);
              }}
              onReconnect={(old, candidate) => {
                const connection = normalizeConnection(candidate, getNode, sharedHatches);
                if (!connection || isCropFieldWire(old) || isCropFieldWire(connection) || isAccessWire(old) || isAccessWire(connection)) return;
                const laser = readPort(getNode(connection.source), connection.sourceHandle)?.recipe.startsWith(LASER_TUNNEL);
                if (!!old.data?.sourceRecipe.startsWith(LASER_TUNNEL) !== !!laser) return;
                if (laser && laserTunnelConflict(connection, edges, old.id)) {
                  setBoardNotice("激光隧道只能点对点连接");
                  return;
                }
                if (isSmelteryDrain(connection.sourceHandle) && edges.some((edge) => edge.id !== old.id &&
                  edge.source === connection.source && edge.sourceHandle === connection.sourceHandle)) {
                  setBoardNotice("该排液口已连接");
                  return;
                }
                if (guest) {
                  if (connection.sourceHandle && connection.targetHandle)
                    guest({ type: "wire", ...connection, sourceHandle: connection.sourceHandle,
                      targetHandle: connection.targetHandle, replaceId: old.id });
                  return;
                }
                const reconnectTarget = getNode(connection.target);
                if (reconnectTarget?.type === "factoryLink" && connection.targetHandle === portId("input", LINK_ADD)) {
                  void deleteElements({ edges: [old] }).then(({ deletedEdges }) => {
                    if (deletedEdges.length || !getEdges().some((edge) => edge.id === old.id)) connect(connection);
                  });
                  return;
                }
                const from = readPort(getNode(connection.source), connection.sourceHandle)!,
                  to = readPort(getNode(connection.target), connection.targetHandle)!;
                const duplicate = getEdges().some((edge) => edge.id !== old.id &&
                  edge.source === connection.source && edge.target === connection.target &&
                  edge.sourceHandle === connection.sourceHandle && edge.targetHandle === connection.targetHandle);
                if (duplicate) {
                  void deleteElements({ edges: [old] });
                  return;
                }
                setEdges((current) => current.map((edge) =>
                  edge.id === old.id ? {
                    ...edge,
                    ...connection,
                    data: { ...edge.data!, ...rcTankReconnectRate(edge, from.recipe), ...(laser ? { rate: laserTunnelRate(getNode(connection.source)) } : {}), sourceRecipe: from.recipe, targetRecipe: to.recipe },
                  } : edge,
                ));
              }}
              onPointerMove={(event) => {
                const target = event.target instanceof Element ? event.target : null;
                const slot = target?.closest(".cc-row, .react-flow__handle, .cd");
                const handle = target?.closest(".react-flow__handle") ?? slot?.querySelector(".react-flow__handle");
                const node = handle?.closest(".react-flow__node")?.getAttribute("data-id");
                const handleId = slot?.matches(".cd") ? "*" : handle?.getAttribute("data-handleid");
                if (node && handleId) {
                  window.clearTimeout(ghostTimer.current);
                  ghostTimer.current = undefined;
                  setHoveredWirePort((old) => old?.node === node && old.handle === handleId ? old : { node, handle: handleId });
                } else if (target?.closest(".wire-hover-ghost, [data-wire-label-id]")) {
                  window.clearTimeout(ghostTimer.current);
                  ghostTimer.current = undefined;
                } else if (hoveredWirePort && ghostTimer.current === undefined) {
                  ghostTimer.current = window.setTimeout(() => {
                    ghostTimer.current = undefined;
                    if (!boardRef.current?.querySelector(".wire-hover-ghost:hover, [data-wire-label-id]:hover")) setHoveredWirePort(undefined);
                  }, 600);
                }
              }}
              onPointerLeave={(event) => {
                if (event.relatedTarget instanceof Element && event.relatedTarget.closest("[data-wire-label-id]")) return;
                window.clearTimeout(ghostTimer.current);
                ghostTimer.current = undefined;
                setHoveredWirePort(undefined);
              }}
              onEdgeContextMenu={(event, edge) => {
                event.preventDefault();
                event.stopPropagation();
                setBoardMenu(undefined);
                setWireMenu({ id: edge.id, x: event.clientX, y: event.clientY });
              }}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onNodeDragStart={() => {
                guestDragging.current = !!guest;
                startCardDrag();
              }}
              onNodeDrag={(event, node, moved) => {
                aimGroup(node);
                showLootDropTarget(chestUnderLoot(event, node, moved));
              }}
              onNodeDragStop={(event, node, moved) => {
                const lootChestId = chestUnderLoot(event, node, moved)?.dataset.id;
                showLootDropTarget(null);
                finishGroupDrop(moved.length ? moved : [node]);
                stopCardDrag();
                guestDragging.current = false;
                if (lootChestId && !guest) setNodes((current) => fitGroups(transferLootIntoChest(current, node.id, lootChestId)));
                if (guest) {
                  const { id, position } = node;
                  const drop = { ...position };
                  pendingGuestMoves.current.set(id, drop);
                  guest({ type: "move", id, ...drop, lootChestId }, (accepted) => {
                    // An earlier acknowledgement cannot release a newer drag of the same card.
                    if (pendingGuestMoves.current.get(id) !== drop) return;
                    pendingGuestMoves.current.delete(id);
                    if (accepted || guestDragging.current) return;
                    const actual = latestRemoteWorld.current?.nodes.find((entry) => entry.id === id);
                    if (actual) writeNodes((current) => current.map((entry) =>
                      entry.id === id ? { ...entry, position: actual.position } : entry));
                  });
                }
              }}
              onSelectionDragStart={startCardDrag}
              onSelectionDragStop={(_, moved) => { finishGroupDrop(moved); stopCardDrag(); }}
              defaultViewport={viewport}
              onMove={rememberViewport}
              onMoveEnd={endCameraMove}
              snapToGrid
              snapGrid={GRID}
              onInit={initializeFlow}
              onMoveStart={beginCameraMove}
              minZoom={BOARD_MIN_ZOOM}
              maxZoom={boardMaxZoom()}
              zoomOnScroll={false}
              zoomOnDoubleClick={false}
              onlyRenderVisibleElements={false}
              zIndexMode="manual"
              multiSelectionKeyCode={["Shift", "Control", "Meta"]}
              selectionKeyCode={null}
              nodesConnectable
              selectionOnDrag={shiftHeld && !hasHeldItem}
              selectionMode={SelectionMode.Partial}
              panOnDrag={!shiftHeld}
              deleteKeyCode={["Backspace", "Delete"]}
              onBeforeDelete={async ({ nodes: deleting, edges: deletingEdges }) => {
                if (guest) {
                  const deletingIds = new Set(deleting.map(({ id }) => id));
                  const wireIds = deletingEdges.filter((edge) => edge.selected ||
                    (!deletingIds.has(edge.source) && !deletingIds.has(edge.target))).map((edge) => edge.id);
                  if (deleting.length) guest({ type: "delete-nodes", ids: deleting.map((node) => node.id), wireIds });
                  else if (wireIds.length) guest({ type: "wire-delete-many", ids: wireIds });
                  return false;
                }
                const ids = groupMembers(nodes, deleting.map((node) => node.id));
                const boards = new Set<string>();
                for (const node of nodes) if (node.type === "pack" && ids.has(node.id)) boards.add(node.data.pack.boardId);
                let grew = true;
                while (grew) {
                  grew = false;
                  for (const node of nodes) if (node.type === "pack" && boards.has(node.board ?? "") && !boards.has(node.data.pack.boardId)) {
                    boards.add(node.data.pack.boardId); grew = true;
                  }
                }
                const cores = nodes.filter((node): node is AENode =>
                  node.type === "ae" && (ids.has(node.id) || boards.has(node.board ?? "")));
                const affected = new Set(nodes.filter((node) =>
                  ids.has(node.id) || boards.has(node.board ?? "")).map((node) => node.id));
                if (nodes.some((node) => node.type === "ae" && node.data.ae.orders?.some(
                  (order) => affected.has(node.id) || [...affected].some((id) => orderUses(order, id)),
                ))) {
                  setBoardNotice("请等相关自动合成订单完成后再删除");
                  return false;
                }
                const inventory = getInventory();
                const { nodes: retainedStock, blocked } = retainSharedMachineBuffers(nodes, affected);
                if (blocked) {
                  setBoardNotice("请先取出无法移交的共用仓流体，再拆除机器");
                  return false;
                }
                const updatedStock = new Map(retainedStock.filter((node, index) => node !== nodes[index]).map((node) => [node.id, node]));
                const selectedWires = new Set(deletingEdges.filter((edge) => edge.selected ||
                  (!affected.has(edge.source) && !affected.has(edge.target))).map((edge) => edge.id));
                const preservedWires = preserveSharedHatchWires(nodes, edges, affected, selectedWires, retainedStock);
                const removedWires = edges.filter((edge) => !preservedWires.has(edge.id) &&
                  (selectedWires.has(edge.id) || affected.has(edge.source) || affected.has(edge.target)));
                const refund = refundRemovedCards(retainedStock.filter((node) => affected.has(node.id)), inventory, retainedStock, removedWires);
                if (typeof refund === "string") {
                  setBoardNotice(refund);
                  return false;
                }
                try { archiveCores(factoryScope, cores); }
                catch (error) { setBoardNotice(`核心找回存档写入失败，已取消删除：${String(error)}`); return false; }
                if (refund.inventory !== inventory || refund.drops.length || preservedWires.size || updatedStock.size || affected.size > deleting.length || removedWires.length > deletingEdges.length) {
                  const removedEdges = new Set(removedWires.map((edge) => edge.id));
                  flushSync(() => {
                    if (affected.size) setNodes((current) => [...current.flatMap((node) =>
                      affected.has(node.id) ? [] : [updatedStock.get(node.id) ?? node]), ...refund.drops]);
                    setEdges((current) => current.flatMap((edge) => removedEdges.has(edge.id) ? [] : [preservedWires.get(edge.id) ?? edge]));
                    setInventory(refund.inventory);
                  });
                  if (refund.drops.length) setBoardNotice("背包空间不足，剩余拆除物品已掉落在画布");
                  return false;
                }
                return { nodes: deleting, edges: deletingEdges };
              }}
              onNodeClick={(event, node) => {
                const machine = asSpatialMachine(node);
                if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey ||
                    !machine || machine.data.pendingConstruction ||
                    (event.target as Element).closest("button,input,select,textarea,[data-port],.react-flow__handle")) return;
                const held = getInventory().held?.resource;
                if (held?.kind !== "item" || !supportsSpatialBuild(machine.data.machineItemId) || !supportsSpatialBuild(held.id)) return;
                const itemId = held.id;
                placeMachine({ id: itemId, itemId, label: machineProfile(itemId)?.label ?? node.data.title },
                  { x: event.clientX, y: event.clientY }, false, undefined, node.id);
              }}
              onPaneClick={(event) => {
                closeBoardMenu();
                if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey) return;
                const held = getInventory().held;
                if (!held || held.resource.kind !== "item") return;
                if (event.shiftKey) {
                  const source = powerChoiceForItem(held.resource.id, powerChoices);
                  if (!supportsBatchMachineStack(held.resource.id, source && getPowerStructureArt(source.id), source?.id)) return;
                }
                if (isDrawerItem(held.resource.id)) {
                  if (nodes.length >= 2000) { setBoardNotice("画布卡片已达存档上限"); return; }
                  const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
                  if (guest) { guest({ type: "special-place", card: "empty-drawer", choice: "held", ...boardField(), ...position }); return; }
                  const placed = takeDrawerForPlacement(getInventory(), true);
                  if (!placed) return;
                  addPlacedCard({ id: crypto.randomUUID(), type: "buffer", position, data: placed.data, ...boardField() }, true);
                  setInventory(placed.inventory);
                  return;
                }
                if (canOpenLootBag(held.resource)) {
                  const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
                  if (guest) {
                    guest({ type: "loot-open", ...boardField(), ...position });
                    return;
                  }
                  const opened = openHeldLootBag(getInventory(), position, boardField().board);
                  if (opened) {
                    addPlacedCard(opened.node, true);
                    setInventory(opened.inventory);
                  }
                  return;
                }
                if (held.resource.id === DRAWER_MANAGER_ITEM) {
                  placeMachine({ id: DRAWER_MANAGER_ITEM, itemId: DRAWER_MANAGER_ITEM, label: "抽屉管理器" },
                    { x: event.clientX, y: event.clientY });
                  return;
                }
                const trashKind = trashKindForItem(held.resource.id);
                if (trashKind) {
                  placeMachine({ id: held.resource.id, itemId: held.resource.id, label: trashVariants[trashKind].title },
                    { x: event.clientX, y: event.clientY });
                  return;
                }
                if (isPortalItem(held.resource.id)) {
                  placeMachine({ id: held.resource.id, itemId: held.resource.id, label: portalTitle(held.resource.id) }, { x: event.clientX, y: event.clientY });
                  return;
                }
                const rc = rcTankMaterial(held.resource.id);
                if (rc) { placeMachine({ id: held.resource.id, itemId: held.resource.id, label: rc.name }, { x: event.clientX, y: event.clientY }); return; }
                const chest = chestForItem(held.resource.id);
                if (chest) {
                  placeMachine({ id: chest.id, itemId: held.resource.id, label: chest.label },
                    { x: event.clientX, y: event.clientY });
                  return;
                }
                if (isDryingRack(held.resource.id)) {
                  placeMachine({ id: held.resource.id, itemId: held.resource.id, label: "晾干架" },
                    { x: event.clientX, y: event.clientY });
                  return;
                }
                const smeltery = smelteryKind(held.resource.id);
                if (smeltery) {
                  const label = smeltery === "furnace" ? "冶炼炉控制器" : smeltery === "table" ? "浇铸台" : CASTING_BASIN_NAME;
                  placeMachine({ id: held.resource.id, itemId: held.resource.id, label },
                    { x: event.clientX, y: event.clientY });
                  return;
                }
                const tinkers = tinkersStationLabel(held.resource.id);
                if (tinkers) {
                  placeMachine({ id: held.resource.id, itemId: held.resource.id, label: tinkers },
                    { x: event.clientX, y: event.clientY });
                  return;
                }
                const source = powerChoiceForItem(held.resource.id, powerChoices);
                const choice = machineChoices.find((item) => item.itemId === held.resource.id) ??
                  (source && { id: held.resource.id, itemId: held.resource.id, label: source.name });
                if (choice) placeMachine(choice, { x: event.clientX, y: event.clientY }, false, source, undefined, event.shiftKey);
              }}
              onPaneContextMenu={(event) => showMenu(event, "pane")}
              onNodeContextMenu={(event, node) => showMenu(event, "node", node.id)}
              onSelectionContextMenu={(event) => showMenu(event, "pane")}
              proOptions={FLOW_PRO_OPTIONS}
            >
              {hasAENetwork && !loading.running && <AEOverlay nodes={nodes} board={activeBoard} folded={hiddenByGroup} />}
              <AECableController />
              <NodeDetailController boardRef={boardRef} />
              <SelectionHandoffController signal={selectionEpoch} />
              {theme.grain ? <GrainBackground layers={theme.grain} /> : null}
              {background.pattern === "none" ? null : background.pattern === "ruled" ||
                background.pattern === "graph" ? (
                <RuledBackground mode={background.pattern} color={theme.patternColor} />
              ) : (
                <TiledBackground
                  variant={background.pattern}
                  gap={BOARD_GRID}
                  size={background.pattern === "lines" ? 1 : 2}
                  color={theme.patternColor}
                />
              )}
              {minimapOpen && <MiniMap pannable zoomable nodeColor={(node) => node.type === "group-frame"
                ? groupSwatch((node as Extract<BoardNode, { type?: "group-frame" }>).data.color) + "60" : "#454850"}
                maskColor="rgba(0,0,0,.55)" />}
            </ReactFlow>
            </CanvasChestView.Provider>
            </CraftingStationWireView.Provider>
            </StationAccessSettings.Provider>
            </GroupCanvas.Provider>
            </RenderBoundary>
            </WireVisibilityProvider>
            </WireRouteSubscriptions>
          </WireRoutes.Provider>
          </LocateBoardNode.Provider>
          </WorldHatchViewsProvider>
          </WorldHatchTopology.Provider>
          </WorldNodes.Provider>
          </WorldNodeAccess.Provider>
          {/* Screen controls stay outside the camera’s scrolling surface. */}
          <div
            role="group"
            className="mb canvas-action-strip nodrag nopan"
            data-board-toolbar=""
            aria-label="画布工具"
          >
            <div className="canvas-action-group">
              <button type="button" className="mb-key" data-glyph="bolt" aria-haspopup="dialog"
                aria-expanded={powerPickerOpen} onClick={() => setPowerPickerOpen(true)}>
                <PixelBolt className="mb-bolt" />
                非配方机器
              </button>
              <LootGamesButton />
              <div ref={debugRef} className="board-debug">
                <button type="button" className="mb-key" data-icon title={`DEBUG ${debugMode ? "已开启" : "已关闭"}（O）`}
                  aria-label={`DEBUG ${debugMode ? "已开启" : "已关闭"}`} aria-keyshortcuts="O" aria-haspopup="dialog" aria-expanded={debugOpen}
                  onClick={() => debugOpen ? closeDebug() : setDebugOpen(true)}>
                  <DebugWrench active={debugMode} />
                </button>
                {debugOpen && <div className="board-debug-panel" role="region" aria-label="DEBUG 工具">
                  {!guest && <button type="button" aria-pressed={debugMode} onClick={toggleDebugMode}>
                    DEBUG 模式：{debugMode ? "开启" : "关闭"}
                  </button>}
                  {!guest && debugMode && <button type="button" onClick={submitBlueprints}>
                    一键提交画布设备
                  </button>}
                  {!guest && debugMode && <button type="button" onClick={() => { closeDebug(); window.open(import.meta.env.BASE_URL + "card-editor.html", "_blank", "noopener"); }}>
                    普通机器模板调试
                  </button>}
                  <AddCardMenu
                    label="＋ 添加机器卡片"
                    anchor={addMenu?.kind === "machine" ? addMenu.anchor : undefined}
                    onAnchorChange={(anchor) => changeAddMenu("machine", anchor)}
                    choices={machineChoices.filter(({ itemId }) =>
                      !replacementController(itemId))}
                    selected={machineItemId}
                    onSelect={setMachineItemId}
                    onAdd={addMachine}
                    quantity="×1"
                  />
                  {machineError && <small role="status">{machineError}</small>}
                  <AddCardMenu
                    label="＋ 添加矿脉（DEBUG）"
                    anchor={addMenu?.kind === "vein" ? addMenu.anchor : undefined}
                    onAnchorChange={(anchor) => changeAddMenu("vein", anchor)}
                    choices={veinChoices}
                    selected={veinId}
                    onSelect={setVeinId}
                    onAdd={addVein}
                    quantity="100,000"
                    disabled={activeBoard !== MAIN_BOARD}
                  />
                  <button onClick={() => addPlant()}>＋ 添加植物卡片</button>
                  <button onClick={addBreedingField}>＋ 作物育种田</button>
                  {(Object.keys(dimensionLabels) as ResourceDimension[]).map((dimension) => (
                    <button key={dimension} onClick={() => addPlant(dimension)}>＋ {dimensionLabels[dimension]}</button>
                  ))}
                  {!guest && factoryId && <button onClick={() => {
                    addPlacedCard({ id: crypto.randomUUID(), type: "factoryLink", position: { x: 0, y: 0 },
                      data: { title: "工厂互联", inputs: {}, outputs: {} }, ...boardField() });
                    closeDebug();
                  }}>＋ 添加工厂互联卡</button>}
                  <button onClick={addOil}>＋ 添加石油卡片</button>
                  <button onClick={addTrash}>＋ 添加垃圾桶</button>
                  <button onClick={() => {
                    if (guestPlaceSpecial("ae")) return;
                    addPlacedCard({
                      id: crypto.randomUUID(), type: "ae", position: { x: 0, y: 0 }, ...boardField(),
                      data: { title: "AE存储核心", ae: createAE() },
                    });
                  }}>＋ AE核心</button>
                  <button onClick={() => {
                    if (guestPlaceSpecial("assembler")) return;
                    addPlacedCard({
                      id: crypto.randomUUID(), type: "assembler", position: { x: 0, y: 0 }, ...boardField(),
                      data: { title: "分子装配室", assembler: { groups: [emptyAssemblyGroup()] } },
                    });
                  }}>＋ 分子装配室</button>
                  {!guest && <AERecoveryPanel world={factoryScope} nodes={nodes} onRestore={(entry) => {
                    const position = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
                    setNodes((current) => {
                      const restoredId = `ae-recovered-${entry.id}`;
                      if (current.some((node) => node.id === restoredId || node.id === entry.node.id)) return current;
                      return [...current, {
                        id: restoredId, type: "ae", position, ...boardField(),
                        data: { title: entry.node.data.title, ae: {
                          ...structuredClone(entry.node.data.ae), address: crypto.randomUUID(), enabled: false, links: [],
                        } },
                      }];
                    });
                  }} />}
                  <button
                    onClick={() => {
                      if (guestPlaceSpecial("debug-power")) return;
                      addPlacedCard({
                            id: crypto.randomUUID(),
                            type: "machine",
                            position: { x: 0, y: 0 },
                            data: { title: "DEBUG 电源", debugPower: defaultSource() },
                            selected: true,
                            ...boardField(),
                      });
                    }}
                  >
                    ＋ DEBUG 电源
                  </button>
                </div>}
              </div>
              <BoardEquipment guest={guest} locked={canvasLocked} />
              {!guest && <TimeVialButton held={timeVialHeld && !hasHeldItem} debug={debugMode} cancelHeld={() => setTimeVialHeld(false)}
                toggle={() => setTimeVialHeld((held) => !held)} />}
            </div>
            {(selectedMachines || (!guest && visibleNodes.filter((node) => node.selected).length >= 2)) && (
              <div className="canvas-combine-actions nodrag nopan">
                {!guest && <button type="button" onClick={groupSelection} title="将选择包入分组（Ctrl+G）">创建分组</button>}
                {selectedMachines && <button type="button" onClick={combineSelection}
                  title="合并相同机器并累计实际台数，保留配方、缓存和连线">
                  <Combine size={15} aria-hidden />
                  合并 {selectedMachines.length} 张卡片到一台机器
                </button>}
              </div>
            )}
            <div className="canvas-action-group canvas-action-group-right">
              {visibleNodes.filter((node) => node.selected && node.type === "loot").length > 1 && (
                <button type="button" className="mb-key" onClick={takeSelectedLootCards}>
                  批量拾取
                </button>
              )}
              {visibleNodes.filter((node) => node.selected).length > 1 && (
                <button type="button" className="mb-key" title="删除所选卡片（Delete）"
                  onClick={() => void deleteElements({ nodes: visibleNodes.filter((node) => node.selected) })}>
                  删除所选
                </button>
              )}
              {!guest && <button type="button" className="mb-key" disabled={visibleNodes.filter((node) => !node.groupId && node.type !== "annotation").length < 2}
                onClick={arrangeVisible}>整理</button>}
              {!loading.running && <ProductionDiagnosticsMenu readSnapshot={readOverview} onLocate={locateDiagnosticNode} />}
              <button type="button" className="mb-key canvas-chest-view-key" data-icon data-glyph="chest-inline"
                aria-label={chestView.expanded ? "收起画布全部箱子格子" : "展开画布全部箱子格子"}
                title={chestView.expanded ? "收起画布全部箱子格子" : "展开画布全部箱子格子"}
                aria-pressed={chestView.expanded} disabled={!boardNodes.some((node) => node.type === "chest")}
                onClick={() => toggleChest()} />
              <WireDisplayMenu hidden={stationWiresHidden ? [...hiddenWireKinds, "crafting"] : hiddenWireKinds}
                onToggle={toggleWireKind} disabled={!!guest} />
              <BoardDisplayTools />
              <button type="button" className="mb-key" aria-pressed={minimapOpen}
                onClick={() => setMinimapOpen((open) => !open)}>小地图</button>
              <BoardFps />
              {!guest && <BoardTps />}
            </div>
          </div>
          <div className="mb canvas-viewport-controls nodrag nopan" data-board-toolbar=""
            role="group" aria-label="画布视图">
            <button type="button" className="mb-key" data-icon aria-label="适应画布" title="适应画布"
              onClick={() => void fitView({ padding: 0.25, maxZoom: 1 })}><Maximize size={11} aria-hidden /></button>
            <button type="button" className="mb-key" data-icon aria-label="放大" title="放大"
              onClick={() => void zoomIn()}><Plus size={11} aria-hidden /></button>
            <button type="button" className="mb-key" data-icon aria-label="缩小" title="缩小"
              onClick={() => void zoomOut()}><Minus size={11} aria-hidden /></button>
          </div>
          <InventoryPanel craftingStation={backpackStation ? { id: backpackStation.id, title: backpackStation.data.title } : undefined} />
        </div>
        <RenderBoundary section="reactResources"><ResourceIndexPane open={resourcesOpen} onToggle={toggleResources} /></RenderBoundary>
      </div>
      {boardNotice && createPortal(<div className="craft-notice" role="status">{boardNotice.message}</div>, document.body)}
      {withdrawMachineId && (() => {
        const node = nodes.find(entry => entry.id === withdrawMachineId);
        if (node?.type !== "machine") return null;
        return <WithdrawMachineDialog key={node.id} title={node.data.title} maximum={removableMachineCopies(node)}
          onClose={() => setWithdrawMachineId(undefined)}
          onConfirm={(amount, done) => {
            if (guest) {
              guest({ type: "machine-withdraw", id: node.id, amount }, accepted => {
                if (accepted) setBoardNotice(`已取出 ${amount} 台机器`);
                done(accepted);
              });
              return;
            }
            const current = nodes.find(entry => entry.id === node.id);
            const result = withdrawMachineCopies(current, getInventory(), amount, nodes);
            if (typeof result === "string") { setBoardNotice(result); done(false); return; }
            setNodes(entries => [...entries.map(entry => entry.id === node.id ? result.node : entry), ...result.drops]);
            setInventory(result.inventory);
            setBoardNotice(result.message);
            done(true);
          }} />;
      })()}
      {boardMenu && (
        <BoardContextMenu
          key={`${boardMenu.kind}:${boardMenu.x}:${boardMenu.y}`}
          target={boardMenu}
          onClose={closeBoardMenu}
          background={background}
          onBackgroundChange={setBackground}
          onAdjustStructure={setStructureId}
          onStackStructure={openStructureStack}
          selectedCount={selectedNodes.length}
          onDuplicate={id => {
            if (!debugMode || guest) return;
            const source = nodes.find(entry => entry.id === id);
            if (!source) return;
            const copied = debugCopyCard(source, nodes, edges, emptyCardPosition(nodes));
            if (!copied) { setBoardNotice("画布空间不足，无法复制"); return; }
            setNodes(entries => [...entries.map(entry => entry.selected ? { ...entry, selected: false } : entry), ...copied.nodes]);
            setEdges(entries => [...entries, ...copied.edges]);
          }}
          onConfigureTrash={setTrashSettingsId}
          onConfigureDrawer={setDrawerSettingsId}
          onDrawerLinks={setDrawerLinksId}
          onWithdrawMachine={setWithdrawMachineId}
          onGroupSelection={groupSelection}
          onAddAnnotation={(kind) => {
            if (guest || nodes.length >= 2000) return;
            const at = screenToFlowPosition({ x: boardMenu.x, y: boardMenu.y }, { snapToGrid: true });
            const node: BoardNode = { ...createAnnotation(kind, at), ...boardField() };
            const groupId = groupUnder(node, at, boardNodes);
            if (kind === "text") requestNoteEdit(node.id);
            setNodes((current) => fitGroups([...current.map((entry) => entry.selected
              ? { ...entry, selected: false } : entry), { ...node, groupId }]));
          }}
          onCreateEmptyDrawer={() => {
            if (nodes.length >= 2000) { setBoardNotice("画布卡片已达存档上限"); return; }
            const point = screenToFlowPosition({ x: boardMenu.x, y: boardMenu.y });
            const position = { x: Math.round(point.x / BOARD_GRID) * BOARD_GRID,
              y: Math.round(point.y / BOARD_GRID) * BOARD_GRID };
            if (guest) guest({ type: "special-place", card: "empty-drawer", ...boardField(), ...position });
            else {
              const placed = takeDrawerForPlacement(getInventory());
              if (!placed) { setBoardNotice("需要一个全尺寸 1×1 物品抽屉"); return; }
              setNodes((current) => [...current, {
                id: crypto.randomUUID(), type: "buffer", position, data: placed.data, ...boardField(),
              }]);
              setInventory(placed.inventory);
            }
          }}
        />
      )}
      {drawerLinksId && <WorldNodeAccess.Provider value={worldNodeAccess}><WorldNodes.Provider value={nodes}>
        <DrawerManagerWindow drawerId={drawerLinksId} onLocate={locateNode} close={() => setDrawerLinksId(undefined)} />
      </WorldNodes.Provider></WorldNodeAccess.Provider>}
      {drawerSettingsNode?.type === "buffer" && <DrawerUpgradeDialog key={drawerSettingsNode.id}
        node={drawerSettingsNode} onClose={() => setDrawerSettingsId(undefined)} />}
      {trashSettingsNode?.type === "trash" && <WireSettings key={trashSettingsNode.id} trash={trashSettingsNode}
        kind={trashSettingsNode.data.kind ?? "item"} onClose={() => setTrashSettingsId(undefined)} />}
      {structureNode?.type === "machine" && (
        (supportsSpatialBuild(structureNode.data.machineItemId)
          ? <SpatialConstructionPanel key={structureNode.id} node={structureNode} all={nodes} onClose={closeStructure}
            onStack={stackPlacement?.incoming === structureNode.id && structureNode.data.pendingConstruction === true &&
              nodes.some(entry => entry.id === stackPlacement.target && entry.type === "machine" &&
                entry.data.machineItemId === structureNode.data.machineItemId && structureStackParts(entry))
              ? () => openStructureStack(stackPlacement.target, structureNode.id) : undefined} />
          : <StructurePanel key={structureNode.id} node={structureNode} worldNodes={nodes} onClose={closeStructure} />)
      )}
      {wireMenu && (
        <WireMenu
          target={wireMenu}
          actualEdge={edges.find((edge) => edge.id === wireMenu.id)}
          onClose={() => setWireMenu(undefined)}
          onInsert={insertBuffer}
          onSetHidden={(id, hidden) => setEdges((edges) => edges.map((edge) => edge.id === id && edge.data
            ? { ...edge, data: { ...edge.data, hidden } } : edge))}
        />
      )}
      <WorldNodeAccess.Provider value={worldNodeAccess}><RecipeBrowser /></WorldNodeAccess.Provider>
      <PowerPicker
        open={powerPickerOpen}
        onClose={() => setPowerPickerOpen(false)}
        onPick={addPowerSourceCard}
      />
    </main>
    {canvasLocked && createPortal(
      <div className="save-backdrop save-factory-backdrop">
        <div className="save-manager save-factory-progress ui-zoom">
          <strong>{arrangeStage ? "正在整理画布" : "正在载入工厂"}</strong>
          {factoryName && <span>{factoryName}</span>}
          {arrangeStage ? (
            <>
              <span role="status">{arrangeStage === "collecting" ? "收集卡片与连线" : arrangeStage === "layout" ? { columns: "生成初始布局", search: "优化纵列布局", polish: "微调纵列间距", routes: "评估纵列连线", free: "搜索自由布局", compare: "比较布局方案" }[arrangePhase] : "应用布局并更新连线"}</span>
              {arrangeStage === "layout" && <span>已完成 <span ref={arrangeScoreCount}>0</span> 次评分</span>}
              <div ref={arrangeMeter} className="save-factory-track save-arrange-track"
                data-drawing={arrangeStage === "drawing" || undefined}
                data-preparing={arrangeStage === "layout" && arrangePhase === "columns" || undefined}
                role="progressbar" aria-label="画布整理进度" aria-valuenow={arrangeStage === "drawing" ? 94 : 0}>
                <span />
              </div>
            </>
          ) : (
            <>
              <span>卡片 {loading.completed} / {loading.total}</span>
              <progress className="save-factory-track" aria-label="工厂载入进度"
                value={loading.completed} max={Math.max(1, loading.total)} />
            </>
          )}
        </div>
      </div>,
      document.body,
    )}
    </>
  );
}
export const Board = memo(function Board(props: BoardProps) {
  return (
    <ReactFlowProvider>
      <RenderBoundary section="reactCanvas"><Canvas {...props} /></RenderBoundary>
    </ReactFlowProvider>
  );
});
