import { smelteryRecipeMachineId } from "./smeltery-recipes";
import { fortuneLevel, recipeFortuneResource } from "../../src/items/fortune";
import blockedWorkbenchRecipes from "../../src/recipes/crafting/blocked-workbench-recipes.json";
import { machineProfile } from "../../src/factory/machines/machine-recipes";
import generatorFuels from "../../src/factory/energy/generator-fuels.json";
import { GENERATORS_MAP } from "./generator-maps";
import { buildPowerRecipes, powerRecipeMatches } from "./power-recipes";
import { readFile } from "node:fs/promises";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { datasetRoot } from "../runtime-paths";
import { basename, resolve } from "node:path";
import type { LocalDataset } from "../resources/resources-plugin";
import type { Recipe, ResourceAmount, Clause, RecipeAnswer } from "../../src/recipes/types";
import { TIERS } from "../../src/recipes/types";
import { chineseResourceName } from "../../src/localization/resource-names";
import { geneticCropSeedIndexId } from "../../src/factory/agriculture/breeding/core";
import { cropIdForIndexedSeed, indexedCropSeedId } from "../../src/factory/agriculture/breeding/seed-resources";
import {
  parseSearchQuery,
  splitSearchTokens,
  matchSearchEntry,
} from "../../src/original/search/text-search";
const blockedWorkbenchIds = new Set(blockedWorkbenchRecipes);
const unzip = promisify(gunzip);
const root = resolve(datasetRoot, "recipes-shards");
const shardCache = new Map<string, Promise<Recipe[]>>();
const lookupCache = new WeakMap<LocalDataset, Map<string, Array<[number, number[]]>>>();
const resourceCache = new WeakMap<LocalDataset, Map<string, ResourceAmount>>();
const cropSeedLookupCache = new WeakMap<LocalDataset, Promise<Map<string, number[]>>>();
function hydrate(
  resource: ResourceAmount,
  catalog: Map<string, ResourceAmount>,
  depth = 0,
): ResourceAmount {
  const cropSeedId = indexedCropSeedId(resource);
  const seed = cropSeedId && catalog.get(`item:${cropSeedId}`);
  // The exporter repeats wildcard-metadata resources (@32767) beside their base item. Recipes that name the
  // wildcard read as the base item, so a brick picked from the list and a brick in a recipe are the same resource.
  const wildcardMetadata = resource.id.endsWith("@32767");
  const canonical =
    seed
      ? { ...resource, id: seed.id, displayName: seed.displayName ?? resource.displayName,
          iconPath: seed.iconPath ?? resource.iconPath }
      : wildcardMetadata &&
    catalog.has(`${resource.kind}:${resource.id.slice(0, -"@32767".length)}`)
      ? { ...resource, id: resource.id.slice(0, -"@32767".length) }
      : resource;
  const indexed = catalog.get(`${canonical.kind}:${canonical.id}`);
  // Recipe quantities and predicates remain authoritative; the catalog fills display metadata only.
  const alternatives = canonical.alternatives?.length
    ? canonical.alternatives
    : indexed?.alternatives;
  return {
    ...recipeFortuneResource(canonical),
    ...(wildcardMetadata ? { wildcardMetadata: true } : {}),
    recipeCount: canonical.recipeCount ?? indexed?.recipeCount ?? 0,
    translatedName: seed ? seed.translatedName : chineseResourceName(canonical),
    displayName: canonical.displayName ?? indexed?.displayName,
    iconPath: canonical.iconPath ?? indexed?.iconPath,
    iconAtlas: canonical.iconAtlas ?? indexed?.iconAtlas,
    dominantColor: canonical.dominantColor ?? indexed?.dominantColor,
    tooltip: canonical.tooltip ?? indexed?.tooltip,
    alternatives:
      depth < 2 ? alternatives?.map((face) => hydrate(face, catalog, depth + 1)) : undefined,
  };
}
function loadShard(path: string) {
  const name = basename(path);
  if (!/^shard-\d+\.json\.gz$/.test(name)) throw new Error("本地分片路径无效");
  let pending = shardCache.get(name);
  if (!pending) {
    pending = readFile(resolve(root, name))
      .then(unzip)
      .then((b) => JSON.parse(b.toString("utf8")).recipes as Recipe[])
      .catch((e) => {
        shardCache.delete(name);
        throw e;
      });
    shardCache.set(name, pending);
    if (shardCache.size > 48) shardCache.delete(shardCache.keys().next().value!);
  }
  return pending;
}
function cropSeedRecipeLookup(data: LocalDataset, index: Map<string, Array<[number, number[]]>>) {
  let pending = cropSeedLookupCache.get(data);
  if (pending) return pending;
  pending = (async () => {
    const result = new Map<string, number[]>();
    const ids = new Set(["uses", "recipes"].flatMap((role) =>
      (index.get(`${role}:item:cropsnh:genericseed`) ?? []).flatMap(([, rows]) => rows)));
    for (const shard of data.lookup.shards) {
      const rows = [...ids].filter((id) => id >= shard.start && id < shard.end);
      if (!rows.length) continue;
      const recipes = await loadShard(shard.path);
      for (const id of rows) {
        const { inputs, outputs } = recipes[id - shard.start];
        for (const [role, resources] of [["uses", inputs ?? []], ["recipes", outputs ?? []]] as const) {
          const seeds = new Set(resources.flatMap((resource) =>
            [resource, ...(resource.alternatives ?? [])].flatMap((face) => indexedCropSeedId(face) ?? [])));
          for (const seed of seeds) {
            const key = `${role}:item:${seed}`;
            const matches = result.get(key);
            if (matches) matches.push(id);
            else result.set(key, [id]);
          }
        }
      }
    }
    return result;
  })().catch((error) => {
    cropSeedLookupCache.delete(data);
    throw error;
  });
  cropSeedLookupCache.set(data, pending);
  return pending;
}
function intersection(a: Set<number>, b: Set<number>) {
  return new Set([...a].filter((i) => b.has(i)));
}
function resourceMatches(r: ResourceAmount, c: Clause): boolean {
  return (
    r.kind === c.kind &&
    ([r, ...(r.alternatives ?? [])].some((face) => face.kind === c.kind && face.id === c.id) ||
      (c.alternatives ?? []).some((face) => resourceMatches(r, { ...face, role: c.role })))
  );
}
export async function handleRecipeRequest(
  url: URL,
  load: () => Promise<LocalDataset>,
): Promise<RecipeAnswer> {
  const rawClauses = JSON.parse(url.searchParams.get("clauses") || "[]") as Clause[];
  if (
    !Array.isArray(rawClauses) ||
    rawClauses.length > 16 ||
    rawClauses.some(
      (c) =>
        !c ||
        !["takes", "makes"].includes(c.role) ||
        typeof c.id !== "string" ||
        typeof c.kind !== "string" ||
        (c.nbt !== undefined && (typeof c.nbt !== "string" || c.nbt.length > 65536)) ||
        (c.wildcardMetadata !== undefined && typeof c.wildcardMetadata !== "boolean"),
    )
  )
    throw new Error("配方查询条件无效");
  const normalized = rawClauses.map((clause) => {
    const id = clause.kind === "item" &&
      (geneticCropSeedIndexId(clause.id) ?? indexedCropSeedId(clause));
    return id ? { ...clause, id } : clause;
  });
  const empty = { recipes: [], total: 0, map: "", maps: [], catalysts: [] };
  const machineItemId = url.searchParams.get("machineItemId");
  const data = await load();
  const profile = machineItemId ? machineProfile(machineItemId, data.machineProfiles) : undefined;
  if (machineItemId && !profile) throw new Error("该机器尚未接入配方配置");
  const workbench = url.searchParams.get("workbench") === "1";
  const requested = url.searchParams.get("map");
  const preferWorkbench = url.searchParams.get("preferWorkbench") === "1";
  if (!normalized.length && !profile && !workbench && !requested) return empty;
  let resources = resourceCache.get(data);
  if (!resources) {
    resources = new Map(
      data.resources.map((resource) => [
        `${resource.kind}:${resource.id}`,
        resource as ResourceAmount,
      ]),
    );
    resourceCache.set(data, resources);
  }
  const resourceCatalog = resources;
  const lookup = data.lookup;
  let index = lookupCache.get(data);
  if (!index) {
    index = new Map(lookup.entries);
    lookupCache.set(data, index);
  }
  function expandClause(clause: Clause, seen = new Set<string>()): Clause[] {
    const wildcard = clause.wildcardMetadata || clause.id.endsWith("@32767");
    const id = wildcard ? clause.id.replace(/@32767$/, "") : clause.id;
    const key = `${clause.kind}:${id}`;
    const identity = wildcard ? `${key}@32767` : key;
    if (seen.has(identity)) return [];
    seen.add(identity);
    const catalogEntry = resourceCatalog.get(key);
    if (id.startsWith("oredict:") || id.startsWith("choice:")) {
      return (catalogEntry?.alternatives ?? []).flatMap((entry) =>
        expandClause({ ...entry, role: clause.role }, seen));
    }
    const base = { ...clause, id, wildcardMetadata: undefined, alternatives: undefined };
    if (!wildcard) return [base];
    const prefix = `${key}@`;
    const variants = [];
    for (const [resourceKey, resource] of resourceCatalog) {
      if (!resourceKey.startsWith(prefix) || seen.has(resourceKey)) continue;
      seen.add(resourceKey);
      variants.push({ ...base, id: resource.id });
    }
    if (seen.has(key)) return variants;
    seen.add(key);
    return [base, ...variants];
  }

  const clauses = normalized.map((clause): Clause => {
    const { alternatives: _unused, ...base } = clause;
    const members = expandClause(base);
    if (members.length === 1 && members[0].id === base.id) return base;
    return { ...base, alternatives: members };
  });
  const takesOp = url.searchParams.get("takesOp") || "all",
    makesOp = url.searchParams.get("makesOp") || "all";
  const cropSeedIndex = clauses.some((clause) => [clause, ...(clause.alternatives ?? [])].some((face) => face.kind === "item" && cropIdForIndexedSeed(face.id)))
    ? await cropSeedRecipeLookup(data, index)
    : undefined;
  let candidates: Set<number> | undefined;
  for (const role of ["takes", "makes"] as const) {
    const side = clauses.filter((c) => c.role === role);
    if (!side.length) continue;
    const op = role === "takes" ? takesOp : makesOp;
    let group: Set<number> | undefined;
    for (const c of side) {
      const hits = new Set<number>();
      for (const face of [c, ...(c.alternatives ?? [])]) {
        const key = `${role === "takes" ? "uses" : "recipes"}:${face.kind}:${face.id}`;
        for (const [, ids] of index.get(key) ?? []) for (const id of ids) hits.add(id);
        for (const id of cropSeedIndex?.get(key) ?? []) hits.add(id);
      }
      group = group
        ? op === "any"
          ? new Set([...group, ...hits])
          : intersection(group, hits)
        : hits;
    }
    if (group) candidates = candidates ? intersection(candidates, group) : group;
  }
  const text = (url.searchParams.get("query") || "").slice(0, 200).trim();
  const q = parseSearchQuery(text.replace(/\p{Script=Han}+/gu, " "));
  const han = text.match(/\p{Script=Han}+/gu) || [];
  const max = TIERS.indexOf(url.searchParams.get("maxTier") || "all");
  // The Generators tab is client-side in the original; here its cards are synthesized from the extracted power flows.
  const powerRecipes = powerRecipeCache.get(data) ?? buildPowerRecipes(data.resources, GENERATORS_MAP);
  powerRecipeCache.set(data, powerRecipes);
  const powerMatches =
    !workbench && (clauses.length || text || requested === GENERATORS_MAP)
      ? powerRecipes.filter((recipe) =>
          powerRecipeMatches(recipe, clauses, takesOp, makesOp, text, max),
        )
      : [];
  // Recipe indices are contiguous by map in the exporter lookup; use its group memberships for exact map attribution.
  // Build once rather than scan the full entry table for every request.
  let mapIndexes = mapCache.get(data);
  if (!mapIndexes) {
    mapIndexes = new Int16Array(lookup.recipeIds.length);
    mapIndexes.fill(-1);
    for (const [, groups] of lookup.entries)
      for (const [map, ids] of groups) for (const i of ids) mapIndexes[i] = map;
    mapCache.set(data, mapIndexes);
  }
  const restrictedMaps = workbench ? ["Shaped Crafting", "Shapeless Crafting"] :
    profile?.recipeMaps ?? (!clauses.length && requested ? [requested] : undefined);
  const allowedMaps = restrictedMaps && new Set(restrictedMaps.map((map) => lookup.recipeMaps.indexOf(map)).filter((id) => id >= 0));
  if (allowedMaps && !candidates) {
    const key = JSON.stringify(restrictedMaps);
    let byMachine = machineCandidates.get(data);
    if (!byMachine) {
      byMachine = new Map();
      machineCandidates.set(data, byMachine);
    }
    let allowed = byMachine.get(key);
    if (!allowed) {
      allowed = new Set<number>();
      if (allowedMaps.size) {
        for (let i = 0; i < lookup.recipeIds.length; i++)
          if (allowedMaps.has(mapIndexes[i])) allowed.add(i);
      }
      if (byMachine.size >= 16) byMachine.delete(byMachine.keys().next().value!);
      byMachine.set(key, allowed);
    }
    candidates = allowed;
  }
  const hanNames = han.map((term) =>
    data.resources
      .filter((r) => (r.translatedName || "").includes(term))
      .map((r) => (r.displayName || "").toLowerCase())
      .filter(Boolean),
  );
  const filtered = [...(candidates || [])]
    .filter((i) => {
      if (allowedMaps && !allowedMaps.has(mapIndexes![i])) return false;
      if (blockedWorkbenchIds.has(lookup.recipeIds[i])) return false;
      if (max >= 0 && lookup.tierIndexes[i] > max) return false;
      const search = lookup.searchText[i] || "";
      if (hanNames.some((names) => !names.some((name) => search.toLowerCase().includes(name))))
        return false;
      return (
        q.terms.length === 0 ||
        matchSearchEntry(q, { nameText: search, name: splitSearchTokens(search) }) !== undefined
      );
    })
    .sort((a, b) => a - b);
  const buckets = new Map<number, number[]>();
  for (const i of filtered) {
    const m = mapIndexes[i];
    const list = buckets.get(m);
    if (list) list.push(i);
    else buckets.set(m, [i]);
  }
  const only = takesOp === "only" || makesOp === "only";
  const fetchRecipe = async (i: number) => {
    const supplemental = data.supplementalRecipes.get(lookup.recipeIds[i]);
    if (supplemental) return supplemental;
    const shard = lookup.shards.find((s) => i >= s.start && i < s.end);
    if (!shard) throw new Error("找不到配方分片");
    const recipes = await loadShard(shard.path);
    const recipe = recipes[i - shard.start];
    if (!recipe || recipe.id !== lookup.recipeIds[i]) throw new Error("配方索引与分片不一致");
    // A fuel recipe lists no EU; price it from the generator fuel table so the recipe card shows EU/t and burn time.
    const fuel =
      /generator fuels/i.test(recipe.machineType ?? "") && recipe.eut === 0
        ? generatorFuels.find((entry) =>
            recipe.inputs?.some((item) => item.id === entry.inputId),
          )
        : undefined;
    return {
      ...recipe,
      ...(fuel && fuel.specialValue > 0
        ? {
            eut: fuel.specialValue,
            durationTicks: Math.max(1, Math.round(fuel.eu / fuel.specialValue)),
          }
        : {}),
      inputs: (recipe.inputs || []).map((r) => hydrate(r, resourceCatalog)),
      outputs: (recipe.outputs || []).map((r) => hydrate(r, resourceCatalog)),
    };
  };
  const hasFortune = clauses.some((clause) => fortuneLevel(clause));
  if (only || hasFortune) {
    for (const [map, ids] of buckets) {
      const kept: number[] = [];
      for (let start = 0; start < ids.length; start += 24) {
        const batch = ids.slice(start, start + 24);
        const recipes = await Promise.all(batch.map(fetchRecipe));
        recipes.forEach((r, n) => {
          const valid = (["takes", "makes"] as const).every((role) => {
            const side = clauses.filter((c) => c.role === role);
            if (!side.length) return true;
            const op = role === "takes" ? takesOp : makesOp;
            const items = role === "takes" ? r.inputs.filter((x) => x.consumed !== false) : r.outputs;
            const exact = (item: ResourceAmount, clause: Clause) => resourceMatches(item, clause) &&
              (!fortuneLevel(clause) || fortuneLevel(item) === fortuneLevel(clause));
            if (op === "only" && !items.every((item) => side.some((clause) => exact(item, clause)))) return false;
            if (!side.some((clause) => fortuneLevel(clause))) return true;
            const found = (clause: Clause) => items.some((item) => exact(item, clause));
            return op === "any" ? side.some(found) : side.every(found);
          });
          if (valid) kept.push(batch[n]);
        });
      }
      if (kept.length) buckets.set(map, kept);
      else buckets.delete(map);
    }
  }
  const maps = [...buckets].map(([id, ids]) => ({
    id: lookup.recipeMaps[id],
    count: ids.length,
    icon: data.recipeMapIcons.find((x) => x.recipeMap === lookup.recipeMaps[id])?.resource,
  }));
  if (powerMatches.length)
    maps.unshift({
      id: GENERATORS_MAP,
      count: powerMatches.length,
      icon: data.recipeMapIcons.find((entry) => entry.recipeMap === GENERATORS_MAP)?.resource,
    });
  const offset = Math.max(0, Math.floor(Number(url.searchParams.get("offset")) || 0));
  const limit = Math.max(1, Math.min(24, Math.floor(Number(url.searchParams.get("limit")) || 6)));
  /** The synthetic Generators tab: its cards come from the extracted power flows, not from recipe shards. */
  const powerAnswer = () => ({
    recipes: powerMatches.slice(offset, offset + limit),
    total: powerMatches.length,
    map: GENERATORS_MAP,
    maps,
    catalysts: powerCatalysts(powerMatches, data),
  });
  if (preferWorkbench) {
    const priority = (id: string) => id === "Shaped Crafting" ? 0 : id === "Shapeless Crafting" ? 1 : 2;
    maps.sort((a, b) => priority(a.id) - priority(b.id));
  }
  const active = maps.find((m) => m.id === requested) || maps[0];
  if (!active) {
    if (powerMatches.length) return powerAnswer();
    return profile
      ? {
          ...empty,
          map: profile.recipeMaps[0],
          maps: profile.recipeMaps.map((id) => ({
            id,
            count: 0,
            icon: data.recipeMapIcons.find((entry) => entry.recipeMap === id)?.resource,
          })),
        }
      : empty;
  }
  if (active.id === GENERATORS_MAP) return powerAnswer();
  const mapId = lookup.recipeMaps.indexOf(active.id);
  const matches = buckets.get(mapId) || [];
  const recipes = await Promise.all(matches.slice(offset, offset + limit).map(fetchRecipe));
  const smelteryMachineId = smelteryRecipeMachineId(active.id);
  if (smelteryMachineId) {
    const machine = active.icon?.id === smelteryMachineId ? active.icon
      : data.resources.find((resource) => resource.kind === "item" && resource.id === smelteryMachineId);
    return { recipes, total: matches.length, map: active.id, maps, catalysts: machine ? [machine] : [] };
  }
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
  const entry = data.machineHandlerIcons.find((x) => norm(x.familyId) === norm(active.id));
  // The column is every machine the recipes of this map name in their `machineHandlers`: that list includes the
  // steam versions, steam presses and multiblocks that share the map, which no family-name match would find.
  const handlers = handlersOfMap(active.id, recipes, data);
  const seen = new Set<string>();
  let catalysts = handlers.flatMap((handler) => {
    const family = data.machineHandlerIcons.find(
      (item) => norm(item.familyId) === norm(handler.id),
    );
    if (family) {
      const list = family.tiers?.length
        ? [family.resource, ...family.tiers.map((tier) => tier.resource)]
        : [family.resource];
      return list;
    }
    const byName = data.resources.find(
      (resource) =>
        resource.kind === "item" &&
        resource.iconPath &&
        (resource.displayName === handler.label || resource.translatedName === handler.label),
    );
    return byName ? [byName] : [];
  });
  catalysts = catalysts.filter((resource) => {
    if (!resource || seen.has(`${resource.kind}:${resource.id}`)) return false;
    seen.add(`${resource.kind}:${resource.id}`);
    return true;
  });
  // Maps whose recipes carry no handler list fall back to the catalog, then to the old family match.
  if (!catalysts.length)
    catalysts = data.machineProfiles
      .filter((profile) => profile.recipeMaps.includes(active.id))
      .map((profile) => profile.resource);
  if (!catalysts.length)
    catalysts =
      entry?.tiers?.map((x) => x.resource) ||
      (entry ? [entry.resource] : active.icon ? [active.icon] : []);
  if (/^(shaped|shapeless) crafting$/i.test(active.id)) {
    const auto = data.resources.find((r) => r.displayName === "Auto Workbench (LV)");
    if (auto) catalysts = [auto];
  }
  return { recipes, total: matches.length, map: active.id, maps, catalysts };
}
const mapCache = new WeakMap<LocalDataset, Int16Array>();
const powerRecipeCache = new WeakMap<LocalDataset, Recipe[]>();

