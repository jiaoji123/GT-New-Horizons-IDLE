import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { listBackupInfo, listWorlds, type BackupInfo, type WorldInfo } from "../../saves/database";
import {
  copyWorld,
  createWorld,
  exportWorld,
  exportRecoveryDraft,
  importWorld,
  loadWorld,
  message,
  removeWorld,
  renameWorld,
  restoreBackup,
  saveCurrent,
  setSaveManager,
  useSaveSelection,
  sameSaveFields,
} from "../../saves/store";
import "../../saves/saves.css";
const stamp = (value: number) => (value ? new Date(value).toLocaleString() : "尚未保存");
export function SaveToolbar() {
  const saves = useSaveSelection(state => ({ writing: state.writing, busy: state.busy,
    id: state.id, error: state.error, savedAt: state.savedAt }), sameSaveFields);
  const [showWriting, setShowWriting] = useState(false);
  useEffect(() => {
    if (!saves.writing) {
      setShowWriting(false);
      return;
    }
    // Brief automatic writes should not flash the label and button every two seconds.
    const timer = window.setTimeout(() => setShowWriting(true), 500);
    return () => window.clearTimeout(timer);
  }, [saves.writing]);
  return (
    <div className="save-toolbar">
      <button
        onClick={() => void saveCurrent().catch(() => {})}
        disabled={saves.busy || showWriting || !saves.id}
      >
        保存
      </button>
      {saves.error.includes("恢复副本") && (
        <button onClick={() => void exportRecoveryDraft(saves.id).catch((error) => window.alert(message(error)))}>
          下载恢复副本
        </button>
      )}
      <small
        role="status"
        title={saves.error || `每2秒自动保存，最近保存：${stamp(saves.savedAt)}`}
      >
        {saves.error ||
          (showWriting
            ? "保存中…"
            : saves.savedAt
              ? `已保存 ${new Date(saves.savedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}`
              : "尚未保存")}
      </small>
    </div>
  );
}
export function SaveManager({ inGame = true }: { inGame?: boolean }) {
  const state = useSaveSelection(state => ({ manager: state.manager, busy: state.busy, error: state.error,
    savedAt: state.savedAt, id: state.id }), sameSaveFields);
  const [worlds, setWorlds] = useState<WorldInfo[]>([]),
    [backups, setBackups] = useState<Record<string, BackupInfo[]>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({}),
    [name, setName] = useState("新存档"),
    [error, setError] = useState(""),
    [working, setWorking] = useState(false),
    [remove, setRemove] = useState<string>();
  const file = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const refresh = async () =>
    setWorlds((await listWorlds()).sort((a, b) => b.updatedAt - a.updatedAt));
  useEffect(() => {
    if (!state.manager) return;
    void refresh().catch((error) => setError(message(error)));
    panel.current?.focus();
  }, [state.manager, state.savedAt]);
  useEffect(() => {
    if (state.manager) {
      setBackups({});
      setDrafts({});
      setRemove(undefined);
    }
  }, [state.manager]);
  if (!state.manager) return null;
  const blocked = state.busy || working;
  const run = async (action: () => Promise<unknown>, resetBackups = true) => {
    if (blocked) return;
    setWorking(true);
    setError("");
    try {
      await action();
      await refresh();
      if (resetBackups) setBackups({});
      setRemove(undefined);
    } catch (error) {
      setError(message(error));
    } finally {
      setWorking(false);
    }
  };
  return createPortal(
    <div
      className="save-backdrop"
      onPointerDown={() => {
        if (!blocked) setSaveManager(false);
      }}
    >
      <div
        ref={panel}
        tabIndex={-1}
        className="save-manager ui-zoom"
        role="dialog"
        aria-modal="true"
        aria-label="存档管理"
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            if (!blocked) setSaveManager(false);
          }
          if (event.key === "Tab") {
            const fields = [
              ...event.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled),input:not(:disabled),[tabindex="0"]',
              ),
            ];
            if (!fields.length) {
              event.preventDefault();
              return;
            }
            const first = fields[0],
              last = fields[fields.length - 1];
            if (
              event.shiftKey &&
              (document.activeElement === first || document.activeElement === panel.current)
            ) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }
        }}
      >
        <header>
          <strong>存档管理</strong>
          <button
            aria-label="关闭存档管理"
            disabled={blocked}
            onClick={() => setSaveManager(false)}
          >
            ×
          </button>
        </header>
        <div className="save-create">
          <input
            aria-label="新存档名称"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={blocked}
          />
          <button
            disabled={blocked || !name.trim()}
            onClick={() => void run(() => createWorld(name))}
          >
            新建存档
          </button>
          <button disabled={blocked} onClick={() => file.current?.click()}>
            导入存档
          </button>
          <input
            ref={file}
            type="file"
            accept=".json,.fzgtnh,.gz"
            hidden
            onChange={(event) => {
              const selected = event.target.files?.[0];
              event.target.value = "";
              if (selected) void run(() => importWorld(selected));
            }}
          />
        </div>
        <p className="save-hint">
          导入和恢复备份会创建新副本。存档窗口打开时暂停运行，不结算离线生产。
        </p>
        {(error || state.error) && (
          <p className="save-error" role="alert">
            {error || state.error}
          </p>
        )}
        <div className="save-list">
          {!worlds.length && <p>暂无存档，可新建或导入。</p>}
          {worlds.map((world) => (
            <article key={world.id}>
              <div className="save-name">
                <input
                  aria-label={`存档名称：${world.name}`}
                  maxLength={60}
                  disabled={blocked}
                  value={drafts[world.id] ?? world.name}
                  onChange={(event) =>
                    setDrafts((current) => ({ ...current, [world.id]: event.target.value }))
                  }
                />
                {inGame && world.id === state.id && <span>正在游玩</span>}
                <button
                  disabled={blocked || !drafts[world.id]?.trim() || drafts[world.id] === world.name}
                  onClick={() => void run(() => renameWorld(world.id, drafts[world.id]))}
                >
                  重命名
                </button>
              </div>
              <small>最近保存：{stamp(world.updatedAt)}</small>
              <div className="save-actions">
                <button
                  disabled={blocked || (inGame && world.id === state.id)}
                  onClick={() => void run(() => loadWorld(world.id))}
                >
                  载入
                </button>
                <button disabled={blocked} onClick={() => void run(() => copyWorld(world.id))}>
                  复制
                </button>
                <button disabled={blocked} onClick={() => void run(() => exportWorld(world.id))}>
                  导出
                </button>
                <button
                  disabled={blocked}
                  onClick={() =>
                    void run(async () => {
                      const entries = await listBackupInfo(world.id);
                      setBackups((current) => ({ ...current, [world.id]: entries }));
                    }, false)
                  }
                >
                  备份
                </button>
                <button
                  disabled={blocked}
                  onClick={() => setRemove(remove === world.id ? undefined : world.id)}
                >
                  删除
                </button>
              </div>
              {backups[world.id] && (
                <button disabled={blocked} onClick={() => void run(() => exportRecoveryDraft(world.id), false)}>
                  下载保存失败的恢复副本
                </button>
              )}
              {remove === world.id && (
                <div className="save-delete" role="alert">
                  删除“{world.name}”及其全部备份？
                  <button disabled={blocked} onClick={() => void run(() => removeWorld(world.id))}>
                    确认删除
                  </button>
                  <button disabled={blocked} onClick={() => setRemove(undefined)}>
                    取消
                  </button>
                </div>
              )}
              {backups[world.id] && (
                <div className="save-backups">
                  {!backups[world.id].length
                    ? "暂无备份，自动备份每分钟保留一次，最多3份。"
                    : backups[world.id].map((checkpoint, index) => (
                        <div key={`${checkpoint.checksum}-${index}`}>
                          <span>{stamp(checkpoint.savedAt)}</span>
                          <button
                            disabled={blocked}
                            onClick={() =>
                              void run(() => restoreBackup(world.id, checkpoint.checksum))
                            }
                          >
                            恢复为新存档
                          </button>
                        </div>
                      ))}
                </div>
              )}
            </article>
          ))}
        </div>
        <footer>自动保存每2秒检查一次 · Ctrl+S 手动保存 · 文件不包含图片和配方库</footer>
      </div>
    </div>,
    document.body,
  );
}
