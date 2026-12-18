import { formatStoredLitres } from "../items/fluid-amount";
import { canOpenLootBag } from "./loot-bag";
import { batteryCharge, SMALL_LITHIUM_BATTERY } from "../factory/energy/battery-data";
import { itemTipLines } from "../items/nei/McTip";
import { resourceLabel, type IndexedResource } from "../items/types";
import type { Stack } from "./model";
import { assembledTool } from "../recipes/tinkers/assembly";
import { containedFluid, largeFluidCellCapacity } from "./fluid-containers";
import { TREETAP, TREETAP_DURABILITY, treetapRemaining } from "../exploration/gathering/rubber";
import { ORE_FINDER_WAND } from "../items/ore-finder";
import { oreFinderSample } from "../exploration/ore-finder";
import { chineseResourceName } from "../localization/resource-names";
import { bufferCapacity, bufferVoids, unpackDrawer } from "../factory/wires/buffer-upgrades";

export function inventoryTipLines(stack: Stack, resource: IndexedResource = stack.resource) {
  let tooltip = resource.tooltip ?? stack.resource.tooltip;
  const fluid = containedFluid(stack.resource);
  const drawer = stack.resource.nbt?.startsWith("fzgtnh:drawer:") ? unpackDrawer(stack.resource) : undefined;
  const capacity = largeFluidCellCapacity(stack.resource);
  if (fluid && capacity) {
    tooltip = [
      `§9${fluid.name}`,
      `§9${formatStoredLitres(fluid.amount)}L / ${formatStoredLitres(capacity)}L`,
      ...(tooltip ?? []).filter((line) => {
        const text = line.replace(/§[0-9a-fklmnor]/gi, "").trim();
        return !/^(?:不含流体|contains no fluid|no fluid contained|no fluid)$/i.test(text) &&
          !/^[\d,\s]+L\s*\/\s*[\d,\s]+L$/i.test(text);
      }),
    ];
  }
  const tool = assembledTool(stack.resource);
  const battery = stack.resource.id === SMALL_LITHIUM_BATTERY;
  const wand = stack.resource.id === ORE_FINDER_WAND;
  const sample = wand ? oreFinderSample(stack) : undefined;
  return itemTipLines({
    ...resource,
    nbt: stack.resource.nbt,
    nbtTooltips: battery || fluid ? undefined : resource.nbtTooltips ?? stack.resource.nbtTooltips,
    name: tool?.tool.name ?? resourceLabel({ ...resource, nbt: stack.resource.nbt }),
    id: stack.resource.id,
    tooltip: battery ? (tooltip ?? []).filter((line) => !line.includes("GT.ItemCharge")) : tooltip,
    extra: [
      stack.resource.id,
      stack.resource.kind === "fluid" ? `数量 ${formatStoredLitres(stack.count)} L` : `数量 ${stack.count}`,
      ...(stack.resource.id === TREETAP ? [`耐久 ${treetapRemaining(stack)} / ${TREETAP_DURABILITY}`] : []),
      ...(tool ? [
        tool.parts.map((part) => part.name).join(" · "),
        `耐久 ${tool.stats.TotalDurability.toLocaleString()} · 攻击 ${tool.stats.Attack / 2} 心`,
        `采掘等级 ${tool.stats.HarvestLevel} · 采掘速度 ${tool.stats.MiningSpeed / 100}`,
        ...(tool.stats.DrawSpeed === undefined ? [] : [`拉弓时间 ${tool.stats.DrawSpeed} tick · 箭矢速度 ${Number(tool.stats.FlightSpeed?.toFixed(3))}`]),
        ...(tool.stats.Accuracy === undefined ? [] : [`准确度 ${tool.stats.Accuracy}% · 损坏几率 ${Number(((tool.stats.BreakChance ?? 0) * 100).toFixed(3))}%`]),
      ] : []),
      ...(wand ? [sample ? `样本 ${chineseResourceName(sample.resource) ?? sample.resource.id}` : "未放入矿石样本",
        "手持后 Shift + 左键配置"] : []),
      ...(drawer ? [
        `抽屉容量 ${drawer.count.toLocaleString()} / ${bufferCapacity(drawer).toLocaleString()}`,
        ...(drawer.count ? [resourceLabel(drawer.resource)] : []),
        ...(drawer.upgrade ? [resourceLabel(drawer.upgrade.resource)] : []),
        ...(drawer.drawerUpgrades ?? []).flatMap(item => item ? [resourceLabel(item)] : []),
        ...(bufferVoids(drawer) ? ["溢出销毁已开启"] : []),
      ] : []),
      ...(!drawer && !fluid && !tool && !wand && stack.resource.nbt && !tooltip?.includes("NBT: " + stack.resource.nbt)
        ? ["NBT: " + stack.resource.nbt] : []),
      ...(canOpenLootBag(stack.resource) ? ["\u624b\u6301\u540e\u5de6\u952e\u70b9\u51fb\u753b\u5e03\u7a7a\u5730"] : []),
      ...(battery ? [`NBT: {GT.ItemCharge:${batteryCharge(stack)}L}`] : []),
    ],
  });
}
