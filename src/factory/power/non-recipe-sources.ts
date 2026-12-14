import type { IndexedResource } from "../../items/types";
import { WATER_TANK_CHOICE } from "../resource-cards/water/water-core";

/** The original project's non-recipe machine groups, in its picker's order. */
export type NonRecipeGroupId = "other" | "burners" | "turbines" | "steam" | "engines" | "reactors" | "passive" | "endgame";
export const NON_RECIPE_GROUPS: Array<{ id: NonRecipeGroupId; zh: string; en: string }> = [
  { id: "other", zh: "其他", en: "Other" },
  { id: "burners", zh: "发电机", en: "Generators" },
  { id: "turbines", zh: "涡轮", en: "Turbines" },
  { id: "steam", zh: "锅炉与换热器", en: "Boilers and Exchangers" },
  { id: "engines", zh: "引擎", en: "Engines" },
  { id: "reactors", zh: "反应堆", en: "Reactors" },
  { id: "passive", zh: "太阳能", en: "Solar" },
  { id: "endgame", zh: "终局", en: "Endgame" },
];

export interface NonRecipeSource {
  id: string;
  name: string;
  group: NonRecipeGroupId;
  tier?: string;
  blurb: string;
  /** The GT machine item whose picture and Chinese name the picker shows. */
  itemId?: string;
  resource?: IndexedResource;
}

export const SIMPLE_SOLAR_BOILER = "gregtech:gt.blockmachines@105";
export const ADVANCED_SOLAR_BOILER = "gregtech:gt.blockmachines@114";

// Fixed MTE ids from GTNH 2.9.0, distinct from the F-1A multiblock controller.
export const ROCKET_GENERATOR_VARIANTS = [
  { tier: "EV", itemId: "gregtech:gt.blockmachines@793" },
  { tier: "IV", itemId: "gregtech:gt.blockmachines@794" },
  { tier: "LuV", itemId: "gregtech:gt.blockmachines@795" },
] as const;

