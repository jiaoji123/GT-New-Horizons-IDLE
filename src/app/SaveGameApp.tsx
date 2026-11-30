import { RenderBoundary } from "../performance/RenderBoundary";
import { useEffect, useMemo, useState } from "react";
import { FactoryCanvasCache } from "../factory/wires/factory-canvas-cache";
import { Board } from "../factory/board/Board";
import { ErrorBoundary } from "../ErrorBoundary";
import { initializeSaves, openLanWorldCopy, requestAutosave, sameSaveFields, saveCurrent, setSaveManager, useSaveSelection, type SaveState } from "../saves/store";
import { GAME_TITLE, ReturnToTitle } from "./shell/GameMenu";
import { FactoryClock, FactoryPlans } from "../home/FactoryPlans";
import { SaveManager } from "./title/SaveManager";
import { lanCall, type HostRoom } from "../lan/protocol";
import { isEditableKeyboardTarget } from "../original/keyboard";
import "../lan/lan.css";
import "./machine-window.css";
function gameView(state: SaveState) {
  return {
    ready: state.ready, manager: state.manager, revision: state.revision, initial: state.initial,
    id: state.id, error: state.error, hasFactories: state.factories.length > 0,
    factory: state.factories.find(plan => plan.id === state.factoryId),
  };
}
function sameGameView(a: ReturnType<typeof gameView>, b: ReturnType<typeof gameView>) {
  const { factory: before, ...previous } = a, { factory: after, ...next } = b;
  // The board is an initial seed. Live changes arrive through its own world reader and node state.
  // A factory/world switch or load revision creates a new Board with a fresh seed.
  return sameSaveFields(previous, next) && before?.id === after?.id && before?.name === after?.name;
}
export function SaveGameApp() {
  useEffect(() => {
    const suppressWindowSelection = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "a" ||
          isEditableKeyboardTarget(event.target)) return;
      const target = event.target instanceof Element ? event.target : null;
      const dialog = target?.closest("dialog, [role='dialog']");
      const inMachineWindow = target?.closest("[data-machine-window]");
      if (inMachineWindow || (!dialog && document.querySelector("[data-machine-window]"))) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", suppressWindowSelection, true);
    return () => window.removeEventListener("keydown", suppressWindowSelection, true);
  }, []);
  const state = useSaveSelection(gameView, sameGameView);
  const factory = state.factory;
  const openedFactories = useSaveSelection((save) => save.openedFactories);
  const canvasCache = useMemo(() => new FactoryCanvasCache(), [state.revision]);
  useEffect(() => canvasCache.retain(openedFactories), [canvasCache, openedFactories]);
  const [session, setSession] = useState<{ room: HostRoom; addresses: string[]; saveId: string }>();
  const [showLan, setShowLan] = useState(false);
  const [lanBusy, setLanBusy] = useState(false);
  const [lanError, setLanError] = useState("");
  const [invitation, setInvitation] = useState("");
  const [serverAddress, setServerAddress] = useState("");
  const [returningToTitle, setReturningToTitle] = useState(false);
  const [mode, setMode] = useState<"title" | "single" | "settings">("title");
  const [selectionRevision, setSelectionRevision] = useState<number>();
  useEffect(() => {
    if (selectionRevision === undefined || state.manager) return;
    if (state.revision !== selectionRevision && state.initial) setMode("single");
    setSelectionRevision(undefined);
  }, [selectionRevision, state.manager, state.revision, state.initial]);
  const join = (code: string, host: string) => {
    location.hash = new URLSearchParams({ join: code, host }).toString();
    location.reload();
  };
  const joinDedicated = () => {
    const host = serverAddress.trim();
    if (!host) {
      setLanError("请输入服务器地址和端口");
      return;
    }
    join("", host);
  };
  const joinLan = () => {
    try {
      const params = new URLSearchParams(new URL(invitation.trim()).hash.slice(1));
      const code = params.get("join");
      const host = params.get("host");
      if (!code || !/^[a-f0-9]{32}$/.test(code) || !host) throw new Error();
      join(code, host);
    } catch {
      setLanError("请粘贴包含房主地址的完整加入链接");
    }
  };
  const startLan = async () => {
    setLanBusy(true);
    setLanError("");
    let room: HostRoom | undefined;
    try {
      const { code, token, addresses } = await lanCall<HostRoom & { addresses: string[] }>("create", {});
      room = { code, token };
      const saveId = await openLanWorldCopy();
      setSession({ room, addresses, saveId });
      setMode("single");
    } catch (error) {
      if (room) void lanCall("close", room).catch(() => {});
      setLanError(error instanceof Error ? error.message : "开房失败");
    } finally { setLanBusy(false); }
  };
  const stopLan = async () => {
    if (!session) return;
    setLanBusy(true);
    try {
      await lanCall("close", session.room).catch(() => {});
      setSession(undefined);
      await saveCurrent();
    } catch (error) { setLanError(error instanceof Error ? error.message : "关闭房间失败"); }
    finally { setLanBusy(false); }
  };
  const returnToTitle = async () => {
    if (returningToTitle) return;
    if (session && !window.confirm("返回标题会结束当前联机房间。继续吗？")) return;
    setReturningToTitle(true);
    try {
      await saveCurrent();
      if (session) {
        try {
          await lanCall("close", session.room);
        } catch (error) {
          setLanError(error instanceof Error ? error.message : "关闭房间失败");
          setShowLan(true);
          return;
        }
        setSession(undefined);
      }
      setShowLan(false);
      setMode("title");
    } catch {
      // The shared save status displays the error and lets the player retry.
    } finally {
      setReturningToTitle(false);
    }
  };
  useEffect(() => {
    if (session && state.id !== session.saveId) setSession(undefined);
  }, [session, state.id]);
  useEffect(() => {
    void initializeSaves();
    const timer = window.setInterval(() => {
      requestAutosave();
    }, 2000);
    const hidden = () => {
      if (document.visibilityState === "hidden") requestAutosave();
    };
    const key = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "s" &&
        !event.isComposing
      ) {
        event.preventDefault();
        if (!event.repeat) void saveCurrent().catch(() => {});
      }
    };
    const flush = () => {
      requestAutosave();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", flush);
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <ReturnToTitle.Provider value={{ run: () => void returnToTitle(), pending: returningToTitle }}>
      {mode === "single" && state.hasFactories && <FactoryClock key={"factory-clock:" + state.revision} />}
      {mode !== "single" ? (
        <main className="save-loading">
          <img className="save-title-logo" src={`${import.meta.env.BASE_URL}gtnh-icon.png`}
            width={370} height={220} alt="" />
          <h1>{GAME_TITLE}</h1>
          {mode === "settings" ? <button onClick={() => setMode("title")}>返回标题</button> : <>
            <button disabled={!state.ready} onClick={() => { setSelectionRevision(state.revision); setSaveManager(true); }}>单人游戏</button>
            <button onClick={() => setShowLan(true)}>多人游戏</button>
            <button onClick={() => setMode("settings")}>设置</button>
          </>}
        </main>
      ) : state.hasFactories && !factory ? (
        <RenderBoundary section="reactPlans"><FactoryPlans key={"factory-plans:" + state.revision} /></RenderBoundary>
      ) : state.initial ? (
        <ErrorBoundary>
          <Board canvasCache={canvasCache} key={`${state.revision}:${factory?.id ?? ""}`} initial={factory?.board ?? state.initial.board} saveId={state.id}
            factoryId={factory?.id} factoryName={factory?.name}
            room={session && session.saveId === state.id ? session.room : undefined}
            onManageRoom={session && session.saveId === state.id ? () => setShowLan(true) : undefined}
            lanInventories={state.initial.lanInventories} />
        </ErrorBoundary>
      ) : (
        <main className="save-loading">
          <p>{!state.ready ? "正在读取本地存档…" : state.error || "请选择存档"}</p>
          {state.ready && <button onClick={() => setSaveManager(true)}>存档管理</button>}
        </main>
      )}
      <SaveManager inGame={mode === "single" && !!state.initial} />
      {showLan && <div className="lan-overlay" onPointerDown={(event) => {
        if (event.target === event.currentTarget) setShowLan(false);
      }}>
        <section className="lan-panel" role="dialog" aria-label="多人游戏">
          <header><strong>多人游戏</strong><button onClick={() => setShowLan(false)}>关闭</button></header>
          {session ? <>
            <p>请保持房主页面打开。好友启动同版本本地客户端后，再打开对应的加入链接。</p>
            {[location.hostname, ...session.addresses].map((address) => {
              const params = new URLSearchParams({ join: session.room.code });
              const port = location.port || "3400";
              if (session.addresses.includes(address)) params.set("host", `${address}:${port}`);
              const link = `http://127.0.0.1:${params.has("host") ? "3400" : port}/#${params}`;
              return <input key={address} readOnly aria-label={`加入链接 ${address}`} value={link}
                onFocus={(event) => event.currentTarget.select()} />;
            })}
            <button disabled={lanBusy} onClick={() => void stopLan()}>结束房间并保存</button>
          </> : <>
            <form onSubmit={(event) => { event.preventDefault(); joinDedicated(); }}>
              <input aria-label="独立服务端地址" placeholder="服务器地址:端口" value={serverAddress}
                onChange={(event) => setServerAddress(event.target.value)} />
              <button disabled={!serverAddress.trim()}>连接独立服务端</button>
            </form>
            <details>
              <summary>局域网开房与邀请链接</summary>
              <p>首次开房会复制当前世界。好友在原游戏画布上查看工厂，使用自己的背包放置机器、配置配方和连线。</p>
              <button disabled={lanBusy} onClick={() => void startLan()}>开房</button>
              <form onSubmit={(event) => { event.preventDefault(); joinLan(); }}>
                <input aria-label="房间加入链接" placeholder="粘贴房主的加入链接" value={invitation}
                  onChange={(event) => setInvitation(event.target.value)} />
                <button disabled={!invitation.trim()}>加入房间</button>
              </form>
            </details>
          </>}
          {lanError && <p role="alert">{lanError}</p>}
        </section>
      </div>}
    </ReturnToTitle.Provider>
  );
}
