import { LanGuestActions } from "../../lan/guest-actions";
import { powerText, useBoardDisplay } from "../../factory/board/display-settings";
import { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import { WorldNodes } from "../../factory/board/world-nodes";
import type { BoardNode } from "../../factory/board/node-types";
import type { MachineNode } from "../../factory/machines/MachineCard";
import { hasMachineBuffers } from "../../factory/machines/machine-recipes";
import { FURNACE_FUEL_SLOT } from "../../factory/machines/furnace/furnace-fuels";
import { ENERGY_SLOT } from "../../factory/energy/model";
import { blastHeatShortage } from "../../factory/energy/blast-heat";
import { useRecipeBrowser } from "../../recipes/browser/browser-state";
import type { Recipe } from "../../recipes/types";
import { resourceLabel } from "../../items/types";
import { portId, type Wire } from "../../factory/wires/model";
import { orderUses, type AssemblyStep } from "./assembler";
import { replaceMachinePattern } from "./machine-patterns";
import { MachinePatternSlots } from "./MachinePatternSlots";
import "../ui/ae.css";

export function MachineAEProgress({ id, availableHeat, tier, paused, shutdown, finishOnPause }: { id: string; availableHeat?: number; tier: number; paused?: boolean; shutdown?: boolean; finishOnPause?: boolean }) {
  const { powerUnit } = useBoardDisplay();
  const nodes = useContext(WorldNodes);
  const step = (() => {
    let queued: AssemblyStep | undefined;
    for (const node of nodes) {
      if (node.type !== "ae") continue;
      for (const order of node.data.ae.orders ?? []) {
        const running = order.graph?.steps.find(
          (value) => value.target === id && value.feed?.running,
        );
        if (running) return running;
        queued ??= order.graph?.steps.find((value) => value.target === id && value.remaining > 0);
      }
    }
    return queued;
  })();
  if (!step?.machine) return <div className="furnace-work">{shutdown ? "电量不足，已关机" : paused ? "已关闭" : "AE 样板模式 · 等待订单或开工条件"}</div>;
  const round = step.feed?.round;
  const seconds = round ? round.durationTicks / 20 : step.machine.seconds;
  return (
    <div className="furnace-work">
      <div
        className="furnace-progress"
        role="progressbar"
        aria-label="AE 加工进度"
        aria-valuemin={0}
        aria-valuemax={seconds}
        aria-valuenow={step.elapsed}
      >
        <span
          className="furnace-progress-fill"
          style={{ width: `${(step.elapsed / seconds) * 100}%` }}
        />
        <span className="furnace-progress-time">
          {step.elapsed.toFixed(1)} / {seconds.toFixed(1)} 秒
        </span>
      </div>
      {(paused || shutdown) && <span>{shutdown ? "电量不足，已关机" : finishOnPause && step.feed?.running ? "完成当前批次后关闭" : "已关闭"}</span>}
      <span>
        {resourceLabel(step.output.resource)} · 并行 {step.feed?.running ?? 0}
      </span>
      {step.machine.requiredHeat !== undefined && (
        <span>
          最低炉温 {step.machine.requiredHeat.toLocaleString()} K
          {blastHeatShortage(step.machine.requiredHeat, availableHeat) ? " · 炉温不足" : ""}
        </span>
      )}
      {!!step.machine.eut && (
        <span>
          {powerText(round?.eut ?? step.machine.eut * (step.feed?.running ?? 0), powerUnit, tier)}
          {round &&
            ` · 超频 ${round.overclocks}${round.heatOverclocks ? `（热超频 ${round.heatOverclocks}）` : ""}`}
        </span>
      )}
    </div>
  );
}

export function MachinePatternPanel({
  id,
  data,
  close,
}: {
  id: string;
  data: MachineNode["data"];
  close: () => void;
}) {
  const guest = useContext(LanGuestActions);
  const worldNodes = useContext(WorldNodes);
  const { getNode, getEdges, updateNodeData } = useReactFlow<BoardNode, Wire>();
  const { open } = useRecipeBrowser();
  const [message, setMessage] = useState("");
  const settings = data.aePatterns;
  useEffect(() => {
    if (open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, close]);
  if (!settings?.installed || open) return null;

  const setMode = (mode: "ae" | "fixed") => {
    if (guest) {
      guest({ type: "ae-machine-mode", id, mode });
      return;
    }
    const node = getNode(id);
    if (
      node?.type !== "machine" ||
      !node.data.aePatterns?.installed ||
      node.data.aePatterns.mode === mode
    )
      return;
    if (
      worldNodes.some(
        (core) => core.type === "ae" && core.data.ae.orders?.some((order) => orderUses(order, id)),
      )
    ) {
      setMessage("请等这台机器的订单完成后再切换模式");
      return;
    }
    if (mode === "ae" && node.data.furnace?.autoRecipe) {
      setMessage("请先关闭熔炉自动配方");
      return;
    }
    if (mode === "ae" && hasMachineBuffers(node.data.machineRecipe)) {
      setMessage("请等固定配方加工结束，并取空输入和输出缓存");
      return;
    }
    if (
      mode === "ae" &&
      getEdges().some(
        (edge) =>
          (edge.source === id && edge.sourceHandle !== portId("output", ENERGY_SLOT)) ||
          (edge.target === id &&
            edge.targetHandle !== portId("input", ENERGY_SLOT) &&
            edge.targetHandle !== portId("input", FURNACE_FUEL_SLOT)),
      )
    ) {
      setMessage("请先断开固定配方的材料连线");
      return;
    }
    updateNodeData(id, { aePatterns: { ...node.data.aePatterns, mode } });
    setMessage("");
  };
  const choose = (index: number, recipe: Recipe | null) => {
    if (guest) {
      guest({ type: "ae-pattern", id, slot: index, recipeId: recipe?.id ?? null });
      return;
    }
    const result = replaceMachinePattern(getNode(id), index, recipe);
    if (typeof result === "string") return result;
    updateNodeData(id, { aePatterns: result });
  };
  return createPortal(
    <div
      className="ae-overlay ui-zoom"
      data-ae-terminal=""
      onPointerDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) close();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <section className="ae-window ae-machine-patterns" role="dialog" aria-label="机器样板">
        <header>
          <strong>{data.title} · 机器样板</strong>
          <button onClick={close}>关闭</button>
        </header>
        <div className="ae-storage-tools">
          <button aria-pressed={settings.mode === "fixed"} onClick={() => setMode("fixed")}>
            固定配方
          </button>
          <button aria-pressed={settings.mode === "ae"} onClick={() => setMode("ae")}>
            AE 样板
          </button>
          <span>机器 ×{settings.copies}</span>
        </div>
        <MachinePatternSlots id={id} data={data} choose={choose} onMessage={setMessage} />
        <p>AE 模式使用核心的订单材料。电力和熔炉燃料继续由机器实际消耗。</p>
        {message && <p role="status">{message}</p>}
      </section>
    </div>,
    document.body,
  );
}
