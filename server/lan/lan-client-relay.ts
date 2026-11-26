import { Agent as HttpsAgent, request as requestHttps } from "node:https";
import { Agent, request, type IncomingMessage, type ServerResponse } from "node:http";
import { isIPv4 } from "node:net";

const lanAgent = new Agent({ keepAlive: true, maxFreeSockets: 2 });
const httpsAgent = new HttpsAgent({ keepAlive: true, maxFreeSockets: 2 });

function secureTarget(value: string | null) {
  if (!value?.startsWith("https://")) return;
  try {
    const url = new URL(value);
    if (!url.username && !url.password && url.pathname === "/" && !url.search && !url.hash) return url;
  } catch { /* An invalid address is rejected before opening a connection. */ }
}

export function relayLanClient(action: string, target: string | null, req: IncomingMessage, res: ServerResponse) {
  const fail = (status: number, error: string) => {
    if (res.destroyed || res.writableEnded) return;
    if (res.headersSent) return res.destroy();
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ error }));
  };
  const match = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/.exec(target ?? "");
  const address = match?.[1] ?? "";
  const port = Number(match?.[2]);
  const [first, second] = address.split(".").map(Number);
  const privateAddress = first === 10 || (first === 192 && second === 168) ||
    (first === 172 && second >= 16 && second <= 31) || (first === 169 && second === 254) ||
    address === "127.0.0.1";
  const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "");
  if (!local || req.method !== "POST" ||
    (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) ||
    (action !== "state" && action !== "command" && action !== "health"))
    return fail(403, "请从本地客户端加入联机");
  const secure = secureTarget(target) ?? (!privateAddress && target && /^[a-z0-9.-]+:\d{1,5}$/i.test(target)
    ? secureTarget(`https://${target}`) : undefined);
  if (!secure && (!isIPv4(address) || !privateAddress || !(port >= 1 && port <= 65535)))
    return fail(400, "请输入局域网 IPv4 地址或 HTTPS 服务端地址");

  const connect = secure ? requestHttps : request;
  const endpoint = secure
    ? { agent: httpsAgent, hostname: secure.hostname.replace(/^\[|\]$/g, ""), port: secure.port || 443 }
    : { agent: lanAgent, hostname: address, port };
  const probe = action === "health";
  const upstream = connect({ ...endpoint, method: probe ? "GET" : "POST", path: probe ? "/healthz" : `/api/lan/${action}`,
    headers: { "Content-Type": "application/json" } }, (response) => {
    if (res.destroyed) return response.destroy();
    res.writeHead(response.statusCode ?? 502, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.on("error", () => fail(502, "房主连接中断"));
    response.pipe(res);
  });
  upstream.setTimeout(25_000, () => upstream.destroy());
  upstream.on("error", () => fail(502, "无法连接联机服务端，请检查地址和网络"));
  res.on("close", () => { if (!res.writableFinished) upstream.destroy(); });
  req.on("error", () => upstream.destroy());
  if (probe) { req.resume(); upstream.end(); }
  else req.pipe(upstream);
}
