# GTNH 2.9.0 匠魂材料与工具贴图

核对对象为本机 PrismLauncher 的 GTNH 2.9.0 实例。该实例装有 TConstruct 1.14.123-GTNH、Iguana Tweaks 2.7.15、TGregworks 1.0.34、SuperTiC 1.5.6 和 Tinkers' Defense 1.3.4。FZGTNH 随包资源索引用的是 2.9.0-RC-2，两份数据在下文明确标注。

## 数据来源与边界

| 来源 | 可得到的数据 |
| --- | --- |
| 实例的 config/IguanaTinkerTweaks/MaterialDefaults.cfg | 275 条普通工具材料记录，含耐久、采掘等级、速度、攻击基础值、手柄倍率、强化、石缚或锯齿及升级经验倍率 |
| 同目录 MaterialOverride.cfg | 本实例的材料覆盖段为空。表中保留生成快照数值 |
| config/TGregworks.cfg | 167 个启用开关、材料 ID 起始范围 1500、全局及逐材料倍率。开关开启仍需注册条件满足才会成为可用材料 |
| config/SuperTiC/effects.cfg | 0 条非零效果 ID 配置。作用对象、触发条件及效果 ID 解释须结合模组注册和触发代码 |
| TConstruct JAR 与实例语言资源 | 部件类型、渲染规则、逐层像素贴图、材料名。译名使用模组及实例中能按 material 键对应的原文 |
| FZGTNH 的 2.9.0-RC-2 资源索引 | 实际索引里的部件 ID 和已渲染的部件图标。全索引有 16 条镐头变体，表内 24 条有基准 ID 或可按镐头英文名对应到旧索引 |

普通材料表覆盖配置快照中的全部记录。弓臂、弓弦、箭杆、箭羽、盾具和特殊材料特性还有独立注册或计算，不能以本表替代客户端运行时导出。材料记录也不能证明对应部件可制作，制作方式还要核对模具、浇铸、挤压或专用装配配方。

## 普通工具材料

速度列为配置 miningSpeed 除以 100。攻击是材料基础值，成品攻击还取决于工具类型与强化等状态。石缚列正数为石缚，负数为锯齿。经验倍率用于升级经验需求，多材料按配置说明用几何平均。名称色是文字格式，不能用于贴图。镐头值是部件 metadata，基础材料取自 TinkerTools.MaterialID，其他来自按英文名匹配的 RC-2 镐头，缺项用「—」表示。正式接入新版时需用新版运行时注册 ID。专用镐层以 TConstruct JAR 内文件名精确匹配统计，取值 0–4，分别检查杆、正常头、损坏头、绑带，不含资源包和其他模组。独立镐头列只检查 TConstruct 同名专用 PNG。

