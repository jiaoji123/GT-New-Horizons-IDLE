import { solidFuelByName } from "./solid-fuels";
import { resolvePowerResource } from "./planner/planner-data";
import { chineseResourceName } from "../../localization/resource-names";
import type { PowerSetting } from "./planner/types";

const labels: Record<string, string> = {
  fuel: "燃料", solidFuel: "固体燃料", liquidFuel: "液体燃料", waterKind: "供水", tier: "等级", rotor: "转子", rotorMaterial: "转子材料", rotorSize: "转子尺寸",
  flow: "流量", flowMode: "流量模式", boost: "增压", humidity: "生物群系湿度", sky: "天气",
  coolant: "冷却液", oxygen: "氧气", efficiency: "效率",
  fitting: "转子配合", grade: "蒸汽类型", customFlow: "自定义流量",
  panel: "太阳能板等级", duty: "日照占比（%）", fill: "燃料球装填量", pebble: "TRISO 燃料球",
  mode: "运行模式", recipe: "聚变产物", mark: "机型等级", throttle: "燃料流量（L/s）",
  design: "堆芯设计", customRate: "热冷却液流量（L/s）", coreTemp: "堆芯温度（%）",
};
export const sourceSettingLabel = (setting: PowerSetting) =>
  setting.label === "Oxygen boost" ? "氧气增压" :
    setting.label === "Liquid hydrogen boost" ? "液氢增压" :
    setting.label === "Fuel rod (x40)" ? "燃料棒（×40）" :
    setting.label === "Coolant cell (x14)" ? "冷却单元（×14）" :
    setting.label === "Rotor size" ? "转子尺寸" : labels[setting.id] ?? setting.label;

const statLabels: Record<string, string> = {
  Steam: "蒸汽产量", "One item burns": "单件燃烧时间", Firebox: "燃烧模式",
  Efficiency: "效率", "EU per L": "每升发电量", "Optimal flow": "最佳流量", "Rotor lifespan": "转子寿命",
  "Daytime output": "日照时额定发电量", "Pebbles per cycle": "每周期消耗燃料球",
  Cycle: "运行周期", "Hot coolant": "热冷却液产量", "Helium charge": "氦气装填量",
  "Output multiplier": "产出倍率", "Plasma value": "等离子体每升能量", Startup: "点火所需电量",
  "Power knees": "效率衰减阈值", "Fuel per hour": "每小时燃料消耗量", "EU per item": "单件燃料发电量",
  "Rod lifespan": "燃料棒寿命", "Cell heat": "冷却单元吸热速率",
  "Coolant lifespan": "冷却单元寿命", "Cells to recool": "需回冷的冷却单元",
};
const statValues: Record<string, string> = {
  "Dual fuel: 100%": "双燃料：100%", "Single fuel: 80%": "单燃料：80%",
};
const warningLabels: Record<string, string> = {
  "Pick a fuel to make steam.": "请选择燃料以生产蒸汽。",
  "Makes 0 EU per L at this tier, so the generator will not burn it.": "该等级使用此燃料时每升发电量为 0，设备不会消耗该燃料。",
  "Uranium rod costs are not modeled; the community planner skips them too.": "当前模型未计入铀燃料棒消耗。",
};
const steamLabels: Record<string, string> = {
  Steam: "蒸汽", "SH Steam": "过热蒸汽", "SC Steam": "超临界蒸汽",
  "Dense Steam": "致密蒸汽", "Dense SH Steam": "致密过热蒸汽", "Dense SC Steam": "致密超临界蒸汽",
};

const materialLabels: Record<string, string> = {
  Glowstone: "荧石", Silver: "银", Tungsten: "钨", Thorium: "钍", "Uranium-235": "铀-235",
  "Plutonium-239": "钚-239", Caesium: "铯", Lanthanum: "镧", Praseodymium: "镨",
  Uranium: "铀", MOX: "MOX", Naquadah: "硅岩", Naquadria: "超能硅岩", Tiberium: "钛伯伦",
  "High Density Uranium": "高密度铀", "High Density Plutonium": "高密度钚",
  "Excited Uranium": "激发态铀", "Excited Plutonium": "激发态钚",
  Helium: "氦", Boron: "硼", Force: "力", Calcium: "钙", Titanium: "钛", Oxygen: "氧",
  Zinc: "锌", Nitrogen: "氮", Niobium: "铌", Tin: "锡", "Astral Titanium": "星辰钛",
  Runite: "符文钢", Bismuth: "铋", Iron: "铁", Radon: "氡", Nickel: "镍",
  Americium: "镅", "Celestial Tungsten": "天体钨", "Advanced Nitinol": "高级镍钛合金",
  Neptunium: "镎", Fermium: "镄", "Plutonium-241": "钚-241", Lead: "铅", Sulfur: "硫",
};

const optionLabels: Record<string, string> = {
  None: "不使用", Water: "水", "Distilled Water": "蒸馏水",
  "Direct steam": "直接产蒸汽", "Coolant heating": "加热冷却液", "Custom rate": "自定义流量",
  "The Core": "核心燃料棒", "1G Neutronium Heat Capacitor": "1G 中子素热容器",
};

