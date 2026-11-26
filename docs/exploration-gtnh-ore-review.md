# GTNH 2.9.0 探索矿物生成核对表

取自本机 GregTech 5.09.54.264 JAR 的 OreMixes、SmallOres 枚举及实例配置。矿脉名称优先使用本地汉化项目，材料列保留枚举键。

| 核对项 | GTNH 规则与本表口径 |
|---|---|
| 矿脉种子 | 默认等距模式每 3×3 区块一个种子。实例全局尝试率 100%，配置为最多 64 次矿脉选择、8 次放置尝试。有维度特例，例如毒性沼泽的生成定义指定 66%。 |
| 权重份额 | 矿脉权重除以该维度表列矿脉总权重。该值描述单次加权选择，落地率还受高度、母岩、重试和特殊生成器影响。 |
| 矿石方块数 | 主世界、下界和暮色森林另列矿脉中心区块的估算量。按矿脉尺寸和密度、九层布置以及零星矿判定，假设候选位置都有可替换母岩，单位为矿石方块。外围区块、岩层、洞穴与重叠会改变实际结果。 |
| 小矿 | 普通陆地每种散矿分别投点，成功放置数取决于母岩。矿脉附近伴生的小矿另算，本地配置开启，倍率为 2。 |
| 特殊维度 | 权重是枚举内记录的名义份额。深暗之域继承的矿池、末地及太空的小行星、其他模组独立矿物仍需按专用生成器核对。 |
| 放置版待确认 | 以种子、维度与区块确定资源，记录已采量。地图揭开后仍需角色造访才显示资源。落地数量用地形近似及 GTNH 实际区块对照校准。 |

## 维度索引

| 维度 | 矿脉种数 | 权重合计 | 独立散矿种数 |
|---|---:|---:|---:|
| 主世界 | 21 | 1520 | 11 |
| 下界 | 11 | 625 | 13 |
| 末地陆地 | 7 | 435 | 8 |
| 末地小行星 | 13 | 600 | 6 |
| 暮色森林 | 18 | 1053 | 18 |
| 毒性沼泽 | 20 | 325 | 0 |
| Anubis | 12 | 513 | 1 |
| BarnardC | 10 | 486 | 0 |
| BarnardE | 13 | 591 | 8 |
| BarnardF | 16 | 776 | 10 |
| 木卫四 | 9 | 471 | 10 |
| CentauriBb | 13 | 630 | 0 |
| 谷神星 | 13 | 630 | 11 |
| 火卫二 | 10 | 550 | 11 |
| 土卫二 | 9 | 290 | 11 |
| 木卫二 | 5 | 305 | 0 |
| 木卫三 | 11 | 471 | 11 |
| 妊神星 | 12 | 460 | 11 |
| Horus | 13 | 585 | 18 |
| 木卫一 | 13 | 525 | 15 |
| Maahes | 11 | 380 | 0 |
| 鸟神星 | 13 | 640 | 12 |
| 火星 | 14 | 830 | 15 |
| MehenBelt | 12 | 291 | 7 |
| 水星 | 11 | 471 | 13 |
| 天卫五 | 10 | 336 | 6 |
| 月球 | 8 | 321 | 1 |
| Neper | 12 | 434 | 0 |
| 天卫四 | 9 | 296 | 10 |
| 火卫一 | 12 | 645 | 10 |
| 冥王星 | 15 | 637 | 14 |
| 海卫八 | 12 | 387 | 14 |
| Seth | 11 | 640 | 2 |
| TcetiE | 14 | 911 | 3 |
| 土卫六 | 14 | 409 | 12 |
| 海卫一 | 11 | 456 | 12 |
| VegaB | 17 | 870 | 9 |
| 金星 | 14 | 558 | 14 |
| 小行星带 | 13 | 641 | 8 |
| 柯伊伯带 | 17 | 630 | 10 |
| ross128b | 10 | 300 | 0 |
| ross128ba | 8 | 317 | 0 |

## 主世界（Overworld）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 褐煤 | Lignite / Lignite / Lignite / Coal | 80–210 | 160 | 10.53% | 32 | 7 | 1382 |
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 60–180 | 160 | 10.53% | 32 | 2 | 455 |
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 10.53% | 32 | 2 | 455 |
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 7.89% | 24 | 3 | 769 |
| 煤 | Coal / Coal / Coal / Lignite | 30–80 | 80 | 5.26% | 32 | 5 | 1048 |
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 5.26% | 24 | 3 | 769 |
| 蛭石 | Chalcopyrite / Vermiculite / Cassiterite / Alunite | 80–200 | 80 | 5.26% | 24 | 3 | 769 |
| 玄武岩矿砂 | BasalticMineralSand / GraniticMineralSand / FullersEarth / Gypsum | 50–60 | 80 | 5.26% | 24 | 3 | 769 |
| 石榴石/锡石 | CassiteriteSand / GarnetSand / Asbestos / Diatomite | 50–60 | 80 | 5.26% | 24 | 3 | 769 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 3.95% | 24 | 2 | 529 |
| 磷灰石 | Apatite / Apatite / TricalciumPhosphate / Pyrochlore | 40–60 | 60 | 3.95% | 16 | 2 | 627 |
| 高岭石 | Kaolinite / Zeolite / FullersEarth / GlauconiteSand | 50–70 | 60 | 3.95% | 16 | 4 | 1157 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 3.29% | 24 | 4 | 992 |
| 盐 | RockSalt / Salt / Lepidolite / Spodumene | 50–70 | 50 | 3.29% | 24 | 2 | 529 |
| 皂石 | Soapstone / Talc / Glauconite / Pentlandite | 20–50 | 40 | 2.63% | 16 | 2 | 627 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 2.63% | 16 | 1 | 326 |
| 青金石 | Lazurite / Sodalite / Lapis / Calcite | 20–50 | 40 | 2.63% | 16 | 4 | 1157 |
| 油砂 | Oilsands / Oilsands / Oilsands / Oilsands | 50–80 | 40 | 2.63% | 16 | 5 | 1384 |
| 白云石 | Dolomite / Wollastonite / Trona / Andradite | 150–200 | 40 | 2.63% | 24 | 4 | 992 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 1.32% | 16 | 2 | 627 |
| 云母 | Kyanite / Mica / Cassiterite / Pollucite | 20–40 | 20 | 1.32% | 16 | 2 | 627 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Copper | Copper | 60–180 | 32 | 16–31 |
| Tin | Tin | 80–220 | 32 | 16–31 |
| Coal | Coal | 120–250 | 24 | 12–23 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Lapis | Lapis | 10–50 | 4 | 2–3 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Redstone | Redstone | 5–25 | 8 | 4–7 |

## 下界（Nether）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 19.20% | 24 | 3 | 769 |
| 硫 | Sulfur / Sulfur / Pyrite / Sphalerite | 5–20 | 100 | 16.00% | 24 | 4 | 992 |
| 下界石英 | NetherQuartz / NetherQuartz / NetherQuartz / Quartzite | 40–80 | 80 | 12.80% | 24 | 4 | 992 |
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 12.80% | 24 | 3 | 769 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 11.20% | 24 | 3 | 769 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 9.60% | 24 | 2 | 529 |
| 蓝石 | Saltpeter / Diatomite / Electrotine / Alunite | 5–45 | 40 | 6.40% | 16 | 3 | 905 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 4.80% | 16 | 2 | 627 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 3.20% | 16 | 2 | 627 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 80–120 | 20 | 3.20% | 16 | 2 | 627 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 0.80% | 16 | 2 | 627 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Copper | Copper | 60–180 | 32 | 16–31 |
| Tin | Tin | 80–220 | 32 | 16–31 |
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Redstone | Redstone | 5–25 | 8 | 4–7 |
| NetherQuartz | NetherQuartz | 30–120 | 64 | 32–63 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Sulfur | Sulfur | 5–60 | 40 | 20–39 |
| Realgar | Realgar | 15–85 | 32 | 16–31 |
| CertusQuartz | CertusQuartz | 5–115 | 16 | 8–15 |

## 末地陆地（The End）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 36.78% | 32 | 2 | 待按维度核对 |
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 18.39% | 24 | 3 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 16.09% | 24 | 3 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 11.49% | 24 | 4 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 9.20% | 16 | 2 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 6.90% | 16 | 2 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 1.15% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Copper | Copper | 60–180 | 32 | 16–31 |
| Tin | Tin | 80–220 | 32 | 16–31 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |

