import { FUEL_LOADER, LAUNCH_PAD, isLaunchPad } from "../rocket-launch";
import type { MachineNode } from "../MachineCard";
import neiControllers from "./nei-controller-catalog.json";
import { HATCH_DEFINITIONS, hatchDefinition, hatchLabel, hatchCapacityText, usableHatch, type HatchRole } from "./hatch-data";
import { BRICK, DRAIN, TANK, brickCount, smelteryKind, smelteryLayout } from "../../smeltery/model";
import { railcraftFirebox, railcraftLayout } from "../../power/railcraft-structure";
import layouts from "../multiblock-layouts.json";
import { satisfiesCounts, type CountConstraint } from "./structure-constraints";
import spatialExtraPorts from "./spatial-extra-ports.json";
import quantityRules from "./hatch-quantity-rules.json";
import expansion from "../multiblock-expansion.json";
import { EBF_ITEM, TIER_NAMES, electricMachineDefinition } from "../../energy/model";
import { sameItem, type Inventory, type Stack } from "../../../inventory/model";
import { WATER_TANK_WALL_ITEM } from "../../resource-cards/water/water-core";

interface BuildVariant {
  id: string;
  label: string;
}
interface BuildPart extends BuildVariant {
  count: number;
  options?: readonly BuildVariant[];
}
export type PendingConstruction = true | Record<string, number>;
export type InstalledStructure = Record<string, string>;
export type ConstructionQuantities = Record<string, number>;

const coils: BuildVariant[] = [
  "白铜",
  "坎塔尔合金",
  "镍铬合金",
  "钛铂钒合金",
  "高速钢-G",
  "硅岩",
  "硅岩合金",
  "通流琥珀金",
  "觉醒龙",
  "高速钢-S",
  "三元金属",
  "无尽",
  "海珀珍",
  "永恒",
].map((name, index) => ({
  id: `gregtech:gt.blockcasings5${index ? `@${index}` : ""}`,
  label: `${name}线圈方块`,
}));

function tiered(
  label: string,
  base: number,
  defaultTier: number,
  first = 0,
  extra: ReadonlyArray<readonly [number, number]> = [],
) {
  const options = [
    ...TIER_NAMES.slice(first, 10).map(
      (_, index) => [first + index, base + first + index] as const,
    ),
    ...extra,
  ].map(([tier, meta]) => ({
    id: `gregtech:gt.blockmachines@${meta}`,
    label: `${label}（${TIER_NAMES[tier]}）`,
  }));
  return { ...options[defaultTier - first], count: 1, options };
}

const inputHatch = tiered("输入仓", 50, 1, 0, [
  [10, 12097],
  [11, 12098],
  [12, 12099],
  [13, 12100],
  [14, 12102],
]);
const outputHatch = tiered("输出仓", 60, 1, 0, [
  [10, 12103],
  [11, 12104],
  [12, 12105],
  [13, 12106],
  [14, 12108],
]);
const energyHatch = tiered("能源仓", 40, 2, 0, [
  [10, 11300],
  [11, 11301],
  [12, 11302],
  [13, 11303],
]);
function advanced(part: BuildPart, role: HatchRole) {
  const options = [...(part.options ?? [part]), ...HATCH_DEFINITIONS.filter(h => h.role === role && h.operational !== false &&
    !h.family.startsWith("蒸汽") && !(part.options ?? [part]).some(option => option.id === h.id))
    .map(h => ({ id: h.id, label: hatchLabel(h) }))];
  return { ...part, options };
}
const ordinaryAndMultiAmpEnergy = HATCH_DEFINITIONS.filter(hatch =>
  hatch.role === "energy" && (hatch.family === "能源仓" || /^\d+A 能源仓$/.test(hatch.family)));
const beamAndMultiAmpEnergy = [...ordinaryAndMultiAmpEnergy, ...HATCH_DEFINITIONS.filter(hatch =>
  hatch.role === "energy" && hatch.family === "激光能源仓")];
const hatchOptions = (hatches: typeof HATCH_DEFINITIONS) =>
  hatches.map(hatch => ({ id: hatch.id, label: hatchLabel(hatch) }));

