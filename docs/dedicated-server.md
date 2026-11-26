# FZGTNH 独立服务端

## 准备

使用 64 位 Linux 和 Node.js 22.12 或更新的 22.x LTS。解压服务端包。服务器只需要以下游戏数据，可以从同一版本的便携客户端目录取出。

| 客户端来源 | 服务端放置位置 |
| --- | --- |
| `public/datasets/gtnh/local-2.9.0-rc-2/resource-index.json.gz` | 同名路径 |
| `public/datasets/gtnh/local-2.9.0-rc-2/recipe-lookup-index.json.gz` | 同名路径 |
| `public/datasets/gtnh/local-2.9.0-rc-2/recipes-shards/` | 同名路径 |
| `dist/questbook/` | `questbook/` |

服务端不需要客户端的 `node/`、图标包或其余前端文件。

## 启动和连接

```sh
node --version
sh start.sh
```

默认监听本机 3400 端口。局域网测试可用 `FZGTNH_HOST=0.0.0.0 sh start.sh`，客机在「局域网联机」里填 `192.168.x.x:3400` 和控制台显示的房间编号，再点「连接独立服务端」。

公网部署保留默认的本机监听，在 HTTPS 反向代理中转发到 `127.0.0.1:3400`。例如 Caddy 的站点配置：

```caddyfile
factory.example.com {
    reverse_proxy 127.0.0.1:3400
}
```

客机填 `https://factory.example.com` 和房间编号。更新后的客户端与此服务端使用联机协议 v3。请只把房间编号发给信任的玩家，同一房间的玩家可修改共享工厂并使用 DEBUG。独立账号和角色权限暂未接入。

## 存档与运行

- 首次启动默认建空世界。如需导入现有存档，首次启动前设置 `FZGTNH_IMPORT=/绝对路径/存档.fzgtnh.json`。已有 `world/world.json` 时直接加载该文件。已导出的联机客机背包按原联机身份恢复，原房主单人背包保留在存档里，不会自动分配给新玩家。
- 世界、客机背包、任务、近期操作回执和 AE 找回记录都写入 `world/world.json`。正常退出使用 Ctrl+C 或 SIGTERM。备份时先停服务再复制世界目录。每个世界目录只启动一个服务端进程。
- 默认无人在线超过约 30 秒后暂停生产。设置 `FZGTNH_RUN_EMPTY=1` 可在进程在线且没人连接时继续。进程停止期间不结算生产。
- 独立服务端始终按主画布与打包工厂规则运行。玩家查看内部画布不会改变模拟方式。
- `GET /healthz` 可用于确认服务进程在线。公网延迟、内存和双机操作需要用实际工厂存档验证。
