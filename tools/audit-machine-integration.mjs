import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Inspect the same catalog and construction gates as placement; item presence alone is not playable support.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundled = await build({ stdin: { contents: 'export { buildMachineCatalog } from "./src/factory/machines/machine-catalog"; export { constructionParts, requiresConstruction } from "./src/factory/machines/construction"; export { chineseResourceName } from "./src/localization/resource-names"; export { NON_RECIPE_SOURCES } from "./src/factory/power/non-recipe-sources";', resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, packages: 'external', logLevel: 'silent' });
const filename = path.join(root, 'scratch/machine-audit.cjs');
const mod = new Module(filename); mod.filename = filename; mod.paths = Module._nodeModulePaths(root); mod._compile(bundled.outputFiles[0].text, filename);
const { buildMachineCatalog, constructionParts, requiresConstruction, chineseResourceName, NON_RECIPE_SOURCES } = mod.exports;
const read = name => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/gtnh/local-2.9.0-rc-2', name))));
const index = read('resource-index.json.gz'), lookup = read('recipe-lookup-index.json.gz');
const resources = index.resourceIndex.filter(r => !r.id.endsWith('@32767')).map(r => ({ ...r, translatedName: chineseResourceName(r) }));
const byId = new Map(resources.map(r => [r.id, r]));
const catalog = buildMachineCatalog(index.recipeMapIcons, index.machineHandlerIcons, resources, lookup.recipeMaps);
const tiers = JSON.parse(fs.readFileSync(path.join(root, 'src/factory/power/power-tiers.json'), 'utf8'));
// Match the non-recipe picker's tier expansion, including its family-name guard.
const noun = name => name.replace(/^(?:Basic|Advanced|Turbo Supercharging|Turbo|Supercharging|Ultimate|Elite|Epic|Vulcan|Novice|Adept|Master|Grandmaster)\s+/i, '').replace(/\s*(?:Mk-?[IVX]+|\b[IVX]+|\[[A-Z]+\])\s*$/i, '').trim();
const alternate = new Set();
for (const s of NON_RECIPE_SOURCES) {
  if (!s.itemId) continue;
  alternate.add(s.itemId);
  const base = byId.get(s.itemId), match = /^(.*@)(\d+)$/.exec(s.itemId);
  for (const [i] of (tiers[s.id] ?? []).entries()) {
    const candidate = match && byId.get(`${match[1]}${Number(match[2]) + i}`);
    if (candidate && noun(candidate.displayName ?? '').includes(noun(base?.displayName ?? s.name))) alternate.add(candidate.id);
  }
}
const handlers = new Map();
for (const h of index.machineHandlerIcons) for (const r of [h.resource, ...(h.tiers ?? []).map(t => t.resource)]) handlers.set(r.id, { ...r, familyId: h.familyId });
const catalogIds = new Set(catalog.map(m => m.itemId));
const blocked = catalog.filter(m => requiresConstruction(m.itemId, m.structureArt) && !constructionParts(m.itemId));
const noEntry = [...handlers.values()].filter(r => !catalogIds.has(r.id) && !alternate.has(r.id));
const alternativeOnly = [...handlers.values()].filter(r => !catalogIds.has(r.id) && alternate.has(r.id));
const escaped = text => String(text ?? '').replaceAll('|', '／').replaceAll('\n', ' ');
const name = r => { const full = byId.get(r.id) ?? r; return full.translatedName || full.displayName || r.id; };
const table = (headers, rows) => [headers.join(' | '), headers.map(() => '---').join(' | '), ...rows.map(row => row.map(escaped).join(' | '))].join('\n');
const overlap = blocked.filter(m => alternate.has(m.itemId));
const lines = ['# 机器接入情况盘点', '', '范围：本地 GTNH 2.9.0-RC-2 数据集的机器处理器索引、实际机器选择目录、非配方机器入口和搭建提交规则。按物品 ID 统计型号，不把不同等级误算为同一型号。本报告不是全部模组方块普查，也不证明已进入目录的机器特殊玩法全部实现。', '', '重新生成：在 FZGTNH-BASE 执行 `node tools/audit-machine-integration.mjs`。', '', '## 数量与判定', '', table(['项目', '型号数', '含义'], [ ['机器选择目录', catalog.length, '已有普通机器放置入口'], ['需要搭建的目录型号', catalog.filter(m => requiresConstruction(m.itemId, m.structureArt)).length, '按实际 requiresConstruction 判定'], ['有搭建材料清单', catalog.filter(m => constructionParts(m.itemId)).length, '存在 constructionParts；未逐台验证材料是否完整'], ['需要搭建但缺材料清单', blocked.length, '普通放置后无法提交完成，DEBUG 也受空清单限制'], ['上述型号同时有非配方入口', overlap.length, '非配方入口绕过搭建门槛，不能简单认定完全不可放置'], ['处理器索引有记录但两个入口均未找到', noEntry.length, '需补映射或明确其为不支持的设备；不等于全部缺失机器'], ['只在非配方入口找到的处理器型号', alternativeOnly.length, '含等级选择，不能误报为未加入'], ['处理器索引总型号', handlers.size, '基础资源与各等级去重'] ]), '', '这些分类有交集，不能直接相加。没有搭建门槛或已有清单，只代表通过入口检查，不代表特殊结构、燃料、副产物、并行、维度等规则都经过实机验收。电力规则覆盖表中的“已映射”也不等于正常玩法可用。', '', '## 本次点名的三台', '', table(['机器', '物品 ID', '配方分类', '结论'], [['工业流体加热器（Thermic Heating Device）','gregtech:gt.blockmachines@31077','Fluid Heater','目录、电力规则和搭建材料清单均已接入'],['大规模固化器（Mass Solidifier）','gregtech:gt.blockmachines@368','Fluid Solidifier','目录、电力规则和搭建材料清单均已接入'],['大型流体提取机（Large Fluid Extractor）','gregtech:gt.blockmachines@2730','Fluid Extractor','目录、电力规则和搭建材料清单均已接入']]), '', '## 有普通入口但被搭建门槛阻塞的完整清单', '', table(['机器名称','物品 ID','配方分类','非配方替代入口'], blocked.map(m => [m.label,m.itemId,m.recipeMaps.join('、'),alternate.has(m.itemId)?'有（运行规则另查）':'未找到'])), '', '## 处理器索引存在，但未找到放置入口', '', '这是静态入口缺口候选。蒸汽机、发电设备、特殊设备需逐项核实，不能仅凭名称推断配方或运行方式；纯部件和未进入处理器索引的设备不在本表内。', '', table(['机器名称','物品 ID','处理器家族'], noEntry.map(r => [name(r),r.id,r.familyId])), '', '## 已有非配方入口，避免重复开发', '', table(['机器名称','物品 ID','处理器家族'], alternativeOnly.map(r => [name(r),r.id,r.familyId])), '', '## 建议补齐顺序与边界', '', '1. 本轮106个缺清单型号已接入，详见106台多方块机器搭建材料清单.md；本表重新计算当前目录的剩余缺口。', '2. 逐项核实无入口候选，将正常加工设备补进目录；发电设备走非配方入口，不能只补一张图片。', '3. 另做逐台运行验收：配方筛选、能量、实际进度、并行／超频、产物和特殊规则。该静态盘点不代替游戏测试；入口存在不代表全部特殊机制完成。', '', '依据：src/factory/machines/machine-catalog.ts、construction.ts、ConstructionCard.tsx、construction-actions.ts；src/factory/board/Board.tsx；src/factory/power/non-recipe-sources.ts、power-tiers.json；server/resources-plugin.ts 的 powerVariants。非配方入口与普通入口的搭建行为不同，后续改入口时应重新生成本报告。', ''];
fs.writeFileSync(path.join(root, 'docs/机器接入情况盘点.md'), lines.join('\n'));
console.log(JSON.stringify({ catalog: catalog.length, blocked: blocked.length, overlap: overlap.length, noEntry: noEntry.length, alternativeOnly: alternativeOnly.length, missingNames: noEntry.map(name) }, null, 2));