const standardPorts: Record<string, BuildPart> = {
  energy: advanced(energyHatch, "energy"),
  inputHatch: advanced(inputHatch,"fluidInput"),
  outputHatch: advanced(outputHatch,"fluidOutput"),
  inputHatch2: { ...advanced(inputHatch,"fluidInput"), count: 2 },
  outputHatch2: { ...advanced(outputHatch,"fluidOutput"), count: 2 },
  inputBus: advanced(tiered("输入总线", 70, 1),"itemInput"),
  outputBus: advanced(tiered("输出总线", 80, 1),"itemOutput"),
  maintenance: { id: "gregtech:gt.blockmachines@90", label: "维护仓", count: 1 },
  muffler: tiered("消声仓", 90, 1, 1),
  steamHatch: { id: "gregtech:gt.blockmachines@31040", label: "蒸汽仓", count: 1 },
  steamInput: { id: "gregtech:gt.blockmachines@31046", label: "蒸汽输入总线", count: 1 },
  steamOutput: { id: "gregtech:gt.blockmachines@31047", label: "蒸汽输出总线", count: 1 },
};

// Preserve the EBF part IDs because existing construction progress is keyed by item ID.
const blastFurnaceParts: readonly BuildPart[] = [
  { id: "gregtech:gt.blockcasings@11", label: "耐热机械方块", count: 10 },
  { ...coils[0], count: 16, options: coils },
  standardPorts.inputHatch,
  standardPorts.outputHatch,
  standardPorts.inputBus,
  standardPorts.outputBus,
  standardPorts.maintenance,
  advanced(energyHatch,"energy"),
  standardPorts.muffler,
];

const variants = (base: string, names: string[]): BuildVariant[] =>
  names.map((label, index) => ({ id: index ? `${base}@${index}` : base, label }));

const materialVariants: Record<string, readonly BuildVariant[]> = {
  coil: coils,
  cokeLining: [
    { id: "miscutils:miscutils.blockcasings@2", label: "耐热焦炉方块" },
    { id: "miscutils:miscutils.blockcasings@3", label: "耐高热焦炉方块" },
  ],
  glass: variants("bartworks:bw_tieredglass", [
    "硼硅玻璃", "钛强化硼硅玻璃", "钨钢强化硼硅玻璃", "镀铑钯强化硼硅玻璃",
    "铱强化硼硅玻璃", "锇强化硼硅玻璃", "中子素强化硼硅玻璃", "无尽强化硼硅玻璃",
    "超时空强化硼硅玻璃", "六方钐强化硼硅玻璃", "宇宙素强化硼硅玻璃",
  ]),
  itemPipe: variants("gregtech:gt.blockcasings11", [
    "锡物品管道方块", "黄铜物品管道方块", "琥珀金物品管道方块", "铂物品管道方块",
    "锇物品管道方块", "量子金属物品管道方块", "通流琥珀金物品管道方块", "黑钚物品管道方块",
  ]),
  fluidPipe: [
    { id: "gregtech:gt.blockcasings2@12", label: "青铜管道方块" },
    { id: "gregtech:gt.blockcasings2@13", label: "钢管道方块" },
  ],
  solenoid: variants("gregtech:gt.blockcasings.cyclotron_coils", TIER_NAMES.slice(2, 13)
    .map((tier) => `超导螺线管线圈（${tier}）`)),
};

const steamStructureIds=new Set([31041,31078,31080,31082,31083,31084,31085,31086,31087].map(meta=>`gregtech:gt.blockmachines@${meta}`));
const steamSteel:Record<string,BuildVariant>={
  "gregtech:gt.blockcasings@10":{id:"gregtech:gt.blockcasings2",label:"钢机械方块"},
  "gregtech:gt.blockframes@300":{id:"gregtech:gt.blockframes@305",label:"钢框架"},
  "gregtech:gt.blockcasings2@2":{id:"gregtech:gt.blockcasings2@3",label:"钢齿轮箱机械方块"},
  "gregtech:gt.blockcasings2@12":{id:"gregtech:gt.blockcasings2@13",label:"钢管道方块"},
  "gregtech:gt.blockcasings3@13":{id:"gregtech:gt.blockcasings3@14",label:"钢燃烧室"},
  "minecraft:iron_block":{id:"gregtech:gt.blockmetal6@13",label:"钢块"},
};
export function hasSteamStructureTier(id?:string){return !!id&&steamStructureIds.has(id);}
export function steamTierPart(id?:string,partId?:string){return hasSteamStructureTier(id)&&!!partId&&!!steamSteel[partId];}
export function steamStructureTier(id:string|undefined,progress?:PendingConstruction,installed?:InstalledStructure){
  if(!hasSteamStructureTier(id))return;
  const parts=constructionParts(id)??[];
  const tiers=new Set<number>();
  for(const part of parts){const steel=steamSteel[part.id];if(!steel)continue;
    if(installed?.[part.id]===steel.id || submittedPartCount(progress,steel.id)>0)tiers.add(2);
    if(installed?.[part.id]===part.id || submittedPartCount(progress,part.id)>0)tiers.add(1);
  }
  return tiers.size>1?0:tiers.has(2)?2:tiers.has(1)?1:undefined;
}
export function steamStructureChoices(id:string|undefined,tier:number){
  return Object.fromEntries((constructionParts(id)??[]).filter(part=>steamTierPart(id,part.id)).map(part=>[part.id,tier===2?steamSteel[part.id].id:part.id]));
}

