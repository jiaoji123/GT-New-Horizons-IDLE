import { matchesPinyinSearch, pinyinAliases } from "./pinyin-search";

/** What NEI names a mod by, from the id's prefix; an unknown prefix keeps its own spelling, capitalised. */
const MOD_NAMES: Record<string, string> = {
  minecraft: "Minecraft",
  gregtech: "GregTech",
  gt: "GregTech",
  ic2: "IndustrialCraft 2",
  bartworks: "BartWorks",
  miscutils: "GT++",
  gtplusplus: "GT++",
  dreamcraft: "GT: New Horizons",
  newhorizonscoremod: "GT: New Horizons",
  gtnhlanth: "GTNH: Lanthanides",
  tectech: "TecTech",
  goodgenerator: "Good Generator",
  kekztech: "KekzTech",
  ggfab: "GigaGramFab",
  thaumcraft: "Thaumcraft",
  forestry: "Forestry",
  appliedenergistics2: "Applied Energistics 2",
  biomesoplenty: "Biomes O' Plenty",
  harvestcraft: "Pam's HarvestCraft",
  enderio: "Ender IO",
  thermalfoundation: "Thermal Foundation",
  thermalexpansion: "Thermal Expansion",
  galacticraftcore: "Galacticraft",
  galacticraftmars: "Galacticraft Planets",
  galaxyspace: "GalaxySpace",
  extrautilities: "Extra Utilities",
  botania: "Botania",
  bloodmagic: "Blood Magic",
  awwayoftime: "Blood Magic",
  avaritia: "Avaritia",
  tconstruct: "Tinkers' Construct",
  lootgames: "LootGames",
  railcraft: "Railcraft",
  witchery: "Witchery",
  cropsnh: "CropsNH",
  ae2fc: "AE2 Fluid Crafting",
  structurelib: "StructureLib",
};

export function modDisplayName(prefix: string): string {
  const known = MOD_NAMES[prefix.toLowerCase()];
  if (known) return known;
  return prefix ? prefix.charAt(0).toUpperCase() + prefix.slice(1) : prefix;
}

const CHINESE_MOD_NAMES: Readonly<Record<string, string | undefined>> = {
  minecraft: "我的世界 原版", gregtech: "格雷科技", gt: "格雷科技", ic2: "工业时代 工业时代2",
  miscutils: "格雷科技扩展", gtplusplus: "格雷科技扩展", dreamcraft: "格雷科技新视野",
  newhorizonscoremod: "格雷科技新视野", gtnhlanth: "镧系元素", goodgenerator: "优秀发电机",
  thaumcraft: "神秘时代", forestry: "林业", appliedenergistics2: "应用能源 应用能源2",
  biomesoplenty: "超多生物群系 更多生物群系", harvestcraft: "潘马斯农场 潘马斯 丰收工艺",
  enderio: "末影接口", thermalfoundation: "热力基础", thermalexpansion: "热力膨胀",
  galacticraftcore: "星系 银河", galacticraftmars: "星系行星 银河行星", galaxyspace: "星系空间",
  extrautilities: "更多实用设备", botania: "植物魔法", bloodmagic: "血魔法", awwayoftime: "血魔法", avaritia: "无尽贪婪",
  tconstruct: "匠魂", tgregworks: "匠魂格雷联动", tinkersdefense: "匠魂防御", lootgames: "奖励小游戏",
  railcraft: "铁路工艺", witchery: "巫术", cropsnh: "作物新视野", ae2fc: "应用能源流体合成",
  structurelib: "结构库", buildcraft: "建筑工艺", natura: "自然", chisel: "凿子工艺",
  etfuturum: "未来版本", storagedrawers: "储物抽屉", ironchest: "更多箱子", fluids: "流体",
  twilightforest: "暮色森林", bibliocraft: "展示架", opencomputers: "开放式电脑", logisticspipes: "物流管道",
  magicbees: "魔法蜜蜂", extrabees: "更多蜜蜂", extratrees: "更多树木", gendustry: "基因工业",
  thaumictinkerer: "神秘工匠", thaumichorizons: "神秘视界", forbiddenmagic: "禁忌魔法", malisisdoors: "更多门",
};

export function matchesModSearch(prefix: string, query: string): boolean {
  const id = prefix.toLowerCase();
  const english = modDisplayName(id).toLowerCase();
  const chinese = CHINESE_MOD_NAMES[id];
  return id.includes(query) || english.includes(query) || english.replace(/\s+/g, "").includes(query) ||
    !!chinese && (matchesPinyinSearch(chinese, query) || /\d/.test(query) &&
      [...chinese.matchAll(/(\p{Script=Han}+)(\d+)/gu)].some(([, name, suffix]) =>
        pinyinAliases(name).some((alias) => `${alias}${suffix}`.includes(query))));
}

