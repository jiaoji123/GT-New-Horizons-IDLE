# GTNH 2.9.0 探索群系采集核对表

群系 ID 和英文名取自本机 GTNH 2.9.0 的 biome.csv，世界类型参考 RWG2 SMOOTH。资源列是供确认的采集清单，具体树种、花草变种、地表母岩以及出现率需以对应群系的地表与装饰生成器核验。群系导出中的 Spawn Chance 是生物生成字段，不能用于植物或方块概率。ID 已注册也只代表能识别该群系，是否出现在本世界类型由 RWG2 的选择逻辑决定。

| ID | 群系 | 树木和花草候选 | 常见方块候选 |
|---|---|---|---|
| 300 | 冰河（Ice River） | 两岸按相邻陆地群系 | 冰、砂砾、河床石头 |
| 301 | 冷水河（Cold River） | 两岸按相邻陆地群系 | 沙子、砂砾、黏土块、石头 |
| 302 | 温带河（Temperate River） | 近岸甘蔗，树木按相邻群系 | 沙子、砂砾、黏土块、石头 |
| 303 | 暖水河（Hot River） | 近岸甘蔗，干燥河岸稀疏草木 | 沙子、砂砾、黏土块、石头 |
| 304 | 热带河（Wet River） | 甘蔗，近岸丛林树、藤蔓按实际生成 | 沙子、泥土、黏土块、石头 |
| 305 | 河流绿洲（River Oasis） | 甘蔗、绿洲树种与草 | 沙子、泥土、草方块、黏土块 |
| 306 | 冰洋（Ice Ocean） | 冰下植物待核对 | 冰、砂砾、沙子、海床石头 |
| 307 | 冷水海洋（Cold Ocean） | 水生植物按海洋变种核对 | 沙子、砂砾、海床石头 |
| 308 | 温带海洋（Temperate Ocean） | 水生植物按海洋变种核对 | 沙子、砂砾、海床石头 |
| 309 | 暖水海洋（Hot Ocean） | 水生植物按海洋变种核对 | 沙子、砂砾、海床石头 |
| 310 | 热带海洋（Wet Ocean） | 海藻、珊瑚按珊瑚礁或浅海群系确认 | 沙子、砂砾、海床石头 |
| 311 | 海洋绿洲（Ocean Oasis） | 近岸绿洲植物，水生植物待核对 | 沙子、泥土、石头 |
| 312 | 雪荒地（Snow Desert） | 稀疏植物待核对 | 雪层、泥土、石头 |
| 313 | 雪林（Snow Forest） | 云杉、蕨 | 雪层、草方块、泥土、石头 |
| 314 | 寒冷平原（Cold Plains） | 草、耐寒树种待核对 | 草方块、泥土、石头 |
| 315 | 寒冷森林（Cold Forest） | 云杉、蕨，其他针叶树待核对 | 草方块、泥土、石头 |
| 316 | 炎热平原（Hot Plains） | 金合欢候选、草 | 草方块、泥土、石头 |
| 317 | 炎热森林（Hot Forest） | 金合欢候选、草、枯死的灌木 | 草方块、泥土、石头 |
| 318 | 炎热沙漠（Hot Desert） | 仙人掌、枯死的灌木 | 沙子、砂岩、石头 |
| 319 | 平原（Plains (RWG)） | 草、蒲公英、虞美人、稀疏橡树候选 | 草方块、泥土、石头 |
| 320 | 热带岛屿（Tropical Island） | 热带树种、藤蔓、甘蔗候选 | 沙子、草方块、泥土、石头 |
| 321 | 红杉林（Redwood） | 红杉类树、蕨，原木 ID 待核对 | 草方块、泥土、石头，灰化土待核对 |
| 322 | 丛林（Jungle (RWG)） | 丛林木、藤蔓、蕨、可可豆候选 | 草方块、泥土、石头 |
| 323 | 绿洲（Oasis） | 绿洲树种、甘蔗、草 | 草方块、泥土、沙子、石头 |
| 324 | 温带森林（Temperate Forest） | 橡木、白桦木、林下花草候选 | 草方块、泥土、石头 |
| 325 | 丛林台地（Jungle Mesa） | 热带树、藤蔓、蕨候选 | 草方块、泥土、裸露岩石，台地变种待核对 |
| 326 | 高地雨林（High Rainforest） | 热带树、藤蔓、蕨候选 | 草方块、泥土、石头 |
| 327 | 丛林丘陵（Jungle Hills） | 热带树、藤蔓、蕨候选 | 草方块、泥土、石头 |
| 328 | 丛林峡谷（Jungle Canyon） | 热带树、藤蔓、蕨候选 | 草方块、泥土、裸露岩石 |
| 329 | 红杉丛林（Redwood Jungle） | 大型林木、藤蔓，树种和原木 ID 待核对 | 草方块、泥土、石头 |
| 16、26 | 沙滩、寒冷沙滩（现有探索地图） | 近岸甘蔗或草按装饰规则核对 | 沙子、砂砾，寒冷区雪层待核对 |

