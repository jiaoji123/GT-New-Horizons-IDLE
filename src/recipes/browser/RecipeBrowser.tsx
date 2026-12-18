import { editMachineRecipes, allowedMachineRecipe } from "../../factory/machines/edit-machine-recipes";
import { bindHatchRecipeLimits, hatchRecipeIssue, hatchRecipeIssueText } from "../../factory/machines/construction/hatch-capacity";
import { useReactFlow } from "@xyflow/react";
import type { BoardNode } from "../../factory/board/node-types";
import {
  DEFAULT_MACHINE_ITEM,
  createMachineRecipe,
  hasMachineBuffers,
  recipeFitsMachine,
  machinePorts,
  machineSlotKey,
} from "../../factory/machines/machine-recipes";
import { recipeVirtualCircuit, suppliesVirtualCircuit } from "../../factory/machines/virtual-circuit";
import { normalizeConnection, readPort, portId, type Wire } from "../../factory/wires/model";
import { defaultPowerDevice, fuelDefinition, powerDeviceKind } from "../../factory/energy/power-devices";
import type { Recipe } from "../types";
import { useUiScale } from "../../original/ui-scale";
import { Bookmark as BookmarkIcon, ChevronLeft, ChevronRight, Search, X, Plus, ArrowLeftRight, Eye, EyeOff } from "lucide-react";
import { BookmarkPane } from "./BookmarkPane";
import { activateDefaultBookmarkGroup, deleteBookmark, setBookmark, toggleBookmarkPane, useBookmarks, type Bookmark } from "./bookmarks";
import { ModPick } from "../../items/chrome/ModPick";
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LanGuestActions } from "../../lan/guest-actions";
import { createPortal } from "react-dom";
import {
  useRecipeBrowser,
  isRecipeResourceGroup,
  browseWithinRecipeBrowser,
  browseAllInRecipeMap,
  patchBrowserQuery,
  closeRecipeBrowser,
  navigateBrowser,
  openBookmarkedRecipe,
} from "./browser-state";
import { TIERS, type RateView, type Role, type RecipeAnswer, type ResourceAmount } from "../types";
import { RecipeCard } from "./RecipeCard";
import { CropBreedingResults, CropHarvestResults, CropPoolResults, cropBreedingTab } from "./CropBreedingPreview";
import { ALTERNATE_SEED_MAP, AlternateSeedResults, alternateSeedPageCapacity } from "./AlternateSeedResults";
import { CROP_BREEDING_MAP, CROP_HARVEST_MAP, CROP_POOL_MAP, findAlternateSeedRecipes, findCropBreedingRecipes, findCropHarvests, findCropPools } from "../../factory/agriculture/breeding/recipe-data";
import recipeMapNames from "../../localization/recipe-map-names.json";
import { getInventory } from "../../inventory/store";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { ResourcePicker } from "./ResourcePicker";
import { ResourceArt } from "../../items/ResourceArt";
import { itemTipLines, McFloatingTip } from "../../items/nei/McTip";
import { PixelBolt } from "../../items/chrome/pixel-icons";
import { resourceLabel, slotKey, type IndexedResource } from "../../items/types";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { ChromeMenu, chromeAnchorOf, type ChromeAnchor } from "../../items/chrome/ChromeMenu";
import type { LookupHandlers } from "./LookupRow";
import { findLootTabs, isLootMap, lootPageSize, LootResults } from "./LootResults";
import { circuitDiagramTab, matchesCircuitDiagram, CircuitDiagram, GT_CIRCUIT_MAP } from "./CircuitDiagram";
import { findWorldgenTabs, WorldgenResults } from "./WorldgenResults";
import { isLegacyWorldgenMap, worldgenMapId } from "../worldgen-maps";
import { findToolMaterials, TOOL_MATERIAL_MAP, toolMaterialTab } from "../tinkers/tool-materials";
import { ToolMaterialResults } from "./ToolMaterialResults";
import { CAULDRON_ITEM } from "../../factory/containers/cauldron/cauldron";
import "./recipes.css";
const EMPTY: RecipeAnswer = { recipes: [], total: 0, map: "", maps: [], catalysts: [] };
const mapNames: Readonly<Record<string, string>> = recipeMapNames;
const mapLabel = (id: string) => mapNames[id] ?? id;
const cauldronTabIcon: IndexedResource = {
  id: CAULDRON_ITEM, kind: "item", recipeCount: 0,
  iconPath: "/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/cauldron-b46acbed7017.png",
};

function RecipeMapTab({ map, active, onSelect }: {
  map: RecipeAnswer["maps"][number]; active: boolean; onSelect: () => void;
}) {
  const [hover, setHover] = useState<{ x: number; y: number }>();
  const label = mapLabel(map.id);
  const generators = map.id === "Generators";
  const icon = map.id === "Cauldron" ? cauldronTabIcon : map.icon;
  const trackPointer = (event: { clientX: number; clientY: number }) =>
    setHover({ x: event.clientX, y: event.clientY });
  return (
    <button type="button" className="nrw-tab" role="tab" aria-selected={active}
      aria-label={`${label} (${map.count})`} onClick={onSelect}
      onPointerEnter={trackPointer} onPointerMove={trackPointer}
      onPointerLeave={() => setHover(undefined)} onPointerCancel={() => setHover(undefined)}>
      <span className="nrw-tab-art">
        {generators ? <PixelBolt className="nrw-tab-bolt" /> : icon
          ? <ResourceArt resource={icon} /> : label.slice(0, 2)}
      </span>
      {hover && <McFloatingTip {...hover} lines={itemTipLines({ name: label, id: generators ? "" : icon?.id ?? "" })} />}
    </button>
  );
}
const cache = new Map<string, RecipeAnswer>();
/**
 * Warms the next page after the current one has painted, so paging forward in the browser never waits on the server.
 * Cached pages are never requested twice, and a failed prefetch is silent because the page fetches on demand.
 */
