# GTNH 任务书接入记录

任务定义来自本地 GTNH 2.9.0-RC-2 客户端 ZIP 的 Better Questing DefaultQuests，中文取同一客户端的任务书语言文件。章节图参考 [Better Online QuestBook](https://github.com/MCTBL/Better_Online_QuestBook) 的数据整理方法，本项目使用独立的导入器和 React Flow 界面。

## 导入结果

- 导入 3,813 份任务和 46 个原版章节。原版没有章节位置的 68 份任务集中在「未归类任务」。
- 保存完整 128 位任务标识、章节坐标、前置关系、显示属性、任务条件和奖励。原版重复摆放的节点共用同一份任务状态。
- 原版有 3 个前置任务 ID 在该版本缺少定义，分别为 `AAAAAAAAAAAAAAAAAAAHDw`、`AAAAAAAAAAAAAAAAAAAHig`、`AAAAAAAAAAAAAAAAAAAHnw`。任务详情会标明缺失。
- 378 个引用物品 ID 未精确匹配本地资源索引，包括通配和旧注册名。引用保留原 ID。导入器输出完整待核对列表。

## 任务书界面

- Esc 下方的波浪号键可开关任务书，输入文字时让位给输入框。

- 原版坐标上的前置关系使用连接到节点外框的直线箭头。任务画布滚轮缩放，左侧章节列表独立滚动。
- 灰底为锁定、黑底为已解锁、绿底为已完成。画布左下角放大按钮上方的眼睛可隐藏锁定节点和相应连线，搜索同步过滤。任务详情点选后在任务书中央打开较大的滚动窗口，点击关闭、画布空白或 Esc 收起。解锁遵守原版的 AND、OR、XOR 前置规则。
- 条件和奖励物品按本地汉化字典匹配中文名，缺少翻译时回退到原名或物品 ID。

## 可完成范围

完成判定按任务定义启用。已接入阅读确认、背包持有检测、交付、任一物品条件、工作台合成计数及 AND/OR 混合条件。可选物品条件不阻止完成。合成计数从启用记录起按世界累积，DEBUG 获取、熔炼和 AE 自动合成暂不计入。物品支持具体 ID、通配损伤值及原版原木的 logWood 替代。领取奖励时，每组可选奖励选一份，与固定物品奖励一起发放。

按 RC-2 数据统计，3,255 项任务具有本轮规则可判定的完成路径。实际能否完成还取决于前置、材料是否可取得和矿典匹配。待接入的条件包括击杀 104 项、地点 34 项、流体 17 项和会面 1 项（按条件条目计），另有严格 NBT 物品条件、完整矿典、熔炼或铁砧事件及跨次交付进度待完善。经验、代完成任务及需要 NBT 的物品奖励仍待接入。任务不限制机器或配方使用。

任务进度随每个世界保存，完成和领奖状态分开。旧存档缺少此字段时从空进度开始。奖励无法全部放进背包时保留领取机会。

## 维护入口

- 匠魂补充表在 `src/items/tconstruct-parts.json`，贴图来自本地 RC-2 客户端的 `TConstruct-1.14.118-GTNH.jar`。木质弓臂、弩臂、弩身及飞刀使用模组的未染色贴图或图层，其余已接入的成品图标按固定部件组合叠图。 [GTNH 匠魂源码与署名](https://github.com/GTNewHorizons/TinkersConstruct#license)
- `server/tinkers-recipes.ts` 依据 RC-2 的模板费用、材料注册和工具部件注册补入 36 项配方。空白模板与工作站沿用导出配方。模板台、部件加工台、工具组装台在背包中作为可复用设备，玩家在配方浏览器逐次加工。首批成品为燧石镐、锹、斧、宽刃剑、飞刀、木质短弓和燧石箭矢。工具按原版物品 ID 参与允许忽略 NBT 的任务判定，任意材料组装、工具 NBT、耐久、弹药、工具锻造台、冶炼与铸造的缺失条目待接入。

- `tools/import-questbook.py` 从客户端 ZIP 和本地资源索引生成带审计结果的任务数据。参数顺序为客户端 ZIP、资源索引 gzip，输出默认放在 `public/questbook`。
- `public/questbook` 约 3.0 MB，入口首次打开才载入索引，章节按需读取。图标使用共享本地资源。
- `src/quests` 包含任务书界面、进度和首批规则。存档接入在 `src/saves`，工作台合成事件在 `src/recipes/crafting/CraftButton.tsx`。

前置关系类型由 tools/import-quest-edge-types.py 从 GTNH 2.9.0 正式版 Better Questing 数据按两个任务 ID 对补。RC-2 任务书已有的关系中匹配 400 条隐式、53 条隐藏，未匹配 0 条。枚举与渲染见 [Better Questing 源码](https://github.com/GTNewHorizons/BetterQuesting/blob/master/src/main/java/betterquesting/api2/client/gui/panels/lists/CanvasQuestLine.java#L385-L431)。