## 末地小行星（EndAsteroids）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 26.67% | 32 | 2 | 待按维度核对 |
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 13.33% | 24 | 3 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 11.67% | 24 | 3 | 待按维度核对 |
| 橄榄石 | Bentonite / Magnesite / Olivine / Glauconite | 10–25 | 60 | 10.00% | 16 | 2 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 8.33% | 24 | 4 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 6.67% | 16 | 2 | 待按维度核对 |
| 青金石 | Lazurite / Sodalite / Lapis / Calcite | 20–50 | 40 | 6.67% | 16 | 4 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 5.00% | 32 | 4 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 5.00% | 16 | 2 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 3.33% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 1.67% | 16 | 2 | 待按维度核对 |
| 铂 | Cooperite / Palladium / Platinum / Iridium | 40–50 | 5 | 0.83% | 16 | 2 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 0.83% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Tin | Tin | 80–220 | 32 | 16–31 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |

## 暮色森林（Twilight Forest）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 20–32 | 160 | 15.19% | 32 | 2 | 455 |
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 15–30 | 160 | 15.19% | 32 | 2 | 455 |
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 5–20 | 120 | 11.40% | 24 | 3 | 769 |
| 煤 | Coal / Coal / Coal / Lignite | 15–40 | 80 | 7.60% | 32 | 5 | 1048 |
| 蓝宝石 | Almandine / Pyrope / Sapphire / GreenSapphire | 10–25 | 60 | 5.70% | 16 | 2 | 627 |
| 橄榄石 | Bentonite / Magnesite / Olivine / Glauconite | 10–25 | 60 | 5.70% | 16 | 2 | 627 |
| 磷灰石 | Apatite / Apatite / TricalciumPhosphate / Pyrochlore | 20–30 | 60 | 5.70% | 16 | 2 | 627 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 20–32 | 50 | 4.75% | 24 | 4 | 992 |
| 盐 | RockSalt / Salt / Lepidolite / Spodumene | 25–45 | 50 | 4.75% | 24 | 2 | 529 |
| 皂石 | Soapstone / Talc / Glauconite / Pentlandite | 10–25 | 40 | 3.80% | 16 | 2 | 627 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 5–20 | 40 | 3.80% | 16 | 2 | 627 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 3.80% | 16 | 1 | 326 |
| 青金石 | Lazurite / Sodalite / Lapis / Calcite | 10–25 | 40 | 3.80% | 16 | 4 | 1157 |
| 冰晶石 | Galena / Silver / Lead / Cryolite | 5–30 | 40 | 3.80% | 16 | 4 | 1157 |
| 水/火蕴魔石 | InfusedWater / InfusedFire / Amber / Cinnabar | 5–20 | 16 | 1.52% | 16 | 2 | 627 |
| 地/风蕴魔石 | InfusedEarth / InfusedAir / Amber / Cinnabar | 5–20 | 16 | 1.52% | 16 | 2 | 627 |
| 混沌/秩序蕴魔石 | InfusedEntropy / InfusedOrder / Amber / Cinnabar | 5–20 | 16 | 1.52% | 16 | 2 | 627 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 10–25 | 5 | 0.47% | 16 | 2 | 627 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Lead | Lead | 40–180 | 16 | 8–15 |
| Emerald | Emerald | 5–35 | 2 | 1–1 |
| Ruby | Ruby | 5–35 | 2 | 1–1 |
| Sapphire | Sapphire | 5–35 | 2 | 1–1 |
| GreenSapphire | GreenSapphire | 5–35 | 2 | 1–1 |
| Olivine | Olivine | 5–35 | 2 | 1–1 |
| Topaz | Topaz | 5–35 | 2 | 1–1 |
| Tanzanite | Tanzanite | 5–35 | 2 | 1–1 |
| Amethyst | Amethyst | 5–35 | 2 | 1–1 |
| Opal | Opal | 5–35 | 2 | 1–1 |
| Jasper | Jasper | 5–35 | 2 | 1–1 |
| BlueTopaz | BlueTopaz | 5–35 | 2 | 1–1 |
| Amber | Amber | 5–35 | 2 | 1–1 |
| Spinel | Spinel | 5–35 | 2 | 1–1 |
| GarnetRed | GarnetRed | 5–35 | 2 | 1–1 |
| GarnetYellow | GarnetYellow | 5–35 | 2 | 1–1 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Jade | Jade | 5–35 | 2 | 1–1 |

## 毒性沼泽（dimensionDarkWorld）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| gtpp4 | GEIKIELITE / CRYOLITE / GADOLINITE_CE / AGARDITE_ND | 0–60 | 40 | 12.31% | 32 | 3 | 待按维度核对 |
| gtpp1 | AGARDITE_CD / AGARDITE_LA / DEMICHELEITE_BR / IRARSITE | 0–60 | 30 | 9.23% | 16 | 2 | 待按维度核对 |
| gtpp2 | AGARDITE_ND / AGARDITE_Y / KASHINITE / CERITE | 0–60 | 30 | 9.23% | 16 | 2 | 待按维度核对 |
| gtpp3 | CERITE / NICHROMITE / XENOTIME / HIBONITE | 0–60 | 30 | 9.23% | 32 | 3 | 待按维度核对 |
| gtpp5 | HIBONITE / YTTRIALITE / ZIRCONILITE / CERITE | 15–58 | 20 | 6.15% | 48 | 2 | 待按维度核对 |
| gtpp6 | XENOTIME / ZIRKELITE / CROCROITE / IRARSITE | 0–40 | 20 | 6.15% | 48 | 2 | 待按维度核对 |
| gtpp7 | HONEAITE / MIESSIITE / SAMARSKITE_Y / SAMARSKITE_YB | 20–58 | 20 | 6.15% | 48 | 2 | 待按维度核对 |
| gtpp8 | TITANITE / ZIMBABWEITE / ZIRCON / FLORENCITE | 0–40 | 20 | 6.15% | 48 | 2 | 待按维度核对 |
| gtpp9 | LANTHANITE_CE / FLUORITE / LAFOSSAITE / FLORENCITE | 10–30 | 20 | 6.15% | 48 | 1 | 待按维度核对 |
| gtpp10 | GEIKIELITE / YTTROCERITE / LANTHANITE_LA / RADIOBARITE | 20–50 | 20 | 6.15% | 32 | 2 | 待按维度核对 |
| gtpp11 | FLUORITE / KASHINITE / ZIRCON / CRYOLITE | 18–58 | 20 | 6.15% | 48 | 1 | 待按维度核对 |
| gtpp12 | CERITE / ALBURNITE / MIESSIITE / HIBONITE | 22–58 | 20 | 6.15% | 32 | 3 | 待按维度核对 |
| gtpp14 | DEMICHELEITE_BR / PERROUDITE / IRARSITE / RADIOBARITE | 10–20 | 8 | 2.46% | 16 | 2 | 待按维度核对 |
| gtpp13 | CRYOLITE / RADIOBARITE / HONEAITE / FLORENCITE | 5–15 | 5 | 1.54% | 16 | 1 | 待按维度核对 |
| gtpp15 | FLUORCAPHITE / LAFOSSAITE / GADOLINITE_CE / GADOLINITE_Y | 5–25 | 5 | 1.54% | 24 | 3 | 待按维度核对 |
| gtpp16 | YTTROCERITE / LEPERSONNITE / LAUTARITE / FLUORITE | 0–25 | 4 | 1.23% | 32 | 2 | 待按维度核对 |
| gtpp17 | FLORENCITE / LAUTARITE / SAMARSKITE_YB / POLYCRASE | 10–35 | 4 | 1.23% | 32 | 1 | 待按维度核对 |
| gtpp18 | GADOLINITE_CE / GADOLINITE_Y / AGARDITE_LA / AGARDITE_CD | 15–40 | 4 | 1.23% | 48 | 1 | 待按维度核对 |
| gtpp19 | RUNITE / RUNITE / RUNITE / RUNITE | 0–20 | 4 | 1.23% | 16 | 1 | 待按维度核对 |
| gtpp0 | Iron / Iron / Iron / Iron | 20–40 | 1 | 0.31% | 128 | 1 | 待按维度核对 |

