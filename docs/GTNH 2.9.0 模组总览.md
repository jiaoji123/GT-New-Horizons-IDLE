# GTNH 2.9.0 模组总览

以本地 PrismLauncher 的 GTNH 2.9.0 Java 17–26 实例为准。已逐项核对 `.minecraft/mods` 顶层的 **247 个 JAR 文件**，表中每行对应一个安装包，文件名保留本机版本。

本机的部分模组版本与官方标签下的参考列表有差异。规划器与 FZGTNH 匠魂导出器列在本地补充工具栏。IC2 子目录中的 EJML 数学库是内部依赖，无独立模组条目。常见合包模块在文末展开。

来源：[GTNH 2.9.0 官方模组列表](https://github.com/GTNewHorizons/GT-New-Horizons-Modpack/blob/2.9.0/README.md#modlist---newhorizons)、本地安装文件和模组元数据。简介介绍模组主要职责，具体玩法、配方和启用选项以整合包配置为准。

## 分类速查

- [工业、能源与生产](#工业能源与生产)（19）
- [仓储、物流与计算机](#仓储物流与计算机)（22）
- [匠魂、工具与装备](#匠魂工具与装备)（22）
- [农业、养蜂与生存](#农业养蜂与生存)（15）
- [魔法](#魔法)（31）
- [世界生成、维度、战斗与战利品](#世界生成维度战斗与战利品)（24）
- [建筑、红石与通用设备](#建筑红石与通用设备)（22）
- [任务、地图、配方查询与操作](#任务地图配方查询与操作)（44）
- [运行、兼容、配置与开发库](#运行兼容配置与开发库)（46）
- [本地补充工具](#本地补充工具)（2）

## 工业、能源与生产

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| GregTech 5 Unofficial | `gregtech-5.09.54.264.jar` | 整合包工业主干，包含电压等级、矿脉、化工线、发电、机器和多方块加工。合包模块见文末。 |
| GT New Horizons Core Mod | `GTNewHorizonsCoreMod-2.9.99.jar` | 注册整合包专用材料、物品和玩法规则，负责配方与进度集成。 |
| IndustrialCraft 2 Experimental | `industrialcraft-2-2.2.828-experimental.jar` | 提供 EU 工业设备、核反应堆、能量储存及相关材料。 |
| Advanced Solar Panels | `AdvancedSolarPanel-1.7.10-3.5.1.jar` | 增加高阶太阳能板及配套元件。 |
| Super Solar Panel | `supersolarpanel-1.1.5.jar` | 扩充高阶太阳能发电设备。 |
| AFSU | `AFSU-1.3.2-GTNH.jar` | IC2 高等级固定储电单元。 |
| Compact Kinetic Generators | `CompactKineticGenerators-1.7.10-1.0.jar` | 扩充紧凑型风力、水力动能发电设备。 |
| Nuclear Control 2 | `IC2NuclearControl-2.7.17.jar` | 监控核反应堆、能量和其他机器状态，支持信息面板。 |
| Gravitation Suite | `GraviSuite-1.7.10-2.0.3.jar` | 增加 IC2 高阶能量背包、飞行装甲和电动工具。 |
| Gravitation Suite Neo | `gravisuiteneo-1.3.16.jar` | 扩充和调整 GraviSuite 的高级装备与功能。 |
| HydroEnergy | `hydroenergy-1.4.26.jar` | 用水位可视化展示并提供格雷水力储能。 |
| BuildCraft | `buildcraft-7.1.65.jar` | 增加采石场、泵、管道、建筑设备与自动化组件。 |
| BuildCraft Compat | `buildcraft-compat-7.1.22.jar` | 为 BuildCraft 添加其他模组的设备、物品和条件兼容。 |
| BuildCraft Oil Tweak | `BuildCraftOilTweak-1.1.3.jar` | 调整 BuildCraft 油源相关行为。 |
| Ender IO | `EnderIO-2.10.51.jar` | 提供机器、可并排布置的线缆、物品流体运输和末影技术。 |
| Railcraft | `Railcraft-9.17.36.jar` | 扩展铁路、矿车、蒸汽锅炉与自动化运输。 |
| Steve's Carts 2 | `StevesCarts-2.3.15.jar` | 组装可自动挖掘、耕作、运输的模块化矿车。 |
| Draconic Evolution | `Draconic-Evolution-1.5.35-GTNH.jar` | 增加龙系装备、龙能量储存、反应堆和高阶装置。 |
| GT Tweaker | `GTTweaker-2.3.4.jar` | 用脚本注册或修改格雷机器和配方。 |

## 仓储、物流与计算机

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| Applied Energistics 2 | `appliedenergistics2-rv3-beta-1095-GTNH.jar` | ME 网络、库存终端、频道、存储元件与自动合成。 |
| AE2 Fluid Crafting | `ae2fc-1.5.116-gtnh.jar` | 将流体库存、流体样板和流体自动合成扩展到 AE2。 |
| Better P2P | `betterp2p-1.4.8.jar` | 管理和配对 AE2 P2P 通道。 |
| Not Enough Energistics | `NotEnoughEnergistics-1.7.50.jar` | 把 NEI 的配方查看及配方填充与 AE2 终端联动。 |
| Wireless Crafting Terminal | `WirelessCraftingTerminal-1.12.17.jar` | 提供可访问 ME 系统和合成网格的无线终端。 |
| Ender Storage | `EnderStorage-1.8.9.jar` | 通过颜色频道共享末影箱与末影液罐库存。 |
| Iron Chests | `IronChest-6.1.13.jar` | 提供多种体积和容量的升级箱子。 |
| Iron Chest Minecarts | `IronChestMinecarts-1.2.1.jar` | 将扩容箱子装到矿车上。 |
| Iron Tank Minecarts | `irontankminecarts-1.0.12.jar` | 提供运送流体的储罐矿车。 |
| Iron Tanks | `irontanks-1.4.7.jar` | 提供不同材质与容量的单方块储罐。 |
| JABBA | `JABBA-1.5.24.jar` | 提供可升级的大容量单物品桶与配件。 |
| Storage Drawers | `StorageDrawers-2.2.31-GTNH.jar` | 提供抽屉存储、压缩抽屉、容量升级及抽屉控制器。 |
| Translocators | `Translocator-1.4.5.jar` | 在相邻容器之间转移物品或流体。 |
| Logistics Pipes | `logisticspipes-1.5.39-GTNH.jar` | 通过管道网络进行物品寻址、请求和自动合成。 |
| Remote IO | `RemoteIO-2.7.11.jar` | 从远处访问并连接方块的输入输出。 |
| Steve's Factory Manager | `StevesFactoryManager-1.3.13-GTNH.jar` | 以流程指令管理库存、搬运物品与执行自动化。 |
| Steve's Addons | `StevesAddons-0.15.5.jar` | 给 Steve's Factory Manager 扩充组件与兼容功能。 |
| OpenComputers | `OpenComputers-1.12.67-GTNH.jar` | 用 Lua 编写程序控制计算机、机器人和工厂设备。 |
| Computronics | `Computronics-1.9.13-GTNH.jar` | 为计算机添加声音、传感器及其他外设。 |
| OpenGlasses | `OpenGlasses-1.6.9-GTNH.jar` | 给 OpenComputers 添加可编程的增强现实眼镜。 |
| OpenPrinter | `openprinter-0.3.1-GTNH.jar` | 让计算机打印可在游戏内使用的文档。 |
| OpenSecurity | `opensecurity-1.2.2-GTNH.jar` | 为计算机控制系统提供门禁、识别和警报外设。 |

## 匠魂、工具与装备

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| Tinkers' Construct | `TConstruct-1.14.123-GTNH.jar` | 模块化工具装配、部件加工、冶炼、浇铸及强化。 |
| Iguana Tinker Tweaks | `IguanaTweaksTConstruct-2.7.15.jar` | 调整匠魂工具进度、材料限制与工具成长。 |
| SuperTic | `SuperTic-1.5.6.jar` | 扩充匠魂的跨模组材料和工具支持。 |
| Tinkers' Gregworks | `TGregworks-1.7.10-GTNH-1.0.34.jar` | 把格雷材料接入匠魂工具系统。 |
| Tinkers' Defense | `tinkersdefense-1.3.4.jar` | 通过匠魂部件系统组装盾牌等防御装备。 |
| Tinkers' Mechworks | `TMechworks-0.4.2.jar` | 添加吊桥等可由红石驱动的机构。 |
| TiC Tooltips | `TiCTooltips-1.4.2.jar` | 在提示框显示匠魂部件材料与工具属性。 |
| Avaritia | `Avaritia-1.100.jar` | 奇点、极限合成及终局武器和装备。 |
| Avaritiaddons | `Avaritiaddons-1.9.6-GTNH.jar` | 为 Avaritia 提供配套设备和操作扩展。 |
| Universal Singularities | `Universal-Singularities-8.15.4.jar` | 将更多材料映射为可用于终局合成的奇点。 |
| Eternal Singularity | `eternalsingularity-1.4.3.jar` | 扩展奇点材料与永恒奇点的终局合成。 |
| Backhand | `backhand-1.8.18.jar` | 为 1.7.10 增加副手槽与双手持物。 |
| Mine & Blade Battlegear 2 | `battlegear2-1.6.8-backhand.jar` | 增加战斗装备、盾牌及双持拓展。 |
| Baubles Expanded | `BaublesExpanded-2.2.27-GTNH.jar` | 提供饰品栏与饰品兼容框架。 |
| Random Boubles | `randomboubles-1.1.7.jar` | 增加多种可装备饰品。 |
| Cosmetic Armor Reworked | `cosmeticarmorreworked-1.0.7-GTNH.jar` | 通过独立装饰护甲栏改变外观。 |
| Akashic Tome | `akashictome-1.2.7.jar` | 把多个模组手册收纳到同一本可以切换的书中。 |
| Adventure Backpack | `adventurebackpack-1.4.28-GTNH.jar` | 提供可携带库存、液罐和功能配件的冒险背包。 |
| Backpacks | `backpack-2.6.18-GTNH.jar` | 提供可携带的扩容背包。 |
| Better Builder's Wands | `BetterBuildersWands-0.13.12-GTNH.jar` | 批量延伸同种方块，减少重复铺设。 |
| Matter Manipulator | `matter-manipulator-0.1.75-GTNH.jar` | 提供大范围放置、替换和复制结构的建造工具。 |
| EZMiner | `EZMiner-4.3.jar` | 提供批量挖掘相关的便捷功能。 |

## 农业、养蜂与生存

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| Crops NH | `cropsnh-2.0.140.jar` | 作物架、种子属性、杂交、突变池和作物产物。 |
| Forestry | `Forestry-4.11.40.jar` | 农业自动化、养蜂、树木育种与相关机器。 |
| Binnie's Mods | `binnie-mods-2.6.51.jar` | 扩展林业的蜜蜂、树木、花卉和遗传操作，包含 Extra Bees、Extra Trees、Botany、Genetics。 |
| Gendustry | `gendustry-1.9.13-GTNH.jar` | 工业养蜂、基因提取与定向选育。 |
| Magic Bees | `magicbees-2.10.13-GTNH.jar` | 把魔法模组材料、蜂种和产物接入林业养蜂。 |
| Bee Better At Bees | `beebetteratbees-0.4.8-GTNH.jar` | 在游戏内查询蜜蜂品种、杂交路线和育种条件。 |
| Natura | `Natura-2.8.24.jar` | 增加主世界与下界的树木、灌木及植物资源。 |
| Pam's HarvestCraft | `harvestcraft-1.3.15-GTNH.jar` | 增加大量作物、果树、食物与烹饪配方。 |
| Cooking for Blockheads | `CookingForBlockheads-1.4.14-GTNH.jar` | 用厨具和食谱书配合原料制作料理。 |
| Hunger Overhaul | `HungerOverhaul-1.7.10-1.0.0.jenkins104.jar` | 调整饥饿、饱和度与食物相关生存规则。 |
| Nutrition | `nutrition-1.0.1.jar` | 按食物营养分类跟踪角色的饮食和状态。 |
| Spice of Life Carrot Edition | `SpiceOfLife-2.2.12-carrot.jar` | 奖励尝试更多种类的食物，常见奖励为最大生命成长。 |
| Fether | `fether-2.0.9.jar` | 提供以地狱资源制作的食物。 |
| AppleCore | `AppleCore-3.3.13.jar` | 为饥饿机制与食物提示提供公共接口。 |
| Sleeping Bag | `sleepingbag-0.3.1.jar` | 允许野外睡觉并保留原有重生点。 |

## 魔法

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| Thaumcraft 4 | `Thaumcraft-1.7.10-4.2.3.5.jar` | 研究、魔力节点、要素、炼金、注魔、傀儡和扭曲。 |
| Automagy | `Automagy-0.29.8-GTNH.jar` | 增加神秘时代的自动化、逻辑和物资管理设备。 |
| Alchemical Grate | `alchgrate-1.3.2-GTNH.jar` | 为神秘时代的炼金装置提供格栅，便于自动投入炼金材料。 [项目源码](https://github.com/TechnicianLP/AlchemyGrate) |
| Aspect Recipe Index | `aspectrecipeindex-1.1.6.jar` | 建立要素与配方的查询索引。 |
| Electro-Magic Tools | `EMT-1.7.25.jar` | 把电力设备和电动工具接入神秘时代。 |
| Forbidden Magic | `Forbidden.Magic-0.9.18-GTNH.jar` | 增加禁忌、扭曲相关研究和跨魔法模组内容。 |
| Gadomancy | `gadomancy-1.5.17.jar` | 扩展节点、傀儡、注魔与神秘自动化。 |
| GTNH TC Wands | `GTNH-TC-Wands-1.4.14.jar` | 为整合包扩充神秘魔杖与材料路线。 |
| Nodal Mechanics | `NodalMechanics-1.3.4-GTNH.jar` | 提供研究和人工构造魔力节点的途径。 |
| Salis Arcana | `salisarcana-v2.7.0.jar` | 神秘时代 4 的功能选项、实用操作和缺陷修复。 |
| Tainted Magic | `Tainted-Magic-7.7.8-GTNH.jar` | 增加腐化、虚空及高级神秘装备相关研究。 |
| TC Node Tracker | `tcnodetracker-1.4.6.jar` | 记录和查找已发现的魔力节点。 |
| Thaumcraft 4 Tweaks | `Thaumcraft4Tweaks-1.5.48.jar` | 调整神秘时代 4 的交互，修复缺陷和兼容问题。 |
| Thaumcraft Mob Aspects | `ThaumcraftMobAspects-1.2.1-GTNH.jar` | 为模组生物补充神秘时代要素数据。 |
| Thaumcraft Research Tweaks | `ThaumcraftResearchTweaks-1.4.1.jar` | 调整神秘时代的研究界面和研究体验。 |
| Thaumic Bases | `Thaumic-Based-1.9.22.jar` | 为神秘时代前中期添加植物、法术、魔杖零件和设备。 |
| Thaumic Exploration | `Thaumic-Exploration-1.5.29-GTNH.jar` | 扩充神秘探索、附魔、储存与魔法工具。 |
| Thaumic Boots | `thaumicboots-1.5.13.jar` | 为神秘时代增加具有特殊效果的靴子。 |
| Thaumic Energistics | `thaumicenergistics-1.7.68-GTNH.jar` | 把要素的存储、传输和消耗接入 AE 网络。 |
| Thaumic Horizons | `ThaumicHorizons-1.8.28.jar` | 添加生物改造、节点与研究设备等扩展玩法。 |
| Thaumic Insurgence | `thaumicinsurgence-0.4.1.jar` | 增加注魔过程拦截器，扩展注魔设备的交互。 |
| Thaumic Machina | `ThaumicMachina-0.2.6-GTNH.jar` | 增加神秘设备和自动化扩展。 |
| Thaumic Tinkerer | `ThaumicTinkerer-2.12.34.jar` | 扩充神秘工具、附魔、祭坛及进阶魔法。 |
| Warp Theory | `WarpTheory-1.5.8-GTNH.jar` | 增加神秘扭曲效果及围绕扭曲的玩法。 |
| Witching Gadgets | `WitchingGadgets-1.8.52-GTNH.jar` | 扩充神秘装备、采集加工和旅行工具。 |
| Botania | `Botania-1.13.42-GTNH.jar` | 利用功能花、魔力、符文和仪式进行生产及自动化。 |
| Botanic Horizons | `BotanicHorizons-1.12.10-GTNH.jar` | 为 GTNH 扩展和整合 Botania 的内容及进度。 |
| Blood Magic | `BloodMagic-1.9.16.jar` | 通过生命源质、鲜血祭坛、印记和仪式推进。 |
| Blood Arsenal | `BloodArsenal-1.5.12.jar` | 给血魔法增加工具、装备、仪式及生产玩法。 |
| Witchery | `witchery-1.7.10-0.24.1.jar` | 巫术酿造、仪式、诅咒、使魔与超自然生物。 |
| Witchery Extras | `WitcheryExtras-1.4.20.jar` | 扩充巫术玩法，提供配方集成与兼容。 |

## 世界生成、维度、战斗与战利品

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| Biomes O' Plenty | `BiomesOPlenty-1.7.10-2.1.0.2308-universal.jar` | 增加群系、树木、地表方块和世界生成内容。 |
| Realistic World Gen Alpha | `RWG-alpha-1.5.3.jar` | 提供较旧的写实地形与群系生成选项。 |
| Realistic World Generation 2 | `rwg2-2.0.3.jar` | 提供新版写实地形生成器，包含本项目曾参考的 Smooth 世界预设。 |
| Default World Generator | `defaultworldgenerator-0.5.0.jar` | 让整合包指定默认世界生成类型。 |
| Galacticraft | `Galacticraft-3.4.37-GTNH.jar` | 火箭、氧气、空间站、月球和其他星球探索，合包含 Core 与 Planets。 |
| Galaxy Space | `GalaxySpace-1.1.144-GTNH.jar` | 为 Galacticraft 增加更多星球、卫星及太空设备。 |
| Amun-Ra | `AmunRa-GC-0.8.14.jar` | 为 Galacticraft 扩展太空维度、母舰与相关装置。 |
| The Twilight Forest | `TwilightForest-2.7.45.jar` | 暮色森林维度、地标、地牢与首领进度。 |
| Hardcore Ender Expansion | `HardcoreEnderExpansion-1.12.29-GTNH.jar` | 扩展末地地形、资源、生物与战斗。 |
| Ender Zoo | `EnderZoo-1.3.6.jar` | 增加敌对生物及其行为变化。 |
| Special Mobs | `SpecialMobs-3.7.10.jar` | 在原版怪物基础上生成拥有不同技能的变种。 |
| Infernal Mobs | `InfernalMobs-1.10.7-GTNH.jar` | 给部分怪物随机附加精英能力与额外奖励。 |
| Anger Mod | `AngerMod-1.0.7.jar` | 调整特定生物的仇恨与战斗行为。 |
| Roguelike Dungeons | `roguelike-1.6.6-GTNH.jar` | 在世界中生成多层地牢、刷怪点与战利品。 |
| LootGames | `lootgames-2.2.14.jar` | 在探索地点生成可挑战的小游戏与奖励。 |
| Enhanced LootBags | `EnhancedLootBags-1.3.5.jar` | 为任务奖励提供分组、加权抽取的战利品袋。 |
| Too Much Loot | `TooMuchLoot-4.3.0-GTNH.jar` | 用配置调整世界箱子的战利品及生成规则。 |
| Village Names | `VillageNames-4.5.21-GTNH.jar` | 为村庄补充名称、村民与相关内容。 |
| PersonalSpace | `personalspace-1.0.41.jar` | 提供玩家可定制的私人维度。 |
| SG Craft | `SGCraft-1.4.14-GTNH.jar` | 用星门建立远距离和跨维度连接。 |
| Nether Portal Fix | `netherportalfix-1.4.0.jar` | 修复往返下界时被错误传到其他传送门的问题。 |
| BlockLimiter | `BlockLimiter-0.7.0.jar` | 按维度限制指定方块的放置。 |
| Amazing Trophies | `amazingtrophies-1.4.10.jar` | 提供可定制的奖杯及其展示。 |
| Open Modular Turrets | `OpenModularTurrets-2.4.8.jar` | 增加可自动攻击和配置目标的模块化炮塔。 |

## 建筑、红石与通用设备

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| ArchitectureCraft | `ArchitectureCraft-1.12.19.jar` | 将方块加工为斜面、弧形和其他建筑构件。 |
| BiblioCraft | `BiblioCraft[v1.11.7][MC1.7.10].jar` | 添加书架、展示架、家具和陈列工具。 |
| BiblioWoods BOP | `BiblioWoods[BiomesOPlenty][v1.9].jar` | 向 BiblioCraft 家具添加 BOP 木材变种。 |
| BiblioWoods Forestry | `BiblioWoods[Forestry][v1.7].jar` | 向 BiblioCraft 家具添加林业木材变种。 |
| BiblioWoods Natura | `BiblioWoods[Natura][v1.5].jar` | 向 BiblioCraft 家具添加 Natura 木材变种。 |
| Carpenter's Blocks | `CarpentersBlocks-3.7.3-GTNH.jar` | 借用其他方块的表面材质制作坡面及特殊形状。 |
| Catwalks | `catwalks-2.4.2-GTNH.jar` | 添加工业走道、梯架与检修通道等建筑块。 |
| Chisel | `chisel-2.17.34-GTNH.jar` | 用凿子转换同类方块的装饰纹理。 |
| Chisel Tones | `chiseltones-1.2.0-GTNH.jar` | 把 Ztones 装饰变体与 Chisel 的操作联动。 |
| Ztones | `Ztones-1.7.10-2.2.2.jar` | 提供多系列的彩色和图案装饰块。 |
| Flood Lights | `FloodLights-1.5.6.jar` | 提供用于大范围照明的泛光灯具。 |
| LittleTiles | `littletiles-1.6.63.jar` | 用更小的方块单元雕刻结构和装饰。 |
| Malisis' Doors | `malisisdoors-1.19.13-GTNH.jar` | 提供带动画的门、门框和其他开合构件。 |
| Modern Markings | `modernmarkings-0.3.13-1.7.10.jar` | 增加用于厂区和道路标识的装饰标记。 |
| OpenBlocks | `OpenBlocks-1.12.22-GTNH.jar` | 提供电梯、储罐、洒水器等通用工具与方块。 |
| Random Things | `RandomThings-2.7.13.jar` | 增加分配到多个玩法方向的工具、材料和方块。 |
| Extra Utilities | `extrautilities-1.2.12.jar` | 提供转运、建筑、发电等通用工具和设备。 |
| ProjectRed | `ProjRed-4.12.50-GTNH.jar` | 扩展红石逻辑、传输、照明、布线与机关。 |
| Project Blue | `ProjectBlue-1.2.11-GTNH.jar` | 为红石系统增加可组合的控制面板。 |
| Wireless Redstone CBE | `WR-CBE-1.7.12.jar` | 提供按频率匹配的无线红石发射和接收器。 |
| Vending Machine | `vendingmachine-0.4.103.jar` | 通过售货机配置和执行物资交易。 |
| Et Futurum Requiem | `etfuturum-2.6.65-GTNH.jar` | 把较新 Minecraft 版本的方块、生物和机制移植到 1.7.10。 |

## 任务、地图、配方查询与操作

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| Better Questing | `BetterQuesting-3.8.92-GTNH.jar` | 任务书、依赖关系、目标检测及任务奖励。 |
| Better Achievements | `BetterAchievements-0.3.3.jar` | 改进原版成就界面的查看和导航。 |
| GuideNH | `guidenh-1.3.54.jar` | 在游戏内提供整合包指南和帮助。 |
| GTNH Credits | `gtnhcredits-1.4.0.jar` | 在游戏中展示项目与贡献者信息。 |
| JourneyMap | `journeymap-1.7.10-5.2.23-fairplay.jar` | 小地图、全屏探索地图和路标。 |
| Navigator | `navigator-1.1.10.jar` | 为模组提供导航及与地图、标记的联动。 |
| I Will Find You | `ifu-1.12.4.jar` | 提供早期矿物扫描器，辅助寻找附近矿物。 [项目源码](https://github.com/GTNewHorizons/IFU) |
| VisualProspecting | `visualprospecting-1.5.42.jar` | 记录探矿结果并在地图上显示矿脉与油源信息。 |
| Nature's Compass | `naturescompass-1.5.2-GTNH.jar` | 搜索生物群系并用指南针指向目标。 |
| Share Where I Am | `sharewhereiam-2.1.11.jar` | 分享玩家位置或坐标，方便联机定位。 |
| Freecam | `freecam-gtnh-1.0.12.jar` | 切换独立观察镜头查看周边区域。 |
| Not Enough Items | `NotEnoughItems-2.8.171-GTNH.jar` | 物品索引、搜索、配方和用途浏览。 |
| NEI Addons | `NEIAddons-1.18.8.jar` | 为林业、AE2 等模组扩展 NEI 的配方或操作支持。 |
| NEI Integration | `NEIIntegration-1.5.3.jar` | 接入更多模组数据和世界战利品等 NEI 分类。 |
| NEI Custom Diagram | `NEICustomDiagram-1.8.36.jar` | 支持在 NEI 中呈现自定义配方图示。 |
| MobsInfo | `mobsinfo-0.6.2.jar` | 在 NEI 查询生物掉落、掉落条件等数据。 |
| Waila | `Waila-1.19.34.jar` | 观察方块或生物时显示名称与状态。 |
| Waila Harvestability | `WailaHarvestability-1.3.6-GTNH.jar` | 显示方块是否可收获及所需工具。 |
| WAILA Plugins | `WAILAPlugins-0.7.2.jar` | 为更多机器和模组增加 Waila 状态显示。 |
| Wawla | `Wawla-1.3.4-GTNH.jar` | 扩展 Waila 可显示的实体、方块等信息。 |
| Omni Ocular Unofficial | `OmniOcularUnofficial-1.5.4-server.jar` | 用可配置的规则扩展 Waila 上的状态文字。 |
| Holo Inventory | `holoinventory-2.5.18-GTNH.jar` | 把容器库存叠加显示在游戏场景中。 |
| FindIt | `findit-1.4.8.jar` | 辅助查找物品在附近容器里的位置。 |
| DuraDisplay | `duradisplay-1.4.7.jar` | 显示装备和工具耐久状况。 |
| Overloaded Armor Bar | `overloadedarmorbar-1.1.1.jar` | 让界面能够表现超过原版显示范围的护甲值。 |
| ToroHealth Damage Indicators | `torohealth-1.2.4.jar` | 显示实体血量及战斗反馈。 |
| InGame Info XML | `InGameInfoXML-2.9.8.jar` | 使用可配置的 HUD 显示时间、坐标等信息。 |
| Controlling | `controlling-2.1.10.jar` | 为按键设置加入搜索和冲突查询。 |
| Default Keys / Default Configs | `defaultkeys-1.3.4.jar` | 分发整合包的预设控制或默认客户端配置。 |
| Crafting Tweaks | `craftingtweaks-1.0.3.jar` | 支持旋转、均分和清空合成网格。 |
| Mouse Tweaks | `MouseTweaks-2.5.4-GTNH.jar` | 增强拖动分配、快速移动等库存鼠标操作。 |
| Inventory Bogo Sorter | `bogosorter-1.3.55-GTNH.jar` | 整理库存并辅助物品转移。 |
| NoHotbarNeeded | `nohotbarneeded-0.0.6.jar` | 通过快捷键使用背包内的物品。 |
| NeverEnoughCharacters Rework | `nech-v0.1.5.jar` | 扩展中文等语言在搜索框中的输入和拼音匹配。 |
| Schematica | `Schematica-1.12.6-GTNH.jar` | 展示建筑蓝图并辅助照图施工。 |
| Custom Main Menu | `custommainmenu-1.14.1.jar` | 用资源和配置定制主菜单。 |
| Better Loading Screen | `betterloadingscreen-1.7.19-GTNH.jar` | 替换加载画面并显示启动进度。 |
| Chromatic Tooltips | `chromatictooltips-1.0.36-GTNH.jar` | 美化物品提示框和颜色样式。 |
| Chromatic Tooltips Compat | `chromatictooltipscompat-1.0.40-GTNH.jar` | 在 NEI 等其他界面中保持提示框样式兼容。 |
| Default Server List | `defaultserverlist-1.7.4.jar` | 为整合包预置多人服务器列表。 |
| CraftPresence | `CraftPresence-2.7.1+1.7.10-forge.jar` | 在 Discord 活动状态中显示游戏信息。 |
| Extreme Sound Muffler Legacy | `esm-legacy-1.7.10-1.1.1.jar` | 按声音来源调整音量或静音。 |
| SimpleSkinBackport | `simpleskinbackport-1.0.5-GTNH.jar` | 将新版的皮肤加载和展示支持带回旧版本。 |
| Darkerer | `darkerer-1.1.0.jar` | 降低环境亮度，增强暗处的可见度差异。 |

## 运行、兼容、配置与开发库

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| UniMixins | `+unimixins-all-1.7.10-0.3.1.jar` | 给 1.7.10 提供统一的 Mixin 加载与兼容环境。 |
| Angelica | `angelica-2.2.42.jar` | 现代化渲染与优化，改善画面和帧率。 |
| ArchaicFix | `archaicfix-0.8.2.jar` | 修复旧版性能和兼容问题。 |
| AsieLib | `AsieLib-0.7.2.jar` | 提供 asie 系列模组使用的公共代码。 |
| BDLib | `bdlib-1.11.1-GTNH.jar` | 为 Gendustry 等模组提供共用功能。 |
| Better Crashes | `bettercrashes-1.4.7-GTNH.jar` | 处理部分崩溃并改善诊断与恢复体验。 |
| BlockRenderer6343 | `blockrenderer6343-1.4.25.jar` | 为方块、机器和多方块结构提供渲染与预览支持。 |
| BugTorch | `bugtorch-1.3.1.jar` | 修复 Minecraft 1.7.10 的引擎缺陷与性能问题。 |
| ChunkAPI | `chunkapi-mc1.7.10-0.8.4.jar` | 为开发者提供区块数据接口和处理能力。 |
| CodeChickenCore | `CodeChickenCore-1.4.22.jar` | NEI 等 CodeChicken 系列模组的核心依赖。 |
| CoFH Core | `CoFHCore-[1.7.10]3.1.4-329.jar` | 提供 CoFH 模组常用的代码与兼容基础。 |
| CoreTweaks | `coretweaks-0.3.4.7-GTNH.jar` | 修补旧运行环境，改善启动、稳定性和性能。 |
| CraftTweaker / MineTweaker 3 | `CraftTweaker-3.4.8.jar` | 从脚本增删、重写合成及其他配方。 |
| DummyCore | `DummyCore-1.21.0.jar` | 为依赖它的内容模组提供公共基础设施。 |
| EnderCore | `endercore-0.5.15.jar` | Ender IO 等模组共享的运行库。 |
| EndlessIDs | `endlessids-mc1.7.10-1.7.4.jar` | 放宽旧版方块、物品和群系等注册表的 ID 限制。 |
| FalsePatternLib | `falsepatternlib-mc1.7.10-1.12.2.jar` | 给相关优化模组提供配置、加载与兼容接口。 |
| Forgelin | `forgelin-2.0.3-GTNH.jar` | 为 Forge 模组打包 Kotlin 运行环境。 |
| Forge Multipart | `ForgeMultipart-1.7.18.jar` | 允许多个小部件共享方块空间，并提供微方块支持。 |
| Forge Relocation | `ForgeRelocation-0.3.7.jar` | 提供框架机构与方块迁移能力。 |
| Forge Relocation FMP | `ForgeRelocationFMP-0.2.0.jar` | 兼容 Forge Multipart 小部件的方块迁移。 |
| GTNH Extended Library | `gtnhextlib-1.0.5.jar` | 为依赖它的 GTNH 模组提供共享扩展代码。 |
| GTNHLib | `gtnhlib-0.11.54.jar` | 提供整合包模组通用的配置、渲染、网络和开发工具。 |
| Healer | `Healer-1.2.1.jar` | 为旧版 Forge 客户端和服务端修补 Log4j 漏洞。 [作者页面](https://www.curseforge.com/minecraft/mc-mods/healer) |
| HelpFixer | `HelpFixer-1.3.2.jar` | 修复服务端帮助命令的兼容和排序问题。 |
| Hodgepodge | `hodgepodge-2.7.221.jar` | 集中修复原版与模组缺陷，并提供性能与兼容调整。 |
| JarJar | `jarjar-0.3.7-beta.jar` | 支持内嵌 JAR 和改良模组发现加载流程。 |
| LunatriusCore | `LunatriusCore-1.2.1-GTNH.jar` | Schematica、InGame Info XML 等模组的共用库。 |
| LWJGL3ify | `lwjgl3ify-3.0.42.jar` | 为游戏切换到 LWJGL 3，适配较新的 Java 与客户端环境。 |
| Mantle | `Mantle-0.5.4.jar` | 匠魂等模组使用的共享代码与接口。 |
| ModTweaker 2 | `ModTweaker2-0.14.0.jar` | 扩充 CraftTweaker 脚本可修改的模组配方类型。 |
| ModularUI | `modularui-1.3.4.jar` | 为机器和模组界面提供模块化控件。 |
| ModularUI 2 | `modularui2-2.3.94-1.7.10.jar` | 第二代可组合界面框架。 |
| MrTJPCore | `MrTJPCore-1.3.7.jar` | 提供 ProjectRed 等模组所依赖的共用功能。 |
| OAuth | `oauth-1.3.4-GTNH.jar` | 为客户端认证和会话刷新提供支持。 |
| OpenModsLib | `OpenModsLibs-0.10.15.jar` | OpenBlocks 等 OpenMods 系列模组的基础库。 |
| Opis | `Opis-1.4.12-mapless.jar` | 分析服务端区块、实体和方块实体的性能。 |
| Player API | `PlayerAPI-1.5.0.jar` | 为修改玩家实体行为的多个模组提供兼容钩子。 |
| Postea | `postea-1.2.7.jar` | 提供跨规则转换 ItemStack 的工具功能。 |
| Server Utilities | `ServerUtilities-2.4.22.jar` | 管理区块、权限、队伍及其他服务器功能。 |
| StructureCompat | `structurecompat-0.7.5.jar` | 把其他模组方块兼容接入 StructureLib 的结构定义。 |
| StructureLib | `structurelib-1.4.47.jar` | 定义和校验多方块结构，并提供建造提示。 |
| TX Loader | `txloader-1.9.1.jar` | 从整合包自定义目录读取附加贴图、语言等资源。 |
| UniLib | `UniLib-1.2.1+1.7.10-forge.jar` | 为依赖它的模组提供跨环境共享接口。 |
| WanionLib | `WanionLib-1.10.1.jar` | 为依赖它的模组提供共享开发及兼容代码。 |
| YAMCore | `YAMCore-0.7.5.jar` | 为依赖它的模组提供运行所需的共用代码。 |

## 本地补充工具

| 模组 | 本地文件 | 功能简介 |
| --- | --- | --- |
| GTNH Planner | `gtnhplanner-0.2.0-beta.3-zh_CN.jar` | 在游戏内用流程图规划工厂配方、产量和平衡，支持方案共享。 |
| FZGTNH Tinkers Smeltery Exporter | `FZGTNH-Tinkers-Smeltery-Exporter-1.0.0.jar` | 本项目用于从正在运行的 GTNH 导出匠魂熔炼、燃料、合金和浇铸注册配方。 |

## 主要合包模块

下列模块随所属安装包一起提供，便于按任务书、配方浏览器或日志中的名字反查。它们已包含在上面的 JAR 计数内。

| 所属安装包 | 子模块 | 功能简介 |
| --- | --- | --- |
| GregTech 5 Unofficial | GregTech、GregTech GTNH | 主工业系统和整合包进度集成。 |
| GregTech 5 Unofficial | BartWorks、BartWorks Mod Additions、TGregworks Container | 玻璃、材料、实验室和工业机器等扩展，并包含匠魂联动容器。 |
| GregTech 5 Unofficial | GT++ | 扩充材料、化工工艺和多方块生产设备。 |
| GregTech 5 Unofficial | TecTech | 高压工业、激光传能、算力网络和终局装置。 |
| GregTech 5 Unofficial | Good Generator | 发电机、反应堆和相关高阶工业设备。 |
| GregTech 5 Unofficial | GigaGramFab | 超大规模电路与工业生产设备。 |
| GregTech 5 Unofficial | Galactic Greg | 将格雷矿物和矿脉规则扩展到太空维度。 |
| GregTech 5 Unofficial | GTNH-Intergalactic | 太空电梯、轨道采矿及太空工业。 |
| GregTech 5 Unofficial | GTNH Lanthanides | 稀土与镧系材料的提取、分离及加工。 |
| GregTech 5 Unofficial | KekzTech | 高级储能及相关多方块设备。 |
| GregTech 5 Unofficial | KubaTech | 扩充面向大批量产出的自动化设备。 |
| GregTech 5 Unofficial | GT Scanner Mod、GT NEI Ore Plugin | 扫描矿脉和在 NEI 中查询矿物生成。 |
| GregTech 5 Unofficial | ToxicEverglades | 格雷扩展的有毒维度及资源。 |
| BuildCraft | Builders、Energy、Factory、Robotics、Silicon、Transport | 建造、发电、机器、机器人、芯片和管道。 |
| ProjectRed | Core、Integration、Transmission、Illumination、Expansion、Exploration、Fabrication、Transportation、Compatibility | 红石逻辑、线路、灯具、扩展设备、探索、微型电路、运输及兼容。 |
| Galacticraft | Core、Planets | 太空旅行框架和行星内容。 |
| Binnie's Mods | Binnie Core、Extra Bees、Extra Trees、Botany、Genetics | 共享库、林业蜜蜂与树木扩展、花卉育种和遗传操作。 |
| Storage Drawers | BOP、Forestry、Natura、Erebus、Misc 材质包 | 为抽屉增加跨模组木材和外观。 |
| NEI Addons | AE2、Botany、Crafting Tables、Developer Tools、Ex Nihilo、Forestry、Extra Bees、Misc Peripherals | 兼容处理器集合，实际可见类别由该存档启用的内容决定。 |
| Forge Multipart | Forge Microblocks、Minecraft Multipart Plugin | 同一格内的微方块与原版小部件兼容。 |
| Wireless Redstone CBE | Core、Logic、Addons | 无线红石注册、设备和配件。 |
| Angelica | NotFine、Embeddium、MCPatcherForge | 带入旧版图形选项、渲染优化及资源包功能兼容。 |
| Better Questing | Standard Expansion、Command Blocks for Better Questing | 增加常用任务与奖励类型，并提供任务相关命令支持。 |
| Forge Relocation | MCFrames | 框架方块与移动结构支持。 |
| LittleTiles | CreativeCore | 提供微方块功能所需的公共代码。 |
| OpenModsLib | OpenModsCore | 为 OpenMods 的方块和组件提供底层支持。 |
| UniMixins | UniMix、Compatibility、Mixingasm、SpongeMixins、MixinBooterLegacy、GTNHMixins、MixinExtras | 提供注入框架与各代 Mixin 接口的兼容。 |
