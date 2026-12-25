import { createPlant } from "../../agriculture/plant-core";
import { createIndustrialFarm, farmStructureCapacityError, farmPower, FARM_UNITS, INDUSTRIAL_FARM_ITEM } from "../../agriculture/breeding/industrial-farm";
import { hatchKind, type HatchKind } from "./shared-hatches";
import { hatchDefinition } from "./hatch-data";
import type { BoardMembership, BoardNode } from "../../board/node-types";
import type { MachineNode } from "../MachineCard";
import type { Recipe, ResourceAmount } from "../../../recipes/types";
import type { Inventory } from "../../../inventory/model";
import { EBF_ITEM } from "../../energy/model";
import { putInto } from "../../containers/chests/chest-transfer";
import { activateImportedStack } from "../imported-stack";
import { legacyRocketDynamo, constructionParts, quantityParts, hasSteamStructureTier, steamStructureTier, steamStructureChoices, replaceConstructionPart } from "./construction";
import sourceShapes from "./spatial-rule-data.json";
import { countRoles, satisfiesCounts, type CountConstraint } from "./structure-constraints";
import nanoShapes from "./nano-forge-shapes.json";
import { orderUses } from "../../../ae/crafting/assembler";

export const NANO_FORGE = "gregtech:gt.blockmachines@357";
export const DISTILLATION_TOWER = "gregtech:gt.blockmachines@1126";
export const BRICKED_FURNACE = "gregtech:gt.blockmachines@140";
export const OPEN_SPATIAL_CONSTRUCTION = "fzgtnh:open-spatial-construction";
const SHARING_SPAN = 64;
type StructureMachine = MachineNode & BoardMembership;
function layeredOutputLevels(id: string | undefined, state: SpatialBuild) {
  if (id === DISTILLATION_TOWER) return Array.from({ length: (state.height ?? 3) - 1 }, (_, index) => index + 2);
  return sourceShape(sourceVariantId(id, state))?.outputLayers;
}

export function distillationOutputLevels(data: MachineNode["data"], outputs: readonly ResourceAmount[]) {
  if (!data.spatialBuild) return;
  const levels = layeredOutputLevels(data.machineItemId, data.spatialBuild);
  if (!levels) return;
  return new Map(outputs.filter(({ kind }) => kind === "fluid").map(({ id }, index) => [id, levels[index] ?? -1] as const));
}

export function spatialRecipeFits(data: MachineNode["data"], recipe: Recipe) {
  const structure = data.spatialBuild;
  if (!structure) return true;
  if (data.machineItemId === NANO_FORGE && structure.nanoCatalyst) {
    const required = Number(recipe.specialValue ?? recipe.metadata?.specialValue ?? 0);
    return required <= (structure.nanoTier ?? 1);
  }
  const levels = layeredOutputLevels(data.machineItemId, structure);
  return !levels || recipe.outputs.filter(({ kind }) => kind === "fluid").length <= levels.length;
}

type SourceShape = { repeatLayer?: { index: number; maximum: number }; repeatDepth?: { index: number; width: number; maximum: number }; glassCellLimit?: { glass: number; cell: number }; capacitorGlass?: { glass: number; capacitor: number }; hatchTierFromPart?: { part: number; roles: number[]; min: number; firstTier: number; lastUncapped?: boolean }; uniformMaterialRoles?: number[]; uniformHatchFamilyRole?: number; tierMaterials?: Record<string, string>; layers:string[][]; zones:Record<string,number[]>; fixed:Record<string,number>; upright?: boolean; horizontal?: boolean; singleExoticEnergy?: boolean; minEnergyTier?: number; glassEnergy?: { role: number; limitEnergyTier?: boolean; laserSourceRole?: number }; exclusiveMarkers?: string[]; exclusiveRoles?: number[]; exclusiveRolePairs?: [number, number][]; shellByMarker?:Record<string,number>; constraints:[number[],number,number?][]; shareable:number[]; default:number[]; defaultMarkers?:Record<number,string|string[]>; defaultStructureTier?:number; structureLabels?: string[]; structureControl?:"height"|"layers"|"rings"|"length"; outputLayers?:number[]; requiredAlternatives?:[number[],number][]; machineCasingRole?:number; zoneConstraints?: (CountConstraint & { markers: string[] })[] };
const sourceEntries = sourceShapes as unknown as Record<string, SourceShape | { alias: string }>;
const sourceDefinitions: Readonly<Record<string, SourceShape>> = Object.fromEntries(
  Object.entries(sourceEntries).flatMap(([id, entry]) => {
    const shape = "alias" in entry ? sourceEntries[entry.alias] : entry;
    if (!shape || !("layers" in shape)) return [];
    const entries: Array<readonly [string, SourceShape]> = [[id, shape]];
    if (shape.repeatLayer) {
      const minimum = shape.defaultStructureTier ?? 1;
      const { index, maximum } = shape.repeatLayer;
      for (let tier = minimum + 1; tier <= maximum; tier++) {
        const layers = [...shape.layers];
        layers.splice(index, 0, ...Array.from({ length: tier - minimum }, () => layers[index]));
        entries.push([id + "#" + tier, { ...shape, layers }]);
      }
    }
    if (shape.repeatDepth) {
      const minimum = shape.defaultStructureTier ?? 1;
      const { index, width, maximum } = shape.repeatDepth;
      for (let tier = minimum + 1; tier <= maximum; tier++) {
        const layers = shape.layers.map(layer => {
          const segment = layer.slice(index, index + width);
          const repeated = Array.from({ length: tier - minimum }, () => segment).flat();
          return [...layer.slice(0, index), ...repeated, ...layer.slice(index)];
        });
        entries.push([id + "#" + tier, { ...shape, layers }]);
      }
    }
    return entries;
  }),
);
export const CLEANROOM = "gregtech:gt.blockmachines@1172";
const roomWidths = 13;
const roomHeights = 12;
const roomTiers = roomWidths * roomWidths * roomHeights;

export function cleanroomDimensions(tier: number) {
  const offset = tier - 1;
  return {
    width: 3 + Math.floor(offset / (roomWidths * roomHeights)),
    depth: 3 + Math.floor(offset / roomHeights) % roomWidths,
    height: 4 + offset % roomHeights,
  };
}

export function cleanroomTier({ width, depth, height }: ReturnType<typeof cleanroomDimensions>) {
  return 1 + (width - 3) * roomWidths * roomHeights + (depth - 3) * roomHeights + height - 4;
}

const cleanroomShapes = new Map<string, SourceShape>();
function sourceShape(id: string): SourceShape | undefined {
  const registered = sourceDefinitions[id];
  if (registered || !id.startsWith(CLEANROOM + "#")) return registered;
  const cached = cleanroomShapes.get(id);
  if (cached) return cached;
  const tier = Number(id.slice(CLEANROOM.length + 1));
  if (!Number.isInteger(tier) || tier < 2 || tier > roomTiers) return undefined;
  const base = sourceDefinitions[CLEANROOM];
  if (!base) return undefined;
  const { width, depth, height } = cleanroomDimensions(tier);
  let shell = 0;
  const layers = Array.from({ length: height }, (_, y) =>
    Array.from({ length: depth }, (_, z) =>
      Array.from({ length: width }, (_, x) => {
        const xEdge = x === 0 || x === width - 1;
        const zEdge = z === 0 || z === depth - 1;
        if (y === height - 1 && !xEdge && !zEdge) {
          return x === Math.floor(width / 2) && z === Math.floor(depth / 2) ? "~" : "F";
        }
        if (y === 0 || y === height - 1 || (xEdge && zEdge)) {
          shell++;
          return "S";
        }
        if (xEdge || zEdge) {
          shell++;
          return "W";
        }
        return " ";
      }).join("")
    )
  );
  const constraints: SourceShape["constraints"] = [
    [[0], 20], [[2], 1, 1], [[3], 1, 1], [[2, 3, 4, 5, 6], 0, Math.floor((31 * shell - 1) / 100)],
  ];
  const shape = { ...base, layers, constraints };
  if (cleanroomShapes.size >= 32) {
    const oldest = cleanroomShapes.keys().next().value;
    if (oldest !== undefined) cleanroomShapes.delete(oldest);
  }
  cleanroomShapes.set(id, shape);
  return shape;
}

