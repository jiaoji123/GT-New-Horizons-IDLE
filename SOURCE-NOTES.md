# 原版代码来源与拆分边界

来源：本机 GTNHFACTORY，Git HEAD `e493e36a64d5a226e6110fab8a765ae08c3bf7c5`。源目录可能包含本地修改，因此 SHA256 才是本次提取文件的精确标识。

## 原样复制

`SOURCE-MANIFEST.json` 列出九个运行中使用的文件、原路径和原始 SHA256。文件内容逐字节复制，未重新格式化：

- scroll-camera.tsx / css：原版滚动相机与框选坐标修正。
- board-camera-controls.ts：原版滚轮缓动、平移惯性、WASD 和缩放键。
- board-pattern.tsx、canvas-themes.ts、virtual/flow-portals.tsx：原版背景、纹理、门户。
- clean/clean.css：完整原版卡片样式，包含尚未使用的配方样式。
- board-grid.ts、board-camera-signal.ts：原版网格定义和相机移动信号。

## 提取并适配

- src/board/Board.tsx：从 FactoryFlow.tsx 的 ReactFlow 配置中提取 Shift 框选、平移、禁用库默认滚轮缩放、缩放范围、网格与相机/背景挂载方式。外层工具栏、简单节点状态和本地保存是基础版新增的壳，不是完整 FactoryFlow 的原样复制。
- src/cards/MachineCard.tsx：从 CleanCard.tsx 的返回树中提取 cc-card / cc-head / cc-key / cc-name / cc-rail / cc-pic 骨架，保留原 CSS 类、栅格与按钮图形。菜单事件改接基础版接口；移除 clean-model、配方端口、CountBox、求解判定、任务和联网菜单。不是完整 CleanCard 的原样复制。
- src/original/keyboard.ts：仅提取原版 isEditableKeyboardTarget，去掉欢迎页、设计库和全局商店依赖。
- src/original/board-camera.ts：提取原版缩放上下限，界面倍率固定为 1。
- src/original/board-motion.ts / device-settings.ts：明确的新适配器，固定开启相机缓动，不提供数值滚轮控制。
- vite.config.ts：别名让原版模块保持原导入文本，实际指向上述独立接口，不访问原项目状态。

## 当前未搬入

原版求解器、FactoryStore、配方数据库、连线路由、自动布局、防重叠布局、虚拟化、分组窗口、触屏手势管理、图标资源和生产逻辑。空输入输出区只是占位。后续按需要逐块提取，不用仿写组件代替原模块。

LICENSE 保留原项目 MIT 版权声明。此项目不修改源项目文件。


## 资源索引面板

- src/resources/ResourceListParts.tsx：从原 ResourceIndexPane.tsx 提取 neiGridFit、useResourcePageSize、VirtualResourceResultList、NeiArrow、ResourceResultSkeleton、NeiSearchField、ResourceResultPage、NeiSlots 和提示信息结构。移除规划器商店、触屏菜单和原完整 ResourceIcon 依赖，图标改接 ResourceArt，点击回调由基础版负责。
- src/resources/nei/nei.css、McTip.tsx、sprite-fit.ts：原样复制的面板样式、悬浮提示和图标边界适配。McTip 通过固定倍率适配器接入，没有带入设置系统。
- src/original/search/text-search.ts、text-index.ts：原样复制的搜索算法、三元字符索引、拼写修正与分阶段匹配。
- src/resources/ResourceIndexPane.tsx、history.ts、types.ts、ResourceArt.tsx、resources.css：新增独立装配、查询状态、最近查看存档、简单图标渲染和布局适配。最近查看保持原版前24个去重项的规则，数据不接原全局 store。
- server/resources-plugin.ts：新增只读本地数据接口。读取父目录 public 内的资源索引与纹理，启动后首次查询解压并建立内存搜索索引；不要求原项目服务运行，不修改数据文件。只提供资源查询和受限图片读取。
- src/localization/resource-names.ts 与 generated/resources.json：从 FZGTNH 复制汉化映射；名称不改变物品 ID。后续如重新导出汉化，需要同步此映射。
- 当前无配方浏览器。点击物品显示其基础信息并记入最近查看；左/右键或 R/U 回调均暂接物品信息，不查询配方。未接入原版全量筛选/排序菜单、资源拖入画布和其他规划器动作。


## 面板交互对齐补充

