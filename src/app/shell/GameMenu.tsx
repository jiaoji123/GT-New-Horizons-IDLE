import { Compass } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { PerformanceMonitor, type performanceScene } from "../../performance/PerformanceMonitor";
import { DebugWrench } from "../../factory/board/DebugWrench";
import { toggleDebugMode, useDebugMode } from "../../factory/board/debug-mode";
import { QuestBookButton } from "../../quests/QuestBook";
import { ModSettings } from "../../items/chrome/ModSettings";
import { PixelIcon } from "../../items/chrome/pixel-icons";
import { FactoryTabs } from "./FactoryTabs";
import { SaveToolbar } from "../title/SaveManager";
import { openFactory, useSaveSelection } from "../../saves/store";
import "../../home/plans.css";

export const GAME_TITLE = "格雷科技：新视野（放置版）";

export const ReturnToTitle = createContext<{ run: () => void; pending: boolean } | null>(null);

const pageLabels = { plans: "工厂列表", board: "工厂画布", exploration: "MC 探索" };

export function ExploreMenuButton({ current = false, onClick, onWarmup }: {
  current?: boolean;
  onClick?: () => void;
  onWarmup?: () => void;
}) {
  return <button type="button" disabled={!current && !onClick} aria-current={current ? "page" : undefined}
    onClick={onClick} onPointerEnter={onWarmup} onFocus={onWarmup}><Compass size={15} aria-hidden />探索</button>;
}

export function GameMenu({ page, children, guest = false, exploration, onLeaveExploration, onManageRoom, readScene }: {
  page: keyof typeof pageLabels;
  children?: ReactNode;
  guest?: boolean;
  exploration?: ReactNode;
  onLeaveExploration?: () => void;
  onManageRoom?: () => void;
  readScene: () => ReturnType<typeof performanceScene>;
}) {
  const title = useContext(ReturnToTitle);
  const debug = useDebugMode();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const canOpenPlans = useSaveSelection((state) => !state.busy && state.factories.length > 0);
  const inFactory = useSaveSelection((state) => state.factoryId !== null);
  return <nav className="factory-plans-top game-menu"
    aria-label={`${pageLabels[page]}主菜单`} data-game-board={page === "board" ? "" : undefined}>
    <div className="game-menu-brand">
      <img src={`${import.meta.env.BASE_URL}gtnh-emblem.svg`} width={16} height={16} alt="" />
      <strong>{GAME_TITLE}</strong>
    </div>
    <div className="game-menu-group">
      <button type="button" disabled={guest || (page !== "plans" && !canOpenPlans)}
        aria-current={page === "plans" ? "page" : undefined}
        onClick={() => {
          if (page === "plans") return;
          onLeaveExploration?.();
          if (inFactory) openFactory(null);
        }}><PixelIcon name="home" />Home</button>
      {exploration ?? <ExploreMenuButton current={page === "exploration"} />}
    </div>
    {!guest && <FactoryTabs onEnter={onLeaveExploration} showingFactory={page === "board"} />}
    <span className="factory-plans-top-spacer" />
    <div className="game-menu-group">
      {children}
      {page === "exploration" && !guest && <button type="button" data-icon aria-pressed={debug} aria-label="DEBUG 模式"
        title={debug ? "DEBUG 已开启" : "DEBUG 已关闭"} onClick={toggleDebugMode}>
        <DebugWrench active={debug} />
      </button>}
      <QuestBookButton />
      <PerformanceMonitor guest={guest} readScene={readScene} />
      {!guest && <SaveToolbar />}
    </div>
    <div className="game-menu-end">
      <button className="factory-plans-key game-menu-settings" type="button" data-icon=""
        aria-label="设置" title="设置" aria-haspopup="dialog" aria-expanded={settingsOpen}
        onClick={() => setSettingsOpen(true)}>
        <PixelIcon name="gear" />
      </button>
      {(title || guest) && <button className="factory-plans-key" type="button" data-icon=""
        aria-label="返回标题界面" title="返回标题界面" disabled={title?.pending}
        onClick={title?.run ?? (() => location.assign(import.meta.env.BASE_URL))}>
        <PixelIcon name="exit" />
      </button>}
    </div>
    {settingsOpen && <ModSettings onClose={() => setSettingsOpen(false)} onManageRoom={onManageRoom && (() => {
      setSettingsOpen(false);
      onManageRoom();
    })} />}
  </nav>;
}
