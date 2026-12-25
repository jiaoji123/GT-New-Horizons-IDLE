import type { Recipe } from "./types";

// GTRecipeBuilder encodes CLEANROOM as -200 and combines it with low gravity as -300.
export function recipeNeedsCleanroom(recipe?: Recipe) {
  const special = recipe?.specialValue ?? recipe?.metadata?.specialValue;
  return special === -200 || special === -300 || recipe?.metadata?.requiresCleanroom === true;
}