const constructionByMachine = new Map<string, readonly BuildPart[]>([
  [EBF_ITEM, blastFurnaceParts],
  [WATER_TANK_WALL_ITEM, [{ id: WATER_TANK_WALL_ITEM, label: "集水器壁板", count: 25 }]],
]);
for (const [id, layout] of Object.entries(layouts)) {
  const parts = layout.parts.map(([material, label, count]) => {
    const options = materialVariants[String(material)];
    const fixed={id:String(material),label:String(label),count:Number(count)};
    if(steamTierPart(id,fixed.id)) return {...fixed,options:[{id:fixed.id,label:fixed.label},steamSteel[fixed.id]]};
    return options ? { ...options[0], count: Number(count), options } : fixed;
  });
  const energy = energyHatch.options[electricMachineDefinition(id)?.tier ?? 2] ?? energyHatch;
  constructionByMachine.set(id, [
    ...parts,
    ...layout.ports.map((port) => standardPorts[port]),
    ...("electric" in layout && layout.electric === false ? [] : [
      standardPorts.maintenance,
      { ...advanced(energyHatch,"energy"), ...energy, ...(id === "gregtech:gt.blockmachines@358"
        ? { options: hatchOptions(ordinaryAndMultiAmpEnergy) } : {}) },
    ]),
    ...(id === "gregtech:gt.blockmachines@1126" ? [{ ...standardPorts.inputBus, count: 0 }] : []),
    ...(id === "gregtech:gt.blockmachines@3005" ? [{ ...standardPorts.inputHatch, count: 0 }] : []),
  ]);
}