- 原样复制 PanelHandle.tsx / panel-handle.css、FoldKey.tsx / fold.css、ChromeMenu.tsx / chrome.css / pixel-icons.tsx、use-dropdown-dismiss.ts、button-keys.ts 和 workspace-columns.ts。清单记录其提取基线。
- NeiListMenu.tsx 从 ResourceIndexPane 的排序/筛选菜单直接提取，结构和选择项不变，显示文字汉化。
- ColumnStrip.tsx 从 OverviewRail.tsx 提取折叠条，tipProps 改接原生 title；column-strip.css 保留对应原样式。
- server/resource-sort.ts 从 dataset-query.ts 提取 sortResourceMatches 与 getResourceModId，保留比较规则，类型与数据加载由基础版提供。方向计数读取同一 recipe-lookup-index.json.gz，作物与蜜蜂按原版配方组筛选。本地不获取社区热度，使用原版无热度回退。
- menu-adapters.ts 仅替代尚未接入的声音与集中提示宿主；菜单关闭规则、键盘操作、布局及尺寸控制仍使用原实现。
- 移除基础版额外标题、详情区和历史标题；历史栏恢复原版单行。折叠按钮和N共用同一开关，收起保留原版窄条，展开恢复原宽度。搜索使用原版 Search...、焦点白边、右键清空和Escape失焦。
- 原版搜索分词只识别拉丁字符与数字；本地汉化在服务适配层增加汉字名称包含匹配，不改动原样复制的搜索源文件。


## 只读配方浏览器接入

本节替代此前“配方浏览器尚未接入”的阶段描述。

- 原样复制 nei-recipe.css、clean/text-measure.ts、clean/tokens.ts、clean/colors.ts 和 tier-colors.ts；清单记录原始路径和哈希。
- recipes/LookupRow.tsx：提取 lookup-card.tsx 的 LookupRow 与 useLongPress，保留原点击/右键/提示/文字测量逻辑；图标接基础版适配器，新增原生拖动到查询条件区。
- recipes/RecipeCard.tsx：提取原版配方卡片三栏展示树、CardArrow、mergeChipResources和formatChipAmount；移除所有添加节点、预取、规划器状态和双击放置入口。合并时保留原始资源ID，以保持查询条件含义。左上角加号只有外观。
- recipes/RecipeBrowser.tsx：独立窗口装配，沿用 RecipeSearchOverlay 的 nrw-tabs/nrw-window/nrw-body/nrw-foot/nrw-stencil 展示结构和原样式，连接基础版自己的查询/历史状态，不是完整原版overlay文件的原样复制。此版每页6张，页面允许滚动；尚未迁入原版自适应分页、发电规划器专属界面、全部机器特殊预览与替代项自动轮播。
- recipes/ResourcePicker.tsx：独立查询条件选择弹窗，复用原版物品格子。
- recipes/browser-state.ts：独立配方浏览状态及前进/后退；查询会更新现有最近查看记录。
- server/recipes-api.ts：独立只读API，复用已加载的本地lookup，索引集合执行输入输出any/all，再按需读取当前页分片。Only额外核验候选正文。它并非原版dataset-query.ts整个后端的搬入，特殊机器/流体容器上下文转换未全部迁入。
- clean/fluid-colors.ts 从 ResourceIcon 提取原版流体颜色回退；fluid-swatch.ts 提取原版色块规则并替换类型/导入路径。


## 配方浏览器外观对齐修正

- 图标条目缺少iconPath时，从同ID的本地资源补齐，不写死工作台图片文件名。
- 配方网格恢复原版列数计算与显式列轨道，单张配方保持在第一列。上方机器页签恢复分组翻页。
- 原样复制 ModPick.tsx 和 mod-panel.css，电压筛选使用原控件；搜索、关闭、历史箭头和条件按钮使用原项目的lucide图标。
- 输入/输出条件恢复原版84px固定堆栈和加号位置；移除基础版全局按钮阴影造成的额外横线。交换键使用原版ProgressArrow及悬浮ArrowLeftRight。
- workbench-preview.ts提取recipe-rules.ts的Auto Workbench种子及lookup-card.tsx的预览选择规则：没有权威导出处理器时，工作台配方按LV、64 ticks、32 EU/t展示；仅改预览，不改变本地配方文件。


## 原版设置与界面倍率接入

本节替代此前“ui-scale固定为1”的阶段描述。

