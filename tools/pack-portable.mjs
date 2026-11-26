import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Builds the portable Windows package: a folder that starts with a double click and needs no Node install.
 * The server is bundled from `server/standalone.ts` so the package carries no node_modules, and the dataset is
 * trimmed to what the app reads (the icon pack already holds every rendered icon).
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const share = join(repo, "portable");
const out = join(share, "FZGTNH-Portable");
const dataset = join(repo, "data", "gtnh", "local-2.9.0-rc-2");
const vite = join(repo, "node_modules", "vite", "bin", "vite.js");
const esbuild = join(repo, "node_modules", "esbuild", "bin", "esbuild");

function run(command, args, cwd = repo) {
  console.log(`> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: false });
  if (result.status !== 0) {
    console.error("命令失败，打包中止。");
    process.exit(result.status ?? 1);
  }
}

function copy(from, to) {
  if (!existsSync(from)) {
    console.error(`缺少文件：${from}`);
    process.exit(1);
  }
  cpSync(from, to, { recursive: true });
}

const LAUNCHER = `@echo off
chcp 65001 >nul
title FZGTNH 便携版
setlocal
cd /d "%~dp0"
set "FZGTNH_PUBLIC_ROOT=%~dp0public"
set "FZGTNH_ICON_PACK_DIR=%~dp0dataset-pack"
set "FZGTNH_DIST=%~dp0dist"
set "FZGTNH_PORT=3400"
:pick_port
netstat -ano | findstr /R /C:":%FZGTNH_PORT% .*LISTENING" >nul
if errorlevel 1 goto port_ready
set /a FZGTNH_PORT+=1
if %FZGTNH_PORT% gtr 3450 goto port_ready
goto pick_port
:port_ready
if exist "%~dp0node\\node.exe" (
  set "NODE_EXE=%~dp0node\\node.exe"
) else (
  set "NODE_EXE=node"
)
start "" cmd /c "timeout /t 2 >nul & explorer http://127.0.0.1:%FZGTNH_PORT%"
"%NODE_EXE%" "%~dp0server.mjs"
echo.
echo 服务已停止。按任意键关闭窗口。
pause >nul
`;

console.log("1/6 构建前端页面");
run(process.execPath, [vite, "build"]);

console.log("2/6 打包本地服务");
if (!existsSync(esbuild)) {
  console.error("找不到 esbuild，无法打包服务。请先在仓库根目录安装依赖。");
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
run(process.execPath, [
  esbuild,
  join(repo, "server", "standalone.ts"),
  "--bundle",
  "--platform=node",
  "--format=esm",
  "--target=node20",
  "--log-level=warning",
  `--outfile=${join(out, "server.mjs")}`,
]);

console.log("3/6 复制页面与数据");
const DATASET_NAME = "local-2.9.0-rc-2";
const publicData = join(out, "public", "datasets", "gtnh", DATASET_NAME);
copy(join(repo, "dist"), join(out, "dist"));
mkdirSync(publicData, { recursive: true });
copy(join(dataset, "resource-index.json.gz"), join(publicData, "resource-index.json.gz"));
copy(
  join(dataset, "recipe-lookup-index.json.gz"),
  join(publicData, "recipe-lookup-index.json.gz"),
);
copy(join(dataset, "recipes-shards"), join(publicData, "recipes-shards"));
copy(join(repo, "public", "nei"), join(out, "public", "nei"));
copy(join(dataset, "icons"), join(out, "dataset-pack"));

console.log("4/6 加入 Node 运行时");
mkdirSync(join(out, "node"), { recursive: true });
copy(process.execPath, join(out, "node", "node.exe"));

console.log("5/6 写启动脚本与说明");
// cmd.exe parses batch files line by line and needs CRLF, especially inside its parentheses blocks.
writeFileSync(join(out, "启动游戏.cmd"), LAUNCHER.replace(/\r?\n/g, "\r\n"), "utf8");
const hostLauncher = LAUNCHER.replace('set "FZGTNH_PORT=3400"', 'set "FZGTNH_HOST=0.0.0.0"\nset "FZGTNH_PORT=3400"');
writeFileSync(join(out, "局域网开房.cmd"), hostLauncher.replace(/\r?\n/g, "\r\n"), "utf8");
writeFileSync(join(out, "启动说明.txt"), [
  "格雷科技：新视野（放置版）",
  "解压整个文件夹后，双击启动游戏.cmd；联机房主使用局域网开房.cmd。",
  "若浏览器未自动打开，请访问服务窗口显示的地址。关闭服务窗口即可停止游戏。",
  "存档保存在浏览器本地。换浏览器或端口前，请从 Home 导出存档备份。",
].join("\r\n") + "\r\n", "utf8");

console.log("6/6 完成");
function dirSize(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const stat = statSync(full);
    total += stat.isDirectory() ? dirSize(full) : stat.size;
  }
  return total;
}
console.log(`输出目录：${out}`);
console.log(`目录大小：${(dirSize(out) / 1024 / 1024).toFixed(0)} MB`);
console.log("把整个“FZGTNH-Portable”文件夹压缩后发给测试者即可。");