## Anubis（Anubis）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 硫 | Sulfur / Sulfur / Pyrite / Sphalerite | 5–20 | 100 | 19.49% | 24 | 4 | 待按维度核对 |
| 玄武岩矿砂 | BasalticMineralSand / GraniticMineralSand / FullersEarth / Gypsum | 50–60 | 80 | 15.59% | 24 | 3 | 待按维度核对 |
| 橄榄石 | Bentonite / Magnesite / Olivine / Glauconite | 10–25 | 60 | 11.70% | 16 | 2 | 待按维度核对 |
| 皂石 | Soapstone / Talc / Glauconite / Pentlandite | 20–50 | 40 | 7.80% | 16 | 2 | 待按维度核对 |
| 白云石 | Dolomite / Wollastonite / Trona / Andradite | 150–200 | 40 | 7.80% | 24 | 4 | 待按维度核对 |
| 木卫四冰 | CallistoIce / Topaz / BlueTopaz / Alduorite | 40–60 | 40 | 7.80% | 16 | 2 | 待按维度核对 |
| 秘银 | Mytryl / Jasper / Ceruclase / Vulcanite | 10–30 | 40 | 7.80% | 16 | 2 | 待按维度核对 |
| 冰晶石 | Galena / Silver / Lead / Cryolite | 5–20 | 40 | 7.80% | 16 | 4 | 待按维度核对 |
| 戴斯 | Desh / Desh / Scheelite / Tungstate | 5–40 | 30 | 5.85% | 16 | 2 | 待按维度核对 |
| 云母 | Kyanite / Mica / Cassiterite / Pollucite | 20–40 | 20 | 3.90% | 16 | 2 | 待按维度核对 |
| 无尽催化剂 | Neutronium / Adamantium / InfinityCatalyst / Bedrockium | 5–20 | 15 | 2.92% | 16 | 2 | 待按维度核对 |
| 金红石 | Rutile / Titanium / Bauxite / MeteoricIron | 5–20 | 8 | 1.56% | 12 | 4 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| InfinityCatalyst | InfinityCatalyst | 40–80 | 6 | 3–5 |

## BarnardC（BarnardC）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 褐煤 | Lignite / Lignite / Lignite / Coal | 80–210 | 160 | 32.92% | 32 | 7 | 待按维度核对 |
| 玄武岩矿砂 | BasalticMineralSand / GraniticMineralSand / FullersEarth / Gypsum | 50–60 | 80 | 16.46% | 24 | 3 | 待按维度核对 |
| 砷 | Arsenic / Bismuth / Antimony / Antimony | 40–60 | 60 | 12.35% | 32 | 5 | 待按维度核对 |
| 盐 | RockSalt / Salt / Lepidolite / Spodumene | 50–70 | 50 | 10.29% | 24 | 2 | 待按维度核对 |
| 油砂 | Oilsands / Oilsands / Oilsands / Oilsands | 50–80 | 40 | 8.23% | 16 | 5 | 待按维度核对 |
| 黑钚 | BlackPlutonium / GarnetRed / GarnetYellow / Borax | 5–25 | 40 | 8.23% | 24 | 2 | 待按维度核对 |
| 云母 | Kyanite / Mica / Cassiterite / Pollucite | 20–40 | 20 | 4.12% | 16 | 2 | 待按维度核对 |
| 钨 | Tungsten / Silicon / DeepIron / ShadowIron | 5–25 | 16 | 3.29% | 30 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 2.06% | 16 | 2 | 待按维度核对 |
| 钐 | Samarium / Neodymium / Tartarite / Tartarite | 10–40 | 10 | 2.06% | 24 | 3 | 待按维度核对 |

## BarnardE（BarnardE）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 60–180 | 160 | 27.07% | 32 | 2 | 待按维度核对 |
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 13.54% | 24 | 3 | 待按维度核对 |
| 橄榄石 | Bentonite / Magnesite / Olivine / Glauconite | 10–25 | 60 | 10.15% | 16 | 2 | 待按维度核对 |
| 钍 | Thorium / Uranium / Plutonium241 / Uranium235 | 10–30 | 60 | 10.15% | 24 | 2 | 待按维度核对 |
| 下界之星 | GarnetSand / NetherStar / GarnetRed / GarnetYellow | 20–60 | 60 | 10.15% | 24 | 2 | 待按维度核对 |
| 稀土 | Cadmium / Caesium / Lanthanum / Cerium | 30–60 | 40 | 6.77% | 24 | 2 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 5.08% | 32 | 4 | 待按维度核对 |
| 注魔金 | Gold / Gold / InfusedGold / Platinum | 15–40 | 30 | 5.08% | 16 | 2 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 3.38% | 16 | 2 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 3.38% | 16 | 2 | 待按维度核对 |
| 钨 | Tungsten / Silicon / DeepIron / ShadowIron | 5–25 | 16 | 2.71% | 30 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 1.69% | 16 | 2 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 0.85% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Iron | Iron | 40–100 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| DraconiumAwakened | DraconiumAwakened | 5–15 | 2 | 1–1 |
| BlackPlutonium | BlackPlutonium | 25–45 | 6 | 3–5 |

## BarnardF（BarnardF）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 20.62% | 32 | 2 | 待按维度核对 |
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 10.31% | 24 | 3 | 待按维度核对 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 7.73% | 24 | 2 | 待按维度核对 |
| 铌 | Niobium / Yttrium / Gallium / Gallium | 5–30 | 60 | 7.73% | 24 | 2 | 待按维度核对 |
| 钍 | Thorium / Uranium / Plutonium241 / Uranium235 | 10–30 | 60 | 7.73% | 24 | 2 | 待按维度核对 |
| 钒 | Vanadium / Magnetite / Gold / Chrome | 10–50 | 60 | 7.73% | 24 | 2 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 5.15% | 16 | 2 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 5.15% | 16 | 1 | 待按维度核对 |
| 石榴石 | GarnetRed / GarnetYellow / Chrysotile / Realgar | 10–30 | 40 | 5.15% | 16 | 2 | 待按维度核对 |
| 稀土 | Cadmium / Caesium / Lanthanum / Cerium | 30–60 | 40 | 5.15% | 24 | 2 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 3.87% | 32 | 4 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 3.87% | 16 | 2 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 3.87% | 16 | 2 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 2.58% | 16 | 2 | 待按维度核对 |
| 钨 | Tungsten / Silicon / DeepIron / ShadowIron | 5–25 | 16 | 2.06% | 30 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 1.29% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Iron | Iron | 40–100 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| DraconiumAwakened | DraconiumAwakened | 5–15 | 2 | 1–1 |
| BlackPlutonium | BlackPlutonium | 25–45 | 6 | 3–5 |
| Bedrockium | Bedrockium | 5–25 | 6 | 3–5 |
| Realgar | Realgar | 15–85 | 32 | 16–31 |

## 木卫四（Callisto）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 33.97% | 32 | 2 | 待按维度核对 |
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 25.48% | 24 | 3 | 待按维度核对 |
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 16.99% | 24 | 3 | 待按维度核对 |
| 木卫四冰 | CallistoIce / Topaz / BlueTopaz / Alduorite | 40–60 | 40 | 8.49% | 16 | 2 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 6.37% | 16 | 2 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 3.40% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 2.12% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 2.12% | 16 | 2 | 待按维度核对 |
| 钚 | Uranium / Plutonium / Thorium / Thorium | 5–40 | 5 | 1.06% | 8 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Mytryl | Mytryl | 5–25 | 6 | 3–5 |
| Ledox | Ledox | 40–60 | 4 | 2–3 |
| Desh | Desh | 10–30 | 6 | 3–5 |

## CentauriBb（CentauriBb）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 硫 | Sulfur / Sulfur / Pyrite / Sphalerite | 5–20 | 100 | 15.87% | 24 | 4 | 待按维度核对 |
| 下界石英 | NetherQuartz / NetherQuartz / NetherQuartz / Quartzite | 40–80 | 80 | 12.70% | 24 | 4 | 待按维度核对 |
| 石榴石/锡石 | CassiteriteSand / GarnetSand / Asbestos / Diatomite | 50–60 | 80 | 12.70% | 24 | 3 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 11.11% | 24 | 3 | 待按维度核对 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 9.52% | 24 | 2 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 6.35% | 16 | 2 | 待按维度核对 |
| 蓝石 | Saltpeter / Diatomite / Electrotine / Alunite | 5–45 | 40 | 6.35% | 16 | 3 | 待按维度核对 |
| 黑钚 | BlackPlutonium / GarnetRed / GarnetYellow / Borax | 5–25 | 40 | 6.35% | 24 | 2 | 待按维度核对 |
| 稀土 | Cadmium / Caesium / Lanthanum / Cerium | 30–60 | 40 | 6.35% | 24 | 2 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 4.76% | 16 | 2 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 3.17% | 16 | 2 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 3.17% | 16 | 3 | 待按维度核对 |
| 钐 | Samarium / Neodymium / Tartarite / Tartarite | 10–40 | 10 | 1.59% | 24 | 3 | 待按维度核对 |

## 谷神星（Ceres）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 60–180 | 160 | 25.40% | 32 | 2 | 待按维度核对 |
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 19.05% | 24 | 3 | 待按维度核对 |
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 12.70% | 24 | 3 | 待按维度核对 |
| 橄榄石 | Bentonite / Magnesite / Olivine / Glauconite | 10–25 | 60 | 9.52% | 16 | 2 | 待按维度核对 |
| 皂石 | Soapstone / Talc / Glauconite / Pentlandite | 20–50 | 40 | 6.35% | 16 | 2 | 待按维度核对 |
| 青金石 | Lazurite / Sodalite / Lapis / Calcite | 20–50 | 40 | 6.35% | 16 | 4 | 待按维度核对 |
| 蓝石 | Saltpeter / Diatomite / Electrotine / Alunite | 5–45 | 40 | 6.35% | 16 | 3 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 4.76% | 16 | 2 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 3.17% | 16 | 2 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 3.17% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 1.59% | 16 | 2 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 0.79% | 16 | 2 | 待按维度核对 |
| 钚 | Uranium / Plutonium / Thorium / Thorium | 5–40 | 5 | 0.79% | 8 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| Quantium | Quantium | 5–25 | 6 | 3–5 |
| Oriharukon | Oriharukon | 20–40 | 6 | 3–5 |