/** The machine icons for a page of synthesized power cards. */
function powerCatalysts(matches: Recipe[], data: LocalDataset) {
  const seen = new Set<string>(),
    list: LocalDataset["resources"] = [];
  for (const recipe of matches) {
    const itemId = recipe.metadata?.itemId;
    if (typeof itemId !== "string" || seen.has(itemId)) continue;
    const resource = data.resources.find(
      (entry) => entry.kind === "item" && entry.id === itemId && entry.iconPath,
    );
    if (resource) {
      seen.add(itemId);
      list.push(resource);
    }
  }
  return list;
}

const machineCandidates = new WeakMap<LocalDataset, Map<string, Set<number>>>();

const saveRecipeIds = new WeakMap<LocalDataset, Map<string, number>>();

/** The `machineHandlers` a map's recipes list, cached per dataset and map: the browser column's source. */
const mapHandlers = new WeakMap<LocalDataset, Map<string, Array<{ id: string; label: string }>>>();
function handlersOfMap(
  mapId: string,
  recipes: Recipe[],
  data: LocalDataset,
): Array<{ id: string; label: string }> {
  let cache = mapHandlers.get(data);
  if (!cache) mapHandlers.set(data, (cache = new Map()));
  const cached = cache.get(mapId);
  if (cached?.length) return cached;
  const list: Array<{ id: string; label: string }> = [],
    seen = new Set<string>();
  for (const recipe of recipes as Array<
    Recipe & { machineHandlers?: Array<{ id?: string; label?: string }> }
  >)
    for (const handler of recipe.machineHandlers ?? []) {
      if (!handler.id || seen.has(handler.id)) continue;
      seen.add(handler.id);
      list.push({ id: handler.id, label: handler.label ?? handler.id });
    }
  if (list.length) cache.set(mapId, list);
  return list;
}
export async function resolveSaveData(body: unknown, data: LocalDataset) {
  const request = body as { allowMissingRecipes?: boolean; allowMissingResources?: boolean;
    recipes?: string[]; resources?: Array<{ kind: string; id: string }> };
  if (
    !Array.isArray(request?.recipes) ||
    request.recipes.length > 2000 ||
    !request.recipes.every((id) => typeof id === "string" && id.length <= 4096) ||
    !Array.isArray(request.resources) ||
    request.resources.length > 10000 ||
    !request.resources.every(
      (item) =>
        item &&
        typeof item.id === "string" &&
        item.id.length <= 10000 &&
        typeof item.kind === "string",
    )
  )
    throw new Error("存档引用格式无效");
  let index = saveRecipeIds.get(data);
  if (!index) {
    index = new Map(data.lookup.recipeIds.map((id, i) => [id, i]));
    saveRecipeIds.set(data, index);
  }
  let catalog = resourceCache.get(data);
  if (!catalog) {
    catalog = new Map(
      data.resources.map((resource) => [
        `${resource.kind}:${resource.id}`,
        resource as ResourceAmount,
      ]),
    );
    resourceCache.set(data, catalog);
  }
  const resourceCatalog = catalog;
  const resources = [
    ...new Map(request.resources.map((item) => [`${item.kind}:${item.id}`, item])).values(),
  ].flatMap((item) => {
    const resource = resourceCatalog.get(`${item.kind}:${item.id}`);
    if (!resource && request.allowMissingResources === true) return [];
    if (!resource) throw new Error(`本地数据缺少物品：${item.id}`);
    return [resource];
  });
  const groups = new Map<string, Array<{ id: string; offset: number }>>();
  const recipes: Recipe[] = [];
  for (const id of new Set(request.recipes)) {
    const supplemental = data.supplementalRecipes.get(id);
    if (supplemental) {
      recipes.push(supplemental);
      continue;
    }
    const i = index.get(id);
    if (i === undefined) {
      if (request.allowMissingRecipes === true) continue;
      throw new Error(`本地数据缺少配方：${id}`);
    }
    const shard = data.lookup.shards.find((shard) => i >= shard.start && i < shard.end);
    if (!shard) throw new Error("配方分片索引缺失");
    const list = groups.get(shard.path) || [];
    list.push({ id, offset: i - shard.start });
    groups.set(shard.path, list);
  }
  const jobs = [...groups];
  for (let at = 0; at < jobs.length; at += 8)
    await Promise.all(
      jobs.slice(at, at + 8).map(async ([path, entries]) => {
        const shard = await loadShard(path);
        for (const entry of entries) {
          const recipe = shard[entry.offset];
          if (recipe?.id !== entry.id) throw new Error("配方索引与分片不一致");
          recipes.push({
            ...recipe,
            inputs: recipe.inputs.map((item) => hydrate(item, resourceCatalog)),
            outputs: recipe.outputs.map((item) => hydrate(item, resourceCatalog)),
          });
        }
      }),
    );
  return { recipes, resources };
}
