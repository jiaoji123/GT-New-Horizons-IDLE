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

## 代码入口

- src/app 与 src/home 管标题、导航及 Home 工厂清单。
- src/factory 管画布、机器、物流、供电、容器、农业和资源卡。
- src/exploration 管地图、群系、角色、战斗、生物与采集。
- src/ae、src/inventory、src/items、src/recipes 提供跨界面的系统。
- src/saves 与 src/lan 管存档和局域网。
- server/resources、server/recipes、server/lan 提供资源、配方和联机接口。
- src/original/routing 内保存运行需要的原规划器路由与整理实现。规则再生成等个别开发工具仍需明确提供对应上游输入，游戏运行使用已经导入的规则。

参见 [开发指南](项目开发指南.md)、[交接](HANDOFF.md) 和 [待办](docs/待办与待完善项.md)。迁移前交接记录包含历史路径。

## 独立目录验收

- 从独立目录执行 npm ci、npm run verify:data 和 npm run build。
- 本地生产服务返回首页、工作台资源与两个不同的配方分页。
- 图标索引包含 104971 个图标，抽查 5 个分卷各一张图，HTTP 响应和字节长度均通过。原资源索引引用的 rendered 图标已全部命中包索引。
- 用无头 Chrome 的临时档案创建存档、进入 Home 与工厂画布，无未捕获页面错误。
- 此轮覆盖迁移启动链路、数据读取和界面入口。存量玩家档、复杂生产行为、联机和便携打包需各自进一步验收。

## 项目来源

基于 [gtnh-factory-flow](https://github.com/jackwrichards/gtnh-factory-flow) 二次开发。原项目的许可证与版权声明见 LICENSE。

本项目在 OpenAI Codex 的辅助下开发。项目维护者负责提出需求、确定玩法和验收，AI 参与代码实现、调试及文档编写。

配方、图标维护和 Windows 一键导出见 [数据与便携包维护](docs/数据与便携包维护.md)。

玩家使用文档从 [玩家 Wiki](docs/wiki/README.md) 开始。