interface ExpandedLayout {
  parts: Array<{ id: string; label: string; count: number; variants?: string }>;
}
const expandedVariants: Readonly<Record<string, readonly BuildVariant[]>> = {
  ...expansion.variants,
  ordinaryEnergy: hatchOptions(HATCH_DEFINITIONS.filter(hatch => hatch.role === "energy" && hatch.family === "能源仓")),
  energyWithMultiAmp: hatchOptions(ordinaryAndMultiAmpEnergy),
  multiAmpEnergy: hatchOptions(ordinaryAndMultiAmpEnergy.filter(hatch => hatch.family !== "能源仓")),
  multiAmpDynamo: hatchOptions(HATCH_DEFINITIONS.filter(hatch =>
    hatch.role === "dynamo" && /^\d+A 动力仓$/.test(hatch.family))),
  ordinaryDynamo: hatchOptions(HATCH_DEFINITIONS.filter(hatch => hatch.role === "dynamo" && hatch.family === "动力仓")),
  dynamoWithMultiAmp: hatchOptions(HATCH_DEFINITIONS.filter(hatch =>
    hatch.role === "dynamo" && (hatch.family === "动力仓" || /^\d+A 动力仓$/.test(hatch.family)))),
  dynamoWithLaser: hatchOptions(HATCH_DEFINITIONS.filter(hatch =>
    hatch.role === "dynamo" && hatch.operational !== false)),
  capacitorDynamo: hatchOptions(HATCH_DEFINITIONS.filter(hatch =>
    hatch.role === "dynamo" && (hatch.operational !== false || hatch.family === "激光动力仓"))),
  energyWithLaser: hatchOptions(beamAndMultiAmpEnergy),
};
// These lists already include their physical hatches. Adding the legacy defaults would
// charge them twice and invent power or maintenance hatches on shared-power modules.
for (const [id, layout] of Object.entries(expansion.machines as Record<string, ExpandedLayout>)) {
  const parts = layout.parts.map((part) => ({
    id: part.id,
    label: part.label,
    count: part.count,
    ...(part.variants ? { options: part.variants === "fusionEnergyWithMultiAmp"
      ? hatchOptions(ordinaryAndMultiAmpEnergy.filter(hatch => hatch.tier >= (hatchDefinition(part.id)?.tier ?? Infinity)))
      : expandedVariants[part.variants] } : {}),
  }));
  if (id === "gregtech:gt.blockmachines@367") {
    const structureMaterials = [
      ["gregtech:gt.blockcasings4", "坚固钨钢机械方块"],
      ["gregtech:gt.blockcasings8@7", "强化镀铱机械方块"],
      ["gregtech:gt.blockframes@81", "钨框架"],
      ["goodgenerator:preciseunitcasing", "精密电子单元机械方块"],
      ["gregtech:gt.blockcasings11@7", "黑钚物品管道方块"],
    ];
    parts.push(...structureMaterials.map(([id, label]) => ({
      id, label, count: 0,
      ...(id === "goodgenerator:preciseunitcasing" ? { options: expandedVariants.preciseCasing } : {}),
    })));
  }
  if (id === "gregtech:gt.blockmachines@357") {
    const extensionParts = [
      ["gregtech:gt.blockcasings2@5", "装配线方块"],
      ["gregtech:gt.blockcasings13@5", "精准力场同步机械方块"],
      ["gregtech:gt.blockcasings13@7", "力场能量吸收机械方块"],
      ["gregtech:gt.blockframes@143", "磁物质框架"],
      ["gregtech:gt.blockframes@586", "黑矮星物质框架"],
      ["gregtech:gt.blockframes@585", "白矮星物质框架"],
      ["gregtech:gt.blockcasings13@8", "承重分配机械方块"],
      ["gregtech:gt.blockcasings13@9", "纳米蜂群复制框架"],
      ["gregtech:gt.blockcasings13@6", "磁锚定机械方块"],
      ["gregtech:gt.blockglass1@5", "纳米蜂群屏蔽玻璃"],
      ["gregtech:gt.blockcasings8@7", "强化镀铱机械方块"],
    ];
    parts.push(...extensionParts.map(([id, label]) => ({ id, label, count: 0 })));
  }
  if (id === "gregtech:gt.blockmachines@10506") {
    const materialsInput = parts.find(part => part.id === standardPorts.inputBus.id);
    if (materialsInput) {
      materialsInput.options = [...(standardPorts.inputBus.options ?? []), ...(standardPorts.inputHatch.options ?? [])];
    }
  }
  constructionByMachine.set(id, parts.map(part => {
    const role=usableHatch(part.id)?.role;
    return part.options?.length && role && ["itemInput","itemOutput","fluidInput","fluidOutput","energy"].includes(role) ? advanced(part,role) : part;
  }));
}

for(const [id,ports] of Object.entries(spatialExtraPorts)){
  const parts=constructionByMachine.get(id);
  if(parts) constructionByMachine.set(id,[...parts,...ports.map(port=>({...standardPorts[port],count:0}))]);
}
const describedParts = new WeakMap<readonly BuildPart[],readonly BuildPart[]>();
export const constructionParts = (itemId?: string, copies = 1, settings?: Readonly<Record<string, string>>) => {
  if (isLaunchPad(itemId)) return [
    { id: LAUNCH_PAD, label: "火箭发射平台", count: itemId === LAUNCH_PAD ? 8 : 9 },
    ...(itemId === FUEL_LOADER ? [] : [{ id: FUEL_LOADER, label: "燃料注入器", count: 1 }]),
  ];
  if (smelteryKind(itemId) === "furnace") {
    const layout = smelteryLayout(settings, true);
    return [
      { id: DRAIN, label: "冶炼炉排液口", count: layout.drains,
        options: [{ id: "tconstruct:smelterynether@1", label: "下界冶炼炉排液口" }] },
      { id: TANK, label: "焦黑储罐", count: layout.tanks,
        options: [{ id: "tconstruct:lavatank@1", label: "焦黑玻璃" }, { id: "tconstruct:lavatank@2", label: "焦黑视窗" },
          { id: "tconstruct:lavatanknether", label: "下界储罐" }] },
      { id: BRICK, label: "焦黑砖块", count: brickCount(layout),
        options: [2, 4, 5, 6, 7, 8, 9, 10, 11].flatMap((meta) => [
          { id: `tconstruct:smelterynether@${meta}`, label: "下界焦黑炉墙" },
          ...(meta === 2 ? [] : [{ id: `tconstruct:smeltery@${meta}`, label: "焦黑炉墙" }]),
        ]) },
    ];
  }
  const firebox = railcraftFirebox(itemId);
  if (firebox && itemId) {
    const { size, pressure } = railcraftLayout(settings);
    const fireboxes = size.width ** 2 - 1;
    const parts: BuildPart[] = [
      ...(fireboxes ? [{ id: itemId, label: firebox === "solid" ? "固态燃料燃烧室" : "液态燃料燃烧室", count: fireboxes }] : []),
      { id: pressure.itemId, label: pressure.label, count: size.tanks },
    ];
    return parts;
  }
  const parts = itemId ? constructionByMachine.get(itemId) : undefined;
  if(!parts) return;
  let described=describedParts.get(parts);
  if(!described){described=parts.map(part=>({...part,label:hatchCapacityText(part.id)?part.label+" · "+hatchCapacityText(part.id):part.label,options:part.options?.map(option=>({
    ...option,label:hatchCapacityText(option.id)?option.label+" · "+hatchCapacityText(option.id):option.label}))}));describedParts.set(parts,described);}
  return copies===1?described:described.map(part=>({...part,count:part.count*copies}));

};

