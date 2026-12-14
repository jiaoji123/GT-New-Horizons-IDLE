import multiblockResources from "./multiblock-resources.json";
import neiControllers from "../../src/factory/machines/construction/nei-controller-catalog.json";
import smelteryResources from "../../src/recipes/tinkers/smeltery-resources.json";
import { buildSmelteryRecipes, smelteryRecipeMachineId } from "../recipes/smeltery-recipes";
import { tinkersPartName } from "../../src/recipes/tinkers/assembly";
import type { Plugin, Connect } from "vite";
import { readFile, realpath } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { resolve, relative, isAbsolute, extname } from "node:path";
import type { IndexedResource } from "../../src/items/types";
import { tinkersParts, tinkersPart } from "../../src/items/tconstruct-parts";
import { supplementalItemIcon } from "../../src/items/supplemental-item-icons";
import { buildTinkersRecipes } from "../recipes/tinkers-recipes";
import { buildDryingRackRecipes } from "../recipes/tinkers-drying-rack";
import { DRYING_RACK_ITEM, DRYING_RACK_MAP } from "../../src/factory/machines/drying-rack/drying-rack";
import { buildEtfBlastFurnaceRecipes } from "../recipes/etf-blast-furnace";
import { buildSteamRecipes, steamRecipeMachineId } from "../recipes/steam-recipes";
import { BLAST_FURNACE_ITEM, BLAST_FURNACE_MAP } from "../../src/factory/machines/furnace/furnace-fuels";
import { buildCropBreederRecipes } from "../recipes/crop-breeder-recipes";
import { TIERS } from "../../src/recipes/types";
import { handleLan } from "../lan/lan-rooms";
import { relayLanClient } from "../lan/lan-client-relay";
import {
  buildSearchVocabulary,
  buildTextSearchIndex,
  queryTextSearchIndex,
  resolveSearchPhases,
} from "../../src/original/search/text-index";
import {
  parseSearchQuery,
  splitSearchTokens,
  matchSearchEntry,
  normalizeSearchText,
  type SearchEntryFields,
} from "../../src/original/search/text-search";
import { chineseResourceName } from "../../src/localization/resource-names";
import { pinyinAliases } from "../../src/localization/pinyin-search";
import { matchesModSearch } from "../../src/localization/mod-names";
import { buildMachineCatalog } from "../../src/factory/machines/machine-catalog";
import { sortResourceMatches, getResourceModId } from "./resource-sort";
import { createIconPack, ICON_PACK_DIR } from "./icon-pack";
import { NON_RECIPE_GROUPS, NON_RECIPE_SOURCES, ROCKET_GENERATOR_VARIANTS } from "../../src/factory/power/non-recipe-sources";
import powerTiers from "../../src/factory/power/power-tiers.json";
import { GENERATORS_MAP } from "../recipes/generator-maps";
import { cropsNhSeedResources } from "../../src/factory/agriculture/breeding/seed-resources";
import { datasetRoot, datasetVersion, publicRoot } from "../runtime-paths";
const indexFile = resolve(datasetRoot, "resource-index.json.gz");
const ICON_DATASET = datasetVersion;
const ICON_PREFIX = `/datasets/gtnh/${ICON_DATASET}/textures/rendered/`;
const iconPack = createIconPack(ICON_PACK_DIR, ICON_DATASET);
function imageContentType(pathLike: string) {
  const ext = extname(pathLike).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  return "image/png";
}
const unzip = promisify(gunzip);
async function loadIndex() {
  const raw = JSON.parse((await unzip(await readFile(indexFile))).toString("utf8"));
  const missingParts = new Set(tinkersParts);
  const resources: IndexedResource[] = (raw.resourceIndex as IndexedResource[])
    // A wildcard metadata entry duplicates its base item under the same name; the browser lists the base only.
    .filter((r: IndexedResource) => !r.id.endsWith("@32767") && r.id !== "cropsnh:genericseed")
    .map((r) => {
      const supplemental = r.kind === "item" ? tinkersPart(r.id) : undefined;
      if (supplemental) missingParts.delete(supplemental);
      const translatedName = !r.iconPath && supplemental ? supplemental.translatedName : chineseResourceName(r);
      const name = translatedName || r.displayName;
      const correctedName = !name || name === r.id || /未知|\bunknown\b/i.test(name) ? tinkersPartName(r) : undefined;
      return {
        ...r,
        displayName: r.iconPath ? r.displayName : supplemental?.displayName ?? r.displayName,
        iconPath: r.iconPath ?? supplemental?.iconPath ?? (r.kind === "item" ? supplementalItemIcon(r.id) : undefined),
        translatedName: correctedName ?? translatedName,
      };
    });
  resources.push(...missingParts);
  const byResourceKey = new Map(resources.map((resource, index) =>
    [resource.kind + ":" + resource.id.toLowerCase(), index]));
  for (const supplemental of [...smelteryResources, ...(multiblockResources as IndexedResource[])]) {
    const key = supplemental.kind + ":" + supplemental.id;
    const index = byResourceKey.get(key);
    if (index === undefined) {
      byResourceKey.set(key, resources.length);
      resources.push(supplemental);
      continue;
    }
    const current = resources[index];
    resources[index] = {
      ...supplemental, ...current,
      translatedName: current.translatedName ?? supplemental.translatedName,
      iconPath: current.iconPath ?? ("iconPath" in supplemental ? supplemental.iconPath : undefined),
    };
  }
  resources.push(...cropsNhSeedResources);
  for (const [id, displayName] of Object.entries(neiControllers.additional)) {
    if (!byResourceKey.has("item:" + id)) {
      resources.push({ id, displayName, kind: "item", recipeCount: 0 });
    }
  }
  if (!resources.some((r) => r.kind === "item" && r.id.toLowerCase() === "lootgames:lootgamesmasterblock")) {
    resources.push({
      kind: "item",
      id: "lootgames:LootGamesMasterBlock",
      displayName: "Puzzle Master",
      translatedName: "谜题大师",
      iconPath: "/loot-games/puzzle-master-cube.png",
      recipeCount: 0,
    });
  }
  // Catalog icons can carry only registry identity; the exported resource supplies its artwork.
  const resourceByKey = new Map(
    (raw.resources as IndexedResource[]).map((r) => [`${r.kind}:${r.id}`, r]),
  );
  const recipeMapIcons = (
    raw.recipeMapIcons as Array<{ recipeMap: string; resource: IndexedResource }>
  ).map((entry) => ({
    ...entry,
    resource: {
      ...resourceByKey.get(`${entry.resource.kind}:${entry.resource.id}`),
      ...entry.resource,
      iconPath:
        entry.resource.iconPath ??
        resourceByKey.get(`${entry.resource.kind}:${entry.resource.id}`)?.iconPath,
    },
  }));
  const lookup = JSON.parse(
    (
      await unzip(
        await readFile(
          resolve(datasetRoot, "recipe-lookup-index.json.gz"),
        ),
      )
    ).toString("utf8"),
  ) as {
    recipeMaps: string[];
    entries: Array<[string, Array<[number, number[]]>]>;
    recipeIds: string[];
    searchText: string[];
    tierIndexes: number[];
    shards: Array<{ start: number; end: number; path: string }>;
  };
  // Fold wildcard metadata lookups into their base item: a wooden brick form's "used by" recipes are only indexed
  // under @32767 in the export, while the item itself is listed by its base id.
  const mergedEntries = new Map<string, Map<number, Set<number>>>();
  for (const [key, groups] of lookup.entries) {
    const parts = key.split(":");
    if (parts.length < 3) continue;
    // Keep the explicit wildcard separate so exact variants can find it without inheriting base-only uses.
    const keys = key.endsWith("@32767") ? [key, key.slice(0, -"@32767".length)] : [key];
    for (const nextKey of keys) {
      let maps = mergedEntries.get(nextKey);
      if (!maps) mergedEntries.set(nextKey, (maps = new Map()));
      for (const [map, ids] of groups) {
        let set = maps.get(map);
        if (!set) maps.set(map, (set = new Set()));
        for (const recipe of ids) set.add(recipe);
      }
    }
  }
  const machineMapIcons = recipeMapIcons.slice();
  const supplementalRecipes = new Map([...buildTinkersRecipes(resources), ...buildCropBreederRecipes(resources),
    ...buildSmelteryRecipes([...resourceByKey.values(), ...resources]),
    ...buildEtfBlastFurnaceRecipes(resources), ...buildSteamRecipes(resources), ...buildDryingRackRecipes(resources)]
    .map((recipe) => [recipe.id, recipe]));
  for (const recipe of supplementalRecipes.values()) {
    if (!lookup.recipeMaps.includes(recipe.machineType)) {
      lookup.recipeMaps.push(recipe.machineType);
      const machine = recipe.machineType === BLAST_FURNACE_MAP ? BLAST_FURNACE_ITEM
        : recipe.machineType === DRYING_RACK_MAP ? DRYING_RACK_ITEM
        : steamRecipeMachineId(recipe.machineType) ?? smelteryRecipeMachineId(recipe.machineType);
      const index = machine ? byResourceKey.get("item:" + machine) : undefined;
      const resource = index === undefined ? recipe.inputs[0] : resources[index];
      const entry = { recipeMap: recipe.machineType, resource };
      recipeMapIcons.push(entry);
      if (recipe.machineType === BLAST_FURNACE_MAP) machineMapIcons.push(entry);
    }
    const map = lookup.recipeMaps.indexOf(recipe.machineType);
    const index = lookup.recipeIds.length;
    lookup.recipeIds.push(recipe.id);
    lookup.searchText.push([recipe.name, recipe.machineType, ...[...recipe.inputs, ...recipe.outputs]
      .map((item) => item.displayName ?? item.id)].join(" "));
    lookup.tierIndexes.push(recipe.minimumTier ? TIERS.indexOf(recipe.minimumTier) : -1);
    const keys = new Set([
      ...recipe.outputs.map((item) => `recipes:${item.kind}:${item.id}`),
      ...recipe.inputs.flatMap((item) => [item, ...(item.alternatives ?? [])]
        .map((face) => `uses:${face.kind}:${face.id}`)),
    ]);
    for (const itemKey of keys) {
      const key = (recipe.machineType === BLAST_FURNACE_MAP || steamRecipeMachineId(recipe.machineType)) ? itemKey.replace(/@32767$/, "") : itemKey;
      for (const lookupKey of key === itemKey ? [key] : [key, itemKey]) {
        let maps = mergedEntries.get(lookupKey);
        if (!maps) mergedEntries.set(lookupKey, (maps = new Map()));
        let indices = maps.get(map);
        if (!indices) maps.set(map, (indices = new Set()));
        indices.add(index);
      }
    }
  }
  lookup.entries = [...mergedEntries].map(([key, maps]) => [
    key,
    [...maps].map(([map, ids]) => [map, [...ids]]),
  ]);
  // One synthetic "Generators" tab for every fuel map, appended last (the browser sorts it to the front).
  lookup.recipeMaps.push(GENERATORS_MAP);
  recipeMapIcons.push({
    recipeMap: GENERATORS_MAP,
    resource: {
      kind: "item",
      id: "factoryflow:generators",
      displayName: "Generators",
      translatedName: "发电机",
      recipeCount: 0,
    },
  });
  const directionCounts = new Map<string, { madeBy: number; usedBy: number }>();  const sources = { plants: new Set<string>(), bees: new Set<string>() };
  const plantMaps = new Set(["Crop Farm", "IC2 Crop", "Tree Growth Simulator"]);
  for (const [key, groups] of lookup.entries) {
    const colon = key.indexOf(":");
    const mode = key.slice(0, colon);
    const resourceKey = key.slice(colon + 1);
    const entry = directionCounts.get(resourceKey) ?? { madeBy: 0, usedBy: 0 };
    const count = groups.reduce((sum, [, ids]) => sum + ids.length, 0);
    if (mode === "recipes") {
      entry.madeBy += count;
      for (const [mapId, ids] of groups) {
        if (!ids.length) continue;
        const map = lookup.recipeMaps[mapId];
        if (plantMaps.has(map)) sources.plants.add(resourceKey);
        if (map === "Bee Produce") sources.bees.add(resourceKey);
      }
    } else if (mode === "uses") {
      entry.usedBy += count;
    }
    directionCounts.set(resourceKey, entry);
  }
  const ids = resources.map((_, i) => i);
  const fields: SearchEntryFields[] = resources.map((r) => ({
    nameText: normalizeSearchText(`${r.displayName || ""} ${r.translatedName || ""}`),
    name: [
      ...splitSearchTokens(`${r.displayName || ""} ${r.translatedName || ""}`),
      ...pinyinAliases(r.translatedName ?? r.displayName ?? ""),
    ],
    id: splitSearchTokens(r.id),
    text: splitSearchTokens((r.tooltip || []).join(" ")),
  }));
  const text = fields.map((f) => [...(f.name || []), ...(f.id || []), ...(f.text || [])].join(" "));
  return {
    resources,
    machineProfiles: buildMachineCatalog(
      machineMapIcons,
      raw.machineHandlerIcons,
      resources,
      lookup.recipeMaps,
    ),
    lookup,
    supplementalRecipes,
    recipeMapIcons,
    machineHandlerIcons: raw.machineHandlerIcons as Array<{
      familyId: string;
      resource: IndexedResource;
      tiers?: Array<{ resource: IndexedResource }>;
    }>,
    directionCounts,
    sources,
    ids,
    fields,
    index: buildTextSearchIndex(text, ids),
    vocabulary: buildSearchVocabulary(resources.map((r) => r.displayName || r.id)),
  };
}
let pending: ReturnType<typeof loadIndex> | undefined;
function getIndex() {
  return (pending ??= loadIndex().catch((e) => {
    pending = undefined;
    throw e;
  }));
}
const within = (root: string, path: string) => {
  const rel = relative(root, path);
  return rel !== ".." && !rel.startsWith("..\\") && !rel.startsWith("../") && !isAbsolute(rel);
};
export type LocalDataset = Awaited<ReturnType<typeof loadIndex>>;
const powerSourceCache = new WeakMap<LocalDataset, unknown>();
/** The original project's non-recipe machines, with the local artwork and Chinese name of each icon item. */
function powerSourcesOf(data: LocalDataset) {
  const cached = powerSourceCache.get(data);
  if (cached) return cached;
  const byId = new Map(data.resources.map((resource) => [resource.id, resource]));
  const result = {
    groups: NON_RECIPE_GROUPS,
    sources: NON_RECIPE_SOURCES.map((source) => {
      const resource = source.itemId ? byId.get(source.itemId) : undefined;
      return { ...source, resource, variants: powerVariants(source, byId) };
    }),
  };
  powerSourceCache.set(data, result);
  return result;
}
const TIER_ADJECTIVE =
  /^(?:Basic|Advanced|Turbo Supercharging|Turbo|Supercharging|Ultimate|Elite|Epic|Vulcan|Novice|Adept|Master|Grandmaster)\s+/i;
