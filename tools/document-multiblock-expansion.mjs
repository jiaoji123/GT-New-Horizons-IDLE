import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'src/factory/machines/multiblock-expansion.json'), 'utf8'));
const escape = value => String(value).replaceAll('|', '／').replaceAll('\n', ' ');
const table = (headers, rows) => [headers.join(' | '), headers.map(() => '---').join(' | '), ...rows.map(row => row.map(escape).join(' | '))].join('\n');
const entries = Object.entries(data.machines);
const lines = [
  '# 106台多方块机器搭建材料清单', '',
  '这份清单对应上一轮盘点中缺少搭建材料的106个机器型号，已统一接入 constructionParts。数据文件为 src/factory/machines/multiblock-expansion.json。原有清单不变。', '',
  '来源：[GT5-Unofficial 5.09.54.205](https://github.com/GTNewHorizons/GT5-Unofficial/tree/5.09.54.205)，与本地GTNH 2.9.0-RC-2客户端的GregTech版本一致。逐台保留官方Java类路径；使用结构字符串统计实体方块，并扣除所选仓口占用的外壳。结构坐标不在画布中模拟。', '',
  '主控制器在放置时另行处理，不重复列入提交材料。以下数量为单台，导入或堆叠的待搭建数量按现有流程乘以台数。可部分提交；DEBUG沿用一键完成规则。', '',
  '可变结构采用每台下方注明的一套基础布局。可替换部件通过现有下拉和“调整结构”使用；附加塔层、第二／第三环、完整T2/T3/T4结构切换不是仅替换一个方块，因此不伪装成可换部件，也不把多个互斥结构的材料相加收取。', '',
  '本轮补齐搭建材料和部件选择，不表示106台机器的全部原版特殊玩法已实现。主机／模块关联、太空电梯、净水厂信号与概率、专用冷却、启动能量等仍需各机器玩法适配与实机验证。普通机器入口、部分提交、DEBUG、结构替换和导入共用同一材料表。非配方菜单原有绕过搭建的行为未在此轮改变。', '',
  `总计：${entries.length}个型号、${entries.reduce((n, [, m]) => n + m.parts.length, 0)}行材料要求、${Object.keys(data.variants).length}组部件选项（选项组可被多台机器共用）。`, '',
  '重新生成本文：`node tools/document-multiblock-expansion.mjs`。本文显示实际接入数据，修改数量或部件后应重新生成。', '',
  '## 机器索引', '',
  table(['机器', '主方块ID', '材料行数'], entries.map(([id, m]) => [m.name, `\`${id}\``, m.parts.length])), '',
];
for (const [id, machine] of entries) {
  const link = `https://github.com/GTNewHorizons/GT5-Unofficial/blob/5.09.54.205/src/main/java/${machine.sourcePath}`;
  lines.push(`## ${machine.name}`, '', `主方块：\`${id}\`。`, '', `结构出处：[${machine.source}](${link})。${machine.baseline}`, '',
    table(['材料', '单台数量', '默认物品ID', '可替换选项组'], machine.parts.map(p => [p.label, p.count, `\`${p.id}\``, p.variants ? `${p.variants}（${data.variants[p.variants].length}种）` : '固定'])), '');
}
lines.push('## 可替换部件明细', '');
for (const [group, options] of Object.entries(data.variants)) {
  lines.push(`### ${group}`, '', ...options.map(v => `- ${v.label}：\`${v.id}\``), '');
}
fs.writeFileSync(path.join(root, 'docs/106台多方块机器搭建材料清单.md'), lines.join('\n'));
console.log(`Documented ${entries.length} machines`);
