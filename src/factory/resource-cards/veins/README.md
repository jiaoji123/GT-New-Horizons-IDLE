# 矿脉卡片

独立有限资源模块，复用原版cc-card/cc-pic/cc-row/cc-count/cc-glance样式。无输入区；输出筛选只允许此矿脉包含的矿石。

## DEBUG 矿脉类型选择

顶部工具栏选择矿脉后点击“添加矿脉（DEBUG）”，在当前视野中生成对应矿脉。每张初始总量100,000；矿物角色按2:2:2:1合并同类，再用最大余数法分配整数数量。已有矿脉不会随下拉选择改变，旧磁铁矿存档的ID和初始数量保持兼容。

- `catalog.json`：114种可用矿脉和8种暂不可用类型；记录官方源码固定版本链接及SHA256。参考上游配置快照，不代表本地整合包配置的精确导出。8种类型因本地缺少对应粗矿物品而禁用，不拿粉末或流体冒充矿石。
- `definitions.ts`：类型查询、默认矿脉和初始数量分配。
- `vein-core.ts`：按definitionId处理各种矿脉的储量、开采、自动采掘与存档校验。
- `VeinCard.tsx`：按矿脉组成读取共享本地图标，显示输出、筛选和详细数量。
- `tools/generate-veins.cjs`：从官方OreMixes.java、本地resource-index.json.gz和矿脉中文语言文件生成配置，材料别名集中维护。未匹配的材料不会生成可用矿脉。

重新生成：在项目目录运行 `node tools/generate-veins.cjs <OreMixes.java路径> <resource-index.json.gz路径> <zh_CN.lang路径>`。不复制共享数据或图标。更换来源版本时同步更新生成器中的来源链接。

手动验收：分别生成磁铁矿、铁、铜、煤、锡石矿脉；展开核对组成及总量；挖掘、筛选输出、接线运输、安装矿机；保存并重新载入，确认矿脉类型、储量和缓存保持。切换下拉选项应只影响随后新建的矿脉。

## GTNH参考

矿脉类型与矿种依据 GTNewHorizons/GT5-Unofficial 的 OreMixes.Magnetite：主矿和次矿为Magnetite，夹层为Iron，零散矿为VanadiumMagnetite。

- https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/api/enums/OreMixes.java
- https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/common/WorldgenGTOreLayer.java

上游getOre(k)将均匀样本分成主矿2/7、次矿2/7、夹层2/7、零散1/7。这里据此将相同主/次矿合并成4:2:1，并用最大余数法折算到100,000个：磁铁矿57,143，铁矿28,571，钒磁铁矿14,286。

这是有限矿脉卡片的参考取矿权重，不声称复现MC世界的分层地形、密度、石质或每个真实矿脉的精确方块数量；100,000总量由本游戏要求指定。参考的是上游当前公开配置，并非声称从本地2.9存档导出的矿脉。

输出采用本地GTNH2.9的粗矿石物品，均可接本地后续配方：粗磁铁矿石gregtech:gt.metaitem.03@5870，粗铁矿石@5032，粗钒磁铁矿石@5923。图标由共享本地资源按ID获取。

## 状态和输出

- remaining：矿脉中未开采矿物，合计显示在中心图标下方。
- buffer：已经产出、尚未取走的卡片输出缓存；不混入矿脉剩余量。
- outputId：null表示不过滤；指定ID时只提取指定种类，该种类耗尽就停止，不偷换成其他种类。
- extractVein：按当前可选的remaining进行加权无放回采样，每次扣除1、向buffer增加1。
- takeVeinOutput：供运输取走已有buffer使用，不会重新开采。

按钮“挖掘”每次手动提取1个。支持从背包拿起采掘设备并拖到卡片上安装，消耗1台；同级/低级拒绝，高级替换升级且不退回旧设备。安装状态和小数进度随画布保存。自动采掘和连线传输在同一个100ms调度中运行，先采掘再传输，避免两个计时器互相覆盖缓存。

每种矿石输出缓存上限64；满的矿种暂时不参与抽取，其余按剩余量加权。所有可选缓存满时暂停，传走后继续；指定矿种耗尽不换矿；矿脉总量耗尽停止。旧存档已有超过64的缓存保留，只停止继续添加。没有无限DEBUG开采、耗电/钻井液模拟或离线补算。点击中心图标展开数量明细，点击明细矿种可改变封面。

## 设备升级表

本地导出未提供这些设备的等级，因此按明确物品ID建立小型适配表。ID及名称与本地索引对应，等级按上游注册及最低电压档位核对；采掘速度为用户确认的游戏曲线，并非原版GT的采掘耗时。

| 设备 | 本地物品ID后缀 | 等级 | 每秒矿石 |
| --- | --- | --- | --- |
| Basic Miner | 679 | LV | 1 |
| Good Miner | 680 | MV | 2 |
| Advanced Miner | 681 | HV | 4 |
| Ore Drilling Plant | 1158 | MV | 2 |
| Ore Drilling Plant II | 1177 | HV | 4 |
| Ore Drilling Plant III | 1178 | EV | 8 |
| Ore Drilling Plant IV | 1179 | IV | 16 |

所有ID前缀为 `gregtech:gt.blockmachines@`。不接收采矿管、矿工背包、饰品、虚空采矿机或未建立等级映射的设备。

参考：

- https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/loaders/preload/LoaderMetaTileEntities.java （registerMiner）
- https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/api/enums/MetaTileEntityIDs.java （MINER_LV/MV/HV）
- https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/common/tileentities/machines/multi/MTEOreDrillingPlant1.java （getMinTier 2，后续2/3/4对应3/4/5）

## 文件

- definitions.ts：矿脉类型、物品ID、总量、参考权重及初始整数分配。
- vein-core.ts：初始状态、加权采样、缓存取走、自动采掘进度及存档校验。
- mining-devices.ts：设备白名单、等级和游戏速度曲线。
- VeinCard.tsx：原版风格展示、详情展开、输出筛选和手动提取。
- vein.css：两栏布局及详情样式，全部局限于矿脉组件。

手动检查：新增矿脉、无输入区、初始总量100000、详情三项合计正确；输出一次剩余总量减1且对应缓存加1；筛选铁矿仅产铁；清除筛选恢复按剩余比例随机；刷新后储量、筛选、缓存与展开状态保留；缩放显示原版缩略图。测试交由用户。

升级检查：从资源索引拖设备到背包，拿起一组后拖到矿脉，核对只减少1台；同级低级不扣，HV比LV快4倍；采出缓存由连线传走；满槽暂停、传走后继续；指定矿物耗尽停止；刷新保留已安装设备和进度。

设备栏“关闭/启动”切换自动采掘，状态保存，旧设备默认开启，关闭保留小数进度；手动挖掘和连线搬运已有矿石仍可进行。