## 火卫二（Deimos）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 60–180 | 160 | 29.09% | 32 | 2 | 待按维度核对 |
| 硫 | Sulfur / Sulfur / Pyrite / Sphalerite | 5–20 | 100 | 18.18% | 24 | 4 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 12.73% | 24 | 3 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 7.27% | 16 | 2 | 待按维度核对 |
| 青金石 | Lazurite / Sodalite / Lapis / Calcite | 20–50 | 40 | 7.27% | 16 | 4 | 待按维度核对 |
| 龙 | Draconium / Electrotine / Jade / Vinteum | 20–40 | 40 | 7.27% | 16 | 1 | 待按维度核对 |
| 奥利哈钢 | Oriharukon / Tanzanite / Vyroxeres / Mirabilite | 30–60 | 40 | 7.27% | 16 | 2 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 5.45% | 16 | 2 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 3.64% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 1.82% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Tin | Tin | 80–220 | 32 | 16–31 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| MeteoricIron | MeteoricIron | 50–70 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Draconium | Draconium | 5–15 | 4 | 2–3 |
| Desh | Desh | 10–30 | 6 | 3–5 |

## 土卫二（Enceladus）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 27.59% | 24 | 3 | 待按维度核对 |
| 钒 | Vanadium / Magnetite / Gold / Chrome | 10–50 | 60 | 20.69% | 24 | 2 | 待按维度核对 |
| 青金石 | Lazurite / Sodalite / Lapis / Calcite | 20–50 | 40 | 13.79% | 16 | 4 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 10.34% | 16 | 2 | 待按维度核对 |
| 深铅 | Ledox / Opal / Orichalcum / Rubracium | 55–65 | 30 | 10.34% | 24 | 2 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 6.90% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 3.45% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 3.45% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 3.45% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Iron | Iron | 40–100 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Lapis | Lapis | 10–50 | 4 | 2–3 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| Ledox | Ledox | 40–60 | 4 | 2–3 |

## 木卫二（Europa）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 菱镁 | Magnesite / BandedIron / Sulfur / Opal | 55–65 | 110 | 36.07% | 24 | 4 | 待按维度核对 |
| 玄武岩矿砂 | BasalticMineralSand / GraniticMineralSand / FullersEarth / Gypsum | 50–60 | 80 | 26.23% | 24 | 3 | 待按维度核对 |
| 石榴石/锡石 | CassiteriteSand / GarnetSand / Asbestos / Diatomite | 50–60 | 80 | 26.23% | 24 | 3 | 待按维度核对 |
| 深铅 | Ledox / Opal / Orichalcum / Rubracium | 55–65 | 30 | 9.84% | 24 | 2 | 待按维度核对 |
| 铬 | Chrome / Tungstate / Molybdenum / Manganese | 5–15 | 5 | 1.64% | 16 | 2 | 待按维度核对 |

## 木卫三（Ganymede）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 25.48% | 24 | 3 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 16.99% | 24 | 3 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 14.86% | 24 | 3 | 待按维度核对 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 12.74% | 24 | 2 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 8.49% | 16 | 1 | 待按维度核对 |
| 方铅 | Galena / Galena / Silver / Lead | 5–45 | 40 | 8.49% | 16 | 4 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 4.25% | 16 | 2 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 3.40% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 2.12% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 2.12% | 16 | 2 | 待按维度核对 |
| 钚 | Uranium / Plutonium / Thorium / Thorium | 5–40 | 5 | 1.06% | 8 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Tin | Tin | 80–220 | 32 | 16–31 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Lapis | Lapis | 10–50 | 4 | 2–3 |
| Redstone | Redstone | 5–25 | 8 | 4–7 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Draconium | Draconium | 5–15 | 4 | 2–3 |

## 妊神星（Haumea）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 17.39% | 24 | 3 | 待按维度核对 |
| 橄榄石 | Bentonite / Magnesite / Olivine / Glauconite | 10–25 | 60 | 13.04% | 16 | 2 | 待按维度核对 |
| 钍 | Thorium / Uranium / Plutonium241 / Uranium235 | 10–30 | 60 | 13.04% | 24 | 2 | 待按维度核对 |
| 下界之星 | GarnetSand / NetherStar / GarnetRed / GarnetYellow | 20–60 | 60 | 13.04% | 24 | 2 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 8.70% | 16 | 2 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 6.52% | 32 | 4 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 6.52% | 16 | 2 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 6.52% | 16 | 2 | 待按维度核对 |
| 注魔金 | Gold / Gold / InfusedGold / Platinum | 15–40 | 30 | 6.52% | 16 | 2 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 4.35% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 2.17% | 16 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 2.17% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Iron | Iron | 40–100 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Quantium | Quantium | 5–25 | 6 | 3–5 |
| Ledox | Ledox | 40–60 | 4 | 2–3 |
| Oriharukon | Oriharukon | 20–40 | 6 | 3–5 |
| Draconium | Draconium | 5–15 | 4 | 2–3 |
| Desh | Desh | 10–30 | 6 | 3–5 |
| BlackPlutonium | BlackPlutonium | 25–45 | 6 | 3–5 |

## Horus（Horus）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 菱镁 | Magnesite / BandedIron / Sulfur / Opal | 55–65 | 110 | 18.80% | 24 | 4 | 待按维度核对 |
| 蓝宝石 | Almandine / Pyrope / Sapphire / GreenSapphire | 10–25 | 60 | 10.26% | 16 | 2 | 待按维度核对 |
| 下界之星 | GarnetSand / NetherStar / GarnetRed / GarnetYellow | 20–60 | 60 | 10.26% | 24 | 2 | 待按维度核对 |
| 赛特斯石英 | CertusQuartz / CertusQuartz / CertusQuartzCharged / QuartzSand | 40–80 | 60 | 10.26% | 32 | 5 | 待按维度核对 |
| 龙 | Draconium / Electrotine / Jade / Vinteum | 20–40 | 40 | 6.84% | 16 | 1 | 待按维度核对 |
| 秘银 | Mytryl / Jasper / Ceruclase / Vulcanite | 10–30 | 40 | 6.84% | 16 | 2 | 待按维度核对 |
| 奥利哈钢 | Oriharukon / Tanzanite / Vyroxeres / Mirabilite | 30–60 | 40 | 6.84% | 16 | 2 | 待按维度核对 |
| 黑钚 | BlackPlutonium / GarnetRed / GarnetYellow / Borax | 5–25 | 40 | 6.84% | 24 | 2 | 待按维度核对 |
| 石榴石 | GarnetRed / GarnetYellow / Chrysotile / Realgar | 10–30 | 40 | 6.84% | 16 | 2 | 待按维度核对 |
| 量子 | Quantium / Amethyst / Rutile / Ardite | 5–25 | 30 | 5.13% | 24 | 3 | 待按维度核对 |
| 深铅 | Ledox / Opal / Orichalcum / Rubracium | 55–65 | 30 | 5.13% | 24 | 2 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 3.42% | 16 | 3 | 待按维度核对 |
| 宇宙中子态素 | Neutronium / CosmicNeutronium / BlackPlutonium / Bedrockium | 5–20 | 15 | 2.56% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Emerald | Emerald | 5–35 | 2 | 1–1 |
| Ruby | Ruby | 5–35 | 2 | 1–1 |
| Sapphire | Sapphire | 5–35 | 2 | 1–1 |
| GreenSapphire | GreenSapphire | 5–35 | 2 | 1–1 |
| Olivine | Olivine | 5–35 | 2 | 1–1 |
| Topaz | Topaz | 5–35 | 2 | 1–1 |
| Tanzanite | Tanzanite | 5–35 | 2 | 1–1 |
| Amethyst | Amethyst | 5–35 | 2 | 1–1 |
| Opal | Opal | 5–35 | 2 | 1–1 |
| Jasper | Jasper | 5–35 | 2 | 1–1 |
| BlueTopaz | BlueTopaz | 5–35 | 2 | 1–1 |
| Spinel | Spinel | 5–35 | 2 | 1–1 |
| GarnetRed | GarnetRed | 5–35 | 2 | 1–1 |
| GarnetYellow | GarnetYellow | 5–35 | 2 | 1–1 |
| Mytryl | Mytryl | 5–25 | 6 | 3–5 |
| CertusQuartz | CertusQuartz | 5–115 | 16 | 8–15 |
| Jade | Jade | 5–35 | 2 | 1–1 |
| CertusQuartzCharged | CertusQuartzCharged | 5–115 | 4 | 2–3 |