type QuantityRule = { shell: string; minimum: number; roles: Record<string, number[]>; groups: {roles:string[];min:number}[] };
const rules = quantityRules as Record<string, QuantityRule>;
// Add explicitly allowed optional standard warehouse types without changing legacy material bills.
for (const [id,rule] of Object.entries(rules)) {
  const parts=constructionByMachine.get(id);
  if (!parts) continue;
  const extra=Object.entries(rule.roles).flatMap(([role,range])=> {
    const port=role==="energy"?advanced(energyHatch,"energy"):standardPorts[role];
    return range[0]===0 && port && !parts.some(part=>quantityRole(part.id)===role) ? [{...port,count:0}] : [];
  });
  if(extra.length) constructionByMachine.set(id,[...parts,...extra]);
}
function quantityRole(id:string) {
  if(id===standardPorts.steamInput.id) return "steamInput";
  if(id===standardPorts.steamOutput.id) return "steamOutput";
  if(id===standardPorts.steamHatch.id) return "steamHatch";
  return ({itemInput:"inputBus",itemOutput:"outputBus",fluidInput:"inputHatch",fluidOutput:"outputHatch",energy:"energy",dynamo:"dynamo",maintenance:"maintenance",muffler:"muffler",special:"special"} as const)[usableHatch(id)?.role ?? "special"];
}
export function quantityParts(itemId: string | undefined, copies=1, settings?: Readonly<Record<string,string>>, counts?: ConstructionQuantities) {
  const parts=constructionParts(itemId,copies,settings);
  if (!parts || !counts || !itemId || !rules[itemId]) return parts;
  return parts.map(part=>({...part,count:counts[part.id] ?? part.count}));
}
export function validQuantities(itemId: string | undefined, value: unknown, copies=1) {
  if (!itemId || copies!==1 || !value || typeof value!=="object" || Array.isArray(value)) return false;
  const rule=rules[itemId], parts=constructionParts(itemId);
  if(!rule || !parts) return false;
  const counts=value as ConstructionQuantities;
  const shell=parts.find(p=>p.id===rule.shell);
  if(!shell || Object.keys(counts).some(id=>!parts.some(p=>p.id===id))) return false;
  let delta=0;
  const groupCount=new Map<string|number,number>();
  const constraints:CountConstraint[]=Object.entries(rule.roles).map(([role,range])=>({roles:[role],range:[range[0],range[1]]}));
  for(const part of parts) {
    const count=counts[part.id]??part.count;
    if(!Number.isSafeInteger(count)||count<0) return false;
    if(part.id===shell.id) continue;
    const role=quantityRole(part.id), range=rule.roles[role];
    if(!range && count!==part.count) return false;
    groupCount.set(role,(groupCount.get(role)??0)+count);
    delta+=count-part.count;
  }
  groupCount.set("shell",counts[shell.id]??shell.count);
  return (counts[shell.id]??shell.count)===shell.count-delta && satisfiesCounts(groupCount,[
    {roles:["shell"],range:[rule.minimum]},...constraints,...rule.groups.map(g=>({roles:g.roles,range:[g.min] as const}))]);
}
export function quantityChange(itemId:string|undefined, counts:ConstructionQuantities|undefined, partId:string, change:number) {
  if(!itemId) return;
  const rule=rules[itemId],parts=constructionParts(itemId);
  const part=parts?.find(p=>p.id===partId),shell=parts?.find(p=>p.id===rule?.shell);
  if(!rule||!part||!shell||partId===shell.id||!rule.roles[quantityRole(partId)]||Math.abs(change)!==1) return;
  const next={...counts,[partId]:(counts?.[partId]??part.count)+change,[shell.id]:(counts?.[shell.id]??shell.count)-change};
  return validQuantities(itemId,next)?next:undefined;
}
export function adjustableQuantity(itemId:string|undefined,partId:string) {
  if(quantityRole(partId)==="maintenance") return false;
  const range=itemId ? rules[itemId]?.roles[quantityRole(partId)] : undefined;
  return !!range&&range[0]!==range[1];
}
const stackedHatchCounts = new WeakMap<object, Map<number, Record<string, number>>>();

