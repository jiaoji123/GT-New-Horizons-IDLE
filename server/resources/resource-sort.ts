import type { IndexedResource } from "../../src/items/types";
type LoadedRecipeIndex = { resourceIndex: IndexedResource[] };
type ResourceQuerySort = "name" | "mod" | "recipes" | "made" | "uses" | "popular" | "relevance";
export function getResourceModId(resource: { id: string; kind: string }): string {
  const colon = resource.id.indexOf(":");
  if (colon > 0) {
    return resource.id.slice(0, colon);
  }
  return resource.kind === "fluid" ? "fluids" : "other";
}
export function sortResourceMatches(
  catalog: LoadedRecipeIndex,
  matches: Array<{ resourceIndex: number; score: number }>,
  sort: ResourceQuerySort,
  directionCounts: Map<string, { madeBy: number; usedBy: number }>,
  popularity?: Map<string, number>,
) {
  const nameOf = (match: { resourceIndex: number }) => {
    const resource = catalog.resourceIndex[match.resourceIndex];
    return (resource?.displayName ?? resource?.id ?? "").toLowerCase();
  };
  const modOf = (match: { resourceIndex: number }) =>
    getResourceModId(catalog.resourceIndex[match.resourceIndex]);
  const recipesOf = (match: { resourceIndex: number }) =>
    catalog.resourceIndex[match.resourceIndex]?.recipeCount ?? 0;
  const countsOf = (match: { resourceIndex: number }) => {
    const resource = catalog.resourceIndex[match.resourceIndex];
    return (
      (resource && directionCounts.get(`${resource.kind}:${resource.id}`)) ?? {
        madeBy: 0,
        usedBy: 0,
      }
    );
  };

  if (sort === "name") {
    return [...matches].sort((left, right) => nameOf(left).localeCompare(nameOf(right)));
  }
  if (sort === "mod") {
    return [...matches].sort(
      (left, right) =>
        modOf(left).localeCompare(modOf(right)) || nameOf(left).localeCompare(nameOf(right)),
    );
  }
  if (sort === "recipes") {
    return [...matches].sort(
      (left, right) =>
        recipesOf(right) - recipesOf(left) || nameOf(left).localeCompare(nameOf(right)),
    );
  }
  if (sort === "made") {
    return [...matches].sort(
      (left, right) =>
        countsOf(right).madeBy - countsOf(left).madeBy || nameOf(left).localeCompare(nameOf(right)),
    );
  }
  if (sort === "uses") {
    return [...matches].sort(
      (left, right) =>
        countsOf(right).usedBy - countsOf(left).usedBy || nameOf(left).localeCompare(nameOf(right)),
    );
  }

  if (sort === "popular") {
    // What the community actually builds, aggregated over shared setups. A
    // typed query still wins first: "steel" must find steel, not the most
    // popular thing named vaguely like it. Resources no plan has touched
    // fall back to the best-match order behind everything with a score.
    const popularityOf = (match: { resourceIndex: number }) => {
      const resource = catalog.resourceIndex[match.resourceIndex];
      return (resource && popularity?.get(`${resource.kind}:${resource.id}`)) ?? 0;
    };
    return [...matches].sort(
      (left, right) =>
        right.score - left.score ||
        popularityOf(right) - popularityOf(left) ||
        countsOf(right).madeBy - countsOf(left).madeBy ||
        nameOf(left).localeCompare(nameOf(right)),
    );
  }

  // Best match. Equal scores - and with nothing typed every score is 0 - fall
  // to the thing with the most ways to MAKE it, which is the item a planner
  // most likely came to place.
  return [...matches].sort(
    (left, right) => right.score - left.score || countsOf(right).madeBy - countsOf(left).madeBy,
  );
}
