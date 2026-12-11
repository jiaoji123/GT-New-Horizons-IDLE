import { isSteamBufferSlot, steamBufferCapacity, STEAM_HATCH } from "../steam-buffer";
import { structureCells, distillationOutputLevels } from "./spatial";
import { usableHatch } from "./hatch-data";
import { constructionHatchParts } from "./construction";
import type { HatchRole } from "./hatch-data";
import type { MachineNode } from "../MachineCard";
import { machinePorts, machineSlotKey, type MachineRecipeState } from "../machine-recipes";
import { isConfigurationCircuit } from "../virtual-circuit";
type Data=MachineNode["data"];
const cache=new WeakMap<object,Map<string,number[]|undefined>>();
export function materialHatchLimits(data: Data, role: HatchRole): number[] | undefined {
  if (!data.machineItemId || data.pendingConstruction || !data.installedStructure && !data.spatialBuild) return;
  const identity=data.spatialBuild ? data.paidParts ?? data.installedStructure ?? data.spatialBuild : data.installedStructure!;
  const key=data.machineItemId+":"+role;
  let byRole=cache.get(identity);
  if(!byRole){byRole=new Map();cache.set(identity,byRole);}
  if(byRole.has(key)) return byRole.get(key);
  const parts=constructionHatchParts(data.machineItemId,data.installedStructure,data.spatialBuild ? data.paidParts : undefined);
  const limits=parts.some(({hatch})=>hatch.slots>0)
    ? parts.filter(({hatch})=>hatch.role===role && hatch.id!==STEAM_HATCH).flatMap(({hatch,count})=>
      Array.from({length: Math.min(20000,hatch.slots*count)},()=>hatch.capacity)).sort((a,b)=>b-a)
    : undefined;
  byRole.set(key,limits);
  return limits;
}
type Limits = MachineRecipeState["hatchLimits"];
type CachedLimits = {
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
    const ports=machinePorts(state.recipe[side]).filter(r=>r.kind===kind &&
      !(side==="inputs" && r.consumed===false && isConfigurationCircuit(r)));
    // Steam fuel has its own dedicated tank and is kept separate from generic fluid slots.
    const regular=ports.filter(port=>!(side==="inputs" && isSteamBufferSlot(state.recipe,port)));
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
    let cached = variants.get(data.machineItemId);
    if (!cached || cached.spatial !== data.spatialBuild || cached.installed !== data.installedStructure ||
        cached.paid !== data.paidParts || cached.pending !== data.pendingConstruction) {
      cached = { spatial: data.spatialBuild, installed: data.installedStructure, paid: data.paidParts,
        pending: data.pendingConstruction, value: calculateHatchRecipeLimits(data, state) };
      variants.set(data.machineItemId, cached);
    }
    next = cached.value;
  }
  return state.hatchLimits === next || limitsSignature(state.hatchLimits) === limitsSignature(next)
    ? state : { ...state, hatchLimits: next };
}