- ui-scale.ts、viewport-breakpoints.ts、settings-model.ts、settings.css、SettingsPreview.tsx、chrome-events.ts、MinimapSettingsPanel.tsx、minimap.css和app-font.ts从原版复制；ui-scale-boot.ts仅把存储键改为基础版自己的 fzgtnh-base.ui-scale.v1。
- ModSettings.tsx保留原版全部分区、选项、控制与预览；新增一处适配，把除Size外的行标为off，小地图设置正文也不可操作。原版Settings中的Size直接调用原版setUiScalePercent，没有重新实现缩放算法。
- device-settings.ts仅提供设置窗口所需默认值和分区切换；不实现、不持久化未接入的设置。minimap-settings.ts提供原版选项与默认值，其修改函数无操作。声音适配器保持无操作。字体模块保留原版内容，但设置入口禁用，不执行字体修改。
- MouseIcon.tsx提取原版TipPanel的鼠标示意SVG，供原版SettingsPreview使用。
- style.css从原版globals.css提取ui-scale-shell、ui-zoom、ui-scale-inverse及视口单位规则；Board挂载原版设置窗口和gear像素图标。画布以倒数抵消CSS缩放，board-camera上限跟随boardZoomScale。
- 配方窗口body门户、搜索框、提示框、面板尺寸控制均接到同一倍率。默认桌面基准由1恢复到原版1.17，大小档位为70/90/100/130%。


## 右键菜单与Shift选择

- 原样复制 BoardMenu.tsx / MenuPortal.tsx / menus.css，菜单位置、缩放和关闭规则均来自原组件。
- board/BoardContextMenu.tsx根据原版BoardContextMenu/CardRows提取当前画布/机器适用行，使用独立target，不接规划器状态。所有行仅关闭菜单；既不执行删除也不放置或改背景。
- Board.tsx的pane/node context处理沿用原版“忽略已preventDefault事件，再记录指针位置”的规则。卡片操作键也打开同一菜单。
- SelectionHandoffController.tsx提取原版FactoryFlow中的同名函数。Shift从空白处框选、Shift/Ctrl/Meta增减选择、Partial框选沿用原版ReactFlow配置；移除基础版强制清选和机器只允许标题拖动的限制。基础版没有分组框，因此未接原版marqueeShield对分组框的保护。
- 去掉通用button底部阴影，将其限定在基础版工具栏/改名面板；nei-slot显式无阴影，修复格子黑线。
- AGENTS.md记录用户要求：本项目停用UI设计与样式技能，不影响其他项目或卸载系统技能。


## 矿典图标补齐

recipes-api.ts按kind:id将配方槽与本地resourceIndex关联，只补齐名称、图标、提示和候选项，不覆盖数量、消耗或概率规则。分片缓存保存原始数据，响应时补齐展示信息。ResourceArt从有效本地图标候选中取图，图片加载失败后尝试其他候选，所有候选均缺失才显示问号。此处不新增轮播机制。


## 输入/输出选材弹窗对齐

移除Board底部操作提示条。ResourcePicker改为ItemPickerPopover的向上锚定结构，恢复380px宽与min(560px,窗口高度-120px)的高度、边框、背景、阴影和原版dropdown关闭规则；不再显示居中背景遮罩或单独关闭按钮。

ResourceIndexPane增加pickerMode适配，选择窗口复用同一搜索框、分页、排序、网格与历史栏。选择模式的搜索文本独立，不写入右侧列表的搜索状态；点击物品填入条件并关闭选择器。选择器不显示侧栏折叠/拖动边界，也不生成底部浮动搜索框。


## 机器图片与缩放视图

- node-detail.ts和virtual/zoom-var.ts原样复制自原项目，保留0.65阈值、0.02迟滞和界面倍率换算。
- NodeDetailController.tsx从FactoryFlow提取同名组件，原版写属性和订阅逻辑保留；未接入hop-map，所以对应clearHopMap为无操作。
- MachineCard使用原版cc-machine图片容器、109px图标拟合请求、cc-count的data-run以及cc-glance展示骨架。cc-count的Set伪元素仅在基础版固定数量上隐藏，没有Any或输入控件。
- style.css从原版globals.css提取full/glance的visibility规则，保留布局尺寸；图片边界拟合仍使用原版sprite-fit。
- useMachinePicture.ts是独立物品ID查询适配；缺省minecraft:furnace，通过/api/resource读取真实本地图片路径。未重定义配方或机器数据。
- persistence.ts放宽相机范围到原版最大界面倍率允许的上限，避免放大后刷新误丢整份本地画布。