export const MACERATION_ARRAY="gregtech:gt.blockmachines@15539";
export const MACERATION_UPGRADE="miscutils:mu-metaitem.01@32152";
const structureLevels = new Map<string, number[]>();
for (const key of Object.keys(sourceDefinitions)) {
  const [id, tier] = key.split("#");
  if (!tier) continue;
  const levels = structureLevels.get(id) ?? [defaultSpatialStructureTier(id)];
  levels.push(Number(tier));
  structureLevels.set(id, levels);
}
if (sourceDefinitions[CLEANROOM]) structureLevels.set(CLEANROOM, Array.from({ length: roomTiers }, (_, index) => index + 1));
for (const levels of structureLevels.values()) levels.sort((a, b) => a - b);
export function spatialStructureLevels(id?: string) { return structureLevels.get(id ?? "") ?? []; }
export function defaultSpatialStructureTier(id?: string) { return sourceDefinitions[id ?? ""]?.defaultStructureTier ?? 1; }
export function spatialStructureControlLabel(id?: string) {
  if (id === CLEANROOM) return "房间尺寸";
  const def = sourceDefinitions[id ?? ""];
  if (def?.structureControl === "height") return "结构高度";
  if (def?.structureControl === "layers") return "塔段数量";
  if (def?.structureControl === "rings") return "反射镜环数";
  if (def?.structureControl === "length") return "结构长度";
  if (def?.structureLabels) return "结构版本";
  return def?.defaultStructureTier ? "结构长度" : "结构等级";
}
export function spatialStructureValueLabel(id: string | undefined, value: number) {
  if (id === CLEANROOM) {
    const { width, depth, height } = cleanroomDimensions(value);
    return `${width}×${depth}×${height}`;
  }
  const def = sourceDefinitions[id ?? ""];
  const label = def?.structureLabels?.[value - 1];
  if (label) return label;
  if (def?.structureControl === "height") return `${value} 层`;
  if (def?.structureControl === "rings") return `${value} 环`;
  return def?.defaultStructureTier ? `${value} 段` : `T${value}`;
}
function sourceVariantId(id: string | undefined, state?: Pick<SpatialBuild, "structureTier">) {
  const tier = state?.structureTier;
  return tier !== undefined && tier !== defaultSpatialStructureTier(id) ? `${id}#${tier}` : id ?? "";
}
export function spatialTierChoices(id: string | undefined, state?: Pick<SpatialBuild, "steamTier" | "structureTier">) {
  return {
    ...(hasSteamStructureTier(id) ? steamStructureChoices(id, state?.steamTier ?? 1) : {}),
    ...sourceShape(sourceVariantId(id, state))?.tierMaterials,
  };
}
export const supportsSpatialBuild = (id?: string) => id === BRICKED_FURNACE || id === EBF_ITEM || id === DISTILLATION_TOWER || id === NANO_FORGE || !!sourceDefinitions[id??""];
export type StructureCell = { x: number; y: number; z: number; key: string; part: number; zone?: "top" | "bottom" | "tower-base" | "tower-output" | "nano-port" | "nano-t4-port" | `source:${string}` };
export type SpatialVector = [number, number, number];
export type SpatialPose = { offset: SpatialVector; turns: SpatialVector };
export type SpatialBuild = { cells: Record<string, string>; group?: string; column?: number; roles?: Record<string, number>; pose?: SpatialPose; brickLayout?: 2; height?: number; nanoTier?: number; steamTier?: number; structureTier?: number; tierUpgradePaid?: boolean; nanoCatalyst?: boolean; lava?: string[] };
export type SpatialAction =
  | { kind: "shared-site-edits"; edits: import("./shared-site-editor").SharedSiteEdit[] }
  | { kind: "place"; key: string; itemId: string }
  | { kind: "fill"; choices: Record<string, string>; part?: number }
  | { kind: "change-site"; key: string; part: number; itemId: string }
  | { kind: "replace-farm-sites"; changes: (Extract<SpatialAction, { kind: "change-site" }> & { from: number })[] }
  | { kind: "upgrade-shared-coils"; itemId: string }
  | { kind: "cavity"; key: string; fill: boolean }
  | { kind: "nano-tier"; tier: number }
  | { kind: "steam-tier"; tier: number }
  | { kind: "structure-tier"; tier: number }
  | { kind: "height"; height: number }
  | { kind: "pose"; pose: SpatialPose }
  | { kind: "swap-sites"; first: string; second: string };

const shapes = {
  [BRICKED_FURNACE]: [["ccc", "ccc", "ccc"], ["c~c", "clc", "ccc"], ["ccc", "clc", "ccc"], ["ccc", "c-c", "ccc"]],
  [EBF_ITEM]: [["b~b", "bbb", "bbb"], ["CCC", "C-C", "CCC"], ["CCC", "C-C", "CCC"], ["fff", "fmf", "fff"]],
};
const ebfParts: Record<string, number> = { "0,0,0": 2, "0,0,1": 4, "2,0,1": 5, "0,0,2": 6, "2,0,2": 7, "1,3,0": 3 };
const templates = Object.fromEntries(Object.entries(shapes).map(([id, layers]) => [id,
  layers.flatMap((layer, y) => layer.flatMap((row, z) => Array.from(row, (marker, x): StructureCell => {
    const key = [x, y, z].join(",");
    return { x, y, z, key, part: marker === "~" ? -1 : marker === "C" ? 1 :
      marker === "m" ? 8 : marker === "-" || marker === "l" ? -2 : ebfParts[id === EBF_ITEM ? key : ""] ?? 0,
      ...(marker === "b" ? { zone: "bottom" as const } : marker === "f" ? { zone: "top" as const } : {}) };
  }))),
]));

const towerSizes = Array.from({ length: 10 }, (_, index) => {
  const height = index + 3;
  return Array.from({ length: height * 9 }, (_, i): StructureCell => {
    const x = i % 3, y = Math.floor(i / 9), z = Math.floor(i / 3) % 3;
    const key = [x, y, z].join(",");
    if (!y) return { x, y, z, key, zone: "tower-base",
      part: [1, -1, 2, 0, 0, 0, 4, 0, 5][i] };
    if (x === 1 && z === 1) return { x, y, z, key, part: y === height - 1 ? 0 : -2 };
    return { x, y, z, key, zone: "tower-output", part: x === 0 && z === 0 ? 3 : 0 };
  });
});
const nanoSegments = [
  { rows: nanoShapes.main, offset: [4, 37, 1] },
  { rows: nanoShapes.tier2, offset: [-7, 14, 4] },
  { rows: nanoShapes.tier3, offset: [14, 26, 4] },
];
const nanoTier4 = [
  { rows: nanoShapes.tier4base, offset: [20, 33, 0] },
  { rows: nanoShapes.tier4render, offset: [20, 50, 0] },
];
const nanoMaterialRoles: Record<string, number> = {
  "~": -1, F: 0, C: 1, A: 7, J: 8, K: 9, M: 10, N: 11,
  O: 12, P: 13, Q: 14, V: 15, R: 16, X: 17, Y: 1,
};
const nanoSizes = Array.from({ length: 4 }, (_, level) => {
  const tier4 = level === 3;
  const cells = new Map<string, StructureCell>();
  let port = 0;
  for (const { rows, offset } of tier4 ? nanoTier4 : nanoSegments.slice(0, level + 1)) {
    rows.forEach((layer, depth) => layer.forEach((row, vertical) => Array.from(row).forEach((symbol, column) => {
      if (symbol === " ") return;
      const x = column - offset[0] + 1, y = offset[1] - vertical, z = depth - offset[2];
      const key = [x, y, z].join(",");
      const part = symbol === "B" ? [2, 3, 4, 6][port++] ?? 1 :
        symbol === "V" ? [2, 4, 6][port++] ?? 15 : nanoMaterialRoles[symbol];
      const zone = symbol === "B" ? "nano-port" : symbol === "V" ? "nano-t4-port" : undefined;
      cells.set(key, { key, x, y, z, part, zone });
    })));
  }
  return [...cells.values()];
});
const nanoCatalysts = [4010, 4129, 4581, 4143].map((meta) => `gregtech:gt.metaitem.03@${meta}`);
export const nanoCatalyst = (state: SpatialBuild) => nanoCatalysts[(state.nanoTier ?? 1) - 1];
const brickLavaSites = ["1,1,1", "1,2,1"];
const validNanoTier = (tier: number) => Number.isInteger(tier) && tier >= 1 && tier <= nanoSizes.length;
const validTowerHeight = (height: number) => Number.isInteger(height) && height >= 3 && height <= 12;
const sourceTemplates = new Map<string, StructureCell[]>();
const cleanroomTemplates = new Map<string, StructureCell[]>();
function sourceTemplate(id: string) {
  const variableRoom = id.startsWith(CLEANROOM + "#");
  const templates = variableRoom ? cleanroomTemplates : sourceTemplates;
  const cached = templates.get(id);
  if (cached) return cached;
  const def = sourceShape(id);
  if (!def) return [];
  const cells: StructureCell[] = [];
  def.layers.forEach((layer, y) => layer.forEach((row, z) => {
    for (let x = 0; x < row.length; x++) {
      const marker = row[x];
      if (marker === " ") continue;
      cells.push({
        x, y, z, key: [x, y, z].join(","),
        part: marker === "~" ? -1 : marker === "-" ? -2 : def.fixed[marker] ?? def.shellByMarker?.[marker] ?? 0,
        ...(def.zones[marker] ? { zone: `source:${id}:${marker}` as const } : {}),
      });
    }
  }));
  for (const [index, role] of def.default.entries()) {
    const markers = def.defaultMarkers?.[role];
    const marker = Array.isArray(markers) ? markers[def.default.slice(0, index).filter(value => value === role).length] : markers;
    const cell = cells.find(entry => {
      if (!entry.zone) return false;
      const zone = entry.zone.slice(-1);
      return (!marker || marker === zone) && entry.part === (def.shellByMarker?.[zone] ?? 0) && def.zones[zone]?.includes(role);
    });
    if(cell)cell.part=role;
  }
  const controller=cells.find(cell=>cell.part===-1);
  // The existing pose transform rotates around [1,0,0]; normalize to the controller.
  const template = controller ? cells.map(cell => {
    const x = cell.x - controller.x + 1, y = cell.y - controller.y, z = cell.z - controller.z;
    return { ...cell, x, y, z, key: [x, y, z].join(",") };
  }) : cells;
  if (variableRoom && templates.size >= 12) {
    const oldest = templates.keys().next().value;
    if (oldest !== undefined) templates.delete(oldest);
  }
  templates.set(id, template);
  return template;
}
const template = (id?: string, state?: SpatialBuild) => id === DISTILLATION_TOWER
  ? towerSizes[(state?.height ?? 3) - 3] ?? [] : id === NANO_FORGE
    ? nanoSizes[(state?.nanoTier ?? 1) - 1] ?? [] : templates[id ?? ""] ?? sourceTemplate(sourceVariantId(id,state));
const geometry = (id?: string, state?: SpatialBuild) => template(id, state).filter(({ part }) => part !== -2);
const own = (object: object, key: string) => Object.hasOwn(object, key);
export function structureCells(id?: string, state?: SpatialBuild) {
  const cells = geometry(id, state);
  return state?.roles ? cells.map((cell) => own(state.roles!, cell.key) ? { ...cell, part: state.roles![cell.key] } : cell) : cells;
}