const fuelFallbacks: Record<string, string> = {
  "RP-1 (red)": "RP-1 火箭燃料（红）", "CN3H703 (Purple)": "CN3H703 火箭燃料（紫）",
  "H8N4C2O4 (Green)": "H8N4C2O4 火箭燃料（绿）", "Dense Hydrazine Fuel Mixture": "高密度肼燃料混合物",
  "Fish Oil": "鱼油", "Short Mead": "短时发酵蜂蜜酒", Biomass: "生物质", "Creosote Oil": "杂酚油",
  Oil: "石油", "Sulfuric Light Fuel": "含硫轻燃油", Octane: "辛烷", Methanol: "甲醇", Ethanol: "乙醇",
  "Light Fuel": "轻燃油", "Bio Diesel": "生物柴油", Butanol: "丁醇", Diesel: "柴油", Ether: "乙醚",
  Gasoline: "汽油", "Cetane-Boosted Diesel": "十六烷值提升柴油", "Ethanol Gasoline": "乙醇汽油",
  "Jet Fuel No.3": "3 号喷气燃料", "Jet Fuel A": "A 型喷气燃料", "High Octane Gasoline": "高辛烷值汽油",
};

const rodSizes: Record<string, string> = { Single: "单联", Dual: "双联", Quad: "四联" };
const coolantTypes: Record<string, string> = { He: "氦", NaK: "钠钾", Sp: "太空" };

export function sourceOptionLabel(settingId: string, key: string, label: string) {
  if (settingId === "rotor") return label;
  if (settingId === "panel") return label.replace("Solar Panel", "太阳能板");
  const fixed = optionLabels[label] ?? steamLabels[key];
  if (fixed) return fixed;
  const resource = resolvePowerResource(key) ?? solidFuelByName(key)?.resource;
  const translated = resource && chineseResourceName(resource);
  if (translated) return translated;
  const plasma = /^(.+) Plasma$/.exec(label);
  if (plasma && materialLabels[plasma[1]]) return materialLabels[plasma[1]] + "等离子体";
  const rod = /^(.+) \((Single|Dual|Quad)\)$/.exec(label);
  if (rod && materialLabels[rod[1]]) return rodSizes[rod[2]] + materialLabels[rod[1]] + "燃料棒";
  const coolant = /^(\d+k) (?:(He|NaK|Sp) )?Coolant Cell$/.exec(label);
  if (coolant) return coolant[1] + " " + (coolantTypes[coolant[2]] ?? "") + "冷却单元";
  if (settingId === "design") return label.replace(/^Design (\d+)/, "方案 $1");
  return materialLabels[label] ?? fuelFallbacks[key] ?? label;
}

export const sourceStatLabel = (label: string) => statLabels[label] ?? label;

export function sourceStatValue(label: string, value: string) {
  switch (label) {
    case "One item burns": return value.replace(/s$/, " 秒");
    case "Rotor lifespan":
    case "Rod lifespan": return value.replace(/h$/, " 小时");
    case "Cycle": return value.replace(/h$/, " 小时").replace(/s$/, " 秒");
    case "Helium charge": return value.replace(/, kept$/, "（保留）");
    case "Steam": return value.replace(/ superheated$/, "（过热蒸汽）");
    case "Cell heat": return value.replace(" avg, ", "（平均）、").replace(" max", "（最高）");
    case "Coolant lifespan": return value.replace(" s min, ", " 秒（最短）、").replace(" s avg", " 秒（平均）");
    case "Cells to recool": return value.replace(" a minute", " 个／分钟");
    default: return statValues[value] ?? value;
  }
}

export function sourceWarning(warning: string) {
  if (warningLabels[warning]) return warningLabels[warning];
  const fusion = /^(.+) needs at least mark (\d+)\.$/.exec(warning);
  if (fusion) return `${sourceOptionLabel("recipe", fusion[1], fusion[1])}需要至少 Mk-${fusion[2]} 的反应堆。`;
  const oxygen = /^(.+) is over ([\d,]+) EU\/L and needs the oxygen boost\.$/.exec(warning);
  if (oxygen) return `${sourceOptionLabel("fuel", oxygen[1], oxygen[1])}的燃值超过 ${oxygen[2]} EU/L，需要开启氧气增压。`;
  const burn = /^Burns at most (.+) per 10 ticks(?: \(the tank\))?, so it runs at ([\d,.MG]+) EU\/t, not ([\d,.MG]+)\.$/.exec(warning);
  if (burn) return `每 10 tick 最多消耗 ${burn[1].replace("1 item", "1 件")} 燃料，运行功率为 ${burn[2]} EU/t，额定功率为 ${burn[3]} EU/t。`;
  const cell = /^(.+) bursts: the hottest cell takes ([\d,.MG]+) heat a second and holds ([\d,.MG]+)\. Pick a bigger cell\.$/.exec(warning);
  if (cell) return `${sourceOptionLabel("coolant", cell[1], cell[1])}会过热损坏。峰值每秒吸热 ${cell[2]}，容量为 ${cell[3]}。请换用容量更大的冷却单元。`;
  const core = /^Core temp ([\d,.MG]+)% multiplies the output by ([\d,.MG]+)\. The reactor melts at 100%\.$/.exec(warning);
  if (core) return `堆芯温度 ${core[1]}% 时，发电量为基础值的 ${core[2]} 倍。温度达到 100% 时堆芯熔毁。`;
  return warning;
}