function prefetchRecipes(url: string, key: string, signal: AbortSignal) {
  if (signal.aborted || cache.has(key)) return;
  const cancel = () => window.clearTimeout(timer);
  const timer = window.setTimeout(() => {
    signal.removeEventListener("abort", cancel);
    if (signal.aborted || cache.has(key)) return;
    void fetch(url, { signal })
      .then(async (response) =>
        response.ok ? ((await response.json()) as RecipeAnswer) : undefined,
      )
      .then((data) => {
        if (!data || signal.aborted) return;
        cache.set(key, data);
        if (cache.size > 24) cache.delete(cache.keys().next().value!);
      })
      .catch(() => {});
  }, 400);
  signal.addEventListener("abort", cancel, { once: true });
}
const RATE_CHOICES: Array<[RateView, string]> = [
  ["recipe", "配方"],
  ["tick", "/t"],
  ["second", "/s"],
  ["minute", "/min"],
  ["hour", "/hr"],
  ["ratio", "比例"],
  ["eu", "EU"],
];
const PAGE_SIZE = 6;
const recipeGridWidth = (columns: number) => columns * 260 + (columns - 1) * 8;
function RecipeBrowserInner() {
  const state = useRecipeBrowser();
  return state.open ? <BrowserWindow /> : null;
}
function BrowserWindow() {
  const guest = useContext(LanGuestActions);
  const { query, back, forward, machineTarget, patternTarget, workbench: restrictedWorkbench, craftingStation } = useRecipeBrowser();
  const { visible: bookmarksVisible } = useBookmarks();
  useEffect(activateDefaultBookmarkGroup, []);
  const preferWorkbench = query.preferWorkbench === true ||
    (!query.map && query.clauses.length > 0 && !machineTarget && !patternTarget);
  const workbench = restrictedWorkbench || (preferWorkbench && query.clauses.length === 0 &&
    (query.map === "Shaped Crafting" || query.map === "Shapeless Crafting"));
  const displayResource = useStackDisplay(query.clauses.map((resource) => ({ resource, count: 1 })));
  const inputVariants = query.clauses
    .filter((clause) => clause.role === "takes" && !isRecipeResourceGroup(clause))
    .map(displayResource);
  const exactTier = !!query.exactTier && query.maxTier !== "all";
  const cropQuery = useMemo(() => {
    const [clause] = query.clauses;
    if (query.clauses.length !== 1 || !clause?.alternatives?.length || !isRecipeResourceGroup(clause)) return query;
    return { ...query, takesOp: "any" as const, makesOp: "any" as const,
      clauses: clause.alternatives.map((member) => ({ ...member, role: clause.role })) };
  }, [query]);
  const breedingResults = useMemo(() => exactTier || machineTarget || patternTarget || workbench ? [] : findCropBreedingRecipes(cropQuery),
    [exactTier, machineTarget, patternTarget, cropQuery, workbench]);
  const allAlternateSeeds = query.map === ALTERNATE_SEED_MAP && query.clauses.length === 0;
  const alternateSeedResults = useMemo(() => exactTier || machineTarget || patternTarget || workbench ? [] :
    findAlternateSeedRecipes(cropQuery, allAlternateSeeds), [exactTier, allAlternateSeeds, machineTarget, patternTarget, cropQuery, workbench]);
  const showBreedingTab = breedingResults.length > 0;
  const showAlternateSeedTab = !exactTier && (allAlternateSeeds || alternateSeedResults.length > 0);
  const pools = useMemo(() => exactTier || machineTarget || patternTarget || workbench ? [] : findCropPools(cropQuery),
    [exactTier, machineTarget, patternTarget, cropQuery, workbench]);
  const harvests = useMemo(() => exactTier || machineTarget || patternTarget || workbench ? [] : findCropHarvests(cropQuery),
    [exactTier, machineTarget, patternTarget, cropQuery, workbench]);
  const explicitCropMap = query.map === CROP_BREEDING_MAP || query.map === ALTERNATE_SEED_MAP ||
    query.map === CROP_POOL_MAP || query.map === CROP_HARVEST_MAP;
  const lootTabs = useMemo(() => exactTier || machineTarget || patternTarget || workbench ? [] : findLootTabs(cropQuery),
    [exactTier, machineTarget, patternTarget, workbench, cropQuery]);
  const explicitLoot = isLootMap(query.map);
  const explicitWorldgen = worldgenMapId(query.map);
  const worldgenTabs = useMemo(() => exactTier || machineTarget || patternTarget || workbench ? [] : findWorldgenTabs(query),
    [exactTier, machineTarget, patternTarget, workbench, query]);
  const explicitToolMaterials = query.map === TOOL_MATERIAL_MAP;
  const toolMaterials = useMemo(() => exactTier || machineTarget || patternTarget || workbench ? [] : findToolMaterials(query),
    [exactTier, machineTarget, patternTarget, query, workbench]);
  const showToolMaterials = !exactTier && (explicitToolMaterials || toolMaterials.length > 0);
  const circuitView = query.map === GT_CIRCUIT_MAP && !machineTarget && !patternTarget && !workbench;
  const showCircuitTab = circuitView || (!exactTier && !machineTarget && !patternTarget && !workbench &&
    matchesCircuitDiagram(query));
  const specialQuery = circuitView || explicitCropMap || explicitLoot || explicitToolMaterials || explicitWorldgen;
  const recipeMap = specialQuery ? undefined : query.map;
  const ordinaryPage = specialQuery ? 0 : query.page;
  const { getNode, getNodes, getEdges, setNodes, setEdges } = useReactFlow<BoardNode, Wire>();
  const selectionNode = machineTarget ? getNode(machineTarget.nodeId) : undefined;
  const selectionData = selectionNode?.type === "machine" ? { ...selectionNode.data, automatic: undefined } : undefined;
  const [selectionError, setSelectionError] = useState("");
  const [dropRole, setDropRole] = useState<Role | null>(null);
  const chooseForMachine = (recipe: Recipe) => {
    if (!machineTarget) return;
    const target = getNode(machineTarget.nodeId);
    const issue = target?.type === "machine" ? hatchRecipeIssue({ ...target.data, automatic: undefined }, recipe) : undefined;
    if (issue) { setSelectionError(hatchRecipeIssueText(issue)); return; }
    if (guest) {
      guest({ type: "recipe", id: machineTarget.nodeId, recipeId: recipe.id, pendingWire: machineTarget.pendingWire, recipeEdit: machineTarget.recipeEdit },
        (accepted) => {
          if (accepted && (machineTarget.pendingWire || machineTarget.recipeEdit)) closeRecipeBrowser();
          else if (!accepted && machineTarget.recipeEdit) setSelectionError("配方编辑失败，请检查机器状态");
        });
      if (!machineTarget.pendingWire && !machineTarget.recipeEdit) closeRecipeBrowser();
      return;
    }
    const owner = getNode(machineTarget.nodeId);
    if (!owner || owner.type !== "machine") {
      setSelectionError("这张机器卡片已不存在。");
      return;
    }
    if (machineTarget.recipeEdit) {
      if (owner.data.machineItemId !== machineTarget.itemId) { setSelectionError("机器已改变，请重新选择"); return; }
      const current = getNodes();
      const result = editMachineRecipes(owner, machineTarget.recipeEdit, recipe, getEdges(), current);
      if (typeof result === "string") { setSelectionError(result); return; }
      setNodes(nodes => [...nodes.map(node => node.id === owner.id ? result.node : node), ...result.drops]);
      setEdges(result.edges);
      closeRecipeBrowser();
      return;
    }
    if (owner.data.pendingConstruction) {
      setSelectionError("请先完成机器搭建");
      return;
    }
    if (owner.data.furnace?.autoRecipe) {
      setSelectionError("请先切换为手动配方");
      return;
    }
    if (owner.data.aePatterns?.mode === "ae") {
      setSelectionError("请在机器样板界面登记配方");
      return;
    }
    const machineId = owner.data.machineItemId ?? DEFAULT_MACHINE_ITEM;
    // A generator's "recipe" is a fuel: choosing one sets the fuel setting instead of a machine recipe.
    if (!owner.data.nonRecipe && powerDeviceKind(machineId) === "generator") {
      const fuel = recipe.inputs.map((item) => fuelDefinition(item.id)).find(Boolean);
      if (!fuel) {
        setSelectionError("该发电配方尚未接入");
        return;
      }
      const current = owner.data.powerDevice ?? defaultPowerDevice(machineId);
      if (
        current.fuelId !== fuel.inputId &&
        (current.fuelCount || current.emptyCount || current.fuelRemaining)
      ) {
        setSelectionError("请先清空燃料槽和空容器槽，再切换发电配方");
        return;
      }
      setNodes((nodes) =>
        nodes.map((node) =>
          node.id === owner.id && node.type === "machine"
            ? {
                ...node,
                data: {
                  ...node.data,
                  powerDevice: {
                    ...current,
                    fuelId: fuel.inputId,
                    fuelCount: 0,
                    emptyCount: 0,
                    fuelRemaining: 0,
                    fuelTotal: 0,
                  },
                },
              }
            : node,
        ),
      );
      closeRecipeBrowser();
      return;
    }
    if (machineId !== machineTarget.itemId || !recipeFitsMachine(recipe, machineId) || (machineTarget.maxTier && !allowedMachineRecipe(owner, recipe))) {
      setSelectionError("该配方不能用于当前机器。");
      return;
    }
    if (owner.data.automatic) {
      setSelectionError("请先关闭自动配方。");
      return;
    }
    if (
      owner.data.machineRecipe?.recipe.id !== recipe.id &&
      hasMachineBuffers(owner.data.machineRecipe)
    ) {
      setSelectionError(
        owner.data.machineRecipe?.processing
          ? "当前批次尚未完成，请先完成加工。"
          : "请先取出机器缓存，再切换配方。",
      );
      return;
    }
    const prepared = bindHatchRecipeLimits(owner.data,createMachineRecipe(recipe, machineId));
    const virtualCircuit = recipeVirtualCircuit(machineId, recipe, owner.data.virtualCircuit) ?? owner.data.virtualCircuit;
    let pendingEdge: Wire | undefined;
    if (machineTarget.pendingWire) {
      const pending = machineTarget.pendingWire;
      const origin = readPort(getNode(pending.nodeId), pending.handleId);
      if (!origin || origin.recipe !== pending.recipe || owner.data.machineRecipe) {
        setSelectionError("连线起点或机器已改变，请重新拖动连线。");
        return;
      }
      // Validate against the prospective recipe before changing either nodes or edges.
      const configured: BoardNode = { ...owner, data: { ...owner.data, machineRecipe: prepared, virtualCircuit } };
      const lookup = (id: string) => (id === owner.id ? configured : getNode(id));
      for (const resource of machinePorts(
        prepared.recipe[pending.side === "input" ? "inputs" : "outputs"],
      )) {
        if (pending.side === "input" && suppliesVirtualCircuit(virtualCircuit, resource)) continue;
        const connection = normalizeConnection(
          {
            source: pending.nodeId,
            sourceHandle: pending.handleId,
            target: owner.id,
            targetHandle: portId(pending.side, machineSlotKey(resource)),
          },
          lookup,
        );
        if (!connection) continue;
        const from = readPort(lookup(connection.source), connection.sourceHandle)!;
        const to = readPort(lookup(connection.target), connection.targetHandle)!;
        pendingEdge = {
          ...connection,
          id: crypto.randomUUID(),
          type: "resource",
          data: {
            rate: 0,
            unit: "/s",
            sourceRecipe: from.recipe,
            targetRecipe: to.recipe,
          },
          // The wire lives on the same board as the machine it was dragged onto.
          ...(owner.board ? { board: owner.board } : {}),
        };
        break;
      }
      if (!pendingEdge) {
        setSelectionError("该配方没有匹配的连线槽位，请选择其他配方。");
        return;
      }
    }
    setNodes((nodes) =>
      nodes.map((node) => {
        if (
          node.id !== machineTarget.nodeId ||
          node.type !== "machine" ||
          (node.data.machineItemId ?? DEFAULT_MACHINE_ITEM) !== machineTarget.itemId
        )
          return node;
        if (node.data.machineRecipe?.recipe.id === recipe.id)
          return { ...node, data: { ...node.data, virtualCircuit } };
        if (hasMachineBuffers(node.data.machineRecipe)) return node;
        return { ...node, data: { ...node.data, machineRecipe: prepared, virtualCircuit } };
      }),
    );
    if (pendingEdge) {
      const edge = pendingEdge;
      setEdges((current) => [...current, edge]);
    }
    closeRecipeBrowser();
  };
  const scale = useUiScale();
  const [answer, setAnswer] = useState<RecipeAnswer>(EMPTY),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  const noOrdinaryMap = !query.recipeId && !query.map && !loading && !error && answer.maps.length === 0;
  const breedingPreview = showBreedingTab && (query.map === CROP_BREEDING_MAP || noOrdinaryMap);
  const alternateSeedView = showAlternateSeedTab && (query.map === ALTERNATE_SEED_MAP || (noOrdinaryMap && !showBreedingTab));
  const poolView = !exactTier && (query.map === CROP_POOL_MAP || (noOrdinaryMap && !breedingPreview && !alternateSeedView && pools.length > 0));
  const harvestView = !exactTier && (query.map === CROP_HARVEST_MAP ||
    (noOrdinaryMap && !breedingPreview && !alternateSeedView && !poolView && harvests.length > 0));
  const cropMap = breedingPreview ? CROP_BREEDING_MAP : alternateSeedView ? ALTERNATE_SEED_MAP :
    poolView ? CROP_POOL_MAP : harvestView ? CROP_HARVEST_MAP : undefined;
  const [tabPage, setTabPage] = useState(0),
    [tabsPerPage, setTabsPerPage] = useState(12),
    [columns, setColumns] = useState(2),
    [alternatePageSize, setAlternatePageSize] = useState(1);
  const pageRef = useRef<HTMLDivElement>(null);
  const [findOpen, setFindOpen] = useState(false),
    [rateView, setRateView] = useState<RateView>("recipe"),
    [picker, setPicker] = useState<Role>();
  const [debounced, setDebounced] = useState(query.query);
  const [insets, setInsets] = useState(26);
  const [menu, setMenu] = useState<{ anchor: ChromeAnchor; resource: ResourceAmount }>();
  const hover = useRef<ResourceAmount | undefined>(undefined);
  const hoveredRecipe = useRef<Recipe | undefined>(undefined);
  const hoveredBookmark = useRef<Bookmark | undefined>(undefined);
  const hoverBookmark = useCallback((bookmark: Bookmark | undefined) => { hoveredBookmark.current = bookmark; }, []);
  const [machineTip, setMachineTip] = useState<{ resource: IndexedResource; x: number; y: number }>();
  const machineHover = (resource: IndexedResource) => ({
    onPointerEnter: () => { hover.current = { ...resource, amount: 1 }; },
    onPointerMove: (event: { clientX: number; clientY: number }) =>
      setMachineTip({ resource, x: event.clientX, y: event.clientY }),
    onPointerLeave: () => { hover.current = undefined; setMachineTip(undefined); },
  });
  const wheelRef = useRef(0);
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);
  const findRef = useRef<HTMLInputElement>(null),
    tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.query), 200);
    return () => clearTimeout(t);
  }, [query.query]);
  useLayoutEffect(() => {
    const shell = document.querySelector<HTMLElement>(".resource-shell");
    if (!shell) return;
    const update = () => setInsets(shell.getBoundingClientRect().width / scale);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(shell);
    return () => observer.disconnect();
  }, [scale]);
  useLayoutEffect(() => {
    const page = pageRef.current,
      run = tabsRef.current;
    if (!page || !run) return;
    const measure = () => {
      const width = page.clientWidth;
      const recipeColumns = Math.max(1, Math.floor((width + 12) / (260 + 12)));
      setColumns(recipeColumns);
      setAlternatePageSize(alternateSeedPageCapacity(width, page.clientHeight, recipeGridWidth(recipeColumns)));
      setTabsPerPage(Math.max(1, Math.floor(run.clientWidth / 42)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    observer.observe(run);
    return () => observer.disconnect();
  }, []);
  const clausesKey = JSON.stringify(
    query.clauses.map((c) => ({ kind: c.kind, id: c.id, role: c.role, nbt: c.nbt, wildcardMetadata: c.wildcardMetadata })),
  );
  const requestKey = JSON.stringify([
    clausesKey,
    query.recipeId ? "" : debounced,
    query.maxTier,
    !!query.exactTier,
    recipeMap,
    ordinaryPage,
    query.takesOp,
    query.makesOp,
    machineTarget?.itemId || "",
    workbench,
    preferWorkbench,
    query.recipeId ?? "",
  ]);
  useEffect(() => {
    const hit = cache.get(requestKey);
    if (hit) {
      setAnswer(hit);
      setLoading(false);
      setError("");
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      clauses: clausesKey,
      query: query.recipeId ? "" : debounced,
      maxTier: query.maxTier,
      exactTier: query.exactTier ? "1" : "",
      map: recipeMap || "",
      offset: String(ordinaryPage * PAGE_SIZE),
      limit: String(PAGE_SIZE),
      takesOp: query.takesOp,
      makesOp: query.makesOp,
      machineItemId: machineTarget?.itemId || "",
      workbench: workbench ? "1" : "",
      preferWorkbench: preferWorkbench ? "1" : "",
      recipeId: query.recipeId ?? "",
    });
    fetch(`/api/recipes?${params}`, { signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "本地配方读取失败");
        return data as RecipeAnswer;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        cache.set(requestKey, data);
        if (cache.size > 24) cache.delete(cache.keys().next().value!);
        setAnswer(data);
        setLoading(false);
        if (data.total > (ordinaryPage + 1) * PAGE_SIZE) {
          const next = new URLSearchParams(params);
          next.set("offset", String((ordinaryPage + 1) * PAGE_SIZE));
          prefetchRecipes(
            `/api/recipes?${next}`,
            JSON.stringify([
              clausesKey,
              query.recipeId ? "" : debounced,
              query.maxTier,
              !!query.exactTier,
              recipeMap,
              ordinaryPage + 1,
              query.takesOp,
              query.makesOp,
              machineTarget?.itemId || "",
              workbench,
              preferWorkbench,
              query.recipeId ?? "",
            ]),
            controller.signal,
          );
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [requestKey, retry]);
  const loot = lootTabs.find((tab) => tab.id === query.map) ??
    (noOrdinaryMap && !cropMap ? lootTabs.find((tab) => tab.count > 0) : undefined);
  const toolMaterialView = !exactTier && (explicitToolMaterials ||
    (noOrdinaryMap && !cropMap && !loot && toolMaterials.length > 0));
  const worldgen = worldgenTabs.find((tab) => tab.id === explicitWorldgen) ??
    (noOrdinaryMap && !cropMap && !loot && !toolMaterialView ? worldgenTabs.find((tab) => tab.count > 0) : undefined);
  const specialMap = circuitView ? GT_CIRCUIT_MAP : toolMaterialView ? TOOL_MATERIAL_MAP : loot?.id ?? worldgen?.id ?? cropMap;
  const lootSize = toolMaterialView || worldgen ? 1 : loot ? lootPageSize(loot.id) : PAGE_SIZE;
  const resultCount = circuitView ? 1 : toolMaterialView ? toolMaterials.length : loot ? loot.count : worldgen ? worldgen.count : breedingPreview ? breedingResults.length : alternateSeedView ? alternateSeedResults.length :
    poolView ? pools.length : harvestView ? harvests.length : answer.total;
  const pageCount = Math.max(1, Math.ceil(resultCount / (alternateSeedView ? alternatePageSize : lootSize)));
  const visiblePage = circuitView ? 0 : alternateSeedView || loot || worldgen || toolMaterialView ? Math.min(query.page, pageCount - 1) : query.page;
  const turn = useCallback(
    (step: number) => {
      if (pageCount < 2) return;
      patchBrowserQuery({ ...(specialMap ? { map: specialMap } : {}),
        page: (visiblePage + step + pageCount) % pageCount });
    },
    [specialMap, visiblePage, pageCount],
  );
  const browse = useCallback((r: ResourceAmount, mode: "recipes" | "uses") => {
    hover.current = undefined;
    browseWithinRecipeBrowser(r, mode);
  }, []);
  const handlers = useMemo<LookupHandlers>(
    () => ({
      onBrowseResource: browse,
      onHoverSlot: (r, recipe) => {
        hover.current = r;
        hoveredRecipe.current = r ? recipe : undefined;
      },
      onChipMenu: (e, r) => {
        e.preventDefault();
        e.stopPropagation();
        setMenu({
          anchor: chromeAnchorOf(
            e.currentTarget instanceof Element ? e.currentTarget : document.body,
          ),
          resource: r,
        });
      },
      onChipDragStart: undefined,
    }),
    [browse],
  );
  useEffect(() => {
    hover.current = undefined;
  }, [requestKey]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const withCount = event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "a";
      if ((event.defaultPrevented && !withCount) || event.isComposing) return;
      const text = isEditableKeyboardTarget(event.target);
      if (event.key === "Escape") {
        event.preventDefault();
        if (picker) {
          setPicker(undefined);
          return;
        }
        if (query.query) {
          patchBrowserQuery({ query: "" });
          return;
        }
        closeRecipeBrowser();
        return;
      }
      if (text) return;
      const key = event.key.toLowerCase();
      if (!event.repeat && !event.altKey && !event.metaKey && key === "b" && !event.ctrlKey && !event.shiftKey) {
        event.preventDefault();
        toggleBookmarkPane();
        return;
      }
      const bookmark = hoveredBookmark.current;
      if (bookmark && !event.altKey && !event.metaKey) {
        if (key === "a" && !event.repeat) {
          event.preventDefault();
          deleteBookmark(bookmark.key);
          hoverBookmark(undefined);
          return;
        }
        if (!event.ctrlKey && (key === "r" || key === "u")) {
          event.preventDefault();
          if (bookmark.recipe && key === "r") openBookmarkedRecipe(bookmark.recipe.id, bookmark.recipe.map, bookmark.resource);
          else browse({ ...bookmark.resource, amount: 1 }, key === "r" ? "recipes" : "uses");
          return;
        }
      }
      if (!event.repeat && !event.altKey && !event.metaKey && (!event.ctrlKey || withCount) && key === "a" && hover.current) {
        event.preventDefault();
        const target = hover.current;
        const recipe = event.shiftKey ? hoveredRecipe.current : undefined;
        const output = recipe?.outputs.find((item) => slotKey(item) === slotKey(target) && item.nbt === target.nbt) ?? recipe?.outputs[0];
        if (event.shiftKey && !output) return;
        const resource = output ?? target;
        setBookmark(resource, recipe, recipe && withCount ? resource.amount : undefined);
        return;
      }
      if ((event.altKey && event.key === "ArrowLeft") || event.key === "Backspace") {
        event.preventDefault();
        navigateBrowser("back");
        return;
      }
      if (event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        navigateBrowser("forward");
        return;
      }
      if (event.key === "PageDown" || event.key === "PageUp") {
        event.preventDefault();
        turn(event.key === "PageDown" ? 1 : -1);
        return;
      }
      if (
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        hover.current &&
        ["r", "u"].includes(event.key.toLowerCase())
      ) {
        event.preventDefault();
        browse(hover.current, event.key.toLowerCase() === "r" ? "recipes" : "uses");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picker, query.query, turn, browse, hoverBookmark]);
  const addClause = (r: IndexedResource, role: Role) => {
    if (r.id === "fzgtnh:solid-furnace-fuel" || query.clauses.length >= 16) return;
    if (query.clauses.some((c) => c.role === role && slotKey(c) === slotKey(r))) return;
    patchBrowserQuery({ clauses: [...query.clauses, { ...r, role }] });
  };
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as
        | { resource?: IndexedResource; role?: Role }
        | undefined;
      if (detail?.resource && (detail.role === "takes" || detail.role === "makes"))
        addClause(detail.resource, detail.role);
    };
    window.addEventListener("fzgtnh-base:stencil-clause", handler);
    return () => window.removeEventListener("fzgtnh-base:stencil-clause", handler);
  });
  // The synthetic "Generators" tab is appended by the server; the original browser shows it first, with a bolt.
  const maps = useMemo(() => {
    const ordinaryMaps = answer.maps.filter((entry) => !isLegacyWorldgenMap(entry.id));
    if (query.recipeId && !explicitWorldgen) return ordinaryMaps;
    const found = ordinaryMaps.findIndex((entry) => entry.id === "Generators");
    const sorted = preferWorkbench || found <= 0 ? ordinaryMaps :
      [ordinaryMaps[found], ...ordinaryMaps.slice(0, found), ...ordinaryMaps.slice(found + 1)];
    const cropMaps = [];
    if (showBreedingTab) cropMaps.push({ ...cropBreedingTab, count: breedingResults.length });
    if (showAlternateSeedTab) cropMaps.push({ ...cropBreedingTab, id: ALTERNATE_SEED_MAP, count: alternateSeedResults.length });
    if (pools.length || poolView) cropMaps.push({ ...cropBreedingTab, id: CROP_POOL_MAP, count: pools.length });
    if (harvests.length || harvestView) cropMaps.push({ ...cropBreedingTab, id: CROP_HARVEST_MAP, count: harvests.length });
    const otherTabs = [...cropMaps, ...(showCircuitTab ? [circuitDiagramTab] : []), ...(showToolMaterials ? [{ ...toolMaterialTab, count: toolMaterials.length }] : []),
      ...lootTabs.filter((tab) => tab.count || tab.id === query.map || !query.clauses.length),
      ...worldgenTabs.filter((tab) => tab.count || tab.id === explicitWorldgen || !query.clauses.length)];
    const all = [...otherTabs, ...sorted];
    if (!preferWorkbench) return all;
    const isWorkbenchTab = (entry: { id: string }) =>
      entry.id === "Shaped Crafting" || entry.id === "Shapeless Crafting";
    return [...all.filter(isWorkbenchTab), ...all.filter((entry) => !isWorkbenchTab(entry))];
  }, [answer.maps, preferWorkbench, alternateSeedResults.length, breedingResults.length, harvests.length, harvestView,
    pools.length, poolView, showAlternateSeedTab, showBreedingTab, lootTabs, worldgenTabs, explicitWorldgen, query.map, query.recipeId, query.clauses.length, showToolMaterials, toolMaterials.length, showCircuitTab]);
  const activeMap = specialMap ?? answer.map;
  const mapIndex = maps.findIndex((m) => m.id === activeMap);
  const tabPageCount = Math.max(1, Math.ceil(maps.length / tabsPerPage));
  const visibleTabs = maps.slice(
    Math.min(tabPage, tabPageCount - 1) * tabsPerPage,
    (Math.min(tabPage, tabPageCount - 1) + 1) * tabsPerPage,
  );
  useEffect(() => {
    if (mapIndex >= 0) setTabPage(Math.floor(mapIndex / tabsPerPage));
  }, [mapIndex, tabsPerPage]);
  const stepMap = (step: number) => {
    if (maps.length)
      patchBrowserQuery({
        map: maps[(mapIndex + step + maps.length) % maps.length].id,
      });
  };
  const side = (role: Role) => (
    <div
      className="nrw-stencil-side"
      data-stencil-role={role}
      data-drop={dropRole === role ? "" : undefined}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDropRole(role);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDropRole((current) => (current === role ? null : current));
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDropRole(null);
        try {
          const resource = JSON.parse(
            event.dataTransfer.getData("application/x-fzgtnh-recipe-resource"),
          ) as IndexedResource;
          if (resource?.kind && resource.id)
            addClause(resource, role);
        } catch {
          // Not a resource dragged from the backpack.
        }
      }}
    >
      <div className="nrw-stencil-head">
        <div className="nrw-band">
          <span className="nrw-text">{role === "takes" ? "消耗" : "产出"}</span>
        </div>
        <div className="nrw-seg">
          {(["any", "all", "only"] as const).map((op, i) => (
            <button
              key={op}
              className="nei-btn"
              aria-pressed={query[role === "takes" ? "takesOp" : "makesOp"] === op}
              onClick={() =>
                patchBrowserQuery(role === "takes" ? { takesOp: op } : { makesOp: op })
              }
            >
              {["不限", "全部", "Only"][i]}
            </button>
          ))}
        </div>
      </div>
      <div className="recipe-clauses">
        {query.clauses.map((c, i) => {
          if (c.role !== role) return null;
          const display = displayResource(c);
          return (
            <div
              className="nrw-cond"
              key={`${role}-${slotKey(c)}`}
              draggable
              onPointerEnter={() => { hover.current = { ...display, amount: 1 }; hoveredRecipe.current = undefined; }}
              onPointerLeave={() => { hover.current = undefined; }}
              onDragStart={(e) =>
                e.dataTransfer.setData("application/x-fzgtnh-recipe-clause", String(i))
              }
            >
              <span className="nrw-slot" data-empty="">
                <span className="nrw-art">
                  <ResourceArt resource={display} />
                </span>
              </span>
              <span className="nrw-cond-name">{resourceLabel(display)}</span>
              <button
                className="nei-btn"
                aria-label="移除条件"
                onClick={() =>
                  patchBrowserQuery({ clauses: query.clauses.filter((_, n) => n !== i) })
                }
              >
                <X size={12} aria-hidden />
              </button>
            </div>
          );
        })}
        <button className="nrw-add-cond" onClick={() => {
          const held = getInventory().held;
          if (held) addClause(held.resource, role);
          else setPicker(role);
        }}>
          <span className="nrw-slot" data-empty="">
            <Plus size={16} aria-hidden />
          </span>
          <span className="nrw-text" style={{ fontSize: 13, color: "inherit", textShadow: "none" }}>
            {role === "takes" ? "输入" : "输出"}
          </span>
        </button>
      </div>
    </div>
  );
  const onDrop = (event: React.DragEvent, role: Role) => {
    event.preventDefault();
    const item = event.dataTransfer.getData("application/x-fzgtnh-recipe-resource");
    if (item) {
      try {
        const resource = JSON.parse(item);
        if (resource && typeof resource.id === "string" && typeof resource.kind === "string")
          addClause(resource, role);
      } catch {}
      return;
    }
    const raw = event.dataTransfer.getData("application/x-fzgtnh-recipe-clause");
    if (!raw) return;
    const index = Number(raw);
    if (Number.isInteger(index) && query.clauses[index])
      patchBrowserQuery({
        clauses: query.clauses.map((c, i) => (i === index ? { ...c, role } : c)),
      });
  };
  return createPortal(
    <div
      className="recipe-browser-backdrop ui-zoom"
      style={{ right: insets }}
      onPointerDown={closeRecipeBrowser}
    >
      <div className="recipe-browser-layout" data-bookmarks={bookmarksVisible || undefined} onPointerDown={(e) => e.stopPropagation()}>
      {bookmarksVisible && <BookmarkPane onBrowse={(resource, mode) => browse({ ...resource, amount: 1 }, mode)} onHover={hoverBookmark} />}
      <section
        ref={panelRef}
        tabIndex={-1}
        className="nrw recipe-browser"
        role="dialog"
        aria-label="配方浏览器"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="nrw-tabs">
          {tabPageCount > 1 && (
            <button
              className="nei-btn nrw-tab-step"
              aria-label="前一组机器"
              onClick={() => setTabPage((p) => (p - 1 + tabPageCount) % tabPageCount)}
            >
              &lt;
            </button>
          )}
          <div ref={tabsRef} className="nrw-tab-run" role="tablist">
            {visibleTabs.map((map) => (
              <RecipeMapTab key={map.id} map={map} active={map.id === activeMap}
                onSelect={() => patchBrowserQuery({ map: map.id })} />
            ))}
          </div>
          {tabPageCount > 1 && (
            <button
              className="nei-btn nrw-tab-step"
              aria-label="后一组机器"
              onClick={() => setTabPage((p) => (p + 1) % tabPageCount)}
            >
              &gt;
            </button>
          )}
          <button type="button" className="nei-btn nrw-close" aria-label="显示或隐藏书签栏"
            aria-pressed={bookmarksVisible} title="书签（B）" onClick={toggleBookmarkPane}><BookmarkIcon size={16} /></button>
          <button
            className="nei-btn nrw-close"
            aria-label="关闭配方浏览器"
            onClick={closeRecipeBrowser}
          >
            <X size={16} aria-hidden />
          </button>
        </div>
        <div className="nrw-panel nrw-window">
          <div className="nrw-row">
            <button
              className="nei-btn"
              disabled={maps.length < 2}
              onClick={() => stepMap(-1)}
            >
              &lt;
            </button>
            <div className="nrw-band">
              {circuitView ? (
                <span className="nrw-text nrw-title">{GT_CIRCUIT_MAP}</span>
              ) : activeMap ? (
                <button type="button" className="nrw-text nrw-title recipe-map-title"
                  title="查看该分类的全部配方" onClick={() => browseAllInRecipeMap(activeMap)}>
                  {mapLabel(activeMap)}
                </button>
              ) : (
                <span className="nrw-text nrw-title">
                  {loading ? "加载中…" : "没有配方"}
                </span>
              )}
            </div>
            <button
              className="nei-btn"
              disabled={maps.length < 2}
              onClick={() => stepMap(1)}
            >
              &gt;
            </button>
          </div>
          <div className="nrw-row nrw-pagination">
            <button className="nei-btn" disabled={pageCount < 2} onClick={() => turn(-1)}>
              &lt;
            </button>
            {!circuitView && <button
              className="nei-btn"
              aria-label="筛选配方名称"
              aria-pressed={findOpen || !!query.query}
              data-on={findOpen || query.query ? "" : undefined}
              style={{ marginLeft: 2 }}
              onClick={() => {
                setFindOpen(!findOpen);
                if (findOpen) patchBrowserQuery({ query: "" });
                else requestAnimationFrame(() => findRef.current?.focus());
              }}
            >
              <Search size={12} aria-hidden />
            </button>}
            {!circuitView && (findOpen || query.query) && (
              <label className="nrw-find">
                <input
                  ref={findRef}
                  value={query.query}
                  onChange={(e) => patchBrowserQuery({ query: e.target.value })}
                  aria-label="筛选配方名称"
                  placeholder="按名称筛选…"
                />
              </label>
            )}
            <div className="nrw-band">
              <span className="nrw-text">
                {circuitView ? "第 1/1 页" : <>
                  Page {Math.min(visiblePage + 1, pageCount)}/{pageCount}
                </>}
              </span>
            </div>
            <button className="nei-btn" disabled={pageCount < 2} onClick={() => turn(1)}>
              &gt;
            </button>
          </div>
          <div className="nrw-body">
            <div className="nrw-machines" aria-label="适用机器">
              {(circuitView || loot || worldgen || toolMaterialView ? [] : cropMap ? [cropBreedingTab.icon] : answer.catalysts).map((r) => cropMap ? (
                <span key={r.id} className="nrw-catalyst nrw-art" {...machineHover(r)}>
                  <ResourceArt resource={r} />
                </span>
              ) : (
                <button
                  className="nrw-catalyst"
                  key={slotKey(r)}
                  aria-label={resourceLabel(r)}
                  {...machineHover(r)}
                  onClick={() => browseWithinRecipeBrowser(r, "recipes")}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    browseWithinRecipeBrowser(r, "uses");
                  }}
                >
                  <span className="nrw-art">
                    <ResourceArt resource={r} />
                  </span>
                </button>
              ))}
            </div>
            <div
              ref={pageRef}
              className="nrw-page"
              style={{ "--recipe-reference-width": `${recipeGridWidth(columns)}px` } as CSSProperties}
              data-overflow=""
              onWheel={(e) => {
                if ((e.target as HTMLElement).closest(".nowheel")) return;
                const el = e.currentTarget;
                if (el.scrollHeight > el.clientHeight + 1) return;
                const now = performance.now();
                if (Math.abs(e.deltaY) > 30 && now - wheelRef.current > 140) {
                  wheelRef.current = now;
                  turn(e.deltaY > 0 ? 1 : -1);
                }
              }}
            >
              {circuitView ? (
                <CircuitDiagram handlers={handlers} />
              ) : toolMaterialView ? (
                <ToolMaterialResults row={toolMaterials[visiblePage]} handlers={handlers} />
              ) : loot ? (
                <LootResults handlers={handlers} rows={loot.rows.slice(visiblePage * lootSize, (visiblePage + 1) * lootSize)} />
              ) : worldgen ? (
                <WorldgenResults key={worldgen.rows[visiblePage]?.row.id ?? worldgen.id}
                  page={worldgen.rows[visiblePage]} handlers={handlers} />
              ) : breedingPreview ? (
                <CropBreedingResults handlers={handlers}
                  recipes={breedingResults.slice(query.page * PAGE_SIZE, (query.page + 1) * PAGE_SIZE)} />
              ) : alternateSeedView ? (
                alternateSeedResults.length ? <AlternateSeedResults handlers={handlers}
                  recipes={alternateSeedResults.slice(visiblePage * alternatePageSize, (visiblePage + 1) * alternatePageSize)} />
                  : <div className="nrw-empty">没有匹配的配方</div>
              ) : poolView ? (
                <CropPoolResults handlers={handlers} rows={pools.slice(query.page * PAGE_SIZE, (query.page + 1) * PAGE_SIZE)} />
              ) : harvestView ? (
                <CropHarvestResults handlers={handlers} rows={harvests.slice(query.page * PAGE_SIZE, (query.page + 1) * PAGE_SIZE)} />
              ) : error ? (
                <div className="nrw-empty">
                  <span>
                    {error}
                    <button onClick={() => setRetry((n) => n + 1)}>重试</button>
                  </span>
                </div>
              ) : loading ? (
                <div className="nrw-empty">读取本地配方…</div>
              ) : answer.recipes.length ? (
                <div
                  className="nrw-grid"
                  style={{
                    gridTemplateColumns: `repeat(${columns}, 260px)`,
                    gridAutoRows: "auto",
                    alignItems: "start",
                  }}
                >
                  {answer.recipes.map((r) => (
                    <RecipeCard
                      key={r.id}
                      recipe={r}
                      rateView={rateView}
                      handlers={handlers}
                      inputVariants={inputVariants}
                      chooseLabel={patternTarget ? "登记此合成样板" : undefined}
                      hatchIssue={selectionData ? hatchRecipeIssue(selectionData, r) : undefined}
                      hideCraft={!!patternTarget}
                      craftingStation={craftingStation}
                      onChoose={
                        patternTarget
                          ? (recipe) => {
                              const error = patternTarget(recipe);
                              if (error) setSelectionError(error);
                              else closeRecipeBrowser();
                            }
                          : machineTarget
                            ? chooseForMachine
                            : undefined
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="nrw-empty">没有匹配的配方</div>
              )}
            </div>
          </div>
          {selectionError && (
            <p className="nei-note" role="status">
              {selectionError}
            </p>
          )}
          <div className="nrw-foot">
            <button
              className="nei-btn"
              title="后退"
              disabled={!back.length}
              onClick={() => navigateBrowser("back")}
            >
              <ChevronLeft size={14} aria-hidden />
            </button>
            <button
              className="nei-btn"
              title="前进"
              disabled={!forward.length}
              onClick={() => navigateBrowser("forward")}
            >
              <ChevronRight size={14} aria-hidden />
            </button>
            <div className="nrw-seg">
              {RATE_CHOICES.map(([view, label]) => (
                <button
                  className="nei-btn"
                  key={view}
                  aria-pressed={rateView === view}
                  data-gold={view === "eu" ? "" : undefined}
                  onClick={() => setRateView(view)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="nrw-tier" data-machine-tier={!machineTarget || machineTarget.maxTier ? "" : undefined}>
              {(!machineTarget || machineTarget.maxTier) && (
                <button type="button" className="nei-btn nrw-tier-hide" aria-pressed={!!query.exactTier}
                  disabled={query.maxTier === "all"}
                  title={query.maxTier === "all" ? "请先选择电压等级" : query.exactTier ? "显示所选电压及以下配方" : "仅显示所选电压等级的配方"}
                  onClick={() => patchBrowserQuery({ exactTier: !query.exactTier })}>
                  {query.exactTier ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              )}
              <ModPick
                value={query.maxTier}
                options={machineTarget?.maxTier ? [{ value: machineTarget.maxTier, label: machineTarget.maxTier }] : [
                  { value: "all", label: "所有级别" },
                  ...TIERS.map((t) => ({ value: t, label: t })),
                ]}
                onChange={(maxTier) => patchBrowserQuery({ maxTier })}
                label="最高电压等级"
              />
            </div>
          </div>
        </div>
        <div className="recipe-stencil-wrapper">
          <div className="nrw-panel nrw-stencil">
            <div data-resource-filter-drop="" onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, "takes")}>
              {side("takes")}
            </div>
            <button
              className="nrw-swap"
              title="交换输入输出"
              onClick={() =>
                patchBrowserQuery({
                  clauses: query.clauses.map((c) => ({
                    ...c,
                    role: c.role === "takes" ? "makes" : "takes",
                  })),
                  takesOp: query.makesOp,
                  makesOp: query.takesOp,
                })
              }
            >
              <ProgressArrow className="nrw-swap-rest" />
              <ArrowLeftRight className="nrw-swap-hover" size={24} aria-hidden />
            </button>
            <div data-resource-filter-drop="" onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, "makes")}>
              {side("makes")}
            </div>
          </div>
          {picker && (
            <ResourcePicker
              role={picker}
              onPick={(r) => addClause(r, picker)}
              onClose={() => setPicker(undefined)}
            />
          )}
        </div>
      </section>
      </div>
      {menu && (
        <ChromeMenu
          label="物品操作"
          anchor={menu.anchor}
          onClose={() => setMenu(undefined)}
          entries={[
            { label: "查看配方", onSelect: () => browse(menu.resource, "recipes") },
            { label: "查看用途", onSelect: () => browse(menu.resource, "uses") },
            { label: "收藏物品", onSelect: () => setBookmark(menu.resource, undefined, undefined, false) },
            { label: "加入输入条件", onSelect: () => addClause(menu.resource, "takes") },
            { label: "加入输出条件", onSelect: () => addClause(menu.resource, "makes") },
          ]}
        />
      )}
      {machineTip && !picker && !menu && <McFloatingTip
        lines={itemTipLines({ ...machineTip.resource, name: resourceLabel(machineTip.resource) })}
        x={machineTip.x} y={machineTip.y} />}
    </div>,
    document.body,
  );
}

function ProgressArrow({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 22 15"
      width="33"
      height="22"
      className={className}
      fill="currentColor"
    >
      <path d="M0 5h13V0l9 7.5-9 7.5v-5H0z" />
    </svg>
  );
}

// The window follows the browser store; a card moving on the board must not redraw its pages.
export const RecipeBrowser = memo(RecipeBrowserInner);
