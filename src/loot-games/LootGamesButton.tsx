import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Gamepad2 } from "lucide-react";
import { useDebugMode } from "../factory/board/debug-mode";
import { LightGame } from "./LightGame";
import { MinesGame } from "./MinesGame";
import "./loot-games.css";

export type LootGameKind = "light" | "mines";

export function LootGames({ close, fixedGame, onFinish }: { close: () => void; fixedGame?: LootGameKind; onFinish?: (stages: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setGame] = useState<LootGameKind>("light");
  const game = fixedGame ?? selected;
  const debug = useDebugMode();
  const [settled, setSettled] = useState(false);
  const finish = onFinish && ((stages: number) => {
    setSettled(true);
    onFinish(stages);
  });
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return createPortal(
    <dialog ref={dialog} className="loot-dialog ui-zoom" role="dialog" aria-label="LootGames 小游戏"
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <header>
        <strong>{fixedGame === "light" ? "灯光游戏" : fixedGame === "mines" ? "扫雷游戏" : "LootGames 小游戏"}</strong>
        {fixedGame && finish && debug && !settled && <button type="button" onClick={() => {
          finish(4);
          close();
        }}>一键通关</button>}
        <button type="button" aria-label="关闭小游戏" onClick={close}>×</button>
      </header>
      {!fixedGame && <nav aria-label="小游戏选择">
        <button type="button" aria-pressed={game === "light"} onClick={() => setGame("light")}>灯光记忆</button>
        <button type="button" aria-pressed={game === "mines"} onClick={() => setGame("mines")}>扫雷</button>
      </nav>}
      <section className="loot-content">
        {game === "light" ? <LightGame onFinish={finish} /> : <MinesGame onFinish={finish} />}
      </section>
    </dialog>,
    document.body,
  );
}

export function LootGamesButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="mb-key" data-icon="" title="LootGames 小游戏"
        aria-label="小游戏" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <Gamepad2 size={14} aria-hidden />
      </button>
      {open && <LootGames close={() => setOpen(false)} />}
    </>
  );
}