export function roleOptions(cell: StructureCell) {
  if(cell.zone?.startsWith("source:")){const zone=cell.zone.slice(7), split=zone.lastIndexOf(":");return sourceShape(zone.slice(0,split))?.zones[zone.slice(split+1)]??[];}
  switch (cell.zone) {
    case "nano-t4-port": return [15, 2, 4, 5, 6];
    case "nano-port": return [1, 2, 3, 4, 5, 6];
    case "tower-base": return [0, 1, 2, 4, 5, 6];
    case "tower-output": return [0, 3, 4, 5];
    case "top": return [0, 3];
    case "bottom": return [0, 2, 3, 4, 5, 6, 7];
    default: return [cell.part];
  }
}
const allowsRole = (cell: StructureCell, part: number) => cell.part !== -1 && roleOptions(cell).includes(part);
function spatialConstraints(id:string|undefined,layout:StructureCell[]):CountConstraint[] {
  const variant=layout.find(cell=>cell.zone?.startsWith("source:"));
  const def=sourceShape(variant?layoutMachine(variant):id??"");
  if(def) return def.constraints.map(([roles,min,max])=>({roles,range:[min,max]}));
  if(id===DISTILLATION_TOWER){
    const height=1+Math.max(...layout.map(cell=>cell.y));
    return [{roles:[0],range:[7*height-5]},{roles:[1],range:[1]},{roles:[5],range:[1]},{roles:[4],range:[1,1]}];
  }
  if(id===NANO_FORGE){const tier4=layout.some(cell=>cell.zone==="nano-t4-port");
    return [{roles:[tier4?15:3],range:tier4?[2780]:[1,1]},{roles:[2],range:[1]},{roles:[4],range:[1]},{roles:[5,6],range:[1]}];
  }
  if(id===EBF_ITEM) return [{roles:[1],range:[16,16]},{roles:[7],range:[1]},{roles:[2,4],range:[1]},{roles:[3,5],range:[1]},{roles:[6],range:[1,1]},{roles:[8],range:[1,1]}];
  if(id===BRICKED_FURNACE) return [{roles:[0],range:[32,32]}];
  return [];
}
function validSpatialLayout(id:string|undefined, layout:StructureCell[]) {
  if(!satisfiesCounts(countRoles(layout.map(cell=>cell.part)),spatialConstraints(id,layout))) return false;
  const sourceCell = layout.find(cell => cell.zone?.startsWith("source:"));
  const definition = sourceShape(sourceCell ? layoutMachine(sourceCell) : id ?? "");
  if (definition?.exclusiveRolePairs?.some(([a, b]) =>
    layout.some(cell => cell.part === a) && layout.some(cell => cell.part === b))) return false;
  if (definition?.requiredAlternatives?.length) {
    const counts = countRoles(layout.map(cell => cell.part));
    if (!definition.requiredAlternatives.some(([roles, min]) => satisfiesCounts(counts, [{ roles, range: [min] }]))) return false;
  }
  if (definition?.zoneConstraints?.some(rule => {
    const roles = layout.filter(cell => cell.zone?.startsWith("source:") &&
      rule.markers.includes(cell.zone.slice(-1))).map(cell => cell.part);
    return !satisfiesCounts(countRoles(roles), [rule]);
  })) return false;
  if(id===DISTILLATION_TOWER){const height=1+Math.max(...layout.map(cell=>cell.y));
    return Array.from({length:height-1},(_,i)=>i+1).every(y=>layout.some(cell=>cell.y===y&&cell.part===3));
  }
  return true;
}
function layoutMachine(cell:StructureCell){
  if(cell.zone?.startsWith("source:")) return cell.zone.slice(7,cell.zone.lastIndexOf(":"));
  return cell.zone?.startsWith("nano")?NANO_FORGE:cell.zone?.startsWith("tower")?DISTILLATION_TOWER:EBF_ITEM;
}

export function replaceableRoles(layout: StructureCell[], cell: StructureCell) {
  if (!cell.zone) return [];
  if (cell.part < 0) return [];
  const valid = (next:StructureCell[])=>validSpatialLayout(layoutMachine(cell),next);
  return roleOptions(cell).filter((part) => part !== cell.part &&
    valid(layout.map((entry) => entry.key === cell.key ? { ...entry, part } : entry)));
}

/** The checklist and the 3D editor use exactly the same role/site selection.
 * Collapse equivalent positions to avoid repeatedly checking a large nano structure. */
export function spatialCasingRole(_itemId: string | undefined, cell: StructureCell) {
  if (cell.zone === "nano-t4-port") return 15;
  if (cell.zone === "nano-port") return 1;
  return cell.zone?.startsWith("source:") ? sourceShape(layoutMachine(cell))?.shellByMarker?.[cell.zone.slice(-1)] ?? 0 : 0;
}

export function spatialQuantityControls(itemId: string | undefined, layout: StructureCell[],
  shared: Readonly<Record<string,string>>, preferred?: StructureCell) {
  const tower = itemId === DISTILLATION_TOWER, nano = itemId === NANO_FORGE;
  const sourceVariant=layout.find(cell=>cell.zone?.startsWith("source:"));
  const sourceDef=sourceShape(sourceVariant?layoutMachine(sourceVariant):itemId??"");
  const candidates = new Map<string,StructureCell>(), eligibility = new Map<string,number[]>();
  const roleKey = (entry: StructureCell) => `${entry.zone}:${entry.part}:${tower ? entry.y : 0}`;
  const unshared = (entry: StructureCell) => !Object.hasOwn(shared,entry.key);
  for (const entry of layout) {
    if (!entry.zone || entry.part < 0 || !unshared(entry)) continue;
    const key = roleKey(entry);
    if (!candidates.has(key)) candidates.set(key,entry);
  }
  const eligibleRoles = (entry: StructureCell) => {
    if (!entry.zone || !unshared(entry)) return [];
    const key = roleKey(entry);
    let roles = eligibility.get(key);
    if (!roles) { roles = replaceableRoles(layout,entry); eligibility.set(key,roles); }
    return roles;
  };
  const casingRole = (entry: StructureCell) => spatialCasingRole(itemId, entry);
  const wood = itemId === INDUSTRIAL_FARM_ITEM ? 13 : -1;
  const adjustable = (role: number) => role === wood || (sourceDef ? role>0 && !Object.values(sourceDef.shellByMarker??{}).includes(role) && Object.values(sourceDef.zones).some(roles=>roles.includes(role)) &&
    constructionParts(itemId)?.[role]?.id!=="gregtech:gt.blockmachines@90" && !spatialConstraints(itemId,layout).some(c=>c.roles.length===1&&c.roles[0]===role&&c.range[0]===c.range[1]) : nano ? role >= 2 && role <= 6 && role !== 3 : tower ? role >= 1 && role !== 4 :
    itemId === EBF_ITEM && role >= 2 && role <= 7 && role !== 6);
  const targetFor = (role: number, add: boolean) => {
    const fits = (entry: StructureCell) => {
      const shell = casingRole(entry);
      if (role === wood) return add
        ? entry.part !== wood && shell === wood && eligibleRoles(entry).includes(wood)
        : entry.part === wood && eligibleRoles(entry).length > 0;
      return (add ? entry.part === shell : entry.part === role) && eligibleRoles(entry).includes(add ? role : shell);
    };
    if (preferred && fits(preferred)) return preferred;
    for (const entry of candidates.values()) if (fits(entry)) return entry;
  };
  const removalRole = (entry: StructureCell) =>
    entry.part === wood ? eligibleRoles(entry)[0] : casingRole(entry);
  return { eligibleRoles, casingRole, adjustable, targetFor, removalRole };
}

export function spatialSnapshot(node: MachineNode): SpatialBuild {
  if (node.data.spatialBuild) return node.data.spatialBuild;
  const parts = constructionParts(node.data.machineItemId) ?? [];
  const progress = node.data.pendingConstruction;
  const paid = { ...(typeof progress === "object" ? progress : node.data.paidParts) };
  const cells: SpatialBuild["cells"] = {};
  const layout = geometry(node.data.machineItemId);
  const hasItemInput = node.data.machineItemId === NANO_FORGE && Object.keys(paid).some((key) =>
    [parts[5]?.id, ...(parts[5]?.options ?? []).map(({ id }) => id)].includes(key));
  const convertible = hasItemInput ? layout.find(({ zone, part }) => zone === "nano-port" && part === 1) : undefined;
  let roles = convertible ? { [convertible.key]: 5 } : undefined;
  if(sourceDefinitions[node.data.machineItemId??""] && node.data.constructionQuantities){
    const requirements=quantityParts(node.data.machineItemId,1,undefined,node.data.constructionQuantities)??[];
    const assigned=layout.map(cell=>({...cell}));
    for(const cell of assigned)if(cell.zone?.startsWith("source:"))cell.part=sourceDefinitions[node.data.machineItemId??""].shellByMarker?.[cell.zone.slice(-1)]??0;
    for(let role=1;role<requirements.length;role++){
      let remaining=requirements[role].count-assigned.filter(cell=>cell.part===role).length;
      for(const cell of assigned)if(remaining>0&&cell.zone?.startsWith("source:")&&cell.part===(sourceDefinitions[node.data.machineItemId??""].shellByMarker?.[cell.zone.slice(-1)]??0)&&roleOptions(cell).includes(role)){cell.part=role;remaining--;}
    }
    if(validSpatialLayout(node.data.machineItemId,assigned)&&requirements.every((part,index)=>assigned.filter(cell=>cell.part===index).length===part.count))
      roles=Object.fromEntries(assigned.filter((cell,index)=>cell.part!==layout[index].part).map(cell=>[cell.key,cell.part]));
  }
  for (const cell of structureCells(node.data.machineItemId, { cells, roles })) {
    const part = parts[cell.part];
    if (!part) continue;
    const id = [part, ...(part.options ?? [])].find((entry) => (paid[entry.id] ?? 0) > 0)?.id;
    if (id) {
      cells[cell.key] = id;
      paid[id]--;
    }
  }
  return { cells, roles, ...(hasSteamStructureTier(node.data.machineItemId)?{steamTier:steamStructureTier(node.data.machineItemId,node.data.pendingConstruction,node.data.installedStructure)??1}:{}), ...(node.data.machineItemId === BRICKED_FURNACE ? { brickLayout: 2 as const } : {}) };
}