## 木卫一（Io）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 60–180 | 160 | 30.48% | 32 | 2 | 待按维度核对 |
| 硫 | Sulfur / Sulfur / Pyrite / Sphalerite | 5–20 | 100 | 19.05% | 24 | 4 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 9.52% | 24 | 4 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 7.62% | 16 | 2 | 待按维度核对 |
| 秘银 | Mytryl / Jasper / Ceruclase / Vulcanite | 10–30 | 40 | 7.62% | 16 | 2 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 5.71% | 16 | 2 | 待按维度核对 |
| 注魔金 | Gold / Gold / InfusedGold / Platinum | 15–40 | 30 | 5.71% | 16 | 2 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 3.81% | 16 | 2 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 3.81% | 16 | 3 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 1.90% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 1.90% | 16 | 2 | 待按维度核对 |
| 软锰 | Pyrolusite / Apatite / Tantalite / Pyrochlore | 20–30 | 10 | 1.90% | 16 | 4 | 待按维度核对 |
| 钚 | Uranium / Plutonium / Thorium / Thorium | 5–40 | 5 | 0.95% | 8 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Lapis | Lapis | 10–50 | 4 | 2–3 |
| Redstone | Redstone | 5–25 | 8 | 4–7 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Tungsten | Tungsten | 10–120 | 16 | 8–15 |
| MeteoricIron | MeteoricIron | 50–70 | 8 | 4–7 |
| Firestone | Firestone | 5–15 | 2 | 1–1 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| Quantium | Quantium | 5–25 | 6 | 3–5 |

## Maahes（Maahes）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 玄武岩矿砂 | BasalticMineralSand / GraniticMineralSand / FullersEarth / Gypsum | 50–60 | 80 | 21.05% | 24 | 3 | 待按维度核对 |
| 钒 | Vanadium / Magnetite / Gold / Chrome | 10–50 | 60 | 15.79% | 24 | 2 | 待按维度核对 |
| 皂石 | Soapstone / Talc / Glauconite / Pentlandite | 20–50 | 40 | 10.53% | 16 | 2 | 待按维度核对 |
| 木卫四冰 | CallistoIce / Topaz / BlueTopaz / Alduorite | 40–60 | 40 | 10.53% | 16 | 2 | 待按维度核对 |
| 冰晶石 | Galena / Silver / Lead / Cryolite | 5–20 | 40 | 10.53% | 16 | 4 | 待按维度核对 |
| 超能硅岩 | Naquadah / NaquadahEnriched / Naquadria / Trinium | 10–90 | 40 | 10.53% | 24 | 4 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 7.89% | 32 | 4 | 待按维度核对 |
| 量子 | Quantium / Amethyst / Rutile / Ardite | 5–25 | 30 | 7.89% | 24 | 3 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 2.63% | 16 | 2 | 待按维度核对 |
| 铂 | Cooperite / Palladium / Platinum / Iridium | 40–50 | 5 | 1.32% | 16 | 2 | 待按维度核对 |
| 铬 | Chrome / Tungstate / Molybdenum / Manganese | 5–15 | 5 | 1.32% | 16 | 2 | 待按维度核对 |

## 鸟神星（MakeMake）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 60–180 | 160 | 25.00% | 32 | 2 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 12.50% | 24 | 3 | 待按维度核对 |
| 橄榄石 | Bentonite / Magnesite / Olivine / Glauconite | 10–25 | 60 | 9.38% | 16 | 2 | 待按维度核对 |
| 铌 | Niobium / Yttrium / Gallium / Gallium | 5–30 | 60 | 9.38% | 24 | 2 | 待按维度核对 |
| 钒 | Vanadium / Magnetite / Gold / Chrome | 10–50 | 60 | 9.38% | 24 | 2 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 6.25% | 16 | 2 | 待按维度核对 |
| 黑钚 | BlackPlutonium / GarnetRed / GarnetYellow / Borax | 5–25 | 40 | 6.25% | 24 | 2 | 待按维度核对 |
| 石榴石 | GarnetRed / GarnetYellow / Chrysotile / Realgar | 10–30 | 40 | 6.25% | 16 | 2 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 4.69% | 16 | 2 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 4.69% | 16 | 2 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 3.12% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 1.56% | 16 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 1.56% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Quantium | Quantium | 5–25 | 6 | 3–5 |
| Mytryl | Mytryl | 5–25 | 6 | 3–5 |
| Oriharukon | Oriharukon | 20–40 | 6 | 3–5 |
| Draconium | Draconium | 5–15 | 4 | 2–3 |
| Desh | Desh | 10–30 | 6 | 3–5 |
| BlackPlutonium | BlackPlutonium | 25–45 | 6 | 3–5 |

## 火星（Mars）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 19.28% | 32 | 2 | 待按维度核对 |
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 14.46% | 24 | 3 | 待按维度核对 |
| 硫 | Sulfur / Sulfur / Pyrite / Sphalerite | 5–20 | 100 | 12.05% | 24 | 4 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 8.43% | 24 | 3 | 待按维度核对 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 7.23% | 24 | 2 | 待按维度核对 |
| 砷 | Arsenic / Bismuth / Antimony / Antimony | 40–60 | 60 | 7.23% | 32 | 5 | 待按维度核对 |
| 盐 | RockSalt / Salt / Lepidolite / Spodumene | 50–70 | 50 | 6.02% | 24 | 2 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 4.82% | 16 | 2 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 4.82% | 16 | 2 | 待按维度核对 |
| 方铅 | Galena / Galena / Silver / Lead | 5–45 | 40 | 4.82% | 16 | 4 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 3.61% | 16 | 2 | 待按维度核对 |
| 戴斯 | Desh / Desh / Scheelite / Tungstate | 5–40 | 30 | 3.61% | 16 | 2 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 2.41% | 16 | 3 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 1.20% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Copper | Copper | 60–180 | 32 | 16–31 |
| Tin | Tin | 80–220 | 32 | 16–31 |
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Redstone | Redstone | 5–25 | 8 | 4–7 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| MeteoricIron | MeteoricIron | 50–70 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Oriharukon | Oriharukon | 20–40 | 6 | 3–5 |

## MehenBelt（MehenBelt）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 橄榄石 | Bentonite / Magnesite / Olivine / Glauconite | 10–25 | 60 | 20.62% | 16 | 2 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 17.18% | 24 | 4 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 13.75% | 16 | 2 | 待按维度核对 |
| 青金石 | Lazurite / Sodalite / Lapis / Calcite | 20–50 | 40 | 13.75% | 16 | 4 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 6.87% | 16 | 2 | 待按维度核对 |
| 觉醒龙 | Draconium / Draconium / DraconiumAwakened / NetherStar | 20–40 | 20 | 6.87% | 16 | 3 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 5.50% | 16 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 3.44% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 3.44% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 3.44% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 3.44% | 16 | 2 | 待按维度核对 |
| 铂 | Cooperite / Palladium / Platinum / Iridium | 40–50 | 5 | 1.72% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Tin | Tin | 80–220 | 32 | 16–31 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Lapis | Lapis | 10–50 | 4 | 2–3 |
| Olivine | Olivine | 5–35 | 2 | 1–1 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |

## 水星（Mercury）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 25.48% | 24 | 3 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 16.99% | 24 | 3 | 待按维度核对 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 12.74% | 24 | 2 | 待按维度核对 |
| 砷 | Arsenic / Bismuth / Antimony / Antimony | 40–60 | 60 | 12.74% | 32 | 5 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 8.49% | 16 | 1 | 待按维度核对 |
| 龙 | Draconium / Electrotine / Jade / Vinteum | 20–40 | 40 | 8.49% | 16 | 1 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 6.37% | 32 | 4 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 3.40% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 2.12% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 2.12% | 16 | 2 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 1.06% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Redstone | Redstone | 5–25 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| Ledox | Ledox | 40–60 | 4 | 2–3 |
| Oriharukon | Oriharukon | 20–40 | 6 | 3–5 |
| Desh | Desh | 10–30 | 6 | 3–5 |
| DeepIron | DeepIron | 5–40 | 8 | 4–7 |