## 框选残留修正

补齐原版globals.css的.factory-flow-board .react-flow__nodesselection {display:none}。原版隐藏React Flow选中组外框及其空白拖动热区，保留各卡片选中边框；拖任一已选卡片移动整组。绘制中的react-flow__selection不受影响，无需清除实际选择或改变原版滚动相机。


## 矿脉卡片

src/veins是新增独立领域模块，未使用UI设计技能。VeinCard沿用机器卡片的cc-card/cc-head/cc-pic/cc-row/cc-count/cc-glance，移除输入列。矿种与权重来源、10万储量的游戏抽象及本地物品映射记录在src/veins/README.md。矿脉数据不写入共享GTNH数据文件，单独保存在画布节点中。


## 机器绑定配方

- cards/machine-recipes.ts为独立的设备映射、材料槽合并、实际缓存及校验模块，当前明确映射minecraft:furnace到Furnace，不按可编辑标题猜测机器。
- MachineCard继续使用原版三栏/材料槽风格，复用已提取LookupRow展示图标和名称，数字来自持久化缓存，不走速率求解。选择器与材料行放在nodrag区域。
- browser-state加入machineTarget。机器入口空条件即查询本机全部配方；内部继续浏览保留限制，资源列表入口解除限制。RecipeCard通过可选onChoose开放设置入口，普通浏览不传回调，加号仍不实装放置。
- RecipeBrowser验证目标卡片仍存在、机器ID未变、配方属于该机器，以及换配方时无缓存。设置修改原节点，不调用添加节点逻辑，同一配方不会重置缓存。
- recipes-api按machineItemId查同一设备映射，再限制候选配方组。前端筛选不是唯一限制；设备候选集合复用内存缓存。
- persistence.ts增加可选machineRecipe字段校验，旧机器和矿脉存档保持兼容。没有接入投料、自动生产或运输。

背包模块 `src/inventory/` 为独立实现的游戏状态与交互，复用原项目提取的 ResourceArt、McFloatingTip 和配方浏览入口；外观沿用机器卡颜色与边框，不属于原版规划器功能。

多机器目录读取共享本地导出索引的配方分类图标和机器等级元数据，不将机器名推断成配方分类；目录和映射代码位于 `src/cards/machine-catalog.ts`。卡片创建继续使用独立基础工程的画布，不引入原规划器求解状态。

`src/original/structure-art.ts` 原样提取自主项目 `src/lib/power/structure-art.ts`，保留原版多方块结构图映射及别名。机器目录按导出的机器身份关联结构图，MachineCard 使用原版 `.cc-art` 渲染；共享主项目 `/power-art/`，无资源复制。

连线提取原版 grid-edge-router / incremental-router / router-tuning / route-metrics / wire-hops / edge-geometry / connection-drag，抽屉外观使用原版 drawer.css；原文件基线登记于 SOURCE-MANIFEST.json。wire-drawing 是从 FactoryFlow 提取的纯箭头与折线函数。`src/wires/` 为基础工程的桥接层：连接实际机器缓存而非规划器求解流量，新增速度窗口和中点标签；未引入原项目求解、共享机器、分组、在线同步或发电系统。连线插入容器提供单物品基础64个、可用箱子分级升级的中转缓存，不代表完整箱子背包界面。

熔炉运行适配器位于 `src/cards/furnace.ts`，配方与耗时读取本地原始炉用配方。燃料运行时完整表未在本地导出，`furnace-fuels.ts` 仅提供明确支持的常用燃料适配，不以锅炉EU数据替代熔炉燃烧时间；Forge模组燃料可通过运行时钩子改变，参考 https://github.com/MinecraftForge/MinecraftForge/blob/1.7.10/patches/minecraft/net/minecraft/tileentity/TileEntityFurnace.java.patch 。没有声称全量复刻所有模组的燃料处理。

统一存档为基础工程自有模块 `src/saves/`，未引入原项目账户、云同步或设计存储。游戏世界使用IndexedDB整体快照，物品与配方以ID引用共享本地数据；原localStorage作为只读迁移来源保留。UI采用现有深色卡片颜色与边框，没有应用设计skill。
