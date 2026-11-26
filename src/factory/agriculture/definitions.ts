import { dimensionResources, type ResourceDimension } from "./dimension-resources";

/**
 * The plants a plant card can grow. Trees are the six vanilla saplings plus sugar cane; the card's picture and the
 * tree menu use the sapling (or the cane) itself.
 *
 * The drop tables are this game's rule, not exported data: the local GTNH export has no tree-to-drop mapping. Every
 * harvest yields the plant's log (or the cane) and, when the plant has any, one more drop drawn by weight.
 */
export interface PlantDrop {
  id: string;
  weight: number;
  /** A guaranteed drop: every harvest yields one while its slot has room, and its weight is never compared. */
  guaranteed?: boolean;
}
export interface PlantDefinition {
  id: string;
  dimension?: ResourceDimension;
  label: string;
  /** The sapling, or the cane, drawn as the card's picture and as the row's icon in the tree menu. */
  seedId: string;
  /** Sorted for display: guaranteed drops first, then the heavier drops, which is the order of the output slots. */
  drops: readonly PlantDrop[];
}

const sapling = (meta: number) => (meta ? `minecraft:sapling@${meta}` : "minecraft:sapling");
const leaves = (meta: number) => (meta ? `minecraft:leaves@${meta}` : "minecraft:leaves");
const log = (meta: number) => (meta ? `minecraft:log@${meta}` : "minecraft:log");

export const PLANT_DEFINITIONS: readonly PlantDefinition[] = [
  {
    id: "oak",
    label: "橡树",
    seedId: sapling(0),
    drops: [
      { id: log(0), weight: 100, guaranteed: true },
      { id: leaves(0), weight: 60 },
      { id: sapling(0), weight: 20 },
      { id: "minecraft:apple", weight: 12 },
    ],
  },
  {
    id: "spruce",
    label: "云杉",
    seedId: sapling(1),
    drops: [
      { id: log(1), weight: 100, guaranteed: true },
      { id: leaves(1), weight: 60 },
      { id: sapling(1), weight: 20 },
    ],
  },
  {
    id: "birch",
    label: "白桦",
    seedId: sapling(2),
    drops: [
      { id: log(2), weight: 100, guaranteed: true },
      { id: leaves(2), weight: 60 },
      { id: sapling(2), weight: 20 },
    ],
  },
  {
    id: "jungle",
    label: "丛林树",
    seedId: sapling(3),
    drops: [
      { id: log(3), weight: 100, guaranteed: true },
      { id: leaves(3), weight: 60 },
      { id: sapling(3), weight: 20 },
    ],
  },
  {
    id: "acacia",
    label: "金合欢",
    seedId: sapling(4),
    drops: [
      { id: "minecraft:log2", weight: 100, guaranteed: true },
      { id: "minecraft:leaves2", weight: 60 },
      { id: sapling(4), weight: 20 },
    ],
  },
  {
    id: "dark_oak",
    label: "深色橡树",
    seedId: sapling(5),
    drops: [
      { id: "minecraft:log2@1", weight: 100, guaranteed: true },
      { id: "minecraft:leaves2@1", weight: 60 },
      { id: sapling(5), weight: 20 },
      { id: "minecraft:apple", weight: 12 },
    ],
  },
  {
    id: "sugar_cane",
    label: "甘蔗",
    seedId: "minecraft:reeds",
    drops: [{ id: "minecraft:reeds", weight: 100, guaranteed: true }],
  },
];

function buildDimensionDefinitions(dimension: ResourceDimension): readonly PlantDefinition[] {
  return dimensionResources[dimension].map(([id, label]) => ({
    id: `${dimension}:${id}`, dimension, label, seedId: id,
    drops: [{ id, weight: 100, guaranteed: true }],
  }));
}

const byDimension = {
  overworld: buildDimensionDefinitions("overworld"),
  nether: buildDimensionDefinitions("nether"),
  end: buildDimensionDefinitions("end"),
};
export const dimensionDefinitions = (dimension: ResourceDimension) => byDimension[dimension];

const byId = new Map([
  ...PLANT_DEFINITIONS,
  ...dimensionDefinitions("overworld"),
  ...dimensionDefinitions("nether"),
  ...dimensionDefinitions("end"),
].map((plant) => [plant.id, plant]));
export const DEFAULT_PLANT = byId.get("oak")!;
export function plantDefinition(id: string): PlantDefinition {
  const definition = byId.get(id);
  if (!definition) throw new Error("未知植物类型");
  return definition;
}
export const hasPlantDefinition = (id: string) => byId.has(id);
