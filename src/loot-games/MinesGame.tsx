import { useState, type CSSProperties } from "react";
import { generateMines, MINE_STAGES, neighbors, revealSafe } from "./mine-board";

function emptyBoard() {
  return { mines: null as Set<number> | null, opened: new Set<number>(), marks: new Map<number, number>(), hit: -1 };
}

export function MinesGame({ onFinish }: { onFinish?: (stages: number) => void }) {
  const [stage, setStage] = useState(0);
  const [attempts, setAttempts] = useState(3);
  const [board, setBoard] = useState(emptyBoard);
  const { size, mines: count } = MINE_STAGES[stage];
  const failed = board.hit >= 0;
  const cleared = board.opened.size === size * size - count;
  const finished = cleared && stage === MINE_STAGES.length - 1;
  const flags = [...board.marks.values()].filter((mark) => mark === 1).length;
  const stopped = failed || cleared;

  const reveal = (index: number) => {
    if (stopped || board.marks.get(index) === 1 || board.opened.has(index)) return;
    const mines = board.mines ?? generateMines(size, count, index);
    if (mines.has(index)) {
      setBoard({ ...board, hit: index });
      setAttempts(attempts - 1);
      if (attempts === 1) onFinish?.(stage);
      return;
    }
    const opened = revealSafe(index, size, mines, board.opened, board.marks);
    setBoard({ ...board, mines, opened });
    if (stage === MINE_STAGES.length - 1 && opened.size === size * size - count) onFinish?.(stage + 1);
  };
  const mark = (index: number) => {
    if (stopped || board.opened.has(index)) return;
    const marks = new Map(board.marks);
    const next = ((marks.get(index) ?? 0) + 1) % 3;
    if (next) marks.set(index, next);
    else marks.delete(index);
    setBoard({ ...board, marks });
  };
  const continueGame = () => {
    if (finished || !attempts) {
      setStage(0);
      setAttempts(3);
    } else if (cleared) setStage(stage + 1);
    setBoard(emptyBoard());
  };
  return (
    <>
      <p>左键翻格，右键或 F 切换旗子、问号和空白。翻开所有安全格即可过关。</p>
      <p role="status">第 {stage + 1} / 4 关 · {size} × {size} · 地雷 {count} · 已插旗 {flags} · 剩余 {attempts} 次</p>
      <div className="loot-mine-grid" style={{ "--mine-size": size } as CSSProperties} aria-label="扫雷棋盘">
        {Array.from({ length: size * size }, (_, index) => {
          const opened = board.opened.has(index);
          const value = opened ? neighbors(index, size).filter((near) => board.mines?.has(near)).length : 0;
          const flag = board.marks.get(index);
          const mine = failed && board.mines?.has(index);
          const label = mine ? "地雷" : opened ? `相邻地雷 ${value}` : flag === 1 ? "已插旗" : flag === 2 ? "有问号" : "未翻开";
          return (
            <button type="button" key={index}
              aria-label={`第 ${Math.floor(index / size) + 1} 行第 ${index % size + 1} 列，${label}`}
              data-open={opened ? "" : undefined} data-hit={board.hit === index ? "" : undefined}
              data-number={value || undefined} disabled={stopped}
              onClick={() => reveal(index)}
              onContextMenu={(event) => { event.preventDefault(); mark(index); }}
              onKeyDown={(event) => {
                if (event.key.toLowerCase() !== "f" || event.repeat) return;
                event.preventDefault();
                mark(index);
              }}>
              {mine ? "✹" : opened ? value || "" : flag === 1 ? "⚑" : flag === 2 ? "?" : ""}
            </button>
          );
        })}
      </div>
      {stopped && (
        <div className="loot-actions">
          <span role="status">{finished ? "四关全部通过" : cleared ? "已清除全部安全格"
            : attempts ? "踩到地雷，可以重试本关。" : "挑战结束，重试次数已用完。"}</span>
          {(!onFinish || (!finished && attempts > 0)) && <button type="button" onClick={continueGame}>
            {finished || !attempts ? "重新开始" : cleared ? "下一关" : "重试"}
          </button>}
        </div>
      )}
    </>
  );
}
