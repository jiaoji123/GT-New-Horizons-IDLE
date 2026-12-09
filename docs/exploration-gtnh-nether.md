# 下界探索接入规则（GTNH 2.9.0）

## 入口与持久化

手持黑曜石在画布放置待搭建传送门，消耗 1 个。提交背包剩余 9 个黑曜石和 1 个打火石后永久解锁下界。删除传送门会按普通机器卡返还已提交材料，下界解锁记录保留在玩家存档。地图左下角维度菜单可搜索并选择主世界或下界。共享装备和生存状态，各维度保存独立种子、开图进度、资源消耗、地图点亮开关、角色位置及矿机绑定 ID。重生成仅作用于当前维度，永久解锁保留。

## 数据来源

- 本机 GTNH 2.9.0 的 BOP 2.1.0.2308 JAR，`BOPBiomes`、`BiomeLayerHellBiomes`、`BiomeLayerHell` 以及实例 biomegen.cfg、biomeweights.cfg。Hell 默认权重 10，其他依注册顺序为 Corrupted Sands 10、Phantasmagoric Inferno 10、Boneyard 10、Visceral Heap 10、Undergarden 10、Polar Chasm 3。原选择器以 10 为步长抽取，权重总和除以 10 向下取整，所以当前末尾 Polar Chasm 实际没有命中机会。区块着色按约四区块尺度的种子噪声分区，尚未逐格复现原 BOP Zoom/Voronoi 算法。
- [矿物核对表](exploration-gtnh-ore-review.md) 中 11 个下界矿脉（625 总权重）及 13 个独立散矿。沿用 3×3 种子、矿层、权重、高度、密度和尺寸规则。下界高度上限按 127 处理；矿量为可替换母岩假设下的区块估算，洞穴和熔岩空间及新增材料的采掘等级待实测。
- Natura 2.8.24 JAR `NContent`、`ImpEntity`、`HeatscarSpider`、`BabyHeatscarSpider`、`NitroCreeper` 和实例 Natura.cfg / Natura-Dynamic.json。接入血树、幽魂树、黑暗树、熔融树、地狱树、四种下界浆果灌木、荆藤、三种荧光菇和硫磺云。树木沿用整树采收，灌木采收与移植复用已有规则。植物落地概率和数量采用区块级近似。
- 怪物接入僵尸猪人、恶魂、岩浆怪、烈焰人、凋灵骷髅、硝化苦力怕、烈焰蜘蛛和幼年烈焰蜘蛛。Natura 注册权重 8、10、7；小恶魔为中立生物，原注册 8–12 只、40 HP，掉落生小恶魔肉与皮革。区块级怪物出现概率、战斗伤害、群体拆分与特殊能力仍为放置玩法近似。
- 下界要塞采用 16×16 区域、1/3 候选率、区块偏移 4–11；以 3×3 区块表示其范围，提供下界砖、下界疣及对应怪物。未实现原版立体建筑、箱子及逐房间战利品。普通资源包含地狱岩、灵魂沙、沙砾、萤石、岩浆和 BOP 对应群系方块。主世界小游戏地牢、陨石禁止在下界生成。

## 代码

`world/world.ts`、`world/nether-ores.json`、`world/overworld-ores.ts`、`gathering/nether-gathering.ts`、`combat/combat.ts`、`animals/animals.ts`、`world/structures.ts` 位于 src/exploration。传送门卡为 src/factory/machines/NetherPortalCard.tsx，材料结算为 nether-portal.ts。旧存档读取时默认主世界，不要求迁移。已接入的数据及页面均待游戏内手验。