export function migrateBrickSpatialLayout(node: MachineNode): MachineNode {
  const state = node.data.spatialBuild;
  if (node.data.machineItemId !== BRICKED_FURNACE || !state || state.brickLayout !== undefined ||
      !state.cells || typeof state.cells !== "object" || Array.isArray(state.cells)) return node;
  const cells = { ...state.cells };
  // The old model put the controller one layer too low and filled the wrong cavity.
  const moves = [["1,1,0", "1,0,0"], ["1,2,1", "1,0,1"]];
  for (const [from, to] of moves) {
    if (!own(cells, from) || own(cells, to)) continue;
    cells[to] = cells[from];
    delete cells[from];
  }
  return { ...node, data: { ...node.data, spatialBuild: { ...state, cells, brickLayout: 2 } } };
}

function spatialPartError(id: string | undefined, state: SpatialBuild, layout?: StructureCell[]) {
  const source = sourceShape(sourceVariantId(id, state));
  for (const role of source?.uniformMaterialRoles ?? []) {
    const installed = (layout ?? structureCells(id, state))
      .filter(cell => cell.part === role && state.cells[cell.key])
      .map(cell => state.cells[cell.key]);
    if (new Set(installed).size > 1) return "该类部件必须使用同一型号";
  }
  if (source?.uniformHatchFamilyRole !== undefined) {
    const families = new Set<boolean>();
    for (const site of layout ?? structureCells(id, state)) {
      if (site.part !== source.uniformHatchFamilyRole) continue;
      const hatch = hatchDefinition(state.cells[site.key]);
      if (hatch) families.add(hatch.family === "能源仓");
    }
    if (families.size > 1) return "普通能源仓与异种能源仓不能混装";
  }
  if (source?.glassCellLimit) {
    const { glass, cell } = source.glassCellLimit;
    const installed = layout ?? structureCells(id, state);
    let glassTier = Infinity;
    let cellTier = -1;
    for (const site of installed) {
      const item = state.cells[site.key];
      if (!item) continue;
      if (site.part === glass) {
        const match = /^bartworks:bw_tieredglass(?:@(\d+))?$/.exec(item);
        if (match) glassTier = Math.min(glassTier, Number(match[1] ?? 0));
      } else if (site.part === cell) {
        const match = /^goodgenerator:yottafluidtankcells(?:@(\d+))?$/.exec(item);
        if (match) cellTier = Math.max(cellTier, Number(match[1] ?? 0));
      }
    }
    if (cellTier > glassTier) return "硼玻璃等级不能低于最高流体储存单元等级";
  }
  if (source?.capacitorGlass) {
    const { glass, capacitor } = source.capacitorGlass;
    const minGlass = [0, 2, 3, 4, 5, 6, 0, 1, 7, 8, 9];
    let glassTier = Infinity;
    let requiredTier = 0;
    let empty = 0;
    let filled = 0;
    for (const site of layout ?? structureCells(id, state)) {
      const item = state.cells[site.key];
      if (!item) continue;
      if (site.part === glass) {
        const match = /^bartworks:bw_tieredglass(?:@(\d+))?$/.exec(item);
        if (match) glassTier = Math.min(glassTier, 3 + Number(match[1] ?? 0));
      } else if (site.part === capacitor) {
        const match = /^kekztech:kekztech_lapotronicenergyunit_block@(\d+)$/.exec(item);
        if (!match) continue;
        const tier = Number(match[1]);
        requiredTier = Math.max(requiredTier, minGlass[tier] ?? 0);
        if (tier === 6) empty++;
        else filled++;
      }
    }
    if (requiredTier > glassTier) return "硼玻璃等级低于电容要求";
    if (glassTier < 8 && (layout ?? structureCells(id, state)).some(site =>
      site.part !== glass && site.part !== capacitor &&
      hatchDefinition(state.cells[site.key])?.family === "激光动力仓"
    )) return "激光动力仓需要至少 UV 级硼玻璃";
    if (empty > filled) return "空电容不能超过已安装电容的一半";
  }
  if (source?.hatchTierFromPart) {
    const rule = source.hatchTierFromPart;
    const sites = layout ?? structureCells(id, state);
    const part = constructionParts(id)?.[rule.part];
    const component = sites.find(site => site.part === rule.part && state.cells[site.key]);
    const options = part?.options ?? [];
    const index = component ? options.findIndex(option => option.id === state.cells[component.key]) : -1;
    const max = index === -1 || (rule.lastUncapped && index === options.length - 1)
      ? Infinity
      : rule.firstTier + index;
    if (sites.some(site => {
      if (!rule.roles.includes(site.part)) return false;
      const hatch = hatchDefinition(state.cells[site.key]);
      return hatch && (hatch.tier < rule.min || hatch.tier > max);
    })) return "能源仓或动力仓等级超出储能单元允许范围";
  }
  if (source?.machineCasingRole !== undefined) {
    const cell = (layout ?? structureCells(id, state)).find(cell => cell.part === source.machineCasingRole && state.cells[cell.key]);
    const casing = cell && /^gregtech:gt\.blockcasings@(\d+)$/.exec(state.cells[cell.key]);
    const maxTier = casing ? Number(casing[1]) : 9;
    if (maxTier < 9 && Object.values(state.cells).some(id => {
      const hatch = hatchDefinition(id);
      return hatch && ["energy", "itemInput", "itemOutput", "fluidInput", "fluidOutput"].includes(hatch.role) && hatch.tier > maxTier;
    })) return "仓室电压等级不能超过化工厂机器外壳等级";
  }
  if (!source?.singleExoticEnergy && !source?.glassEnergy && source?.minEnergyTier === undefined) return;
  const parts = constructionParts(id) ?? [];
  const cells = layout ?? structureCells(id, state);
  const energySites = cells.filter(({ part }) => hatchDefinition(parts[part]?.id)?.role === "energy");
  const installed = energySites.flatMap(({ key }) => {
    const hatch = hatchDefinition(state.cells[key]);
    return hatch ? [hatch] : [];
  });
  const minimumTier = source.minEnergyTier;
  if (minimumTier !== undefined && energySites.length && energySites.length === installed.length &&
      !installed.some(hatch => hatch.tier >= minimumTier)) {
    return "至少一个能源仓必须达到该机器要求的最低等级";
  }
  if (source.singleExoticEnergy && energySites.length > 1 && installed.some(hatch => hatch.family !== "能源仓")) {
    return "只能安装一个多安或激光能源仓，且不能和普通能源仓混装";
  }
  const rule = source.glassEnergy;
  if (!rule) return;
  const sourceCell = cells.find(cell => cell.part === rule.laserSourceRole);
  const laser = sourceCell && hatchDefinition(state.cells[sourceCell.key]);
  if (laser && laser.tier < 10 && installed.some(hatch => hatch.family !== "能源仓")) {
    return "使用多安能源仓时，激光源仓至少需要 UEV 等级";
  }
  const glass = cells.find(cell => cell.part === rule.role && state.cells[cell.key]);
  const glassId = glass && state.cells[glass.key];
  const metadata = glassId && /^bartworks:bw_tieredglass(?:@(\d+))?$/.exec(glassId);
  if (!metadata) return;
  // The registered borosilicate variants run from HV (meta 0) to UXV (meta 10).
  const glassTier = 3 + Number(metadata[1] ?? 0);
  if (laser && laser.tier > glassTier) return "激光源仓等级不能超过硼玻璃等级";
  if (glassTier < 8 && installed.some(hatch => hatch.family === "激光能源仓")) return "激光能源仓需要至少 UV 级硼玻璃";
  if (rule.limitEnergyTier && installed.some(hatch => hatch.tier > glassTier)) return "能源仓电压等级不能超过硼玻璃等级";
}

