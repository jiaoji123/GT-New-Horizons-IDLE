import { arrangeColumnStage, arrangeFreeStage, type ArrangeInput, type ArrangeResult } from "../../original/routing/board-arrange";
import { makeAirTerm } from "../../original/routing/board-arrange-air";
import { routerPrices, scoreLayoutProxy } from "../../original/routing/board-arrange-optimize";

export type ArrangePhase = "columns" | "search" | "polish" | "routes" | "free" | "compare";
export type ArrangeReply = { layout: ArrangeResult } | { error: string } |
  { progress: number; phase: ArrangePhase; scores: number };

export type ArrangeRequest =
  | { type: "batch"; cards: ArrangeInput["cards"]; wires: ArrangeInput["wires"] }
  | { type: "run" };

const cards: ArrangeInput["cards"][number][] = [];
const wires: ArrangeInput["wires"][number][] = [];

self.onmessage = ({ data }: MessageEvent<ArrangeRequest>) => {
  if (data.type === "batch") {
    cards.push(...data.cards);
    wires.push(...data.wires);
    return;
  }
  try {
    let scores = 0;
    let currentPhase: ArrangePhase = "columns";
    let scoreProgress = 0;
    let lastReport = -Infinity;
    let lastProgress = 0;
    let lastPhase: ArrangePhase | undefined;
    const report = (phase: ArrangePhase, progress: number) => {
      const now = performance.now();
      if (phase !== currentPhase) scoreProgress = Math.max(lastProgress, progress);
      currentPhase = phase;
      if (phase === lastPhase && now - lastReport < 75) return;
      lastPhase = phase;
      lastProgress = Math.max(lastProgress, progress);
      lastReport = now;
      self.postMessage({ progress: lastProgress, phase, scores } satisfies ArrangeReply);
    };
    const onScore = () => {
      scores++;
      const ceiling = { columns: .19, search: .359, polish: .419, routes: .499, free: .899, compare: .939 }[currentPhase];
      scoreProgress = Math.max(scoreProgress, lastProgress);
      if (scoreProgress < ceiling) scoreProgress += (ceiling - scoreProgress) * .002;
      report(currentPhase, scoreProgress);
    };
    const tuning = routerPrices();
    const { plain, challenger } = arrangeColumnStage({
      cards, wires, tuning, onScore,
      columnFinishBudgetMs: 1500,
      columnSearchBudgetMs: 4000,
      onProgress: ({ step, stage, done, total }) => {
        if (stage === "Polishing columns") report("polish", 0.36 + 0.06 * Math.min(1, done / Math.max(1, total)));
        else if (stage === "Judging column routes") report("routes", 0.42 + 0.07 * Math.min(1, done / Math.max(1, total)));
        else if (step === 0) report("columns", 0.12);
        else report("search", 0.20 + 0.15 * Math.min(1, done / Math.max(1, total)));
      },
    });
    if (cards.length < 2) {
      self.postMessage({ layout: plain } satisfies ArrangeReply);
      return;
    }
    report("free", 0.50);
    const free = arrangeFreeStage({
      cards, wires, tuning, onScore,
      onProgress: ({ done, total }) => report("free", 0.50 + 0.39 * Math.min(1, done / Math.max(1, total))),
    });
    report("compare", 0.90);
    // Use the same proxy and tie order as the original arranger without a route judge.
    const prices = { ...tuning, crossing: tuning.arrangeCrossing };
    const air = makeAirTerm(cards, wires, prices.islandAir);
    const candidates = [plain, challenger, free].map((layout) => {
      const score = scoreLayoutProxy(cards, wires, new Map(layout.moves.map(({ id, position }) => [id, position])), prices, air);
      onScore();
      return { layout, score };
    });
    candidates.sort((a, b) => a.score - b.score);
    self.postMessage({ layout: candidates[0].layout } satisfies ArrangeReply);
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies ArrangeReply);
  }
};
