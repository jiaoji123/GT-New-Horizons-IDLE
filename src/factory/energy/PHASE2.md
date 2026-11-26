# 第二阶段：发电、储电和变压

在“添加机器卡片”菜单添加设备。需要重启项目，让服务端刷新设备目录。所有图片继续使用原项目本地资源。

| 设备            | 物品ID后缀            | 规则                                                                                |
| --------------- | --------------------- | ----------------------------------------------------------------------------------- |
| 基础内燃发电机  | gt.blockmachines@1110 | LV 32V，输出1A；效率95%；缓存3072EU，保留512EU                                      |
| 低压电池箱，1槽 | gt.blockmachines@161  | LV；安装小型锂电池后容量100000EU，输入2A、输出1A                                    |
| 低压变压器      | gt.blockmachines@21   | 升压LV→MV，输入最大5A、输出1A；降压MV→LV，输入最大2A、输出4A；缓存1024EU，保留128EU |

以上物品命名空间均为gregtech。设备身份、发电机效率与缓存来自本地导出；电池容量、箱子槽数、变压器和保留电量按下方GT源码核对。

## 燃料

支持本地Combustion Generator Fuels导出的4种装填燃料：石油单元、鱼油单元、生物质罐、蜂蜜酒桶。每次扣一个并返还配方指定的空单元、空罐或空桶。左侧槽可从背包放入或接材料线；右侧返还槽可手动取走或接容器。返还槽满时不扣新燃料，已扣燃料的余能仍可转化。

装填物品总能值按MTEBasicGenerator的公式 `specialValue × 10 × efficiency`。LV效率95，石油单元specialValue16，因此每个提供15200EU。`generator-fuels.json`保存真实配方ID与原始specialValue。

为了适配卡片进度和有限缓存，已消耗燃料的余能保存在fuelRemaining中，按最高32EU/t转入内部缓存；缓存满或关机时暂停，余能保留。总能值遵守GT公式，但不逐字模拟MC每10tick整批转换和物品燃料瞬时超额储能。第一种发电机只接入本地已导出的装填燃料，没有猜测未导出的柴油流体、NBT燃油罐等规则，也不模拟污染。

换燃料前，需清空燃料槽、返还槽并耗尽当前余能，防止把一种空容器或余能变成另一种。原有基础内燃机配方卡会迁移缓存燃料、空容器及对应物品线，不直接清空旧进度。

生成命令：`node tools/generate-generator-fuels.cjs ../public/datasets/gtnh/local-2.9.0-rc-2`。只读取共享分片与已有中文名称，不复制配方或图片。

## 电池

小型锂电池：`gregtech:gt.metaitem.01@32518`。放入电池箱左槽，空手点击可取回。实际电量保存在背包Stack.chargeEU中，取出电池时同时移走箱内电量，不会复制。支持不同电量电池分开存放；相同电量沿用本游戏64堆叠规则。拖动、分组、Shift移动、垃圾槽和存档都保留该字段。

新生成、旧存档没有运行时电量字段的电池按空电池处理。资源索引中的GT.ItemCharge是导出展示样本，不当作免费电量；背包提示显示实际电量。当前适配1槽LV电池箱与小型锂电池，用一个EU缓存表达电池，不复刻GT壳层的小缓冲、充放电阈值及每次电池API调用。带电电池可在背包和电池箱间移动；普通物品容器和机器输入暂拒绝带电电池以保留电量，空电池仍可用于普通材料操作。

## 电网

- 每tick先生成可用电量，再快照每个源的输出预算。有限电源必须扣减实际缓存；只有DEBUG源可以创建无限EU。
- 每个设备的所有线共享输入/输出电流上限。还受电压匹配、线限流、缓存空间、开关、电池安装情况和保留电量限制。
- 本tick新收到的EU不能在同tick再次转发，环形连线不能复制能量；禁止电力自连。采用EU流量模拟，不逐包复刻MC电压包。
- 电压不匹配停止传输；过压拒绝传电，暂不爆炸。电压异常线变红，悬停说明原因。变压器转换的是电压与电流能力，不增加EU。
- 线中点显示实际/上限，沿用该线所选单位。设备显示实际输入/输出，电池箱显示净充放电速率。
- 统计通过独立瞬时状态提供，物品/电量更新不触发重新路由。不测量每条线的DOM。统计不写入存档。
- 存档包含燃料、返还物、燃料余能、设备缓存、电池电量、开关、变压模式和连线。存档管理暂停时不生产、不积攒欠账。

## 由用户手动验收

1. 重启，添加基础内燃发电机、低压电池箱及LV电炉或研磨机。DEBUG获取石油单元 `gregtech:gt.metaitem.01@30707` 放入发电机左槽，获取小型锂电池装入箱子。
2. 发电机输出→电池箱底部电量条；电池箱输出→LV机器底部电量条。观察黄色缓存、实际传输、生产和空单元返还。可从输入条反向拉线。
3. 燃料槽接材料容器、返还槽接空容器，检查自动供料与回收；关掉发电机应由电池继续供电，关掉电池箱则停止充放电。
4. 取出带电电池，箱内电量应归零；在背包移动、拆分、Shift移动后重新装入，电量应一致。不同电量不能合并；拒绝存入普通容器或机器时物品、电量不变。
5. 低压变压器切换升压后测试LV→MV；再用MV源测试降压MV→LV。直接连接不同电压应停传，过压线红色且无爆炸。
6. 单台LV发电机仅32EU/t，单槽LV电池箱也只输出32EU/t，不能连续带满120EU/t高炉。验收满速高炉，可4台LV发电机并联至升压变压器，再连MV高炉；也可先用DEBUG源验证变压功能。
7. 调低限流、拉多线、塞满缓存、构造电池/变压器环路，确认总输出不能超额或凭空增加EU。暂停后恢复不追补生产。
8. 发电、充电或变压途中保存、重开和导出导入，检查燃料余能、返还物、电池电量、模式和连线；旧基础内燃机配方卡的缓存应保留。

没有运行测试、类型检查或浏览器验证，按用户约定交由用户验收。

## 代码入口

- `power-devices.ts`：真实设备身份、端口等级/电流、缓存容量、发电和校验。
- `PowerDeviceCard.tsx`：设备卡、燃料/返还/电池槽、开关与变压模式。
- `battery-data.ts`：已适配电池容量及实际电量读取；背包模型保留chargeEU。
- `network-status.ts`：逐线及逐设备实际电流量、异常信息的瞬时展示。
- `runtime.ts`：真实缓存间的能源转移、共享预算与加工。
- `migrate-power.ts`：旧发电机配方卡的无损迁移。
- `generator-fuels.json`及`tools/generate-generator-fuels.cjs`：本地燃料数据及生成工具。
- `cards/machine-catalog.ts`：把设备加入现有选择菜单；`wires/transport.tsx`接燃料/空容器运输。

## GT源码参考

- [基础内燃发电机](https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/common/tileentities/generators/MTEDieselGenerator.java)
- [基础发电机燃料与容器](https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/api/metatileentity/implementations/MTEBasicGenerator.java)
- [电池箱电流](https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/api/metatileentity/implementations/MTEBasicBatteryBuffer.java)
- [变压器参数](https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/api/metatileentity/implementations/MTETransformer.java)
- [设备注册](https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/loaders/preload/LoaderMetaTileEntities.java)、[设备ID](https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/api/enums/MetaTileEntityIDs.java)
- [小型锂电池容量](https://github.com/GTNewHorizons/GT5-Unofficial/blob/master/src/main/java/gregtech/common/items/MetaGeneratedItem01.java)