export function machineHatchPartCounts(data: MachineNode["data"]) {
  const copies = data.aePatterns?.copies ?? 1;
  const identity = data.spatialBuild ?? data.installedStructure;
  // Spatial cells describe installed hatches. Paid parts track refunds and can omit DEBUG replacements.
  if (!identity || (!data.spatialBuild && copies <= 1)) return;
  let cached = stackedHatchCounts.get(identity);
  if (!cached) { cached = new Map(); stackedHatchCounts.set(identity, cached); }
  const previous = cached.get(copies);
  if (previous) return previous;
  const result: Record<string, number> = {};
  if (data.spatialBuild) {
    for (const id of Object.values(data.spatialBuild.cells)) result[id] = (result[id] ?? 0) + copies;
  } else {
    for (const part of quantityParts(data.machineItemId, 1, undefined, data.constructionQuantities) ?? []) {
      const id = data.installedStructure?.[part.id] ?? part.id;
      result[id] = (result[id] ?? 0) + part.count * copies;
    }
  }
  cached.set(copies, result);
  return result;
}

export function constructionHatchParts(itemId: string, structure?: InstalledStructure, actual?: Readonly<Record<string, number>>, counts?:ConstructionQuantities) {
  return (actual ? Object.entries(actual).map(([id,count]) => ({id,count})) :
    (quantityParts(itemId,1,undefined,counts) ?? []).map(part => ({id: structure?.[part.id] ?? part.id, count: part.count})))
    .flatMap(({id,count}) => { const hatch=usableHatch(id, itemId === "gregtech:gt.blockmachines@996"); return hatch && count>0 ? [{hatch,count}] : []; });
}
export function constructionMaterialSlots(itemId: string, structure?: InstalledStructure, actual?: Readonly<Record<string, number>>, counts?:ConstructionQuantities) {
  const slots = [0,0,0,0], roles = ["itemInput","fluidInput","itemOutput","fluidOutput"];
  const parts=constructionHatchParts(itemId,structure,actual,counts);
  let known=false;
  for(const {hatch,count} of parts) {
    if (hatch.id === "gregtech:gt.blockmachines@31040") continue;
    const index=roles.indexOf(hatch.role);
    if(index>=0){slots[index]+=hatch.slots*count;known=true;}
  }
  return known ? slots : undefined;
}

export function installedVariant(
  part: BuildPart,
  structure?: InstalledStructure,
  legacyCoil?: string,
) {
  const id = structure?.[part.id] ?? (part.id === coils[0].id ? legacyCoil : undefined);
  if (id === part.id) return { id, label: part.label };
  return part.options?.find((option) => option.id === id);
}

// Existing saves may contain a retired F-1A option. Keep it loadable and replaceable.
export function legacyRocketDynamo(itemId: string | undefined, partId: string, id: unknown) {
  return itemId === "gregtech:gt.blockmachines@996" && partId === "gregtech:gt.blockmachines@31" &&
    typeof id === "string" && /^gregtech:gt\.blockmachines@(?:90[2-7]|15040)$/.test(id);
}

export function validInstalledStructure(value: unknown, itemId?: string) {
  const parts = constructionParts(itemId);
  return (
    !!parts &&
    steamStructureTier(itemId,undefined,value as InstalledStructure)!==0 &&
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(([key, id]) =>
      parts.some(
        (part) =>
          part.id === key && (id === key || part.options?.some((option) => option.id === id) || legacyRocketDynamo(itemId, key, id)),
      ),
    )
  );
}