| 材料键 | 中文名 | 镐头值 | 耐久 | 采掘等级 | 速度 | 攻击 | 柄倍率 | 强化 | 石缚 | 经验 | 名称色 | 专用镐层 | 独立镐头 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| adamantium | — | — | 3840 | 7 | 10 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| adamantiumalloy | — | — | 76800 | 7 | 191.2 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| ademicsteel | — | — | 4608 | 6 | 12 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| aeonsteel | — | — | 617 | 6 | 11 | 3 | 1.6 | 2 | 0 | 1 | light_purple | 0 | — |
| alduorite | — | — | 288 | 3 | 3 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| aluminium | — | — | 96 | 3 | 10 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| alumite | 耐酸铝 | 15 | 413 | 6 | 7.9 | 4 | 1.3 | 2 | 0 | 1 | light_purple | 4 | 有 |
| amber | — | — | 96 | 3 | 4 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| amethyst | — | — | 192 | 5 | 7 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| angmallen | — | — | 96 | 3 | 10 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| ardite | 阿迪特 | 11 | 455 | 7 | 8 | 4 | 2.1 | 0 | 2 | 1 | dark_red | 4 | 有 |
| artherium-sn | — | — | 188 | 20 | 87.02 | 18 | 17.5 | 0 | 0 | 1 | gray | 0 | — |
| astralsilver | — | — | 48 | 3 | 10 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| atlarus | — | — | 48 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| atomicseparationcatalyst | — | — | 2258 | 12 | 31.72 | 10 | 9.5 | 0 | 0 | 1 | gray | 0 | — |
| avaritia_infinitymetal | — | — | 7500 | 7 | 60 | 50 | 10 | 10 | 0 | 1 | red | 0 | — |
| avaritia_neutronium | — | — | 1800 | 7 | 9 | 6 | 2.5 | 0 | 0 | 1 | dark_gray | 0 | — |
| bartimaeusnek | — | — | 464 | 5 | 7.48 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| bedrockium | — | 315 | 5625 | 9 | 8 | 4 | 1.75 | 0 | 0 | 1 | black | 0 | — |
| beryllium | — | — | 48 | 3 | 14 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| bismuth | — | — | 48 | 0 | 6 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| bismuthbronze | — | — | 192 | 3 | 8 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| bismutite | — | — | 110 | 3 | 1.52 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| blackbronze | — | — | 192 | 3 | 12 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| blackplutonium | — | — | 6144 | 8 | 36 | 6 | 5.5 | 0 | 0 | 1 | gray | 0 | — |
| blacksteel | — | — | 576 | 3 | 6.5 | 2 | 1.5 | 1 | 0 | 1 | gray | 0 | — |
| blaze | — | — | 12 | 0 | 2 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| bloodinfusediron | — | 251 | 288 | 3 | 10 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| blueslime | 蓝史莱姆 | 17 | 900 | 0 | 1.5 | 1 | 1.5 | 0 | 0 | 1 | aqua | 4 | 有 |
| bluesteel | — | — | 768 | 3 | 7.5 | 2 | 1.5 | 1 | 0 | 1 | gray | 0 | — |
| bluetopaz | — | — | 192 | 5 | 7 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| bone | 骨头 | 5 | 151 | 1 | 3 | 2 | 1.08 | 0 | 0 | 1 | yellow | 4 | 有 |
| brass | — | — | 72 | 0 | 7 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| bronze | 青铜 | 14 | 285 | 4 | 6.5 | 3 | 1.25 | 1 | 0 | 1 | gold | 4 | 有 |
| cactus | 仙人掌 | 4 | 83 | 0 | 5 | 3 | 1 | 0 | -1 | 1 | dark_green | 4 | 有 |
| californium | — | — | 1694 | 11 | 1 | 9 | 8.5 | 0 | 0 | 1 | gray | 0 | — |
| callistoice | — | — | 768 | 6 | 9 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| carbon | — | — | 48 | 3 | 1 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| carmot | — | — | 96 | 0 | 16 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| castiron | — | — | 288 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| celenegil | — | — | 3072 | 3 | 10 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| certusquartz | — | — | 24 | 0 | 5 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| ceruclase | — | — | 960 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| chrome | — | — | 192 | 5 | 11 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| chromo-alumino-povondraite | — | — | 3 | 2 | 1 | 0 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| chrysotile | — | — | 0 | 3 | 1 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| cobalt | 钴 | 10 | 600 | 8 | 11 | 4 | 1.75 | 2 | 0 | 1 | dark_aqua | 4 | 有 |
| cobaltbrass | — | — | 192 | 3 | 8 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| conductiveiron | — | — | 192 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| copper | 铜 | 13 | 135 | 2 | 5 | 2 | 1.1 | 0 | 0 | 1 | red | 4 | 有 |
| cosmicneutronium | — | — | 0 | 10 | 1 | 8 | 7.5 | 0 | 0 | 1 | gray | 0 | — |
| crystallinealloy | — | — | 576 | 6 | 18 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| cubiczirconia | — | — | 960 | 5 | 7.46 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| cupronickel | — | — | 48 | 0 | 6 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| dalisenite | — | — | 134 | 16 | 55.26 | 14 | 13.5 | 0 | 0 | 1 | gray | 0 | — |
| damascussteel | — | — | 960 | 3 | 8 | 2 | 1.5 | 1 | 0 | 1 | gray | 0 | — |
| darkiron | — | — | 288 | 5 | 7 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| darksteel | — | — | 384 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| deepiron | — | — | 288 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| desh | — | — | 960 | 5 | 1 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| diamond | — | — | 960 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| dogbearium | — | — | 450 | 6 | 8 | 2 | 1.6 | 0 | -2 | 1 | dark_red | 0 | — |
| draconium | — | — | 24576 | 9 | 20 | 7 | 6.5 | 0 | 0 | 1 | gray | 0 | — |
| draconiumawakened | — | — | 49152 | 10 | 40 | 8 | 7.5 | 0 | 0 | 1 | gray | 0 | — |
| duralumin | — | — | 384 | 5 | 16 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| duranium | — | — | 960 | 6 | 8 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| electricalsteel | — | — | 384 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| electrum | — | — | 48 | 3 | 12 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| electrumflux | — | — | 384 | 5 | 16 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| elvenelementium | — | — | 24576 | 9 | 20 | 7 | 6.5 | 0 | 0 | 1 | gray | 0 | — |
| emerald | — | — | 192 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| enderium | — | — | 192 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| enderiumbase | — | — | 192 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| endsteel | — | — | 1500 | 6 | 12 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| energeticalloy | — | — | 48 | 3 | 12 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| energeticsilver | — | — | 384 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| enhancedgalgadorian | — | — | 5400 | 7 | 32 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| enhancedgalgadorianmetal | — | — | 5400 | 7 | 32 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| enrichednaquadahalloy | — | — | 852 | 8 | 180 | 6 | 5.5 | 0 | 0 | 1 | gray | 0 | — |
| epoxid | — | — | 24 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| epoxidfiberreinforced | — | — | 48 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| eximite | — | — | 1920 | 5 | 5 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| extremelyunstablenaquadah | — | — | 135168 | 13 | 100 | 11 | 10.5 | 0 | 0 | 1 | gray | 0 | — |
| fayalite | — | — | 35 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| fierysteel | — | — | 192 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| firestone | — | — | 960 | 5 | 6 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| flint | 燧石 | 3 | 113 | 1 | 4 | 2 | 0.5 | 0 | 0 | 1 | dark_gray | 4 | 有 |
| fluor-buergerite | — | — | 3 | 2 | 1 | 0 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| fluorspar | — | — | 70 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| force | — | — | 96 | 5 | 10 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| forsterite | — | — | 24 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| gaiaspirit | — | — | 637500 | 14 | 32 | 12 | 11.5 | 0 | 0 | 1 | gray | 0 | — |
| galgadorian | — | — | 2700 | 5 | 16 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| galgadorianmetal | — | — | 2700 | 5 | 16 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| garnetred | — | — | 96 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| garnetyellow | — | — | 96 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| gold | — | — | 48 | 3 | 12 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| graniteblack | — | — | 48 | 5 | 4 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| granitered | — | — | 48 | 5 | 4 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| graphene | — | — | 24 | 0 | 6 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| graphite | — | — | 24 | 3 | 5 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| greenmint | — | — | 38 | 0 | 0.1 | 0 | 0 | 0 | 0 | 1 | dark_red | 0 | — |
| greensapphire | — | — | 192 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| haderoth | — | — | 2400 | 5 | 10 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| hedenbergite | — | — | 20 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| heeendium | — | — | 768 | 6 | 16 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| hepatizon | — | — | 96 | 3 | 12 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| highdurabilitycompoundsteel | — | — | 2189 | 15 | 32 | 13 | 12.5 | 0 | 0 | 1 | gray | 0 | — |
| hikarium | — | — | 110 | 15 | 45.84 | 13 | 12.5 | 0 | 0 | 1 | gray | 0 | — |
| hsla | — | — | 375 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| hsse | — | — | 3840 | 6 | 10 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| hssg | — | — | 3000 | 5 | 10 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| hsss | — | — | 2250 | 6 | 14 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| ichorium | — | — | 637500 | 14 | 32 | 12 | 11.5 | 0 | 0 | 1 | gray | 0 | — |
| incoloy-903 | — | — | 43 | 3 | 1.41 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| infinity | — | 501 | 1966080 | 10 | 128 | 8 | 7.5 | 0 | 0 | 1 | gray | 0 | — |
| infinitycatalyst | — | — | 983040 | 9 | 64 | 7 | 6.5 | 0 | 0 | 1 | gray | 0 | — |
| infuscolium | — | — | 48 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| infusedair | — | — | 48 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| infusedearth | — | — | 192 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| infusedentropy | — | — | 48 | 6 | 32 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| infusedfire | — | — | 48 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| infusedgold | — | — | 48 | 5 | 12 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| infusedorder | — | — | 48 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| infusedwater | — | — | 48 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| inolashite | — | — | 1728 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| invar | — | — | 192 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| iridium | — | — | 3840 | 6 | 6 | 4 | 3.5 | 2 | 0 | 1 | gray | 0 | — |
| iron | 铁 | 2 | 188 | 3 | 6 | 3 | 1.2 | 1 | 0 | 1 | white | 4 | 有 |
| ironmagnetic | — | — | 192 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| ironwood | — | — | 288 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| jade | — | — | 0 | 3 | 1 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| jasper | — | — | 0 | 3 | 1 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| kanthal | — | — | 48 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| knightmetal | 骑士金属 | — | 768 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| lanthanumhexaboride | — | — | 240 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| lead | — | — | 48 | 0 | 8 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| ledox | — | — | 768 | 6 | 15 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| lithiumchloride | — | — | 88 | 0 | 1.11 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| lumiium | — | — | 255 | 5 | 4.27 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| magicwood | — | — | 73 | 0 | 1.5 | 0 | 1 | 0 | 0 | 1 | yellow | 0 | — |
| magnalium | — | — | 192 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| magnetoresonatic | — | — | 80 | 18 | 68.45 | 16 | 15.5 | 0 | 0 | 1 | gray | 0 | — |
| manasteel | — | — | 3840 | 6 | 8 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| manganese | — | — | 384 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| manyullyn | 玛玉灵 | 12 | 900 | 9 | 9 | 5 | 2.5 | 0 | 0 | 1 | dark_purple | 4 | 有 |
| mar-ce-m200steel | — | — | 153600 | 6 | 150 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| mar-m200steel | — | — | 52 | 5 | 2.6 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| melodicalloy | — | — | 768 | 7 | 24 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| metastableoganesson | — | — | 24255 | 26 | 443.52 | 24 | 23.5 | 0 | 0 | 1 | gray | 0 | — |
| meteoriciron | — | — | 288 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| meteoricsteel | — | — | 576 | 3 | 6 | 2 | 1.5 | 1 | 0 | 1 | gray | 0 | — |
| midasium | — | — | 48 | 3 | 12 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| mithril | — | — | 48 | 5 | 14 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| molybdenum | — | — | 384 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| mu-metal | — | — | 137 | 14 | 3 | 12 | 11.5 | 0 | 0 | 1 | gray | 0 | — |
| mysteriouscrystal | — | — | 192 | 8 | 8 | 6 | 5.5 | 0 | 0 | 1 | gray | 0 | — |
| mytryl | — | — | 384 | 6 | 8 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| naquadah | — | — | 960 | 6 | 6 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| naquadahalloy | — | — | 3840 | 7 | 8 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| naquadahenriched | — | — | 960 | 6 | 6 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| naquadria | — | — | 384 | 6 | 1 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| neodymium | — | — | 384 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| neodymiummagnetic | — | — | 384 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| netherquartz | — | — | 24 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| netherrack | 地狱岩 | 7 | 92 | 0 | 4.56 | 1 | 1.2 | 0 | 1 | 1 | dark_red | 4 | 有 |
| netherstar | — | — | 3840 | 6 | 1 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| neutronium | — | 500 | 61440 | 8 | 6 | 6 | 5.5 | 0 | 0 | 1 | gray | 0 | — |
| nichrome | — | — | 48 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| nickel | — | — | 48 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| nickelzincferrite | — | — | 24 | 2 | 3 | 0 | -0.5 | 0 | 0 | 1 | gray | 0 | — |
| obsidian | 黑曜石 | 6 | 67 | 6 | 6.5 | 2 | 0.8 | 3 | 0 | 1 | light_purple | 4 | 有 |
| olenite | — | — | 2 | 2 | 1 | 0 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| olivine | — | — | 192 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| opal | — | — | 192 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| orichalcum | — | — | 2592 | 5 | 4.5 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| oriharukon | — | — | 7680 | 7 | 32 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| orundum | — | — | 2526 | 13 | 1 | 11 | 10.5 | 0 | 0 | 1 | gray | 0 | — |
| osmiridium | — | — | 2250 | 6 | 8 | 4 | 3.5 | 3 | 0 | 1 | gray | 0 | — |
| osmium | — | — | 960 | 6 | 16 | 4 | 3.5 | 2 | 0 | 1 | gray | 0 | — |
| oureclase | — | — | 1440 | 5 | 6 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| palladium | — | — | 384 | 3 | 8 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| paper | 纸 | 9 | 16 | 0 | 1 | 1 | 0.3 | 0 | 0 | 1 | white | 4 | 有 |
| permalloy | — | — | 88 | 3 | 1.52 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| pigiron | 生铁 | 18 | 500 | 5 | 7.8 | 3 | 1.35 | 1 | 0 | 1 | red | 4 | 有 |
| plastic | — | — | 24 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| platinum | — | — | 48 | 3 | 12 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| plutonium | — | — | 384 | 5 | 6 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| plutonium241 | — | — | 384 | 5 | 6 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| polybenzimidazole | — | — | 48 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| polycaprolactam | — | — | 24 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| polyphenylenesulfide | — | — | 24 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| polystyrene | — | — | 24 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| polytetrafluoroethylene | — | — | 24 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| polyvinylchloride | — | — | 24 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| prasiolite | — | — | 20 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| preciousmetalsalloy | — | — | 1838 | 9 | 100 | 7 | 6.5 | 0 | 0 | 1 | gray | 0 | — |
| prometheum | — | — | 384 | 0 | 8 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| pulsatingiron | — | — | 192 | 3 | 9 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| quantium | — | — | 1536 | 6 | 18 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| queensgold | — | — | 75 | 5 | 5 | 2 | 1 | 0 | 0 | 1 | gold | 0 | — |
| radoxpoly | — | — | 600000 | 3 | 8 | 1 | 0.5 | 0 | 0 | 1 | dark_purple | 0 | — |
| realgar | — | — | 0 | 3 | 1 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| redmint | — | — | 38 | 0 | 0.1 | 0 | 0 | 0 | 0 | 1 | dark_red | 0 | — |
| redsteel | — | — | 672 | 3 | 7 | 2 | 1.5 | 1 | 0 | 1 | gray | 0 | — |
| redstonealloy | — | — | 0 | 3 | 1 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| redzircon | — | — | 40 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| reinforced | — | — | 360 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| rhodium | — | — | 1728 | 8 | 19.88 | 6 | 5.5 | 0 | 0 | 1 | gray | 0 | — |
| rhodium-platedpalladium | — | — | 886 | 7 | 13.2 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| rosegold | — | — | 96 | 3 | 14 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| rubber | — | — | 12 | 2 | 1.5 | 0 | -0.5 | 0 | 0 | 1 | gray | 0 | — |
| rubracium | — | — | 96 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| ruby | — | — | 192 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| ruridit | — | — | 1474 | 8 | 19.36 | 6 | 5.5 | 0 | 0 | 1 | gray | 0 | — |
| ruthenium | — | — | 1975 | 9 | 28.51 | 7 | 6.5 | 0 | 0 | 1 | gray | 0 | — |
| samariummagnetic | — | — | 0 | 3 | 1 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| sapphire | — | — | 192 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| shadow | — | — | 6144 | 6 | 32 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| shadowiron | — | — | 288 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| shadowsteel | — | — | 576 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| shirabon | — | — | 11796480 | 28 | 640 | 26 | 25.5 | 0 | 0 | 1 | gray | 0 | — |
| signalium | — | — | 585 | 8 | 11.88 | 6 | 5.5 | 0 | 0 | 1 | gray | 0 | — |
| silicone | — | — | 24 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| silver | — | — | 48 | 3 | 10 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| slime | 史莱姆 | 8 | 375 | 0 | 1 | 1 | 2 | 0 | 0 | 1 | green | 4 | 有 |
| soularium | — | — | 192 | 3 | 12 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| stainlesssteel | — | — | 360 | 3 | 7 | 2 | 1.5 | 1 | 0 | 1 | gray | 0 | — |
| steel | 钢 | 16 | 300 | 5 | 7 | 3 | 1.3 | 2 | 0 | 1 | gray | 4 | 有 |
| steeleaf | 钢叶 | — | 576 | 5 | 8 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| steelmagnetic | — | — | 384 | 3 | 6 | 2 | 1.5 | 1 | 0 | 1 | gray | 0 | — |
| stellaralloy | — | — | 7680 | 9 | 96 | 7 | 6.5 | 0 | 0 | 1 | gray | 0 | — |
| sterlingsilver | — | — | 96 | 3 | 13 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| stone | 石 | 1 | 75 | 0 | 1.5 | 1 | 0.3 | 0 | 1 | 1 | gray | 4 | 有 |
| string | — | — | 33 | 0 | 0.01 | 0 | 0.01 | 0 | 0 | 1 | white | 0 | — |
| styrenebutadienerubber | — | — | 96 | 0 | 3 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| sunnarium | — | — | 0 | 0 | 1 | 1 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| tairitsu | — | — | 191 | 5 | 3.81 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| tanmolyiumbeta-c | — | — | 154 | 3 | 2.29 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| tantalumhafniumcarbide | — | — | 4608 | 7 | 12 | 5 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| tanzanite | — | — | 192 | 3 | 7 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| terrasteel | — | — | 7680 | 7 | 32 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| thaumium | 神秘 | 31 | 150 | 3 | 6.5 | 3 | 1.18 | 0 | 0 | 1 | dark_purple | 4 | 有 |
| thorium | — | — | 384 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| thorium232 | — | — | 1954 | 10 | 1 | 8 | 7.5 | 0 | 0 | 1 | gray | 0 | — |
| tiberium | — | — | 4401 | 14 | 1 | 12 | 11.5 | 0 | 0 | 1 | gray | 0 | — |
| tinalloy | — | — | 72 | 3 | 6.5 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| titanium | — | — | 1920 | 5 | 8 | 3 | 2.5 | 1 | 1 | 1 | gray | 0 | — |
| topaz | — | — | 192 | 5 | 7 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| tpvalloy | — | — | 3000 | 7 | 16 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |
| trinium | — | — | 24570 | 10 | 128 | 8 | 7.5 | 0 | 0 | 1 | gray | 0 | — |
| tritanium | — | — | 1920 | 6 | 6 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| tungsten | — | — | 3840 | 5 | 8 | 3 | 2.5 | 0 | 1 | 1 | gray | 0 | — |
| tungstencarbide | — | — | 960 | 6 | 14 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| tungstensteel | — | — | 3840 | 6 | 10 | 4 | 3.5 | 1 | 0 | 1 | gray | 0 | — |
| ultimet | — | — | 384 | 5 | 6 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| unstableingot | — | — | 75 | 6 | 7 | 2 | 0.6 | 4 | 0 | 1 | white | 0 | — |
| uranium | — | — | 384 | 5 | 6 | 3 | 2.5 | 0 | -1 | 1 | gray | 0 | — |
| uranium235 | — | — | 384 | 5 | 6 | 3 | 2.5 | 0 | -1 | 1 | gray | 0 | — |
| vanadio-oxy-dravite | — | — | 3 | 2 | 1 | 0 | 0.5 | 0 | 0 | 1 | gray | 0 | — |
| vanadiumsteel | — | — | 1440 | 5 | 3 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| vibrantalloy | — | — | 96 | 3 | 18 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| vinteum | — | — | 96 | 5 | 10 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| vividalloy | — | — | 576 | 6 | 12 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| void | — | — | 384 | 6 | 16 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| voidmetal | — | — | 384 | 6 | 16 | 4 | 3.5 | 0 | 0 | 1 | gray | 0 | — |
| vulcanite | — | — | 48 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| vyroxeres | — | — | 576 | 5 | 9 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| wood | 木 | 0 | 38 | 0 | 1.5 | 1 | 1 | 0 | 0 | 1 | yellow | 4 | 有 |
| woodsealed | — | — | 18 | 2 | 3 | 0 | -0.5 | 0 | 0 | 1 | gray | 0 | — |
| wroughtiron | — | — | 288 | 3 | 6 | 2 | 1.5 | 0 | 0 | 1 | gray | 0 | — |
| zircaloy-2 | — | — | 8 | 5 | 2.78 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| zircaloy-4 | — | — | 8 | 5 | 2.78 | 3 | 2.5 | 0 | 0 | 1 | gray | 0 | — |
| zirconium | — | — | 1454 | 8 | 19.44 | 6 | 5.5 | 0 | 0 | 1 | gray | 0 | — |
| zn-thalloy | — | — | 619 | 7 | 4.26 | 5 | 4.5 | 0 | 0 | 1 | gray | 0 | — |