/** The family name left after the tier adjective and the Mk/voltage suffix: "Advanced Boiler [MV]" -> "Boiler". */
function familyNoun(name: string): string {
  return name
    .replace(TIER_ADJECTIVE, "")
    .replace(/\s*(?:Mk-?[IVX]+|\b[IVX]+|\[[A-Z]+\])\s*$/i, "")
    .trim();
}
/**
 * The machine item for every tier a source offers. GT lays a singleblock family out as consecutive ids, so the base
 * item plus the tier index names the variant; a sibling that belongs to another family (the id after a short family)
 * is rejected and the base icon stays, with only the tier tag stepping.
 */
function powerVariants(
  source: (typeof NON_RECIPE_SOURCES)[number],
  byId: Map<string, IndexedResource>,
): Array<{ tier: string; itemId?: string; resource?: IndexedResource }> {
  if (source.id === "rocket-fuel-generator")
    return ROCKET_GENERATOR_VARIANTS.map((variant) => ({ ...variant, resource: byId.get(variant.itemId) }));
  const base = source.itemId ? byId.get(source.itemId) : undefined;
  const tiers = (powerTiers as Record<string, string[]>)[source.id];
  if (!tiers?.length)
    return [{ tier: source.tier ?? "NONE", itemId: source.itemId, resource: base }];
  const match = /^(.*@)(\d+)$/.exec(source.itemId ?? ""),
    noun = familyNoun(base?.displayName ?? source.name);
  return tiers.map((tier, index) => {
    let resource = base;
    if (match && index > 0) {
      const candidate = byId.get(`${match[1]}${Number(match[2]) + index}`);
      if (candidate && familyNoun(candidate.displayName ?? "").includes(noun)) resource = candidate;
    }
    return { tier, itemId: resource?.id ?? source.itemId, resource };
  });
}
import { handleRecipeRequest, resolveSaveData } from "../recipes/recipes-api";
const install = (middlewares: Connect.Server) => {
  middlewares.use(localDataHandler);
};
/**
 * The dataset and API routes as a plain middleware, so the Vite plugin and the portable standalone server share one
 * implementation. Calls `next` only for requests it does not answer.
 */