## 天卫五（Miranda）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 20.83% | 24 | 3 | 待按维度核对 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 17.86% | 24 | 2 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 14.88% | 24 | 4 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 11.90% | 16 | 1 | 待按维度核对 |
| 龙 | Draconium / Electrotine / Jade / Vinteum | 20–40 | 40 | 11.90% | 16 | 1 | 待按维度核对 |
| 戴斯 | Desh / Desh / Scheelite / Tungstate | 5–40 | 30 | 8.93% | 16 | 2 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 4.76% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 2.98% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 2.98% | 16 | 2 | 待按维度核对 |
| 软锰 | Pyrolusite / Apatite / Tantalite / Pyrochlore | 20–30 | 10 | 2.98% | 16 | 4 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Iron | Iron | 40–100 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Mytryl | Mytryl | 5–25 | 6 | 3–5 |
| Desh | Desh | 10–30 | 6 | 3–5 |

## 月球（Moon）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 24.92% | 24 | 3 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 24.92% | 24 | 3 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 15.58% | 24 | 4 | 待按维度核对 |
| 方铅 | Galena / Galena / Silver / Lead | 5–45 | 40 | 12.46% | 16 | 4 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 9.35% | 16 | 2 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 6.23% | 16 | 3 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 4.98% | 16 | 2 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 1.56% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| MeteoricIron | MeteoricIron | 50–70 | 8 | 4–7 |

## Neper（Neper）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 下界石英 | NetherQuartz / NetherQuartz / NetherQuartz / Quartzite | 40–80 | 80 | 18.43% | 24 | 4 | 待按维度核对 |
| 高岭石 | Kaolinite / Zeolite / FullersEarth / GlauconiteSand | 50–70 | 60 | 13.82% | 16 | 4 | 待按维度核对 |
| 砷 | Arsenic / Bismuth / Antimony / Antimony | 40–60 | 60 | 13.82% | 32 | 5 | 待按维度核对 |
| 赛特斯石英 | CertusQuartz / CertusQuartz / CertusQuartzCharged / QuartzSand | 40–80 | 60 | 13.82% | 32 | 5 | 待按维度核对 |
| 白云石 | Dolomite / Wollastonite / Trona / Andradite | 150–200 | 40 | 9.22% | 24 | 4 | 待按维度核对 |
| 双锂 | Dilithium / Dilithium / MysteriousCrystal / Vinteum | 30–100 | 30 | 6.91% | 24 | 3 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 80–120 | 20 | 4.61% | 16 | 2 | 待按维度核对 |
| 云母 | Kyanite / Mica / Cassiterite / Pollucite | 20–40 | 20 | 4.61% | 16 | 2 | 待按维度核对 |
| 水/火蕴魔石 | InfusedWater / InfusedFire / Amber / Cinnabar | 5–20 | 16 | 3.69% | 16 | 2 | 待按维度核对 |
| 地/风蕴魔石 | InfusedEarth / InfusedAir / Amber / Cinnabar | 5–20 | 16 | 3.69% | 16 | 2 | 待按维度核对 |
| 混沌/秩序蕴魔石 | InfusedEntropy / InfusedOrder / Amber / Cinnabar | 5–20 | 16 | 3.69% | 16 | 2 | 待按维度核对 |
| 钨 | Tungsten / Silicon / DeepIron / ShadowIron | 5–25 | 16 | 3.69% | 30 | 2 | 待按维度核对 |

## 天卫四（Oberon）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 40.54% | 24 | 3 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 13.51% | 16 | 2 | 待按维度核对 |
| 方铅 | Galena / Galena / Silver / Lead | 5–45 | 40 | 13.51% | 16 | 4 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 10.14% | 32 | 4 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 6.76% | 16 | 2 | 待按维度核对 |
| 钨 | Tungsten / Silicon / DeepIron / ShadowIron | 5–25 | 16 | 5.41% | 30 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 3.38% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 3.38% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 3.38% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Lead | Lead | 40–180 | 16 | 8–15 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Lapis | Lapis | 10–50 | 4 | 2–3 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Ledox | Ledox | 40–60 | 4 | 2–3 |
| Draconium | Draconium | 5–15 | 4 | 2–3 |

## 火卫一（Phobos）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 24.81% | 32 | 2 | 待按维度核对 |
| 硫 | Sulfur / Sulfur / Pyrite / Sphalerite | 5–20 | 100 | 15.50% | 24 | 4 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 12.40% | 24 | 3 | 待按维度核对 |
| 砷 | Arsenic / Bismuth / Antimony / Antimony | 40–60 | 60 | 9.30% | 32 | 5 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 6.20% | 16 | 2 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 6.20% | 16 | 2 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 6.20% | 16 | 1 | 待按维度核对 |
| 龙 | Draconium / Electrotine / Jade / Vinteum | 20–40 | 40 | 6.20% | 16 | 1 | 待按维度核对 |
| 奥利哈钢 | Oriharukon / Tanzanite / Vyroxeres / Mirabilite | 30–60 | 40 | 6.20% | 16 | 2 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 3.10% | 16 | 2 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 3.10% | 16 | 3 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 0.78% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Copper | Copper | 60–180 | 32 | 16–31 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Lapis | Lapis | 10–50 | 4 | 2–3 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| MeteoricIron | MeteoricIron | 50–70 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Draconium | Draconium | 5–15 | 4 | 2–3 |
| Desh | Desh | 10–30 | 6 | 3–5 |

## 冥王星（Pluto）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 25.12% | 32 | 2 | 待按维度核对 |
| 铁 | BrownLimonite / YellowLimonite / BandedIron / Malachite | 10–40 | 120 | 18.84% | 24 | 3 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 12.56% | 24 | 3 | 待按维度核对 |
| 钍 | Thorium / Uranium / Plutonium241 / Uranium235 | 10–30 | 60 | 9.42% | 24 | 2 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 6.28% | 16 | 1 | 待按维度核对 |
| 黑钚 | BlackPlutonium / GarnetRed / GarnetYellow / Borax | 5–25 | 40 | 6.28% | 24 | 2 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 4.71% | 32 | 4 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 4.71% | 16 | 2 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 2.51% | 16 | 2 | 待按维度核对 |
| 钨 | Tungsten / Silicon / DeepIron / ShadowIron | 5–25 | 16 | 2.51% | 30 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 1.57% | 16 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 1.57% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 1.57% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 1.57% | 16 | 2 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 0.78% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Lead | Lead | 40–180 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| MeteoricIron | MeteoricIron | 50–70 | 8 | 4–7 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| Quantium | Quantium | 5–25 | 6 | 3–5 |
| Ledox | Ledox | 40–60 | 4 | 2–3 |
| Draconium | Draconium | 5–15 | 4 | 2–3 |
| BlackPlutonium | BlackPlutonium | 25–45 | 6 | 3–5 |

## 海卫八（Proteus）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铜 | Chalcopyrite / Iron / Pyrite / Copper | 5–60 | 80 | 20.67% | 24 | 3 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 20.67% | 24 | 3 | 待按维度核对 |
| 钒 | Vanadium / Magnetite / Gold / Chrome | 10–50 | 60 | 15.50% | 24 | 2 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 10.34% | 16 | 1 | 待按维度核对 |
| 注魔金 | Gold / Gold / InfusedGold / Platinum | 15–40 | 30 | 7.75% | 16 | 2 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 5.17% | 16 | 2 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 5.17% | 16 | 3 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 4.13% | 16 | 2 | 待按维度核对 |
| 钨 | Tungsten / Silicon / DeepIron / ShadowIron | 5–25 | 16 | 4.13% | 30 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 2.58% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 2.58% | 16 | 2 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 1.29% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Copper | Copper | 60–180 | 32 | 16–31 |
| Tin | Tin | 80–220 | 32 | 16–31 |
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Redstone | Redstone | 5–25 | 8 | 4–7 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| Mytryl | Mytryl | 5–25 | 6 | 3–5 |
| Desh | Desh | 10–30 | 6 | 3–5 |

## Seth（Seth）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 60–180 | 160 | 25.00% | 32 | 2 | 待按维度核对 |
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 25.00% | 32 | 2 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 12.50% | 24 | 3 | 待按维度核对 |
| 镃 | TengamRaw / TengamRaw / Electrotine / Samarium | 30–180 | 80 | 12.50% | 32 | 2 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 7.81% | 24 | 4 | 待按维度核对 |
| 龙 | Draconium / Electrotine / Jade / Vinteum | 20–40 | 40 | 6.25% | 16 | 1 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 4.69% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 1.56% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 1.56% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 1.56% | 16 | 2 | 待按维度核对 |
| 钐 | Samarium / Neodymium / Tartarite / Tartarite | 10–40 | 10 | 1.56% | 24 | 3 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Draconium | Draconium | 5–15 | 4 | 2–3 |
| DraconiumAwakened | DraconiumAwakened | 5–15 | 2 | 1–1 |