## TGregworks 与 SuperTiC 补充配置

TGregworks 的全局箭矢脆性倍率为 0.9。下表列启用材料的非默认逐材料配置，数据是倍率或附加级别，材料快照无需再乘一遍。其余启用材料仍可在 enable 段查询。制作途径另外查 recipe 段。

| 材料 | 耐久 | 速度 | 攻击 | 柄倍率 | 石缚 | 强化 | 弓拉速 | 弹速 | 箭质量 | 箭脆性 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Adamantium | 1.5 | 2.3 | 4.8 | 1 | 0 | 0 | 1 | 1 | 0.204 | 0.01 |
| Aluminium | 2 | 1 | 1 | 1.333 | 0 | 0 | 0.8 | 2.666 | 1 | 1 |
| BlackSteel | 1 | 2.154 | 1.8 | 1 | 0 | 1 | 1 | 1 | 1 | 1 |
| BlueSteel | 1 | 1 | 2 | 1 | 0 | 1 | 1 | 1 | 0.16 | 1 |
| Carbon | 1 | 1.5 | 1 | 1 | 0 | 0 | 0.85 | 3.2 | 0.066 | 1 |
| DamascusSteel | 1.5625 | 1 | 1.786 | 2 | 0 | 2 | 1 | 1 | 1 | 1 |
| DarkSteel | 4.065 | 1 | 3.666 | 1 | 0 | 0 | 1 | 1 | 1 | 1 |
| Desh | 1.4 | 1 | 1 | 1 | 0 | 0 | 0.6 | 1.25714 | 0.204 | 0.01 |
| Duralumin | 1 | 1 | 1 | 1 | 0 | 0 | 0.75 | 1.92 | 1 | 1 |
| EnergeticAlloy | 2.35 | 1 | 1 | 1 | 0 | 0 | 0.667 | 1.84 | 0.010204 | 0.01 |
| FierySteel | 2.1354 | 1 | 1.5 | 1 | 0 | 0 | 1 | 1 | 1 | 1 |
| Iridium | 1 | 1 | 1 | 1 | 0 | 2 | 1 | 1 | 1 | 1 |
| Knightmetal | 1.33 | 1.625 | 2.333 | 1 | 0 | 0 | 1 | 1 | 0.21408 | 0.01 |
| Magnalium | 1 | 1 | 1 | 1 | 0 | 0 | 0.9 | 2.22 | 0.048 | 1 |
| MeteoricSteel | 2.5695 | 2.7 | 6 | 1 | 0 | 1 | 1 | 1 | 0.21428 | 0.01 |
| Neutronium | 1 | 1 | 6.667 | 1.0909 | 0 | 3 | 1 | 1 | 1 | 1 |
| Osmiridium | 2 | 1 | 1 | 1 | 0 | 3 | 0.466 | 2 | 0.010204 | 0.01 |
| Osmium | 1 | 1 | 1 | 1 | 0 | 2 | 1 | 1 | 1 | 1 |
| Palladium | 5.73 | 2.25 | 8 | 1 | 0 | 0 | 1 | 1 | 0.188679 | 0.01 |
| RedSteel | 1 | 1 | 2.5 | 1 | 0 | 1 | 1 | 1 | 0.305 | 1 |
| Reinforced | 1.25 | 1 | 1.2 | 1.715 | 0 | 0 | 1 | 1 | 1 | 1 |
| ShadowSteel | 1 | 1 | 1.5 | 1 | 0 | 0 | 1 | 1 | 1 | 1 |
| StainlessSteel | 2.742 | 1.715 | 1.25 | 1 | 0 | 1 | 1 | 1 | 1 | 1 |
| Steeleaf | 1.4 | 1 | 1 | 1 | 0 | 0 | 1 | 1.68 | 0.025641 | 0.01 |
| SteelMagnetic | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 1 | 1 |
| Titanium | 2 | 1 | 5.33 | 1.4 | 1 | 2 | 1 | 1 | 15 | 1 |
| Tungsten | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 1 |
| TungstenSteel | 1 | 1 | 7 | 1.285714 | 0 | 3 | 1 | 1 | 15 | 1 |
| VanadiumSteel | 1 | 6 | 4.8 | 1 | 0 | 0 | 1 | 1 | 1 | 1 |
| Void | 5.3385 | 1 | 2 | 1 | 0 | 0 | 1 | 1 | 1 | 1 |