export const localDataHandler: Connect.NextHandleFunction = (req, res, next) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/healthz" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" }).end("ok\n");
      return;
    }
    if (url.pathname.startsWith("/api/lan/remote/")) {
      relayLanClient(url.pathname.slice("/api/lan/remote/".length), url.searchParams.get("host"), req, res);
      return;
    }
    if (url.pathname.startsWith("/api/lan/")) {
      void handleLan(url.pathname.slice("/api/lan/".length), req, res);
      return;
    }
    if (url.pathname === "/api/save-data" && req.method === "POST") {
      void (async () => {
        let size = 0;
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += bytes.length;
          if (size > 2 * 1024 * 1024) throw new Error("存档引用过大");
          chunks.push(bytes);
        }
        const answer = await resolveSaveData(
          JSON.parse(Buffer.concat(chunks).toString("utf8")),
          await getIndex(),
        );
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify(answer));
      })().catch((error) => {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(
          JSON.stringify({ error: error instanceof Error ? error.message : "存档数据读取失败" }),
        );
      });
      return;
    }
    if (req.method !== "GET") {
      next();
      return;
    }
    if (url.pathname === "/api/machines") {
      void getIndex()
        .then((data) => {
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify(data.machineProfiles));
        })
        .catch(() => {
          res.statusCode = 500;
          res.end("机器列表读取失败");
        });
      return;
    }
    if (url.pathname === "/api/power-sources") {
      void getIndex()
        .then((data) => {
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify(powerSourcesOf(data)));
        })
        .catch(() => {
          res.statusCode = 500;
          res.end("非配方机器列表读取失败");
        });
      return;
    }
    if (url.pathname === "/api/resource") {
      void getIndex()
        .then((data) => {
          const id = url.searchParams.get("id");
          const kind = url.searchParams.get("kind") || "item";
          const resource = data.resources.find((r) => r.id === id && r.kind === kind);
          res.statusCode = resource ? 200 : 404;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify(resource || { error: "本地资源索引中没有该物品" }));
        })
        .catch(() => {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "本地物品索引读取失败" }));
        });
      return;
    }
    if (url.pathname === "/api/recipes") {
      void handleRecipeRequest(url, getIndex)
        .then((data) => {
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify(data));
        })
        .catch((error) => {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(
            JSON.stringify({ error: error instanceof Error ? error.message : "配方查询失败" }),
          );
        });
      return;
    }
    if (url.pathname === "/api/resources") {
      void (async () => {
        const data = await getIndex();
        const input = (url.searchParams.get("query") || "").slice(0, 200);
        const offset = Math.max(0, Math.floor(Number(url.searchParams.get("offset")) || 0));
        const limit = Math.max(
          1,
          Math.min(2000, Math.floor(Number(url.searchParams.get("limit")) || 120)),
        );
        const modToken = /@([\p{L}\p{N}_.+-]+)/gu;
        const mod = input.matchAll(modToken).next().value?.[1]?.toLowerCase();
        const text = input.replace(modToken, "").trim();
        const modMatches = new Map<string, boolean>();
        const chineseTerms = text.match(/\p{Script=Han}+/gu) ?? [];
        const query = parseSearchQuery(text.replace(/\p{Script=Han}+/gu, " ").trim());
        const requestedSort = url.searchParams.get("sort") || "popular";
        const sort = (
          ["name", "mod", "made", "uses", "popular", "relevance"].includes(requestedSort)
            ? requestedSort
            : "popular"
        ) as Parameters<typeof sortResourceMatches>[2];
        const filter = url.searchParams.get("filter") || "all";
        const answer = resolveSearchPhases(query, data.vocabulary, (q, options) => {
          const candidates = queryTextSearchIndex(data.index, q, options) ?? data.ids;
          const matches: Array<{ resourceIndex: number; score: number }> = [];
          for (const i of candidates) {
            const r = data.resources[i];
            if (!r.iconPath) continue;
            if (
              chineseTerms.some(
                (term) =>
                  !`${r.translatedName ?? ""} ${r.displayName ?? ""} ${(r.tooltip ?? []).join(" ")}`.includes(
                    term,
                  ),
              )
            )
              continue;
            if (filter === "board") continue;
            if ((filter === "item" || filter === "fluid") && r.kind !== filter) continue;
            if (
              (filter === "plants" || filter === "bees") &&
              !data.sources[filter].has(`${r.kind}:${r.id}`)
            )
              continue;
            if (mod) {
              const id = getResourceModId(r).toLowerCase();
              let matchesMod = modMatches.get(id);
              if (matchesMod === undefined) {
                matchesMod = matchesModSearch(id, mod);
                modMatches.set(id, matchesMod);
              }
              if (!matchesMod) continue;
            }
            const score = matchSearchEntry(q, data.fields[i], options);
            if (score !== undefined)
              matches.push({
                resourceIndex: i,
                score:
                  score > 0
                    ? score +
                      Math.log10(1 + (r.recipeCount ?? 0)) / 10 -
                      (r.displayName ?? r.id).length / 400
                    : score,
              });
          }
          return matches;
        });
        const matches = sortResourceMatches(
          { resourceIndex: data.resources },
          answer.results,
          sort,
          data.directionCounts,
        );
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(
          JSON.stringify({
            total: matches.length,
            resources: matches
              .slice(offset, offset + limit)
              .map((x) => data.resources[x.resourceIndex]),
            phase: answer.phase,
          }),
        );
      })().catch(() => {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(
          JSON.stringify({ error: "无法读取本地资源索引，请确认原项目的数据文件仍在原位置。" }),
        );
      });
      return;
    }
    if (
      !url.pathname.startsWith("/datasets/gtnh/local-2.9.0-rc-2/textures/") &&
      !url.pathname.startsWith("/nei/")
    ) {
      next();
      return;
    }
    void (async () => {
      // The pack answers first; a name it does not hold, or a disabled pack, falls through to the files below.
      if (url.pathname.startsWith(ICON_PREFIX)) {
        const name = decodeURIComponent(url.pathname.slice(ICON_PREFIX.length));
        const packed = name && !name.includes("/") ? await iconPack.read(name) : undefined;
        if (packed) {
          res.setHeader("Content-Type", imageContentType(name));
          res.setHeader("Content-Length", String(packed.length));
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          res.end(packed);
          return;
        }
      }
      const decoded = decodeURIComponent(url.pathname);
      const root = await realpath(publicRoot);
      const path = await realpath(resolve(root, "." + decoded));
      if (
        !within(root, path) ||
        ![".png", ".webp", ".jpg", ".jpeg", ".gif"].includes(extname(path).toLowerCase())
      ) {
        res.statusCode = 404;
        res.end();
        return;
      }
      res.setHeader("Content-Type", imageContentType(path));
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      const stream = createReadStream(path);
      stream.on("error", () => {
        if (!res.headersSent) res.statusCode = 404;
        res.end();
      });
      stream.pipe(res);
    })().catch(() => {
      res.statusCode = 404;
      res.end();
    });
};
export function resourcesPlugin(): Plugin {
  return {
    name: "shared-local-resources",
    configureServer(server) {
      install(server.middlewares);
    },
    configurePreviewServer(server) {
      install(server.middlewares);
    },
  };
}