export const NON_RECIPE_SOURCES: NonRecipeSource[] = [
  { id: "steam-turbine", name: "Steam Turbine", group: "burners", tier: "LV", blurb: "Turns 7, 8 or 9 L of steam into 3 EU (LV, MV, HV).", itemId: "gregtech:gt.blockmachines@1120" },
  { id: "gas-turbine", name: "Gas Turbine", group: "burners", tier: "LV", blurb: "Burns benzene and the other gas fuels.", itemId: "gregtech:gt.blockmachines@1115" },
  { id: "combustion-generator", name: "Combustion Generator", group: "burners", tier: "LV", blurb: "Burns the diesel-line fuels.", itemId: "gregtech:gt.blockmachines@1110" },
  { id: "semifluid-generator", name: "Semifluid Generator", group: "burners", tier: "LV", blurb: "Burns heavy oils and semifluids.", itemId: "gregtech:gt.blockmachines@837" },
  { id: "acid-generator", name: "Acid Generator", group: "burners", tier: "LV", blurb: "Burns the acid-line fluids.", itemId: "gregtech:gt.blockmachines@12793" },
  { id: "geothermal-engine", name: "Geothermal Engine", group: "burners", tier: "EV", blurb: "Burns lava, cryotheum and pyrotheum.", itemId: "gregtech:gt.blockmachines@830" },
  { id: "rocket-fuel-generator", name: "Rocket Fuel Generator", group: "burners", tier: "EV", blurb: "Burns mixed rocket fuels.", itemId: ROCKET_GENERATOR_VARIANTS[0].itemId },
  { id: "plasma-generator", name: "Plasma Generator", group: "burners", tier: "LuV", blurb: "Burns plasma from fusion.", itemId: "gregtech:gt.blockmachines@1196" },
  { id: "naquadah-reactor", name: "Naquadah Reactor", group: "burners", tier: "EV", blurb: "Depletes naquadah and tiberium rods.", itemId: "gregtech:gt.blockmachines@1190" },
  { id: "magic-energy-converter", name: "Magic Energy Converter", group: "burners", tier: "LV", blurb: "Consumes magical items for power.", itemId: "gregtech:gt.blockmachines@1123" },
  { id: "magic-energy-absorber", name: "Magic Energy Absorber", group: "burners", tier: "LV", blurb: "Consumes magical items for power.", itemId: "gregtech:gt.blockmachines@1127" },
  { id: "rtg", name: "Radioisotope Thermoelectric Generator", group: "burners", tier: "IV", blurb: "Pellets decay into steady EU for real days.", itemId: "gregtech:gt.blockmachines@869" },
  { id: "large-combustion-engine", name: "Large Combustion Engine", group: "engines", tier: "EV", blurb: "Diesel fuels; oxygen boost triples it.", itemId: "gregtech:gt.blockmachines@15533" },
  { id: "extreme-combustion-engine", name: "Extreme Combustion Engine", group: "engines", tier: "IV", blurb: "Jet fuels and HOG; liquid oxygen boost.", itemId: "gregtech:gt.blockmachines@15534" },
  { id: "large-semifluid-generator", name: "Large Semifluid Burner", group: "engines", tier: "EV", blurb: "The engine for heavy oils.", itemId: "gregtech:gt.blockmachines@31026" },
  { id: "large-rocket-engine", name: "Large Rocket Engine", group: "engines", tier: "IV", blurb: "Rocket fuel; falls off past its knees.", itemId: "gregtech:gt.blockmachines@996" },
  { id: "large-neutralization-engine", name: "Large Neutralization Engine", group: "engines", tier: "EV", blurb: "Neutralizes acids for power.", itemId: "gregtech:gt.blockmachines@31088" },
  { id: "universal-chemical-fuel-engine", name: "Universal Chemical Fuel Engine", group: "engines", tier: "LuV", blurb: "Any fuel plus combustion promoter.", itemId: "gregtech:gt.blockmachines@15535" },
  { id: "solid-oxide-fuel-cell-1", name: "Solid-Oxide Fuel Cell Mk I", group: "engines", tier: "HV", blurb: "2,048 EU/t plus 20,000 L/s steam.", itemId: "gregtech:gt.blockmachines@13101" },
  { id: "solid-oxide-fuel-cell-2", name: "Solid-Oxide Fuel Cell Mk II", group: "engines", tier: "LuV", blurb: "24,576 EU/t plus 96,000 L/s steam.", itemId: "gregtech:gt.blockmachines@13102" },
  { id: "small-coal-boiler", name: "Small Coal Boiler", group: "steam", tier: "ULV", blurb: "120 L/s of steam from any furnace fuel.", itemId: "gregtech:gt.blockmachines@100" },
  { id: "large-coal-boiler", name: "Large Coal Boiler", group: "steam", tier: "LV", blurb: "300 L/s of steam from any furnace fuel.", itemId: "gregtech:gt.blockmachines@101" },
  { id: "solar-boiler", name: "简易太阳能锅炉", group: "steam", tier: "ULV", blurb: "Free steam from the sun. Calcifies on regular water.", itemId: SIMPLE_SOLAR_BOILER },
  { id: "lava-boiler", name: "Reinforced Lava Boiler", group: "steam", tier: "LV", blurb: "600 L/s of steam on 2.86 L/s of lava.", itemId: "gregtech:gt.blockmachines@102" },
  { id: "advanced-boiler", name: "Advanced Boiler", group: "steam", tier: "LV", blurb: "GT++ boilers: up to 2,250 L/s, safe and automatable.", itemId: "gregtech:gt.blockmachines@753" },
  { id: "large-bronze-boiler", name: "Large Bronze Boiler", group: "steam", tier: "MV", blurb: "1,200 L/t of steam on dual fuel.", itemId: "gregtech:gt.blockmachines@15529" },
  { id: "large-steel-boiler", name: "Large Steel Boiler", group: "steam", tier: "HV", blurb: "3,000 L/t of steam on dual fuel.", itemId: "gregtech:gt.blockmachines@15530" },
  { id: "large-titanium-boiler", name: "Large Titanium Boiler", group: "steam", tier: "EV", blurb: "4,000 L/t of SH steam on dual fuel.", itemId: "gregtech:gt.blockmachines@15531" },
  { id: "large-tungstensteel-boiler", name: "Large Tungstensteel Boiler", group: "steam", tier: "IV", blurb: "16,000 L/t of SH steam on dual fuel.", itemId: "gregtech:gt.blockmachines@15532" },
  { id: "railcraft-boiler", name: "Railcraft Boiler", group: "steam", tier: "ULV", blurb: "Up to 28,800 L/s of steam, after a long warm-up.", itemId: "railcraft:machine.beta@5" },
  { id: "thermal-boiler", name: "Thermal Boiler", group: "steam", tier: "IV", blurb: "Hot fluids to steam; cold comes back.", itemId: "gregtech:gt.blockmachines@15557" },
  { id: "large-heat-exchanger", name: "Large Heat Exchanger", group: "steam", tier: "EV", blurb: "Hot fluids to steam; cold comes back.", itemId: "gregtech:gt.blockmachines@1154" },
  { id: "whakawhiti-wera-xl", name: "Whakawhiti Wera XL", group: "steam", tier: "LuV", blurb: "32 heat exchangers in one block.", itemId: "gregtech:gt.blockmachines@31079" },
  { id: "extreme-heat-exchanger", name: "Extreme Heat Exchanger", group: "steam", tier: "IV", blurb: "Hot fluids to supercritical steam.", itemId: "gregtech:gt.blockmachines@32017" },
  { id: "large-steam-turbine", name: "Large Steam Turbine", group: "turbines", tier: "HV", blurb: "Steam in, EU out; the rotor decides.", itemId: "gregtech:gt.blockmachines@15524" },
  { id: "large-hp-steam-turbine", name: "Large HP Steam Turbine", group: "turbines", tier: "EV", blurb: "SH steam in; exhausts plain steam.", itemId: "gregtech:gt.blockmachines@15525" },
  { id: "large-sc-steam-turbine", name: "Large SC Steam Turbine", group: "turbines", tier: "LuV", blurb: "SC steam in; exhausts SH steam.", itemId: "gregtech:gt.blockmachines@15526" },
  { id: "xl-turbo-steam-turbine", name: "XL Turbo Steam Turbine", group: "turbines", tier: "EV", blurb: "Sixteen steam turbines; dense too.", itemId: "gregtech:gt.blockmachines@15519" },
  { id: "xl-turbo-hp-steam-turbine", name: "XL Turbo HP Steam Turbine", group: "turbines", tier: "IV", blurb: "Sixteen HP turbines; exhausts steam.", itemId: "gregtech:gt.blockmachines@15520" },
  { id: "xl-turbo-sc-steam-turbine", name: "XL Turbo SC Steam Turbine", group: "turbines", tier: "ZPM", blurb: "Sixteen SC turbines; exhausts SH.", itemId: "gregtech:gt.blockmachines@15521" },
  { id: "large-gas-turbine", name: "Large Gas Turbine", group: "turbines", tier: "EV", blurb: "Gas fuels at rotor efficiency.", itemId: "gregtech:gt.blockmachines@15527" },
  { id: "xl-turbo-gas-turbine", name: "XL Turbo Gas Turbine", group: "turbines", tier: "LuV", blurb: "Sixteen gas turbines in one.", itemId: "gregtech:gt.blockmachines@15522" },
  { id: "large-plasma-generator", name: "Large Plasma Generator", group: "turbines", tier: "LuV", blurb: "Plasma to EU and its cooled gas.", itemId: "gregtech:gt.blockmachines@15528" },
  { id: "xl-turbo-plasma-turbine", name: "XL Turbo Plasma Turbine", group: "turbines", tier: "ZPM", blurb: "Sixteen plasma turbines in one.", itemId: "gregtech:gt.blockmachines@15523" },
  { id: "thtr", name: "Thorium High Temperature Reactor", group: "reactors", tier: "ZPM", blurb: "Thorium pebbles to hot coolant.", itemId: "gregtech:gt.blockmachines@12733" },
  { id: "htgr", name: "High Temperature Gas-cooled Reactor", group: "reactors", tier: "ZPM", blurb: "TRISO pebbles to coolant and steam.", itemId: "gregtech:gt.blockmachines@12791" },
  { id: "lftr", name: "Liquid Fluoride Thorium Reactor", group: "reactors", tier: "IV", blurb: "Burns fuel salts for direct EU.", itemId: "gregtech:gt.blockmachines@751" },
  { id: "ic2-fluid-reactor", name: "Nuclear Reactor (fluid mode)", group: "reactors", tier: "EV", blurb: "A preset rod layout heating coolant.", itemId: "ic2:blockgenerator@5" },
  { id: "vacuum-reactor", name: "Vacuum Reactor", group: "reactors", tier: "EV", blurb: "Actively cooled nuke. Wire a freezer to recool its cells.", itemId: "ic2:blockgenerator@5" },
  { id: "dehp", name: "Deep Earth Heating Pump", group: "reactors", tier: "IV", blurb: "Geothermal steam or hot coolant.", itemId: "gregtech:gt.blockmachines@12729" },
  { id: "solar-tower", name: "Solar Tower", group: "passive", tier: "EV", blurb: "Heliostats heat solar salt. No fuel.", itemId: "gregtech:gt.blockmachines@863" },
  { id: "solar-panel", name: "Solar Panel", group: "passive", tier: "LV", blurb: "Flat daytime EU from sunlight.", itemId: "gregtech:gt.metaitem.01@32752" },
  { id: "large-naquadah-reactor", name: "Large Naquadah Reactor", group: "endgame", tier: "UV", blurb: "Naquadah fuel times coolant and booster.", itemId: "gregtech:gt.blockmachines@15537" },
  { id: "fusion-reactor", name: "Fusion Reactor", group: "endgame", tier: "LuV", blurb: "Makes plasma; charges its own drain.", itemId: "gregtech:gt.blockmachines@1193" },
  { id: "compact-fusion-reactor", name: "Compact Fusion Reactor", group: "endgame", tier: "LuV", blurb: "The fusion recipes at 64x the scale.", itemId: "gregtech:gt.blockmachines@32019" },
  { id: "eye-of-harmony", name: "Eye of Harmony", group: "endgame", tier: "UMV", blurb: "A materials machine with a power bill.", itemId: "gregtech:gt.blockmachines@15410" },
  { id: "antimatter", name: "Antimatter Forge", group: "endgame", tier: "UMV", blurb: "Grows and burns antimatter.", itemId: "goodgenerator:antimatterannihilationmatrix" },
  { id: "dyson-swarm", name: "Dyson Swarm", group: "endgame", tier: "UIV", blurb: "Orbital modules beaming power down.", itemId: "gregtech:gt.blockmachines@14001" },
  { id: WATER_TANK_CHOICE, name: "集水器", group: "other", blurb: "持续产水，通过输出槽接入管线。" },
];
