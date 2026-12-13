import { isSteamBufferSlot, steamBufferCapacity, STEAM_HATCH } from "../steam-buffer";
import { structureCells, distillationOutputLevels } from "./spatial";
import { usableHatch } from "./hatch-data";
import { constructionHatchParts, machineHatchPartCounts } from "./construction";
import type { HatchRole } from "./hatch-data";
import type { MachineNode } from "../MachineCard";
import { machinePorts, machineSlotKey, GIANT_OUTPUT_CAPACITY, type MachineRecipeState } from "../machine-recipes";
import { recipeVirtualCircuit, suppliesVirtualCircuit } from "../virtual-circuit";
import { isLiquidAir, LIQUID_AIR_INPUT_CAPACITY } from "../liquid-air-hatch";
import type { Recipe } from "../../../recipes/types";
type Data=MachineNode["data"];
const cache=new WeakMap<object,Map<string,number[]|undefined>>();
export function materialHatchLimits(data: Data, role: HatchRole): number[] | undefined {
  if (!data.machineItemId || data.pendingConstruction || !data.installedStructure && !data.spatialBuild) return;
  const identity=machineHatchPartCounts(data) ?? (data.spatialBuild ? data.paidParts ?? data.installedStructure ?? data.spatialBuild : data.installedStructure!);
  const key=data.machineItemId+":"+role;
  let byRole=cache.get(identity);
  if(!byRole){byRole=new Map();cache.set(identity,byRole);}
  if(byRole.has(key)) return byRole.get(key);
  const parts=constructionHatchParts(data.machineItemId,data.installedStructure,machineHatchPartCounts(data),data.constructionQuantities);
  // A known machine with no installed material hatches has zero slots,
  // not an unknown/unlimited layout. Machines with built-in IO remain unknown.
  const material = ({ hatch }: { hatch: { role: HatchRole; slots: number } }) =>
    hatch.slots > 0 && ["itemInput","itemOutput","fluidInput","fluidOutput"].includes(hatch.role);
  const limits=(parts.some(material) || constructionHatchParts(data.machineItemId).some(material))
    ? parts.filter(({hatch})=>hatch.role===role && hatch.id!==STEAM_HATCH).flatMap(({hatch,count})=>
      Array.from({length: Math.min(20000,hatch.slots*count)},()=>hatch.capacity)).sort((a,b)=>b-a)
    : undefined;
  byRole.set(key,limits);
  return limits;
}
type Limits = MachineRecipeState["hatchLimits"];
type CachedLimits = {
  copies: number | undefined;
  spatial: Data["spatialBuild"];
  installed: Data["installedStructure"];
  paid: Data["paidParts"];
  pending: Data["pendingConstruction"];
  value: Limits;
};
const recipeLimits = new WeakMap<MachineRecipeState["recipe"], WeakMap<object, Map<string, CachedLimits>>>();
const serializedLimits = new WeakMap<NonNullable<Limits>, string>();
function limitsSignature(limits: Limits) {
  if (!limits) return undefined;
  let value = serializedLimits.get(limits);
  if (value === undefined) {
    value = JSON.stringify(limits);
    serializedLimits.set(limits, value);
  }
  return value;
}
function calculateHatchRecipeLimits(data: Data, state: MachineRecipeState): Limits {
  const limits: NonNullable<MachineRecipeState["hatchLimits"]>={inputs:{},outputs:{}};
  let known=false;
  for(const side of ["inputs","outputs"] as const) for(const kind of ["item","fluid"] as const){
    const role=(kind+(side==="inputs"?"Input":"Output")) as HatchRole;
    const slots=materialHatchLimits(data,role);
    if(!slots) continue;
    known=true;
    const ports=recipeHatchPorts(data,state.recipe,side,kind,state.virtualCircuit);
    // Steam fuel has its own dedicated tank and is kept separate from generic fluid slots.
    const regular=ports.filter(port=>!(side==="inputs" && isSteamBufferSlot(state.recipe,port))).sort((a,b)=>b.amount-a.amount);
    const levels=side==="outputs" && kind==="fluid" ? distillationOutputLevels(data,state.recipe.outputs) : undefined;
    if(levels && data.spatialBuild) {
      const capacityByLevel = new Map<number, number>();
      for (const cell of structureCells(data.machineItemId,data.spatialBuild)) {
        const hatch = usableHatch(data.spatialBuild.cells[cell.key]);
        if (hatch?.role === "fluidOutput") capacityByLevel.set(cell.y + 1,
          (capacityByLevel.get(cell.y + 1) ?? 0) + hatch.capacity * hatch.slots);
      }
      for(const port of regular) limits[side][machineSlotKey(port)] = capacityByLevel.get(levels.get(port.id) ?? -1) ?? 0;
      continue;
    }
    const remaining=[...slots];
    if(side==="inputs" && ports.some(port=>isSteamBufferSlot(state.recipe,port))) {
      for(const port of ports.filter(port=>isSteamBufferSlot(state.recipe,port)))
        limits[side][machineSlotKey(port)]=steamBufferCapacity(data);
    }
    for(const port of regular) limits[side][machineSlotKey(port)]=remaining.shift()??0;
    // A selected recipe has one logical buffer per resource; additional physical slots
    // contribute to that buffer instead of being silently discarded.
    let index=0;
    for(const capacity of remaining) {
      if(!regular.length) break;
      const key=machineSlotKey(regular[index++%regular.length]);
      limits[side][key]=Math.min(Number.MAX_SAFE_INTEGER,limits[side][key]+capacity);
    }
  }
  return known ? limits : undefined;
}
export function bindHatchRecipeLimits(data: Data, state: MachineRecipeState): MachineRecipeState {
  const identity = data.spatialBuild ?? data.installedStructure;
  let next: Limits;
  if (!identity || !data.machineItemId || data.pendingConstruction) {
    next = undefined;
  } else {
    let structures = recipeLimits.get(state.recipe);
    if (!structures) recipeLimits.set(state.recipe, structures = new WeakMap());
    let variants = structures.get(identity);
    if (!variants) structures.set(identity, variants = new Map());
    const variant = data.machineItemId + ":" + String(circuitFor(data,state.recipe,state.virtualCircuit) ?? 0);
    let cached = variants.get(variant);
    if (!cached || cached.spatial !== data.spatialBuild || cached.installed !== data.installedStructure ||
        cached.paid !== data.paidParts || cached.copies !== data.aePatterns?.copies || cached.pending !== data.pendingConstruction) {
      cached = { copies: data.aePatterns?.copies, spatial: data.spatialBuild, installed: data.installedStructure, paid: data.paidParts,
        pending: data.pendingConstruction, value: calculateHatchRecipeLimits(data, state) };
      variants.set(variant, cached);
    }
    next = cached.value;
  }
  return state.hatchLimits === next || limitsSignature(state.hatchLimits) === limitsSignature(next)
    ? state : { ...state, hatchLimits: next };
}