| 采集项 | 拟采用规则 | 数量口径 |
|---|---|---|
| 树木 | 在地表资源栏按实际树种伐木。原木、树苗及其他掉落按对应树种和采集方式确定。 | 区块先生成树株，再按树形折算原木量。 |
| 花、草、蕨、藤蔓 | 按群系生成具体物种。剪刀采集植株与徒手产生的种子分别执行掉落规则。 | 记录植物丛数，按收获规则给物品。 |
| 草方块、泥土与石头 | 草方块普通挖掘给泥土，精准采集保留草方块。石头普通挖掘给圆石，使用对应工具采集。 | 按地表和浅层可采方块量累计，扣除已经挖走的数量。 |
| 沙、砂砾和黏土 | 按岸边、河床、海床或沙漠的实际地表生成分配。草地仅在有对应生成特征时出现。 | 按地表覆盖和矿床或沉积斑块计量。 |
| BOP 与其他模组群系 | 比对 RWG2 SMOOTH 实际选入的群系与装饰支持后，逐 ID 补齐。木种、珊瑚、模组花草保留原物品与元数据。 | 群系注册表只提供候选，需继续读装饰器或抽样区块取得数量。 |
| 区块资源库存 | 资源在探索地图右侧对应分类中采集。已采量随该世界保存，重新生成世界后重算。 | 留待确认是否让树木和植物自然再生。首版可先采用有限库存。 |

