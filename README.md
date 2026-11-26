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

按功能和修改场景查找源码，请看 [代码索引](代码索引.md)。开发流程见 [项目开发指南](项目开发指南.md)，当前实现和未完成事项见 [交接记录](HANDOFF.md) 与 [待办](docs/待办与待完善项.md)。

## 项目来源

基于 [gtnh-factory-flow](https://github.com/jackwrichards/gtnh-factory-flow) 二次开发。原项目的许可证与版权声明见 LICENSE。

本项目在 OpenAI Codex 的辅助下开发。项目维护者负责提出需求、确定玩法和验收，AI 参与代码实现、调试及文档编写。

配方、图标维护和 Windows 一键导出见 [数据与便携包维护](docs/数据与便携包维护.md)。

玩家使用文档从 [玩家 Wiki](docs/wiki/README.md) 开始。