type MaterialKind = "item" | "fluid";
type MaterialSide = "inputs" | "outputs";
const roleLabel = { itemInput: "物品输入", itemOutput: "物品输出", fluidInput: "流体输入", fluidOutput: "流体输出" } as const;
type MaterialRole = keyof typeof roleLabel;
function circuitFor(data: Data, recipe: Recipe, circuit?: number) {
  return data.automatic ? circuit ?? data.virtualCircuit :
    recipeVirtualCircuit(data.machineItemId ?? "", recipe, circuit ?? data.virtualCircuit);
}
function recipeHatchPorts(data: Data, recipe: Recipe, side: MaterialSide, kind: MaterialKind, circuit?: number) {
  const value = circuitFor(data,recipe,circuit);
  return machinePorts(recipe[side]).filter(port => port.kind === kind &&
    !(side === "inputs" && suppliesVirtualCircuit(value,port)));
}
export type HatchRecipeIssue = {
  message: string;
  rows: { label: string; available: number; required: number }[];
  capacities: { label: string; name: string; available: number; required: number; unit: string }[];
};
const issueCache = new WeakMap<Recipe, WeakMap<object, Map<string, HatchRecipeIssue | undefined>>>();

/** Check static physical capacity, not present inventory or visible card rows.
 * Each machine's spatial cells include its own occurrence of every shared hatch,
 * therefore a shared hatch counts once for every member entitled to use it. */