SuperTiC 配置目前 263 条效果 ID 均为 0。材料的实际特性仍须查提供模组的注册和事件逻辑。

## 贴图与成品合成

1. **部件物品。** DynamicToolPart 用 metadata 查材料，优先注册材料专用贴图，缺少时以部件默认图配材料色。模板位于 TConstruct JAR 的 assets/tinker/textures/items/parts/。例如 _binding.png、_arrowhead.png、_bow_limb.png，箭杆与弩箭还有自己的图层。材料色来自运行时材料属性，例如 ToolMaterial.primaryColor 或 CustomMaterial.color。配置的 gray、yellow 等用于文字。
2. **成品数据。** ToolBuilder 组装后写入 InfiTool，分别记录 Head、Handle、Accessory、Extra 以及 RenderHead、RenderHandle、RenderAccessory、RenderExtra。前一组用于材料身份，后一组供图片选层。燧石镐头用 metadata 3，而组装好的镐仍是 tconstruct:pickaxe。不同材质的镐可共用物品 ID，通过各自的 NBT 区分。
3. **渲染顺序。** ToolCore.getIcon 先画手柄，再画工具头，然后按工具槽数画附件和第四部件，再按强化效果叠加。Broken 时走损坏的头部贴图。以镐为例，assets/tinker/textures/items/pickaxe/ 内的 wood_pickaxe_handle.png、flint_pickaxe_head.png 和 paper_pickaxe_accessory.png 是分层资源，损坏头用 flint_pickaxe_head_broken.png。该目录本地 JAR 中共 102 张 PNG，均为 16×16。
4. **颜色回退。** ToolCore.getCorrectColor 先读对应的 HandleColor、HeadColor、AccessoryColor 或 ExtraColor。如无显式颜色，有材质专用图时沿用其颜色。缺图时选该层的无材料模板，例如 _pickaxe_head.png，并用该渲染材料的默认颜色。模板和已着色的专用图可一起出现在同一成品。特效有单独的图层，不能当作部件颜色。应检查资源包覆盖以及 Minimal Textures 选项，本实例后者为 false。
5. **远程武器。** Shortbow、Arrow 各有图层后缀或颜色规则。比如 arrow/ 下的 _arrow_shaft.png、_arrow_head.png、_arrow_fletching.png。BowMaterial、BowstringMaterial、FletchingMaterial、ArrowShaftMaterial 各定义独立属性，例如拉弓时间、弹速、弓弦倍率、准确度、脆性、质量。弓和弩的拉弦状态及箭的特殊部件需要按具体工具类处理。盾具也需单独核对 Tinkers' Defense 的实现。
6. **手持模型。** 上述结果可先生成带透明背景的二维成品图标。角色预览中可使用同一份像素结果作为手持物纹理。握持姿态、厚度、光照、拉弓动作与第一或第三人称变换属于下一层渲染，不能从成品 PNG 读取。

