# GT New Horizons Idle

本目录可独立安装、构建和运行。需要 Node.js 22.12 以上版本。

如果从 GitHub 克隆源码，请先从对应版本的 Release 下载数据包并解压到项目根目录，再运行数据校验。

~~~powershell
npm ci
npm run verify:data
npm run build
npm start
~~~

打开 http://127.0.0.1:3400。开发模式使用 npm run dev。端口冲突时可在终端设置 FZGTNH_PORT 后使用 npm start，或用 npm run dev -- --port 5174。

配方与物品数据位于 data/gtnh/local-2.9.0-rc-2，图标以一个 gzip 索引和五个 pak 分卷安装。服务直接读取分卷，资源 URL 和已存档的物品 ID 沿用原值。版本及校验值见 data/manifest.json。Git 仓库可跟踪清单，实际数据可作为版本对应的发行附件分发。解包后应保留 data 下的目录层级。public 下的少量界面与游戏素材随源码提供。

## 目录结构

~~~text
GT-New-Horizons-IDLE/
├─ src/                       游戏前端和运行规则
│  ├─ main.tsx                前端入口
│  ├─ app/                    应用入口与页面切换
│  │  ├─ title/               标题页相关界面、存档管理
│  │  └─ shell/               顶部菜单、工厂标签页
│  ├─ home/                   工厂列表、存储查看、导入与导出界面
│  ├─ factory/                工厂画布和生产系统
│  │  ├─ board/               画布、放置、整理、菜单、生产排查
│  │  ├─ machines/            机器卡、配方配置与机器状态
│  │  │  ├─ construction/     多方块搭建和材料
│  │  │  └─ furnace/          熔炉和燃料
│  │  ├─ wires/               槽位、连线路由、管线安装与资源传输
│  │  ├─ energy/              供电、电网、功耗与超频
│  │  ├─ power/               发电机、锅炉与燃料
│  │  ├─ containers/          箱子、流体容器与垃圾桶
│  │  ├─ agriculture/         植物卡、育种田、作物管理器和工业农场
│  │  ├─ resource-cards/      矿脉、油田与集水器
│  │  ├─ links/               工厂间物资互联
│  │  ├─ packs/               打包工厂及其下级画布
│  │  └─ overview/            生产统计与工厂概览
│  ├─ exploration/            探索入口与区块操作
│  │  ├─ map/                 地图绘制、移动、缩放与定位
│  │  ├─ world/               世界种子、群系、区块与矿物数据
│  │  ├─ character/           装备槽、皮肤和 3D 预览
│  │  ├─ survival/            血量、饥饿、经验与复活
│  │  ├─ combat/              怪物生成、战斗回合与掉落
│  │  ├─ animals/             中立生物、狩猎、挤奶与剪毛
│  │  └─ gathering/           资源采集、植物和桶装流体
│  ├─ ae/                     共用 AE 系统
│  │  ├─ ui/                  终端与交互
│  │  ├─ storage/             存储、元件与库存恢复
│  │  ├─ networks/            核心、接线、供电和物流运行
│  │  └─ crafting/            样板、材料规划与合成订单
│  ├─ inventory/              背包、手持物品、堆叠与转移
│  ├─ items/                  物品身份、索引、图标、提示及共用面板
│  ├─ recipes/                配方类型及各制作入口
│  │  ├─ browser/             查询、筛选和配方卡片
│  │  ├─ crafting/            手动批量合成与容器返还
│  │  ├─ station/             合成站的箱子取料
│  │  └─ tinkers/             匠魂工作站和加工规则
│  ├─ quests/                 任务书、条件与奖励
│  ├─ loot-games/             战利品小游戏
│  ├─ saves/                  存档状态、校验、迁移和编解码
│  ├─ lan/                    局域网协议、主机操作与客机同步
│  ├─ localization/           资源和配方名称的汉化映射
│  ├─ performance/            FPS、TPS、内存与性能采样
│  └─ original/               原规划器提取的相机、画布、样式及路由算法
├─ server/                    数据接口及本地服务
│  ├─ resources/              物品查询、排序与图标分卷读取
│  ├─ recipes/                配方查询、索引和补充配方
│  ├─ lan/                    局域网房间、中继和专用服务
│  ├─ runtime-paths.ts        数据包和静态素材路径
│  └─ standalone.ts           生产版与便携版服务入口
├─ data/                      数据校验清单与本地安装的数据包
│  ├─ manifest.json           文件大小和 SHA-256 清单，随 Git 提交
│  └─ gtnh/                   发行包解出的资源索引、配方分片与图标分卷
├─ public/                    随项目提供的静态游戏素材
│  ├─ power-art/              机器、多方块和工厂图片
│  ├─ character-equipment/    角色装备预览贴图
│  ├─ tconstruct-parts/       匠魂零件图标
│  ├─ questbook/              任务书数据和素材
│  ├─ loot-games/             小游戏素材
│  └─ nei/                    NEI 相关素材
├─ tools/                     数据维护、校验和打包脚本
├─ docs/                      待办、专题规则和版本核对记录
│  └─ wiki/                   玩家操作指南及配图
├─ 代码索引.md                 按模块定位具体源码文件
├─ 项目开发指南.md             开发流程与约束
├─ AGENTS.md                  编码助手的仓库级规则
├─ HANDOFF.md                 当前实现及交接
├─ DEVLOG.md                  历史改动记录
└─ package.json、vite.config.ts、tsconfig.json   依赖、命令与构建配置
~~~

按功能查找具体文件，见 [代码索引](代码索引.md)。开发流程见 [项目开发指南](项目开发指南.md)，当前实现和未完成事项见 [交接记录](HANDOFF.md) 与 [待办](docs/待办与待完善项.md)。

## 项目来源

基于 [gtnh-factory-flow](https://github.com/jackwrichards/gtnh-factory-flow) 二次开发。原项目的许可证与版权声明见 LICENSE。

本项目在 OpenAI Codex 的辅助下开发。项目维护者负责提出需求、确定玩法和验收，AI 参与代码实现、调试及文档编写。

配方、图标维护和 Windows 一键导出见 [数据与便携包维护](docs/数据与便携包维护.md)。

画布、背包、探索和配方浏览器的按键见 [游戏快捷键](docs/游戏快捷键.md)。

玩家使用文档从 [玩家 Wiki](docs/wiki/README.md) 开始。

发电设备的完成度、GTNH 规则和等级数据见 [发电设备清单](docs/GTNH%202.9.0%20发电设备清单和完成度.md)。