## TcetiE（TcetiE）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 磁铁 | Magnetite / Magnetite / Iron / VanadiumMagnetite | 60–180 | 160 | 17.56% | 32 | 2 | 待按维度核对 |
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 17.56% | 32 | 2 | 待按维度核对 |
| 菱镁 | Magnesite / BandedIron / Sulfur / Opal | 55–65 | 110 | 12.07% | 24 | 4 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 8.78% | 24 | 3 | 待按维度核对 |
| 磷灰石 | Apatite / Apatite / TricalciumPhosphate / Pyrochlore | 40–60 | 60 | 6.59% | 16 | 2 | 待按维度核对 |
| 高岭石 | Kaolinite / Zeolite / FullersEarth / GlauconiteSand | 50–70 | 60 | 6.59% | 16 | 4 | 待按维度核对 |
| 下界之星 | GarnetSand / NetherStar / GarnetRed / GarnetYellow | 20–60 | 60 | 6.59% | 24 | 2 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 5.49% | 24 | 4 | 待按维度核对 |
| 盐 | RockSalt / Salt / Lepidolite / Spodumene | 50–70 | 50 | 5.49% | 24 | 2 | 待按维度核对 |
| 油砂 | Oilsands / Oilsands / Oilsands / Oilsands | 50–80 | 40 | 4.39% | 16 | 5 | 待按维度核对 |
| 黑钚 | BlackPlutonium / GarnetRed / GarnetYellow / Borax | 5–25 | 40 | 4.39% | 24 | 2 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 2.20% | 16 | 3 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 1.76% | 16 | 2 | 待按维度核对 |
| 铬 | Chrome / Tungstate / Molybdenum / Manganese | 5–15 | 5 | 0.55% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Lapis | Lapis | 10–50 | 4 | 2–3 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| DraconiumAwakened | DraconiumAwakened | 5–15 | 2 | 1–1 |

## 土卫六（Titan）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 19.56% | 24 | 3 | 待按维度核对 |
| 砷 | Arsenic / Bismuth / Antimony / Antimony | 40–60 | 60 | 14.67% | 32 | 5 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 9.78% | 16 | 2 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 9.78% | 16 | 1 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 7.33% | 32 | 4 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 7.33% | 16 | 2 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 7.33% | 16 | 2 | 待按维度核对 |
| 注魔金 | Gold / Gold / InfusedGold / Platinum | 15–40 | 30 | 7.33% | 16 | 2 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 4.89% | 16 | 2 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 3.91% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 2.44% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 2.44% | 16 | 2 | 待按维度核对 |
| 金红石 | Rutile / Titanium / Bauxite / MeteoricIron | 5–20 | 8 | 1.96% | 12 | 4 | 待按维度核对 |
| 钼 | Wulfenite / Molybdenite / Molybdenum / Powellite | 20–50 | 5 | 1.22% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Tin | Tin | 80–220 | 32 | 16–31 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Zinc | Zinc | 80–210 | 24 | 12–23 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Redstone | Redstone | 5–25 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Quantium | Quantium | 5–25 | 6 | 3–5 |
| Oriharukon | Oriharukon | 20–40 | 6 | 3–5 |

## 海卫一（Triton）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 35.09% | 32 | 2 | 待按维度核对 |
| 铌 | Niobium / Yttrium / Gallium / Gallium | 5–30 | 60 | 13.16% | 24 | 2 | 待按维度核对 |
| 钍 | Thorium / Uranium / Plutonium241 / Uranium235 | 10–30 | 60 | 13.16% | 24 | 2 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 8.77% | 16 | 2 | 待按维度核对 |
| 方铅 | Galena / Galena / Silver / Lead | 5–45 | 40 | 8.77% | 16 | 4 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 6.58% | 16 | 2 | 待按维度核对 |
| 锰 | Grossular / Spessartine / Pyrolusite / Tantalite | 20–30 | 20 | 4.39% | 16 | 2 | 待按维度核对 |
| 钨 | Tungsten / Silicon / DeepIron / ShadowIron | 5–25 | 16 | 3.51% | 30 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 2.19% | 16 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 2.19% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 2.19% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Copper | Copper | 60–180 | 32 | 16–31 |
| Iron | Iron | 40–100 | 16 | 8–15 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Oriharukon | Oriharukon | 20–40 | 6 | 3–5 |
| Desh | Desh | 10–30 | 6 | 3–5 |
| BlackPlutonium | BlackPlutonium | 25–45 | 6 | 3–5 |

## VegaB（VegaB）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 18.39% | 32 | 2 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 8.05% | 24 | 3 | 待按维度核对 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 6.90% | 24 | 2 | 待按维度核对 |
| 铌 | Niobium / Yttrium / Gallium / Gallium | 5–30 | 60 | 6.90% | 24 | 2 | 待按维度核对 |
| 钍 | Thorium / Uranium / Plutonium241 / Uranium235 | 10–30 | 60 | 6.90% | 24 | 2 | 待按维度核对 |
| 钒 | Vanadium / Magnetite / Gold / Chrome | 10–50 | 60 | 6.90% | 24 | 2 | 待按维度核对 |
| 下界之星 | GarnetSand / NetherStar / GarnetRed / GarnetYellow | 20–60 | 60 | 6.90% | 24 | 2 | 待按维度核对 |
| 砷 | Arsenic / Bismuth / Antimony / Antimony | 40–60 | 60 | 6.90% | 32 | 5 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 4.60% | 16 | 2 | 待按维度核对 |
| 方铅 | Galena / Galena / Silver / Lead | 5–45 | 40 | 4.60% | 16 | 4 | 待按维度核对 |
| 青金石 | Lazurite / Sodalite / Lapis / Calcite | 20–50 | 40 | 4.60% | 16 | 4 | 待按维度核对 |
| 石榴石 | GarnetRed / GarnetYellow / Chrysotile / Realgar | 10–30 | 40 | 4.60% | 16 | 2 | 待按维度核对 |
| 稀土 | Cadmium / Caesium / Lanthanum / Cerium | 30–60 | 40 | 4.60% | 24 | 2 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 3.45% | 32 | 4 | 待按维度核对 |
| 注魔金 | Gold / Gold / InfusedGold / Platinum | 15–40 | 30 | 3.45% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 1.15% | 16 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 1.15% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Bismuth | Bismuth | 80–120 | 8 | 4–7 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Silver | Silver | 20–60 | 20 | 10–19 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| DraconiumAwakened | DraconiumAwakened | 5–15 | 2 | 1–1 |
| BlackPlutonium | BlackPlutonium | 25–45 | 6 | 3–5 |
| InfinityCatalyst | InfinityCatalyst | 40–80 | 6 | 3–5 |

## 金星（Venus）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 硫 | Sulfur / Sulfur / Pyrite / Sphalerite | 5–20 | 100 | 17.92% | 24 | 4 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 12.54% | 24 | 3 | 待按维度核对 |
| 红石 | Redstone / Redstone / Ruby / Cinnabar | 5–40 | 60 | 10.75% | 24 | 2 | 待按维度核对 |
| 锡石 | Tin / Tin / Cassiterite / Tin | 60–220 | 50 | 8.96% | 24 | 4 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 7.17% | 16 | 2 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 7.17% | 16 | 2 | 待按维度核对 |
| 方铅 | Galena / Galena / Silver / Lead | 5–45 | 40 | 7.17% | 16 | 4 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 5.38% | 32 | 4 | 待按维度核对 |
| 独居石 | Bastnasite / Bastnasite / Monazite / Neodymium | 20–40 | 30 | 5.38% | 16 | 2 | 待按维度核对 |
| 铍 | Beryllium / Beryllium / Emerald / Thorium | 5–30 | 30 | 5.38% | 16 | 2 | 待按维度核对 |
| 量子 | Quantium / Amethyst / Rutile / Ardite | 5–25 | 30 | 5.38% | 24 | 3 | 待按维度核对 |
| 石英 | Quartzite / Barite / CertusQuartz / CertusQuartz | 40–80 | 20 | 3.58% | 16 | 3 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 1.79% | 16 | 2 | 待按维度核对 |
| 金红石 | Rutile / Titanium / Bauxite / MeteoricIron | 5–20 | 8 | 1.43% | 12 | 4 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Lead | Lead | 40–180 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Saltpeter | Saltpeter | 10–60 | 8 | 4–7 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Tungsten | Tungsten | 10–120 | 16 | 8–15 |
| MeteoricIron | MeteoricIron | 50–70 | 8 | 4–7 |
| Firestone | Firestone | 5–15 | 2 | 1–1 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |
| Mytryl | Mytryl | 5–25 | 6 | 3–5 |
| Draconium | Draconium | 5–15 | 4 | 2–3 |