参考 [RWG2 官方源码](https://github.com/GTNewHorizons/Realistic-World-Gen-2/tree/2.0.3)。

## 潘马斯农场（HarvestCraft 1.3.15-GTNH）

### 野生菜园

本地配置开启全部 12 种菜园。主世界和暮色森林有生成路径，Aroma 采矿维度关闭。生成器排除 DEAD 标签，符合群系门槛的菜园每区块各投点 2 次。实际落地还受方块检查影响。本地配置每次收获 3 份掉落，种子模式关闭。海域菜园同时包含水生植物和生鲜。

| 菜园 | 方块 ID | 群系门槛 | 收获候选 |
|---|---|---|---|
| 草莓果园 | harvestcraft:berrygarden | 森林、丘陵、寒冷、湿润任一 | 黑莓、蓝莓、蜡杨梅、树莓、草莓、葡萄 |
| 沙漠菜园 | harvestcraft:desertgarden | 沙质 | 仙人掌果、仙人掌 |
| 草地菜园 | harvestcraft:grassgarden | 平原且非寒冷 | 芦笋、大麦、燕麦、黑麦、玉米、竹笋 |
| 葫芦菜园 | harvestcraft:gourdgarden | 平原或森林 | 哈密瓜、黄瓜、冬南瓜、西葫芦、南瓜 |
| 陆地菜园 | harvestcraft:groundgarden | 山地、丘陵、台地、热带草原任一 | 甜菜、洋葱、防风草、花生、小红萝卜、芜菁甘蓝、红薯、芜菁、大黄 |
| 草本菜园 | harvestcraft:herbgarden | 非寒冷森林或湿润 | 芹菜、大蒜、姜、香料叶、食用块茎、茶叶、咖啡豆、芥末种子 |
| 多叶菜园 | harvestcraft:leafygarden | 非寒冷森林或湿润 | 西兰花、花椰菜、韭葱、生菜、青葱、朝鲜蓟、芽甘蓝、卷心菜、菠菜 |
| 蘑菇菜园 | harvestcraft:mushroomgarden | 非寒冷森林或湿润山地 | 蘑菇、蘑菇、白蘑菇 |
| 植茎菜园 | harvestcraft:stalkgarden | 寒冷平原、寒冷森林或湿润 | 大豆、黄豆、甜椒、辣椒、茄子、秋葵、豌豆、番茄 |
| 纺织菜园 | harvestcraft:textilegarden | 寒冷、丘陵或湿润 | 棉花 |
| 热带菜园 | harvestcraft:tropicalgarden | 湿润或炎热 | 菠萝、猕猴桃、咖哩叶、芝麻 |
| 海域菜园 | harvestcraft:watergarden | 非寒冷海洋或非寒冷河流 | 蔓越莓、水稻、海带、生蛤蜊、生螃蟹、生龙虾、生青蛙、生扇贝、生虾、生海龟、荸荠、生蜗牛、绿心鱼 |

### 果树与带产物原木

果树按成熟果实采摘。肉桂、枫树和白千层等带产物的原木按树种结算。温带、热带和针叶类配置的 15、10、15 为合格区块内的投点次数，实际成功取决于地面、树形和树种抽选。

| 来源 | 生成条件 | 树种 |
|---|---|---|
| 温带 | 森林且非寒冷、诡异或山地 | 苹果、鳄梨、樱桃、板栗、肉豆蔻、梨树、核桃、李树、醋栗 |
| 海洋椰子树 | 海洋有独立椰子树分支 | 椰子 |
| 热带 | 湿润或炎热，且非平原、干旱 | 香蕉、肉桂、椰子、枣椰、火龙果、木瓜、扁桃、杏树、腰果、榴莲、无花果、西柚、柠檬、酸橙、芒果、柑橘、白千层树、桃子、山核桃、胡椒、柿子、开心果、石榴、杨桃、香草 |
| 针叶 | 针叶群系 | 枫树 |
| 橄榄树 | 配置开启，当前果树生成器未调用该开关 | 野生来源待核对，栽培来源保留 |

## Natura 2.8.24

### 主世界灌木、作物与花草

温度和降雨采用群系的原始字段。表中分数是随机门槛，成功放置还取决于地表、土壤和生成范围。主世界浆果的首次投点高度为 Y64–127，生成器还会搜索适合落地的位置。成熟的主世界灌木每次右键掉 1 个对应浆果，并退回一级成熟度。

| 可采集物 | 物品与植株 ID | 生成门槛 | 拟采集方式 |
|---|---|---|---|
| 树莓 | natura:berry、natura:berrybush | 1/30。温度 0.60–2.00，降雨 0.20–0.93 | 摘果或整株移植 |
| 蓝莓 | natura:berry@1、natura:berrybush@1 | 1/34。温度 0.30–0.81，降雨 0.30–0.80 | 摘果或整株移植 |
| 黑莓 | natura:berry@2、natura:berrybush@2 | 1/48。温度 0.50–5.00，降雨 0.60–3.00。原版沼泽另有 1/16 分支 | 摘果或整株移植 |
| 桑葚 | natura:berry@3、natura:berrybush@3 | 1/40。温度 0–0.30，降雨 0–5.00 | 摘果或整株移植 |
| 大麦 | natura:barleyfood、natura:barley.seed | 1/5。温度 0.11–1.00，降雨 0.11–2.00。命中后尝试两次地表生成 | 收获成熟大麦与种子 |
| 棉花 | natura:barleyfood@3、natura:barley.seed@1 | 1/12。温度 0.11–1.00，降雨 0.11–2.00。命中后尝试两次地表生成 | 收获成熟棉花与种子 |
| 蓝铃草 | natura:bluebells | 主世界生成路径 1/12，再检查地表 | 按株采集 |
| 巨型仙人掌、仙人掌果 | natura:saguaro、natura:saguaro.fruit | Desert、DesertHills、Lush Desert、Hot Desert、Oasis。配置稀有度 5 | 采果与收取仙人掌本体分别结算 |

### 主世界树种

稀有度列为本地配置值。Natura 多处直接比对群系英文名，RWG2 群系名称与这些分支的映射需要实装前核对。伐木拟复用现有的原木、树苗和剪叶结算。

| 树种 | 原木、树苗 ID | 生成器分支 | 稀有度 |
|---|---|---|---:|
| 樱花树 | natura:tree@1、natura:florasapling@3 | Forest、AutumnWoods、BirchForest、PineForest、Rainforest、TemperateRainforest、Woodlands，以及 River 分支 | 10 |
| 桉树 | natura:tree、natura:florasapling@1 | 森林、平原、丘陵的对应名称分支 | 25 |
| 红木 | natura:redwood@1、natura:florasapling | Plains、Meadow | 150 |
| 车桑子 | natura:tree@3、natura:florasapling@2 | Extreme Hills、Extreme Hills Edge、ForestedHills、GreenHills | 10 |
| 枫树 | natura:rare tree、natura:rare sapling | Forest、Woodlands、AutumnWoods | 34 |
| 银铃树 | natura:rare tree@1、natura:rare sapling@1 | Forest、Woodlands、AutumnWoods | 70 |
| 紫檀树 | natura:rare tree@2、natura:rare sapling@2 | Jungle、JungleHills、Extreme Jungle | 1（Amaranth） |
| 虎斑树 | natura:rare tree@3、natura:rare sapling@3 | Forest、Rainforest、TemperateRainforest | 30 |
| 柳树 | natura:willow、natura:rare sapling@4 | River、Swampland、ForestHills 对应分支 | 10 |

### 下界植物备表

| 可采集物 | 物品或生成条件 |
|---|---|
| 枯萎莓、黄昏莓、天莓、刺莓 | natura:berry.nether 与 natura:netherberrybush 的元数据 0–3。四种配置稀有度均为 18，高度抽样范围均为 100。|
| 血树、幽魂树、黑暗树、熔融树 | Hell、Boneyard、Phantasmagoric Inferno、Corrupted Sands 的树木生成分支。配置稀有度依次为 14、10、10、30。|
| 荆藤 | natura:thornvines。下界分支，配置稀有度 40。|
| 蓝色、绿色、紫色荧光菇及荧光菇树 | 本地生成开关已开启。落地基底和伐采掉落待单独核对。|

| 探索采集方式 | 拟采用规则 |
|---|---|
| 采菜园 | 每次扣一丛，从对应菜园的掉落池结算 3 份资源。 |
| 摘果树果实、摘浆果 | 每次扣成熟果实，保留树体或灌木。再次成熟的时间待确认。 |
| 伐木、移植灌木 | 伐木走现有整树采集。移植时扣除整株，同时停止该株后续产果。 |

来源为本机 GTNH 2.9.0 的 HarvestCraft、Natura JAR，实例的 harvestcraft.cfg 和 Natura.cfg，以及本地汉化和资源索引。生成门槛取自对应模组，RWG2 实际落地数量尚待抽样。