## FZGTNH 接入现状与建议

- [匠魂配方补充](../server/recipes/tinkers-recipes.ts) 用固定材料示例配置刻模、部件加工和工具组装。 [部件资源补充](../src/items/tconstruct-parts.json) 保存部分固定部件 ID 与图片。随包 RC-2 索引能找部分部件图，但 tconstruct:pickaxe 这条通用成品记录没有 iconPath，也无法仅由物品 ID 推出镐头、杆和绑带。
- 接入时建议用当前实例导出运行时材料注册表，至少保留材料 ID、所属模组、允许部件和原料、真彩色、各类型数值。补导实际可制作的部件及材料特性，使用几组真实成品 NBT 核对损坏、染色、弓弦、箭羽、强化及替换部件。
- 贴图包可存一个图集和索引，索引关联工具类别、图层、材料、损坏或动作帧及强化效果。成品图按可见状态动态合成并限量缓存，缓存键包含工具 ID、各 Render*、显式颜色、Broken 和效果；弓弩需要额外带动作帧。存档记录材料和成品状态，无需保存合成 PNG。

参考源码入口：[GTNH 匠魂分支](https://github.com/GTNewHorizons/TinkersConstruct)、[SuperTiC](https://github.com/GTNewHorizons/Super-TiC)。本文渲染流程以实例中的 class 和资源文件为准。

## 配方浏览器

工具材料页使用 [工具材料数据](../src/recipes/tinkers/tool-materials.json)，数据来自本机 GTNH 2.9.0 导出的 NEI 运行时注册条目。NEI 在内部按普通属性与弓箭属性各建一个条目，364 条合并为 182 页，保留原顺序。179 种材料带弓箭数据，伊恩钢、女王之金与多格比合金在导出中无弓箭条目。满耐久为基础耐久乘手柄系数，攻击点数除以二换算成心。资源索引仅用于补物品贴图与汉化名称。上面的配置表用于查源和比较。

## 工具 SNBT 转换

在项目目录运行 `python tools/tinkers_snbt.py input.snbt output.json` 可转换单个 SNBT 文件。加 `--loot` 时输入和输出为战利品数据包 JSON，并只转换匠魂 InfiTool 标签。每条改动保留 sourceNbt，供核对和重新生成。

装配覆盖匠魂本体登记的 26 种常规配方。弩箭杆的物品 metadata 对应杆材，DualMat.Material2 对应箭头材质。流体固化器导出到 tooltip 的该字段会进入成品 NBT。弓弩与弹药组装和属性可用，发射、抛掷、弹药消耗和强化玩法另行接入。
