import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { localDataHandler } from "./resources/resources-plugin";

/**
 * The portable client's server: the same dataset and API routes the dev server uses, plus the built page from `dist`.
 * It runs beside `dist/`, `public/` and `dataset-pack/`, all of which the launcher points at explicitly.
 */
const here = fileURLToPath(new URL(".", import.meta.url));
const dist = resolve(process.env.FZGTNH_DIST ?? join(here, "dist"));
const port = Number(process.env.FZGTNH_PORT) || 3400;
const host = process.env.FZGTNH_HOST || "127.0.0.1";

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};

function serveFile(path: string, res: import("node:http").ServerResponse, revalidate = false) {
  res.setHeader("Content-Type", CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream");
  // The page's assets are content-hashed; index.html itself must never be cached or an update would not show.
  res.setHeader("Cache-Control", revalidate || path.endsWith(".html") ? "no-cache" : "public, max-age=31536000, immutable");
  createReadStream(path)
    .on("error", () => {
      if (!res.headersSent) res.statusCode = 404;
      res.end();
    })
    .pipe(res);
}

function serveStatic(pathname: string, res: import("node:http").ServerResponse) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.statusCode = 400;
    res.end();
    return;
  }
  const inside = normalize(join(dist, decoded));
  if (inside !== dist && !inside.startsWith(dist + sep)) {
    res.statusCode = 403;
    res.end();
    return;
  }
  if (existsSync(inside) && statSync(inside).isFile()) {
    serveFile(inside, res, decoded.startsWith("/power-art/"));
    return;
  }
  // A page route without an extension falls back to the app's entry, as the board has no server-side routes.
  const index = join(dist, "index.html");
  if (existsSync(index)) serveFile(index, res);
  else {
    res.statusCode = 404;
    res.end("未找到页面，请确认 dist 与 server.mjs 在同一个文件夹。");
  }
}

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  // The dataset handler answers its own routes and calls this back for everything else.
  localDataHandler(req, res, () => serveStatic(url.pathname, res));
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE")
    console.error(`端口 ${port} 已被占用，请关闭占用它的程序后重试。`);
  else console.error("启动失败：", error.message);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log("FZGTNH 便携版已启动");
  console.log(`请在浏览器打开 http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${port}`);
  console.log("关闭这个窗口即可退出游戏服务。");
});