export function replaceConstructionPart(
  inventory: Inventory,
  replacement: BuildPart,
  refund: Stack,
) {
  if (constructionStock(inventory, replacement.id) < replacement.count)
    return "背包没有足量的替换部件";
  const taken = submitConstruction(inventory, [replacement], true);
  if (!taken) return "背包没有足量的替换部件";
  const slots = taken.inventory.slots;
  let remaining = refund.count;
  for (let i = 0; i < slots.length && remaining; i++) {
    const item = slots[i];
    if (!item || !sameItem(item, refund)) continue;
    const moved = Math.min(64 - item.count, remaining);
    slots[i] = { ...item, count: item.count + moved };
    remaining -= moved;
  }
  for (let i = 0; i < slots.length && remaining; i++) {
    if (slots[i]) continue;
    const moved = Math.min(64, remaining);
    slots[i] = { ...refund, count: moved };
    remaining -= moved;
  }
  return remaining ? "背包放不下退回的部件" : taken.inventory;
}

export const isAdditionalNeiController = (id: string | undefined) =>
  !!id && Object.hasOwn(neiControllers.additional, id);

export const requiresConstruction = (itemId: string | undefined, structureArt?: string) =>
  !!structureArt || isAdditionalNeiController(itemId) || !!constructionParts(itemId) || electricMachineDefinition(itemId)?.kind === "multiblock";

export function constructionStock(inventory: Pick<Inventory,"slots">, id: string) {
  return inventory.slots.reduce(
    (sum, item) => sum + (item?.resource.id === id ? item.count : 0),
    0,
  );
}

export const submittedPartCount = (progress: PendingConstruction | undefined, id: string) =>
  progress && progress !== true && Object.hasOwn(progress, id) ? progress[id] : 0;

export function resolveConstructionPart(
  part: BuildPart,
  progress: PendingConstruction | undefined,
  selected?: string,
) {
  if (submittedPartCount(progress, part.id) > 0) return { ...part, locked: true };
  const locked = part.options?.find((option) => submittedPartCount(progress, option.id) > 0);
  const variant = locked ?? part.options?.find((option) => option.id === selected);
  return { ...part, ...variant, locked: !!locked };
}

export function validConstruction(progress: unknown, itemId: string, copies = 1, settings?: Readonly<Record<string, string>>, counts?:ConstructionQuantities) {
  if (progress === true) return true;
  if (!progress || typeof progress !== "object" || Array.isArray(progress)) return false;
  if(steamStructureTier(itemId,progress as PendingConstruction)===0)return false;
  const parts = quantityParts(itemId, copies, settings, counts);
  const entries = Object.entries(progress);
  return (
    !!parts &&
    entries.length > 0 &&
    entries.every(
      ([id, count]) =>
        Number.isInteger(count) &&
        count > 0 &&
        parts.some(
          (part) =>
            (part.id === id || part.options?.some((option) => option.id === id)) &&
            count <= part.count,
        ),
    ) &&
    parts.every(
      (part) =>
        !part.options ||
        part.options.filter(
          (option) => submittedPartCount(progress as PendingConstruction, option.id) > 0,
        ).length <= 1,
    ) &&
    parts.some((part) => {
      const submitted = progress as PendingConstruction;
      return (
        submittedPartCount(submitted, resolveConstructionPart(part, submitted).id) < part.count
      );
    })
  );
}

export function submitConstruction(
  inventory: Inventory,
  parts: readonly BuildPart[],
  progress: PendingConstruction,
) {
  const submitted: Record<string, number> = progress === true ? {} : { ...progress };
  const remaining = new Map(
    parts.map((part) => [part.id, part.count - submittedPartCount(progress, part.id)]),
  );
  let changed = false;
  const slots = inventory.slots.map((item) => {
    if (!item) return item;
    const need = remaining.get(item.resource.id) ?? 0;
    if (!need) return item;
    const used = Math.min(item.count, need);
    changed = true;
    submitted[item.resource.id] = (submitted[item.resource.id] ?? 0) + used;
    remaining.set(item.resource.id, need - used);
    return item.count === used ? null : { ...item, count: item.count - used };
  });
  if (!changed) return;
  return {
    inventory: { ...inventory, slots },
    progress: parts.every((part) => remaining.get(part.id) === 0) ? undefined : submitted,
    submitted,
  };
}
