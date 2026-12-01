import { useEffect, useState, type CSSProperties } from "react";

const FLASH_MS = [1200, 800, 600, 600];
const directions = ["左上", "上", "右上", "左", "", "右", "左下", "下", "右下"];
const cross = [1, 3, 5, 7];
const ring = [0, 1, 2, 3, 5, 6, 7, 8];
const symbol = (stage: number) => {
  const pool = stage === 0 ? cross : ring;
  return pool[Math.floor(Math.random() * pool.length)];
};

type Round = {
  stage: number;
  round: number;
  sequence: number[];
  position: number;
  phase: "ready" | "show" | "answer" | "retry" | "lost" | "won";
  attempts: number;
  best: number;
};
const initial: Round = { stage: 0, round: 0, sequence: [], position: 0, phase: "ready", attempts: 3, best: 0 };

export function LightGame({ onFinish }: { onFinish?: (stages: number) => void }) {
  const [game, setGame] = useState(initial);
  const [frame, setFrame] = useState(-1);
  const { phase, sequence, stage } = game;
  useEffect(() => {
    if (phase !== "show") return;
    const delay = frame < 0 ? 600 : frame % 2 === 0 ? FLASH_MS[stage] : 180;
    const timer = window.setTimeout(() => {
      if (frame + 1 >= sequence.length * 2)
        setGame((current) => ({ ...current, phase: "answer" }));
      else setFrame(frame + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [phase, stage, sequence, frame]);

  const show = (next: Round) => {
    setFrame(-1);
    setGame({ ...next, phase: "show", position: 0 });
  };
  const start = (retry: boolean) => show({
    ...initial,
    attempts: retry ? game.attempts : initial.attempts,
    best: retry ? game.best : 0,
    sequence: [symbol(0), symbol(0)],
  });
  const press = (index: number) => {
    if (phase !== "answer") return;
    if (index !== sequence[game.position]) {
      const attempts = game.attempts - 1;
      setGame({ ...game, attempts, phase: attempts ? "retry" : "lost" });
      if (!attempts) onFinish?.(game.best);
      return;
    }
    if (game.position + 1 < sequence.length) {
      setGame({ ...game, position: game.position + 1 });
      return;
    }
    const stageDone = game.round === 4;
    const nextStage = stageDone ? stage + 1 : stage;
    const best = Math.max(game.best, stageDone ? nextStage : stage);
    if (nextStage === FLASH_MS.length) {
      setGame({ ...game, phase: "won", best });
      onFinish?.(best);
      return;
    }
    const nextSequence = stageDone && nextStage === 3
      ? Array.from({ length: sequence.length + 1 }, () => symbol(nextStage))
      : [...sequence, symbol(nextStage)];
    show({ ...game, stage: nextStage, round: stageDone ? 0 : game.round + 1, sequence: nextSequence, best });
  };
  const lit = phase === "show" && frame >= 0 && frame % 2 === 0 ? sequence[frame / 2] : -1;
  const mark = phase === "retry" || phase === "lost" ? "denied"
    : phase === "won" || (phase === "show" && frame < 0 && sequence.length > 2) ? "accepted"
    : phase === "answer" ? "showing" : undefined;
  return (
    <>
      <p>记住灯亮起的顺序，再按顺序点回去。第 2 关起加入四角。</p>
      <p role="status">第 {stage + 1} / 4 关 · 第 {game.round + 1} / 5 轮 · 剩余 {game.attempts} 次</p>
      <div className="loot-light-grid" aria-label="灯光棋盘">
        {directions.map((label, index) => index === 4 ? (
          <span key={index} className="loot-light-center" data-mark={mark} aria-hidden />
        ) : (
          <button key={index} type="button" data-lit={lit === index ? "" : undefined}
            aria-label={label} disabled={phase !== "answer" || (stage === 0 && !cross.includes(index))}
            style={{ "--sprite-position": `${index % 3 * 50}% ${Math.floor(index / 3) * 50}%` } as CSSProperties}
            onClick={() => press(index)} />
        ))}
      </div>
      <p role="status">
        {phase === "show" ? "观察灯光" : phase === "answer" ? `复现顺序 · ${game.position} / ${sequence.length}`
          : phase === "retry" ? "顺序错误，可以从第 1 关重试。"
          : phase === "lost" ? `挑战结束，最高通过 ${game.best} 关。`
          : phase === "won" ? "四关全部通过" : "点击开始挑战"}
      </p>
      {(phase === "ready" || phase === "retry" || (!onFinish && (phase === "lost" || phase === "won"))) &&
        <button type="button" onClick={() => start(phase === "retry")}>
          {phase === "retry" ? "重试" : phase === "ready" ? "开始" : "重新开始"}
        </button>}
    </>
  );
}
