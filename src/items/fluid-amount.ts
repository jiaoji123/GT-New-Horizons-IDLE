/** The recipe uses whole litres unless its listed amount is below one litre. */
export function fluidRecipeAmount(litres: number) {
  return litres >= 1 ? Math.round(litres) : litres;
}

export function formatRecipeLitres(litres: number) {
  return litres >= 1 ? fluidRecipeAmount(litres).toLocaleString()
    : litres.toLocaleString(undefined, { maximumSignificantDigits: 12 });
}

/** Tanks may keep sub-litre fractions from continuous transport until a litre accumulates. */
export function formatStoredLitres(litres: number, subLitreRecipe = false) {
  return subLitreRecipe && litres < 1 ? formatRecipeLitres(litres) : Math.floor(litres).toLocaleString();
}
