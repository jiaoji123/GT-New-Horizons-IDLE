import { powerPlannerData, resolvePowerResource, type PowerResourceRef } from "./planner/planner-data";

type SolidFuel = { name: string; burnTicks: number; resource: PowerResourceRef };

const fromWorkbook = powerPlannerData.boilerFuels.bronzeSolid.flatMap(({ name, euPerItem }) => {
  const resource = resolvePowerResource(name);
  if (!resource || resource.kind !== "item" || !euPerItem || !Number.isFinite(euPerItem)) return [];
  const fuel: SolidFuel = { name, burnTicks: euPerItem, resource };
  const crushed = name === "Diamond" ? resolvePowerResource("Crushed Diamond Ore") : undefined;
  return crushed ? [fuel, { ...fuel, name: "Crushed Diamond Ore", resource: crushed }] : [fuel];
});

function vanillaFuel(id: string, name: string, burnTicks: number): SolidFuel {
  const resource = resolvePowerResource(name) ?? { kind: "item" as const, id: `minecraft:${id}`, displayName: name };
  return { name, burnTicks, resource };
}
const woodTypes = ["Oak", "Spruce", "Birch", "Jungle", "Acacia", "Dark Oak"];
const woods = woodTypes.flatMap((name, index) => {
  const planksId = index ? `planks@${index}` : "planks";
  const logId = index < 4 ? (index ? `log@${index}` : "log") : (index === 4 ? "log2" : "log2@1");
  return [vanillaFuel(planksId, `${name} Wood Planks`, 300), vanillaFuel(logId, `${name} Wood`, 300)];
});

export const solidFuels: readonly SolidFuel[] = [...fromWorkbook, vanillaFuel("stick", "Stick", 100), ...woods];
const byId = new Map(solidFuels.map((fuel) => [fuel.resource.id.replace(/@0$/, ""), fuel]));
const byName = new Map(solidFuels.map((fuel) => [fuel.name, fuel]));
export const solidFuelById = (id: string) => byId.get(id.replace(/@0$/, ""));
export const solidFuelByName = (name: string) => byName.get(name);
