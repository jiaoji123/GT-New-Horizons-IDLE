import type { IndexedResource } from "../items/types";
export interface ResourceAmount extends IndexedResource {
  amount: number;
  consumed?: boolean;
  chance?: number;
  consumeChance?: number;
  alternatives?: ResourceAmount[];
  iconAtlas?: { dominantColor?: string };
}
export interface Recipe {
  id: string;
  name: string;
  machineType: string;
  minimumTier?: string;
  machineHandlers?: Array<{
    id: string;
    durationTicks?: number;
    eut?: number;
    minimumTier?: string;
  }>;
  durationTicks: number;
  eut: number;
  specialValue?: number;
  inputs: ResourceAmount[];
  outputs: ResourceAmount[];
  source?: { recipeMap?: string };
  metadata?: Record<string, unknown>;
}
export type Role = "takes" | "makes";
export type SideOp = "any" | "all" | "only";
export type Clause = IndexedResource & { role: Role };
export type RateView = "recipe" | "tick" | "second" | "minute" | "hour" | "ratio" | "eu";
export type BrowseMode = "recipes" | "uses";
export interface BrowserQuery {
  recipeId?: string;
  preferWorkbench?: boolean;
  clauses: Clause[];
  takesOp: SideOp;
  makesOp: SideOp;
  query: string;
  maxTier: string;
  exactTier?: boolean;
  map?: string;
  page: number;
}
export interface RecipeAnswer {
  overflow?: boolean;
  recipes: Recipe[];
  total: number;
  map: string;
  maps: Array<{ id: string; count: number; icon?: IndexedResource }>;
  catalysts: IndexedResource[];
}
export const TIERS = [
  "ULV",
  "LV",
  "MV",
  "HV",
  "EV",
  "IV",
  "LuV",
  "ZPM",
  "UV",
  "UHV",
  "UEV",
  "UIV",
  "UMV",
  "UXV",
  "MAX",
];

export type MachineTier = (typeof TIERS)[number] | "NONE" | "DEMO";