export function hatchRecipeIssue(data: Data, recipe: Recipe, state?: MachineRecipeState): HatchRecipeIssue | undefined {
  const identity = data.spatialBuild ?? data.installedStructure;
  if (!identity || data.pendingConstruction || !data.machineItemId) return;
  let structures = issueCache.get(recipe);
  if (!structures) issueCache.set(recipe, structures = new WeakMap());
  let variants = structures.get(identity);
  if (!variants) structures.set(identity, variants = new Map());
  const circuit = circuitFor(data,recipe,state?.virtualCircuit);
  const key = [data.machineItemId,data.aePatterns?.copies,circuit,data.automatic ? 1 : 0,data.liquidAirHatch ? 1 : 0,
    ...(state?.giantOutputs ?? [])].join("|");
  if (variants.has(key)) return variants.get(key);
  const rows: HatchRecipeIssue["rows"] = [], capacities: HatchRecipeIssue["capacities"] = [];
  let message = "";
  for (const side of ["inputs","outputs"] as const) for (const kind of ["item","fluid"] as const) {
    const role = (kind + (side === "inputs" ? "Input" : "Output")) as MaterialRole;
    const slots = materialHatchLimits(data,role);
    if (!slots) continue;
    const ports = recipeHatchPorts(data,recipe,side,kind,state?.virtualCircuit)
      .filter(port => !(side === "inputs" && isSteamBufferSlot(recipe,port)))
      .sort((a,b) => b.amount-a.amount);
    const label = roleLabel[role];
    rows.push({ label: label+"槽", available: slots.length, required: ports.length });
    if (slots.length < ports.length && !message) message = label+"槽不足";
    const levels = side === "outputs" && kind === "fluid" ? distillationOutputLevels(data,recipe.outputs) : undefined;
    const byLevel = new Map<number,number[]>();
    if (levels && data.spatialBuild) for (const cell of structureCells(data.machineItemId,data.spatialBuild)) {
      const hatch = usableHatch(data.spatialBuild.cells[cell.key]);
      if (hatch?.role !== "fluidOutput") continue;
      const layer = cell.y+1, pool = byLevel.get(layer) ?? [];
      for (let n=0;n<hatch.slots;n++) pool.push(hatch.capacity);
      byLevel.set(layer,pool);
    }
    if (levels) for (const pool of byLevel.values()) pool.sort((a,b)=>b-a);
    for (const [index,port] of ports.entries()) {
      let available = levels ? byLevel.get(levels.get(port.id) ?? -1)?.shift() ?? 0 : slots[index] ?? 0;
      // Dedicated upgrades enlarge an existing logical slot, never create a missing hatch.
      if (available && side==="inputs" && data.liquidAirHatch && isLiquidAir(port)) available=Math.max(available,LIQUID_AIR_INPUT_CAPACITY);
      if (available && side==="outputs" && kind==="fluid" && state?.giantOutputs?.includes(machineSlotKey(port)))
        available=Math.max(available,GIANT_OUTPUT_CAPACITY);
      if (available >= port.amount) continue;
      if (!message) message = label+(available ? "容量不足" : "槽不足");
      capacities.push({ label, name: port.translatedName ?? port.displayName ?? port.id,
        available, required: port.amount, unit: kind==="fluid" ? "L" : "个" });
    }
  }
  const result = message ? {message,rows,capacities} : undefined;
  if (variants.size >= 64) variants.clear();
  variants.set(key,result);
  return result;
}
export function hatchRecipeIssueText(issue: HatchRecipeIssue) {
  const counts = issue.rows.filter(row=>row.available<row.required)
    .map(row=>`${row.label} ${row.available}/${row.required}`);
  const amounts = issue.capacities.map(row=>`${row.label} ${row.name} ${row.available.toLocaleString()}/${row.required.toLocaleString()}${row.unit}`);
  return `${issue.message}：${[...counts,...amounts].join("；")}。请增加或升级对应仓室。`;
}
