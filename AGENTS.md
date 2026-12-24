# FZGTNH-BASE

Independent canvas foundation. Keep canvas, presentation cards, and future game state separate. Reuse original appearance without pulling in planner solver state. Only main branch; local commits only, no push or deployment. User performs tests; do not run tests/typecheck/browser checks unless requested. Do not copy shared datasets or node_modules.


## Handoff records

Every round keeps two records current. `HANDOFF.md` describes the code as it is now: features, entry points, limits and unfinished work, with stale claims rewritten or removed. `DEVLOG.md` gets one short entry per round: requirement and result, files changed and their job, rules chosen and why, save-format changes and migrations, what was verified and what stays unverified, known problems and next step, commit id. End the round by stating branch, latest commit, uncommitted changes, whether a restart is needed, and the steps the user must check by hand. Never record keys or accounts, and never write an unverified feature as working.

## UI implementation rule

- 普通界面快速连点或拖动时，应通过共用规则拦截浏览器原生选区与图标拖拽。保留输入区编辑、指定文本复制，以及游戏内的拖物品、拖卡片和框选。

游戏界面默认禁止浏览器拖选和 Ctrl+A / Cmd+A 全页选中。所有页面、弹窗及独立工具入口沿用此规则。搜索、命名、导入和代码编辑等输入区保留原生文本编辑。供复制的只读文本用 `data-copyable-text` 标记并提供键盘焦点，焦点在该区域时全选仅作用于区域内容。此规则不能拦截游戏自身的物品、卡片等选择操作。

凡在游戏界面显示具体物品或流体图标，除非用户明确另有要求，默认显示详细悬停提示并支持 R 查配方、U 查用途。新增、修改或审查此类图标时读取 [物品图标交互技能](docs/skills/fzgtnh-item-icon-interactions/SKILL.md)。

Do not apply UI design/styling skills in this project, including ui-ux-pro-max, ui-styling, design and design-system. The user explicitly disabled them here. Extract the original project's components, styles and interactions; do not redesign them. Keep new button styles scoped to their owning component so they cannot leak into imported UI.

See [项目开发指南](项目开发指南.md) for workflow, source-of-truth and module navigation, mapping constraints, and the skill index.

本独立目录的启动入口、数据路径与依赖以 README.md 为准。