export function validSpatialBuild(state: unknown, id?: string, allowUnformed = false) {
  if (!state || typeof state !== "object" || Array.isArray(state) || !supportsSpatialBuild(id)) return false;
  const { cells, roles, group, column, pose, brickLayout, height, nanoTier, steamTier, structureTier, tierUpgradePaid, nanoCatalyst: catalyst, lava } = state as SpatialBuild;
  if (!cells || typeof cells !== "object" || Array.isArray(cells)) return false;
  if (lava !== undefined && (id !== BRICKED_FURNACE || !Array.isArray(lava) || lava.length > brickLavaSites.length ||
    new Set(lava).size !== lava.length || lava.some((key) => !brickLavaSites.includes(key)))) return false;
  if (catalyst !== undefined && (id !== NANO_FORGE || catalyst !== true)) return false;
  if(structureTier!==undefined&&!spatialStructureLevels(id).includes(structureTier))return false;
  if(tierUpgradePaid!==undefined&&(id!==MACERATION_ARRAY||structureTier!==2||tierUpgradePaid!==true))return false;
  if(steamTier!==undefined && (!hasSteamStructureTier(id)||![1,2].includes(steamTier)))return false;
  if (nanoTier !== undefined && (id !== NANO_FORGE || !validNanoTier(nanoTier))) return false;
  if (height !== undefined && (id !== DISTILLATION_TOWER || !validTowerHeight(height))) return false;
  if (brickLayout !== undefined && (id !== BRICKED_FURNACE || brickLayout !== 2)) return false;
  if (group !== undefined && (typeof group !== "string" || !group || group.length > 200)) return false;
  if (pose !== undefined && (!group || column !== undefined || !validPose(pose) || !allowsSpatialOrientation(id, pose.turns))) return false;
  if (pose === undefined && (group ? id !== BRICKED_FURNACE || !Number.isInteger(column) ||
    Math.abs(column!) > SHARING_SPAN || column! % 2 !== 0 : column !== undefined)) return false;
  if (roles !== undefined && (!supportsSpatialBuild(id) || id === BRICKED_FURNACE || !roles || typeof roles !== "object" || Array.isArray(roles))) return false;
  const base = geometry(id, state as SpatialBuild);
  if (roles && Object.entries(roles).some(([key, part]) => {
    const cell = base.find((entry) => entry.key === key);
    return !cell?.zone || !allowsRole(cell, part);
  })) return false;
  const layout = structureCells(id, state as SpatialBuild);
  const parts = constructionParts(id) ?? [];
  if (!allowUnformed && (!validSpatialLayout(id,layout) || spatialPartError(id, state as SpatialBuild, layout))) return false;
  const tierItems:Record<string,string>=spatialTierChoices(id, { steamTier, structureTier });
  const installed = new Map<number, string>();
  const positions = new Map(layout.map(({ key, part }) => [key, part]));
  return Object.entries(cells).every(([key, item]) => {
    const index = positions.get(key);
    const part = index === undefined ? undefined : parts[index];
    if (!part || (part.id !== item && !part.options?.some((option) => option.id === item) && !legacyRocketDynamo(id, part.id, item)) || tierItems[part.id] && tierItems[part.id]!==item) return false;
    const previous = installed.get(index!);
    installed.set(index!, item);
    return allowUnformed || previous === undefined || previous === item;
  });
}

export function validSpatialProgress(state: SpatialBuild, progress: unknown, id?: string) {
  const counts: Record<string, number> = {};
  for (const item of Object.values(state.cells)) counts[item] = (counts[item] ?? 0) + 1;
  const installed = Object.keys(state.cells).length;
  if (state.nanoCatalyst && progress !== undefined) return false;
  if(id===MACERATION_ARRAY && state.structureTier===2 && (progress===undefined)!==!!state.tierUpgradePaid)return false;
  if (progress === undefined) return installed === geometry(id, state).length - 1;
  if (installed >= geometry(id, state).length - 1) return false;
  if (progress === true) return installed === 0;
  if (!progress || typeof progress !== "object" || Array.isArray(progress)) return false;
  const entries = Object.entries(progress);
  return entries.length === Object.keys(counts).length && entries.every(([item, count]) => counts[item] === count);
}

function validPose(pose: SpatialPose) {
  const vector = (value: SpatialVector, min: number, max: number) =>
    Array.isArray(value) && value.length === 3 && value.every((n) => Number.isInteger(n) && n >= min && n <= max);
  return !!pose && vector(pose.offset, -SHARING_SPAN, SHARING_SPAN) && vector(pose.turns, 0, 3);
}

export function spatialPose(state: SpatialBuild): SpatialPose {
  return state.pose ?? { offset: [state.column ?? 0, 0, 0], turns: [0, 0, 0] };
}

export function rotateSpatialVector([x, y, z]: SpatialVector, turns: SpatialVector): SpatialVector {
  for (let n = 0; n < turns[0]; n++) [y, z] = [-z, y];
  for (let n = 0; n < turns[1]; n++) [x, z] = [z, -x];
  for (let n = 0; n < turns[2]; n++) [x, y] = [-y, x];
  return [x, y, z];
}

export function rotateSpatialTurns(turns: SpatialVector, axis: number): SpatialVector {
  const next: SpatialVector = [0, 0, 0];
  next[axis] = 1;
  const basis: SpatialVector[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const expected = basis.map((vector) => rotateSpatialVector(rotateSpatialVector(vector, turns), next));
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) {
    const candidate: SpatialVector = [x, y, z];
    if (basis.every((vector, index) =>
      rotateSpatialVector(vector, candidate).every((component, i) => component === expected[index][i]))) return candidate;
  }
  return turns;
}

export function allowsSpatialOrientation(id: string | undefined, turns: SpatialVector) {
  // The enhanced multiblock default (EBF) forbids vertical flips, which
  // are independent of the quarter turns represented here.
  const source = sourceDefinitions[id ?? ""];
  if (source?.horizontal && rotateSpatialVector([0, 0, 1], turns)[1] !== 0) return false;
  return id !== BRICKED_FURNACE && id !== DISTILLATION_TOWER && !source?.upright ||
    rotateSpatialVector([0, 1, 0], turns)[1] === 1;
}

export function spatialPosition({ x, y, z }: Pick<StructureCell, "x" | "y" | "z">, state: SpatialBuild): SpatialVector {
  const { offset, turns } = spatialPose(state);
  const point = rotateSpatialVector([x - 1, y, z], turns);
  return [point[0] + 1 + offset[0], point[1] + offset[1], point[2] + offset[2]];
}

const sameBoard = (a: StructureMachine, b: StructureMachine) => (a.board ?? "main") === (b.board ?? "main");
const worldKey = (cell: Pick<StructureCell, "x" | "y" | "z">, state: SpatialBuild) => spatialPosition(cell, state).join(",");

export function asSpatialMachine(node: BoardNode | undefined): StructureMachine | undefined {
  if (node?.type === "machine") return node;
  if (node?.type !== "plant" || !node.data.industrialFarm?.structure) return;
  return { ...node, type: "machine", data: {
    title: node.data.title, machineItemId: INDUSTRIAL_FARM_ITEM,
    spatialBuild: node.data.industrialFarm.structure,
  } };
}

export function activateSpatialFarm(node: StructureMachine): BoardNode {
  if (node.data.machineItemId !== INDUSTRIAL_FARM_ITEM || node.data.pendingConstruction || !node.data.spatialBuild) return node;
  const structure = node.data.spatialBuild;
  if (!validSpatialBuild(structure, INDUSTRIAL_FARM_ITEM) ||
      !validSpatialProgress(structure, undefined, INDUSTRIAL_FARM_ITEM)) return node;
  const farm = createIndustrialFarm();
  let energyTier = 0;
  for (const item of Object.values(structure.cells)) {
    const unit = FARM_UNITS.find(key => item.startsWith(`cropsnh:cropsnh.${key}@`));
    if (unit) farm.units[unit]++;
    const hatch = hatchDefinition(item);
    if (hatch?.role === "energy") energyTier = Math.max(energyTier, Math.min(13, hatch.tier));
  }
  return { ...node, type: "plant", data: {
    title: node.data.title, paidDevices: node.data.paidDevices, plant: createPlant(),
    industrialFarm: { ...farm, structure, built: true, tier: structure.structureTier ?? 2, energyTier,
      paidParts: node.data.paidParts },
  } };
}

export function spatialNeighbors(node: StructureMachine, all: readonly BoardNode[]) {
  const group = node.data.spatialBuild?.group;
  return group ? all.flatMap((entry) => {
    const peer = asSpatialMachine(entry);
    return peer && peer.id !== node.id && sameBoard(node, peer) && peer.data.spatialBuild?.group === group ? [peer] : [];
  }) : [];
}

