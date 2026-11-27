import type { Recipe } from "../types";

export const TINKERS_STENCIL = "匠魂模板台";
export const TINKERS_PARTS = "匠魂部件加工台";

export const isTinkersCraft = (recipe: Recipe) =>
  recipe.metadata?.localTinkers === true &&
  [TINKERS_STENCIL, TINKERS_PARTS].includes(recipe.machineType);