## 小行星带（asteroids）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 金 | Magnetite / Magnetite / VanadiumMagnetite / Gold | 30–60 | 160 | 24.96% | 32 | 2 | 待按维度核对 |
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 12.48% | 24 | 3 | 待按维度核对 |
| nitrogenice | Nitrogen / Ammonia / Hydrogen / Hydrogen | 30–180 | 80 | 12.48% | 16 | 2 | 待按维度核对 |
| hhoice | Oxygen / Hydrogen / Oxygen / Hydrogen | 30–180 | 80 | 12.48% | 16 | 2 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 10.92% | 24 | 3 | 待按维度核对 |
| hydrocarbonice | Methane / Hydrogen / Carbon / Carbon | 30–180 | 40 | 6.24% | 12 | 2 | 待按维度核对 |
| carbonice | CarbonDioxide / Oxygen / Carbon / Carbon | 30–180 | 40 | 6.24% | 12 | 2 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 4.68% | 32 | 4 | 待按维度核对 |
| sulfurice | SulfurDioxide / Oxygen / Sulfur / Oxygen | 30–180 | 20 | 3.12% | 8 | 2 | 待按维度核对 |
| 钛铁 | Ilmenite / Chromite / Uvarovite / Perlite | 10–70 | 16 | 2.50% | 16 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 1.56% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 1.56% | 16 | 2 | 待按维度核对 |
| 铂 | Cooperite / Palladium / Platinum / Iridium | 40–50 | 5 | 0.78% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Iron | Iron | 40–100 | 16 | 8–15 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |

## 柯伊伯带（kuiperbelt）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 铝土 | Bauxite / Ilmenite / Aluminium / Ilmenite | 10–80 | 80 | 12.70% | 24 | 3 | 待按维度核对 |
| nitrogenice | Nitrogen / Ammonia / Hydrogen / Hydrogen | 30–180 | 80 | 12.70% | 16 | 2 | 待按维度核对 |
| hhoice | Oxygen / Hydrogen / Oxygen / Hydrogen | 30–180 | 80 | 12.70% | 16 | 2 | 待按维度核对 |
| 黝铜 | Tetrahedrite / Tetrahedrite / Copper / Stibnite | 80–120 | 70 | 11.11% | 24 | 3 | 待按维度核对 |
| 镍 | Garnierite / Nickel / Cobaltite / Pentlandite | 10–40 | 40 | 6.35% | 16 | 2 | 待按维度核对 |
| 沥青铀 | Pitchblende / Pitchblende / Uraninite / Uraninite | 30–60 | 40 | 6.35% | 16 | 2 | 待按维度核对 |
| 钻石 | Graphite / Graphite / Diamond / Coal | 5–20 | 40 | 6.35% | 16 | 1 | 待按维度核对 |
| hydrocarbonice | Methane / Hydrogen / Carbon / Carbon | 30–180 | 40 | 6.35% | 12 | 2 | 待按维度核对 |
| carbonice | CarbonDioxide / Oxygen / Carbon / Carbon | 30–180 | 40 | 6.35% | 12 | 2 | 待按维度核对 |
| 硅岩 | Naquadah / Naquadah / Naquadah / NaquadahEnriched | 10–90 | 30 | 4.76% | 32 | 4 | 待按维度核对 |
| 铀 | Uraninite / Uraninite / Uranium / Uranium | 20–30 | 20 | 3.17% | 16 | 2 | 待按维度核对 |
| sulfurice | SulfurDioxide / Oxygen / Sulfur / Oxygen | 30–180 | 20 | 3.17% | 8 | 2 | 待按维度核对 |
| 钨酸锂 | Scheelite / Scheelite / Tungstate / Lithium | 20–60 | 10 | 1.59% | 16 | 2 | 待按维度核对 |
| 中子 | Neutronium / Adamantium / Naquadah / Titanium | 5–30 | 10 | 1.59% | 16 | 2 | 待按维度核对 |
| 钯 | Platinum / Chrome / Cooperite / Palladium | 5–30 | 10 | 1.59% | 16 | 2 | 待按维度核对 |
| 铱 | Nickel / Iridium / Palladium / Mithril | 15–40 | 10 | 1.59% | 16 | 2 | 待按维度核对 |
| 锇 | Nickel / Osmium / Iridium / Nickel | 5–30 | 10 | 1.59% | 16 | 2 | 待按维度核对 |

| 独立散矿 | 材料键 | Y 配置 | 配置量 A | 普通陆地投点次数/区块 |
|---|---|---:|---:|---:|
| Iron | Iron | 40–100 | 16 | 8–15 |
| Lead | Lead | 40–180 | 16 | 8–15 |
| Gold | Gold | 20–60 | 8 | 4–7 |
| Nickel | Nickel | 80–150 | 8 | 4–7 |
| Diamond | Diamond | 5–15 | 2 | 1–1 |
| Titanium | Titanium | 10–180 | 32 | 16–31 |
| Neutronium | Neutronium | 5–15 | 8 | 4–7 |
| Chromite | Chromite | 20–40 | 8 | 4–7 |
| Tungstate | Tungstate | 20–40 | 8 | 4–7 |
| Naquadah | Naquadah | 5–25 | 8 | 4–7 |

## ross128b（ross128b）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 久辉铜 | Djurleit / Bornite / Wittichenit / Tetrahedrite | 40–70 | 80 | 26.67% | 24 | 3 | 待按维度核对 |
| 镁橄榄石 | Forsterit / Fayalit / DescloiziteCUVO4 / DescloiziteZNVO4 | 20–90 | 50 | 16.67% | 32 | 2 | 待按维度核对 |
| 钙铁辉石 | Hedenbergit / Fayalit / DescloiziteCUVO4 / DescloiziteZNVO4 | 20–90 | 50 | 16.67% | 32 | 2 | 待按维度核对 |
| 红锆石 | Fayalit / FuchsitAL / RedZircon / FuchsitCR | 10–80 | 40 | 13.33% | 24 | 3 | 待按维度核对 |
| 铋 | Bismuthinit / Stibnite / Bismuth / Bismutite | 5–80 | 30 | 10.00% | 16 | 1 | 待按维度核对 |
| 方钍石 | Thorianit / Uraninite / Lepidolite / Spodumene | 30–60 | 17 | 5.67% | 16 | 1 | 待按维度核对 |
| 铝电气石 | Olenit / FluorBuergerit / ChromoAluminoPovondrait / VanadioOxyDravit | 5–80 | 15 | 5.00% | 48 | 4 | 待按维度核对 |
| 白钨矿 | Ferberite / Huebnerit / Loellingit / Scheelite | 5–40 | 10 | 3.33% | 14 | 4 | 待按维度核对 |
| 石墨 | Graphite / Diamond / Coal / Graphite | 5–25 | 5 | 1.67% | 12 | 4 | 待按维度核对 |
| 硫铟铜 | Arsenopyrite / Ferberite / Loellingit / Roquesit | 30–50 | 3 | 1.00% | 12 | 1 | 待按维度核对 |

## ross128ba（ross128ba）

| 矿脉 | 主矿 / 副矿 / 夹层 / 零星矿 | Y 配置 | 权重 | 权重份额 | 尺寸 | 密度 | 中心区块估算（块） |
|---|---|---:|---:|---:|---:|---:|---:|
| 久辉铜 | Djurleit / Bornite / Wittichenit / Tetrahedrite | 40–70 | 80 | 25.24% | 24 | 3 | 待按维度核对 |
| 白钨矿 | Ferberite / Huebnerit / Loellingit / Scheelite | 5–40 | 60 | 18.93% | 14 | 4 | 待按维度核对 |
| 铝电气石 | Olenit / FluorBuergerit / ChromoAluminoPovondrait / VanadioOxyDravit | 5–80 | 60 | 18.93% | 48 | 4 | 待按维度核对 |
| 红锆石 | Fayalit / FuchsitAL / RedZircon / FuchsitCR | 10–80 | 40 | 12.62% | 24 | 3 | 待按维度核对 |
| 紫水晶 | Amethyst / Olivine / Prasiolite / Hedenbergit | 5–80 | 35 | 11.04% | 8 | 2 | 待按维度核对 |
| 氟石 | Galena / Sphalerite / Fluorspar / Barite | 10–80 | 35 | 11.04% | 8 | 4 | 待按维度核对 |
| 泰伯利亚 | Tiberium / Tiberium / NaquadahEnriched / NaquadahEnriched | 30–60 | 6 | 1.89% | 16 | 1 | 待按维度核对 |
| BArTiMaEuSNeK | BArTiMaEuSNeK / BArTiMaEuSNeK / BArTiMaEuSNeK / BArTiMaEuSNeK | 30–60 | 1 | 0.32% | 1 | 1 | 待按维度核对 |

中心区块估算对矿脉边界随机偏移取平均。以一次矿石判定命中率 p 计，九层中六层单判定、三层双判定，余位再按 p/7 计算零星矿。参考 [GregTech 5.09.54.264 源码](https://github.com/GTNewHorizons/GT5-Unofficial/tree/5.09.54.264)。