// Machine definitions opt in passive roles. Standard hatch variants are checked separately.
const sharedRoles: Record<string, readonly number[]> = {
  [BRICKED_FURNACE]: [0],
  [EBF_ITEM]: [0, 1],
  [DISTILLATION_TOWER]: [0],
  [NANO_FORGE]: [0, 1, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
};
const shareable = (id: string | undefined, state: SpatialBuild, cell: StructureCell, item?: string) => {
  const source = sourceShape(sourceVariantId(id, state));
  if (source?.exclusiveRoles?.includes(cell.part)) return false;
  if (cell.zone?.startsWith("source:") && source?.exclusiveMarkers?.includes(cell.zone.slice(-1))) return false;
  return !!((sharedRoles[id ?? ""] ?? source?.shareable)?.includes(cell.part) || (item && hatchKind(item)));
};
const blockKey = (node: StructureMachine, state: SpatialBuild, cell: StructureCell, item: string) =>
  JSON.stringify([node.board ?? "main", state.group, worldKey(cell, state), item]);

export function groupedStructureBlocks(entry: BoardNode) {
  const node = asSpatialMachine(entry);
  if (!node?.data.spatialBuild?.group) return [];
  const state = node.data.spatialBuild;
  return structureCells(node.data.machineItemId, state).flatMap((cell) => {
    const item = state.cells[cell.key];
    return item && shareable(node.data.machineItemId, state, cell, item) ? [{ key: blockKey(node, state, cell, item), item, part: cell.part }] : [];
  });
}

export function editableSharedSite(node: StructureMachine, key: string) {
  const state = spatialSnapshot(node);
  const id = node.data.machineItemId;
  const cell = structureCells(id, state).find(site => site.key === key && site.part >= 0 && site.zone);
  if (!cell) return;
  const parts = constructionParts(id) ?? [];
  const tiers: Record<string, string> = spatialTierChoices(id, state);
  const choices = roleOptions(cell).flatMap(role => {
    const part = parts[role];
    if (!part) return [];
    const tier = tiers[part.id];
    return [part, ...(part.options ?? [])].filter(option => !tier || option.id === tier)
      .map(option => ({ id: option.id, label: option.label, role }));
  });
  return { cell, choices, coordinate: worldKey(cell, state) };
}

export function applySharedSiteItem(node: StructureMachine, key: string, item: string, shared: boolean) {
  const site = editableSharedSite(node, key);
  if (!site) return;
  const state = spatialSnapshot(node);
  const role = site.choices.find(choice => choice.id === item && choice.role === site.cell.part) ??
    site.choices.find(choice => choice.id === item);
  const cells = { ...state.cells };
  const roles = { ...state.roles };
  if (role && (!shared || shareable(node.data.machineItemId, state, { ...site.cell, part: role.role }, item))) {
    cells[key] = item;
    roles[key] = role.role;
  } else delete cells[key];
  return setConstruction(node, { ...state, cells, roles }, true);
}

export function sharedInstalledPart(node: StructureMachine, part: number, all: readonly BoardNode[]) {
  const installed = new Set(groupedStructureBlocks(node).filter((block) => block.part === part).map(({ key }) => key));
  return installed.size > 0 &&
    spatialNeighbors(node, all).some((peer) => groupedStructureBlocks(peer).some(({ key }) => installed.has(key)));
}

function ruleCells(id: string | undefined, state: SpatialBuild) {
  return [...structureCells(id, state), ...template(id, state).filter(({ part }) => part === -2)];
}

export function spatialOverlap(node: StructureMachine, state: SpatialBuild, all: readonly BoardNode[], requestedCoil?: string) {
  const shared: Record<string, string> = {};
  const blocked = new Set<string>();
  const hatchCandidates: Array<{ coordinate: string; localKey: string; kind: HatchKind; owners: string[] }> = [];
  let cavityConflict = false;
  const neighbors = spatialNeighbors(node, all);
  if (!neighbors.length) return { shared, blocked, cavityConflict, hatchCandidates };
  const layout = ruleCells(node.data.machineItemId, state);
  const parts = constructionParts(node.data.machineItemId) ?? [];
  const tierItems:Record<string,string>=spatialTierChoices(node.data.machineItemId, state);
  const installedCoil = node.data.machineItemId === EBF_ITEM ? layout.map((cell) => cell.part === 1 ? state.cells[cell.key] : undefined).find(Boolean) : undefined;
  const occupied = new Map<string, Array<{ cell: StructureCell; item?: string; owner: string; lava: boolean; acceptsLava: boolean; shareable: boolean }>>();
  for (const peer of neighbors) {
    const peerState = spatialSnapshot(peer);
    if (peer.data.pendingConstruction && !Object.keys(peerState.cells).length) continue;
    for (const cell of ruleCells(peer.data.machineItemId, peerState)) {
      const key = worldKey(cell, peerState);
      if (peer.data.sharedStructureError && cell.part >= 0 && !peerState.cells[cell.key]) continue;
      const claim = { cell, item: peerState.cells[cell.key], owner: peer.data.title, lava: peerState.lava?.includes(cell.key) ?? false,
        acceptsLava: peer.data.machineItemId === BRICKED_FURNACE && brickLavaSites.includes(cell.key), shareable: shareable(peer.data.machineItemId, peerState, cell, peerState.cells[cell.key]) };
      const entries = occupied.get(key);
      if (entries) entries.push(claim);
      else occupied.set(key, [claim]);
    }
  }
  const coilMatches = new Map<string, string>();
  for (const cell of layout) {
    const coordinate = worldKey(cell, state);
    const claims = occupied.get(coordinate);
    if (!claims) continue;
    if (cell.part === -2) {
      const ownLava = state.lava?.includes(cell.key) ?? false;
      const acceptsLava = node.data.machineItemId === BRICKED_FURNACE && brickLavaSites.includes(cell.key);
      if (claims.some((claim) => claim.cell.part !== -2 || ownLava && !claim.acceptsLava || claim.lava && !acceptsLava)) cavityConflict = true;
      continue;
    }
    const part = parts[cell.part];
    const item = claims[0].item;
    const matchesBlock = !!part && !!item && (!tierItems[part.id]||tierItems[part.id]===item) && (part.id === item || part.options?.some((option) => option.id === item)) &&
      (!state.cells[cell.key] || state.cells[cell.key] === item) &&
      claims.every((claim) => claim.cell.part >= 0 && claim.item === item);
    if (matchesBlock && item) {
      const kind = hatchKind(item);
      if (kind) hatchCandidates.push({ coordinate, localKey: cell.key, kind,
        owners: [node.data.title, ...claims.map((claim) => claim.owner)] });
    }
    if (!item || !matchesBlock || !shareable(node.data.machineItemId, state, cell, item) || claims.some((claim) => !claim.shareable)) {
      blocked.add(cell.key);
      continue;
    }
    if (node.data.machineItemId === EBF_ITEM && cell.part === 1) coilMatches.set(cell.key, item);
    else shared[cell.key] = item;
  }
  const coilKinds = new Set(coilMatches.values());
  const coil = installedCoil ?? requestedCoil;
  for (const [key, item] of coilMatches) {
    if (coilKinds.size > 1 || (coil && coil !== item)) blocked.add(key);
    else shared[key] = item;
  }
  return { shared, blocked, cavityConflict, hatchCandidates };
}

export function attachSpatialMachine(node: StructureMachine, previousPeer: BoardNode | undefined, all: readonly BoardNode[]) {
  const peer = asSpatialMachine(previousPeer);
  if (!peer || !node.data.pendingConstruction || !supportsSpatialBuild(node.data.machineItemId) ||
    !supportsSpatialBuild(peer.data.machineItemId) || !sameBoard(node, peer) || peer.data.pendingConstruction ||
    peer.data.awaitingDevice || peer.data.structureStack) return;
  const target = spatialSnapshot(peer);
  if (!validSpatialBuild(target,peer.data.machineItemId) || !validSpatialProgress(target, undefined, peer.data.machineItemId)) return;
  const group = target.group ?? peer.id;
  const attached = { ...peer, data: { ...peer.data, spatialBuild: target.group ? target :
    { ...target, group, pose: spatialPose(target) } } };
  const world = all.map((entry) => entry.id === peer.id ? attached : entry);
  const origin = spatialPose(target);
  const candidates: SpatialVector[] = [[2, 0, 0], [-2, 0, 0], [0, 0, 2], [0, 0, -2], [0, 3, 0], [0, -3, 0],
    [3, 0, 0], [-3, 0, 0], [0, 0, 3], [0, 0, -3], [0, 4, 0], [0, -4, 0]];
  const turns: SpatialVector = allowsSpatialOrientation(node.data.machineItemId, origin.turns) ? origin.turns : [0, 0, 0];
  const existing = ruleCells(peer.data.machineItemId, target).map((cell) => spatialPosition(cell, target));
  const incomingState: SpatialBuild = {
    cells: {}, group, pose: { offset: [0, 0, 0], turns },
    ...(node.data.machineItemId === NANO_FORGE ? { nanoTier: target.nanoTier ?? 1 } : {}),
    ...(spatialStructureLevels(node.data.machineItemId).length
      ? { structureTier: peer.data.machineItemId === node.data.machineItemId ? target.structureTier ?? defaultSpatialStructureTier(node.data.machineItemId) : defaultSpatialStructureTier(node.data.machineItemId) } : {}),
    ...(hasSteamStructureTier(node.data.machineItemId) ? { steamTier: target.steamTier ?? 1 } : {}),
    ...(node.data.machineItemId === DISTILLATION_TOWER ? { height: target.height ?? 3 } : {}),
    ...(node.data.machineItemId === BRICKED_FURNACE ? { brickLayout: 2 } : {}),
  };
  const incoming = ruleCells(node.data.machineItemId, incomingState).map((cell) => spatialPosition(cell, incomingState));
  const right = Math.max(...existing.map(([x]) => x)) - Math.min(...incoming.map(([x]) => x)) + 1;
  candidates.push([right - origin.offset[0], 0, 0]);
  for (const [x, y, z] of candidates) {
    const pose: SpatialPose = { turns, offset: [origin.offset[0] + x, origin.offset[1] + y, origin.offset[2] + z] };
    if (!validPose(pose)) continue;
    const state: SpatialBuild = { ...incomingState, pose };
    const next = setConstruction(node, state, false);
    const overlap = spatialOverlap(next, state, world);
    if (!overlap.blocked.size && !overlap.cavityConflict) return { node: next, peer: previousPeer?.type === "plant" && previousPeer.data.industrialFarm
      ? { ...previousPeer, data: { ...previousPeer.data, industrialFarm: {
        ...previousPeer.data.industrialFarm, structure: attached.data.spatialBuild,
      } } } : attached };
  }
}

export function setConstruction(node: StructureMachine, state: SpatialBuild, completed: boolean): StructureMachine {
  const parts = constructionParts(node.data.machineItemId) ?? [];
  const paidParts: Record<string, number> = {};
  const installedStructure: Record<string, string> = {};
  for (const cell of structureCells(node.data.machineItemId, state)) {
    const item = state.cells[cell.key];
    if (!item) continue;
    paidParts[item] = (paidParts[item] ?? 0) + 1;
    installedStructure[parts[cell.part].id] = item;
  }
  return { ...node, data: activateImportedStack({
    ...node.data, constructionQuantities: undefined, spatialBuild: state,
    ...(node.data.machineItemId === CLEANROOM ? { cleanroom: undefined } : {}),
    paidParts: completed && (node.data.aePatterns?.copies ?? 1) > 1 ? node.data.paidParts : paidParts,
    pendingConstruction: completed ? undefined : Object.keys(paidParts).length ? paidParts : true,
    installedStructure: completed ? installedStructure : undefined,
    blastCoilId: completed && node.data.machineItemId === EBF_ITEM ? installedStructure[parts[1].id] : undefined,
  }) };
}

function finishSpatialFill(node: StructureMachine, state: SpatialBuild, bag: Inventory, size: number, debug = false) {
  const energyError = spatialPartError(node.data.machineItemId, state);
  if (energyError) return energyError;
  const completed = Object.keys(state.cells).length === size;
  if(completed && node.data.machineItemId===MACERATION_ARRAY && state.structureTier===2){
    if(debug)return {nodes:[setConstruction(node,{...state,tierUpgradePaid:true},true)],inventory:bag};
    const slots=bag.slots.slice(), index=slots.findIndex(stack=>stack?.resource.id===MACERATION_UPGRADE), chip=slots[index];
    if(!chip)return "背包缺少粉碎升级芯片，无法完成 T2 结构";
    slots[index]=chip.count===1?null:{...chip,count:chip.count-1};
    return {nodes:[setConstruction(node,{...state,tierUpgradePaid:true},true)],inventory:{...bag,slots}};
  }
  if (!completed || node.data.machineItemId !== NANO_FORGE)
    return { nodes: [activateSpatialFarm(setConstruction(node, state, completed))], inventory: bag };
  if (debug) return { nodes: [setConstruction(node, { ...state, nanoCatalyst: true }, true)], inventory: bag };
  const id = nanoCatalyst(state);
  const slots = bag.slots.slice();
  const index = slots.findIndex((stack) => stack?.resource.id === id);
  const catalyst = slots[index];
  if (!catalyst) return "背包缺少该等级的纳米蜂群，无法完成搭建";
  slots[index] = catalyst.count === 1 ? null : { ...catalyst, count: catalyst.count - 1 };
  return { nodes: [setConstruction(node, { ...state, nanoCatalyst: true }, true)], inventory: { ...bag, slots } };
}

function upgradeSharedCoils(node: StructureMachine, all: readonly BoardNode[], inventory: Inventory, itemId: string, debug: boolean) {
  const machineId = node.data.machineItemId;
  const part = constructionParts(machineId)?.[1];
  const variant = part?.options?.find(({ id }) => id === itemId);
  const original = node.data.blastCoilId;
  if (machineId !== EBF_ITEM || !variant || !original || original === itemId ||
      !sharedInstalledPart(node, 1, all)) return "没有可整组更换的共用线圈";
  const candidates = [node, ...spatialNeighbors(node, all).filter((peer) => peer.data.machineItemId === EBF_ITEM)];
  const owners = new Map<string, StructureMachine[]>();
  const blocks = new Map(candidates.map((peer) => [peer.id, groupedStructureBlocks(peer).filter(({ part }) => part === 1)]));
  for (const peer of candidates) for (const { key } of blocks.get(peer.id) ?? []) {
    const entries = owners.get(key);
    if (entries) entries.push(peer);
    else owners.set(key, [peer]);
  }
  const connected = new Map([[node.id, node]]);
  const coordinates = new Set<string>();
  for (const peer of connected.values()) for (const { key } of blocks.get(peer.id) ?? []) {
    if (coordinates.has(key)) continue;
    coordinates.add(key);
    for (const owner of owners.get(key) ?? []) connected.set(owner.id, owner);
  }
  const updated: StructureMachine[] = [];
  let extraCost = 0, extraRefund = 0;
  for (const peer of connected.values()) {
    const state = spatialSnapshot(peer);
    if (peer.data.pendingConstruction || peer.data.blastCoilId !== original ||
        !validSpatialProgress(state, undefined, machineId) ||
        !allowsSpatialOrientation(machineId, spatialPose(state).turns) ||
        peer.data.structureStack || peer.data.machineRecipe?.processing || peer.data.sharedRecipes?.extra.some(state => state.processing) ||
        all.some((entry) => entry.type === "ae" && entry.data.ae.orders?.some((order) => orderUses(order, peer.id))))
      return "请先完成共用炉组的搭建、加工和 AE 订单";
    const cells = { ...state.cells };
    for (const cell of structureCells(machineId, state)) if (cell.part === 1) cells[cell.key] = itemId;
    const copies = peer.data.aePatterns?.copies ?? 1;
    if (copies === 1) {
      updated.push(setConstruction(peer, { ...state, cells }, true));
      continue;
    }
    const coilCount = (blocks.get(peer.id) ?? []).length;
    const paidParts = { ...peer.data.paidParts };
    const credit = Math.min(coilCount * copies, paidParts[original] ?? 0);
    if (credit) {
      paidParts[original] -= credit;
      if (!paidParts[original]) delete paidParts[original];
    }
    const extra = coilCount * (copies - 1);
    extraCost += extra;
    extraRefund += Math.max(0, credit - coilCount);
    if (!debug) paidParts[itemId] = (paidParts[itemId] ?? 0) + coilCount * copies;
    updated.push(setConstruction({ ...peer, data: { ...peer.data, paidParts } }, { ...state, cells }, true));
  }
  if (debug) return { nodes: updated, inventory };
  const count = coordinates.size;
  const next = replaceConstructionPart(inventory, { ...variant, count: count + extraCost },
    { resource: { id: original, kind: "item", recipeCount: 0 }, count: count + extraRefund });
  return typeof next === "string" ? next : { nodes: updated, inventory: next };
}

export function applyFarmSpatialAction(node: Extract<BoardNode, { type: "plant" }>,
  all: readonly BoardNode[], bag: Inventory, action: SpatialAction, debug = false) {
  const farm = node.data.industrialFarm;
  if (!farm?.structure) return "该农场缺少结构记录";
  if (farm.mode === "farm") return "请先切换到输入或输出模式，再调整结构";
  if (!action || typeof action !== "object") return "换件清单无效";
  if (action.kind === "replace-farm-sites") {
    if (!Array.isArray(action.changes) || !action.changes.length ||
        action.changes.length > Object.keys(farm.structure.cells).length ||
        new Set(action.changes.map(change => change?.key)).size !== action.changes.length)
      return "换件清单无效";
    const original = new Map(structureCells(INDUSTRIAL_FARM_ITEM, farm.structure).map(site => [site.key, site.part]));
    let current = node;
    for (const change of action.changes) {
      if (change?.kind !== "change-site" || !original.has(change.key) || original.get(change.key) !== change.from)
        return "结构已改变，请重新选择换件位置";
      const result = applyFarmSiteAction(current, all, bag, change, debug);
      if (typeof result === "string") return result;
      current = result.nodes[0];
      bag = result.inventory;
    }
    const updated = current.data.industrialFarm;
    if (!updated) return "无法应用农场结构";
    const capacityError = farmStructureCapacityError(updated);
    if (capacityError) return capacityError;
    return { inventory: bag, nodes: [{ ...current, data: {
      ...current.data, industrialFarm: { ...updated, stored: Math.min(updated.stored, farmPower(updated).capacity) },
    } }] };
  }
  if (action.kind !== "swap-sites") return "请选择部件后点击换件";
  return applyFarmSiteAction(node, all, bag, action, debug);
}

function applyFarmSiteAction(node: Extract<BoardNode, { type: "plant" }>,
  all: readonly BoardNode[], bag: Inventory, action: Extract<SpatialAction, { kind: "change-site" | "swap-sites" }>, debug: boolean) {
  const farm = node.data.industrialFarm;
  const machine = asSpatialMachine(node);
  if (!farm?.structure || !machine) return "该农场缺少结构记录";
  const result = applySpatialAction(machine, all, bag, action, debug);
  if (typeof result === "string") return result;
  const built = result.nodes.find(entry => entry.id === node.id);
  const updated = built?.type === "machine" ? activateSpatialFarm(built) : built;
  if (updated?.type !== "plant" || !updated.data.industrialFarm) return "无法应用农场结构";
  const { units, structure, paidParts, energyTier } = updated.data.industrialFarm;
  if (farm.modules.some((module, index) => module && index >= units.environmentalenhancementunit))
    return "请先取出对应槽位的环境模块";
  return { inventory: result.inventory, nodes: [{ ...node, data: {
    ...node.data, industrialFarm: { ...farm, units, structure, paidParts, energyTier, elapsed: 0 },
  } }] };
}

export function applySpatialAction(node: StructureMachine, all: readonly BoardNode[], bag: Inventory, action: SpatialAction, debug = false) {
  const itemId = node.data.machineItemId;
  const copies = node.data.aePatterns?.copies ?? 1;
  if (!supportsSpatialBuild(itemId) || node.data.awaitingDevice || node.data.structureStack ||
    (node.data.pendingConstruction && (node.data.importedCopies ?? copies) !== 1) || !action || typeof action !== "object") return "该机器无法使用三维搭建";
  const current = spatialSnapshot(node);
  if(!validSpatialBuild(current,itemId) || (sourceDefinitions[itemId??""] && !validSpatialProgress(current,node.data.pendingConstruction,itemId))) return "已有材料配置无法匹配该结构，请保留原卡片或重新搭建";
  const state: SpatialBuild = { ...current, cells: { ...current.cells } };
  if (action.kind === "upgrade-shared-coils") return upgradeSharedCoils(node, all, bag, action.itemId, debug);
  if (action.kind === "cavity") {
    if (itemId !== BRICKED_FURNACE || !brickLavaSites.includes(action.key) || typeof action.fill !== "boolean" ||
        (state.lava?.includes(action.key) ?? false) === action.fill) return "该炉腔不接受这次操作";
    if (!node.data.pendingConstruction && !validSpatialProgress(state, undefined, itemId)) return "旧机器缺少完整搭建记录";
    const source = action.fill ? "minecraft:lava_bucket" : "minecraft:bucket";
    const result = action.fill ? "minecraft:bucket" : "minecraft:lava_bucket";
    const hand = bag.held;
    if (!debug && (!hand || hand.resource.id !== source)) return "请手持对应的桶";
    const next = { ...state, lava: action.fill ? [...state.lava ?? [], action.key] : state.lava?.filter((key) => key !== action.key) };
    const point = worldKey({ x: 1, y: Number(action.key.split(",")[1]), z: 1 }, state);
    if (spatialNeighbors(node, all).some((peer) => {
      const peerState = spatialSnapshot(peer);
      return ruleCells(peer.data.machineItemId, peerState).some((cell) => worldKey(cell, peerState) === point);
    })) return "重合的炉腔暂不能单独盛装岩浆";
    if (debug || !hand) return { nodes: [setConstruction(node, next, !node.data.pendingConstruction)], inventory: bag };
    const stack = { resource: { id: result, kind: "item" as const, recipeCount: 0 }, count: 1 };
    if (hand.count === 1) return { nodes: [setConstruction(node, next, !node.data.pendingConstruction)], inventory: { ...bag, held: stack } };
    const stored = putInto(bag.slots, stack);
    if (stored.rest) return "背包空间不足";
    return { nodes: [setConstruction(node, next, !node.data.pendingConstruction)], inventory: {
      ...bag, slots: stored.slots, held: { ...hand, count: hand.count - 1 },
    } };
  }
  if(action.kind==="structure-tier"){
    if(!spatialStructureLevels(itemId).includes(action.tier)||!node.data.pendingConstruction||Object.keys(state.cells).length)return "只能在提交前调整结构等级";
    return {nodes:[setConstruction(node,{...state,structureTier:action.tier,roles:undefined},false)],inventory:bag};
  }
  if(action.kind==="steam-tier"){
    if(!hasSteamStructureTier(itemId)||!node.data.pendingConstruction||Object.keys(state.cells).length||![1,2].includes(action.tier))return "只能在提交前调整蒸汽结构等级";
    return {nodes:[setConstruction(node,{...state,steamTier:action.tier},false)],inventory:bag};
  }
  if (action.kind === "nano-tier") {
    if (itemId !== NANO_FORGE || !node.data.pendingConstruction || Object.keys(state.cells).length ||
        !validNanoTier(action.tier)) return "只能在提交前调整纳米锻炉等级";
    return { nodes: [setConstruction(node, { ...state, nanoTier: action.tier, roles: undefined }, false)], inventory: bag };
  }
  if (action.kind === "height") {
    if (itemId !== DISTILLATION_TOWER || !node.data.pendingConstruction || Object.keys(state.cells).length ||
        !validTowerHeight(action.height)) return "只能在提交前调整蒸馏塔高度";
    return { nodes: [setConstruction(node, { ...state, height: action.height, roles: undefined }, false)], inventory: bag };
  }
  if (action.kind === "pose") {
    if (validPose(action.pose) && !allowsSpatialOrientation(itemId, action.pose.turns)) return "该机器不支持此控制器朝向";

    if (!node.data.pendingConstruction || !state.group || (Object.keys(state.cells).length || state.lava?.length) || !validPose(action.pose))
      return "已提交材料后无法移动，或超出搭建范围";
    return { nodes: [setConstruction(node, { ...state, column: undefined, pose: action.pose }, false)], inventory: bag };
  }
  if (!allowsSpatialOrientation(itemId, spatialPose(state).turns)) return "请先调整为允许的控制器朝向";
  const layout = structureCells(itemId, state);
  const parts = constructionParts(itemId)!;
  const tierItems:Record<string,string>=spatialTierChoices(itemId, state);
  const requestedCoil = action.kind === "fill" ? action.choices?.[parts[1]?.id] :
    action.kind === "place" && layout.some((cell) => cell.key === action.key && cell.part === 1) ? action.itemId : undefined;
  const overlap = spatialOverlap(node, state, all, requestedCoil);
  if (overlap.blocked.size || overlap.cavityConflict) return "结构与相邻机器冲突，请先移动或旋转";
  if (!node.data.pendingConstruction && (!node.data.spatialBuild && Object.keys(state.cells).length !== layout.length - 1 ||
    node.data.machineRecipe?.processing || node.data.sharedRecipes?.extra.some(state => state.processing) || all.some((entry) => entry.type === "ae" &&
      entry.data.ae.orders?.some((order) => orderUses(order, node.id)))))
    return "请等机器完成加工和订单，旧结构需有完整材料记录";
  const isShared = (cell: StructureCell) => Object.hasOwn(overlap.shared, cell.key);

  if (action.kind === "swap-sites") {
    const first = layout.find((cell) => cell.key === action.first);
    const second = layout.find((cell) => cell.key === action.second);
    if (!first?.zone || !second?.zone || first.key === second.key || isShared(first) || isShared(second) ||
      !allowsRole(first, second.part) || !allowsRole(second, first.part)) return "这两个位置无法交换";
    state.roles = { ...state.roles, [first.key]: second.part, [second.key]: first.part };
    if (!validSpatialLayout(itemId,structureCells(itemId, state))) return "交换后无法满足最低仓室数量";
    const a = state.cells[first.key], b = state.cells[second.key];
    if (b) state.cells[first.key] = b; else delete state.cells[first.key];
    if (a) state.cells[second.key] = a; else delete state.cells[second.key];
    return { nodes: [setConstruction(node, state, !node.data.pendingConstruction)], inventory: bag };
  }
  if (action.kind === "change-site") {
    const cell = layout.find((entry) => entry.key === action.key);
    if (!cell || isShared(cell) || !replaceableRoles(layout, cell).includes(action.part)) return "该位置无法更换，或原部件已达最低数量";
    const part = parts[action.part];
    if (tierItems[part.id]&&tierItems[part.id]!==action.itemId || action.itemId !== part.id && !part.options?.some(({ id }) => id === action.itemId)) return "不支持该部件型号";
    if (layout.some((entry) => entry.part === action.part && state.cells[entry.key] && state.cells[entry.key] !== action.itemId))
      return "同类部件须使用相同型号";
    let slots = bag.slots;
    const old = state.cells[cell.key];
    if (old && copies > 1) {
      const paidParts = { ...node.data.paidParts };
      const count = Math.min(copies, paidParts[old] ?? 0);
      const next = debug ? bag : replaceConstructionPart(bag, { ...part, id: action.itemId, count: copies },
        { resource: { kind: "item", id: old, recipeCount: 0 }, count });
      if (typeof next === "string") return next;
      if (count && paidParts[old] === count) delete paidParts[old];
      else if (count) paidParts[old] -= count;
      if (!debug) paidParts[action.itemId] = (paidParts[action.itemId] ?? 0) + copies;
      state.cells[cell.key] = action.itemId;
      state.roles = { ...state.roles, [cell.key]: action.part };
      const error = spatialPartError(itemId, state);
      if (error) return error;
      return { nodes: [setConstruction({ ...node, data: { ...node.data, paidParts } }, state, true)], inventory: next };
    }
    if (old && !debug) {
      const index = slots.findIndex((stack) => stack?.resource.id === action.itemId);
      const stock = slots[index];
      if (!stock) return "背包缺少替换部件";
      slots = slots.slice();
      slots[index] = stock.count === 1 ? null : { ...stock, count: stock.count - 1 };
      const refund = putInto(slots, { resource: { id: old, kind: "item", recipeCount: 0 }, count: 1 });
      if (refund.rest) return "背包空间不足，无法返还旧部件";
      slots = refund.slots;
    }
    if (old) state.cells[cell.key] = action.itemId;
    state.roles = { ...state.roles, [cell.key]: action.part };
    const energyError = spatialPartError(itemId, state);
    if (energyError) return energyError;
    return { nodes: [setConstruction(node, state, !node.data.pendingConstruction)], inventory: { ...bag, slots } };
  }
  if (action.kind !== "place" && action.kind !== "fill") return "无效的搭建操作";
  if (!node.data.pendingConstruction) return "请通过调整结构更换已安装的部件";
  if (action.kind === "fill" && (!action.choices || typeof action.choices !== "object")) return "无效的搭建材料";
  const slots = bag.slots.slice();
  let changed = false;
  for (const [key, item] of Object.entries(overlap.shared)) {
    if (!state.cells[key]) { state.cells[key] = item; changed = true; }
  }
  const installedByRole = new Map(layout.flatMap((cell) => state.cells[cell.key] ? [[cell.part, state.cells[cell.key]] as const] : []));
  for (const cell of layout) {
    if (cell.part < 0 || state.cells[cell.key] || (action.kind === "place"
      ? action.key !== cell.key : action.part !== undefined && action.part !== cell.part)) continue;
    const part = parts[cell.part];
    const installed = installedByRole.get(cell.part);
    const selected = action.kind === "place" ? action.itemId : installed ?? tierItems[part.id] ?? action.choices[part.id] ?? part.id;
    if (typeof selected !== "string" || tierItems[part.id]&&tierItems[part.id]!==selected || (part.id !== selected && !part.options?.some((option) => option.id === selected)) ||
      installed && installed !== selected) continue;
    if (debug) {
      state.cells[cell.key] = selected;
      installedByRole.set(cell.part,selected);
      changed = true;
      continue;
    }
    const index = slots.findIndex((stack) => stack?.resource.id === selected);
    const hand = bag.held?.resource.id === selected && action.kind === "place" ? bag.held : null;
    const stack = hand ?? slots[index];
    if (!stack) continue;
    const rest = stack.count === 1 ? null : { ...stack, count: stack.count - 1 };
    if (hand) {
      state.cells[cell.key] = selected;
      return finishSpatialFill(node, state, { ...bag, held: rest }, layout.length - 1);
    }
    slots[index] = rest;
    state.cells[cell.key] = selected;
    installedByRole.set(cell.part, selected);
    changed = true;
  }
  if (!changed) return "背包里没有适合该位置的材料";
  return finishSpatialFill(node, state, { ...bag, slots }, layout.length - 1, debug);
}
