import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import type { BoardNode } from "../../factory/board/node-types";
import { saveCurrent } from "../../saves/store";
import { deleteRecovery, readRecoveries, type AERecovery } from "./recovery";
import { aeUsed } from "./model";

export function AERecoveryPanel({
  world,
  nodes,
  onRestore,
}: {
  world: string;
  nodes: BoardNode[];
  onRestore: (entry: AERecovery) => void;
}) {
  const [rows, setRows] = useState<AERecovery[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const open = () => {
    try {
      setRows(readRecoveries(world).reverse());
      setMessage("");
    } catch (error) {
      setMessage(String(error));
    }
  };
  const exists = (entry: AERecovery) =>
    nodes.some((node) => node.id === entry.node.id || node.id === `ae-recovered-${entry.id}`);
  return (
    <>
      <button onClick={open}>AE核心找回</button>
      {!rows && message && <small role="status">{message}</small>}
      {rows &&
        createPortal(
          <div className="ae-overlay ui-zoom">
            <section className="ae-window" role="dialog" aria-label="AE核心找回">
              <header>
                <strong>已删除核心的独立存档</strong>
                <button disabled={busy} onClick={() => setRows(null)}>
                  关闭
                </button>
              </header>
              <p>
                恢复到当前画布，创建新网络地址，关闭运行并清空连接。记录保留，当前世界已有原核心或恢复核心时禁止重复恢复。
              </p>
              {!rows.length && <p>此存档尚无已删除核心记录。</p>}
              {rows.map((row) => (
                <div className="ae-link" key={row.id}>
                  <span>
                    {row.node.data.title} · {new Date(row.at).toLocaleString()} ·{" "}
                    {aeUsed(row.node.data.ae).toLocaleString()} 个物品
                  </span>
                  <button
                    disabled={busy || exists(row)}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        flushSync(() => onRestore(row));
                        await saveCurrent();
                        setMessage("恢复核心已保存。请核对库存后重新连接设备。");
                      } catch (error) {
                        setMessage(`恢复保存失败，请保留当前页面并重试保存：${String(error)}`);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {exists(row) ? "核心已在画布中" : "恢复为新核心"}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm("永久删除这条找回记录？画布上的核心不会被删除。"))
                        return;
                      try {
                        deleteRecovery(world, row.id);
                        setRows((current) => current?.filter((entry) => entry.id !== row.id) ?? null);
                        setMessage("找回记录已删除。");
                      } catch (error) {
                        setMessage(`找回记录删除失败：${String(error)}`);
                      }
                    }}
                  >
                    删除记录
                  </button>
                </div>
              ))}
              {message && <p role="status">{message}</p>}
              <small>
                找回记录保存在本浏览器独立区域。导出世界不包含找回历史，清除浏览器数据会删除记录。
              </small>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
