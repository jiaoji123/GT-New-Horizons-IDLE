import { ArrowDownToLine } from "lucide-react";
import { useContext, useEffect, useState } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { getInventory, setInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import type { BoardNode } from "../../board/node-types";
import { InlineChest } from "../chests/InlineChest";
import { takeAllLootPrizes, takeLootPrize, type LootNode } from "./loot-card";
import "../chests/chest-card.css";
import "./loot-card.css";

function useLootCountdown(expiresAt: number) {
  const [now, setNow] = useState(Date.now);
  const permanent = expiresAt === Number.MAX_SAFE_INTEGER;
  useEffect(() => {
    if (permanent) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [permanent]);
  const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const countdown = permanent ? "∞" : Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
  return { permanent, remaining, countdown };
}

function LootCountdownFace({ countdown, title }: { countdown: string; title: string }) {
  return <div className="loot-glance-countdown" data-node-detail="glance">
    {countdown}
    <span className="loot-glance-name">{title}</span>
  </div>;
}

export function LootGlance({ data }: { data: LootNode["data"] }) {
  const { countdown } = useLootCountdown(data.expiresAt);
  return <LootCountdownFace countdown={countdown} title={data.title} />;
}

export function LootCard({ id, data, selected }: NodeProps<LootNode>) {
  const guest = useContext(LanGuestActions);
  const { getNode, setNodes } = useReactFlow<BoardNode>();
  const [notice, setNotice] = useState("");
  const { permanent, remaining, countdown } = useLootCountdown(data.expiresAt);
  const take = (slot?: number) => {
    setNotice("");
    if (getInventory().held && (slot === undefined || data.prizes[slot]?.resource.kind !== "fluid")) {
      if (slot === undefined) setNotice("请先放下手上的物品");
      return;
    }
    if (guest) {
      if (slot === undefined) guest({ type: "loot-take-all", id }, (accepted) => {
        if (!accepted) setNotice("未能领取全部战利品");
      });
      else guest({ type: "loot-take", id, slot });
      return;
    }
    const node = getNode(id);
    if (node?.type !== "loot" || node.data.prizes !== data.prizes) return;
    const inventory = getInventory();
    const result = slot === undefined ? takeAllLootPrizes(node, inventory) : takeLootPrize(node, inventory, slot);
    if (!result) {
      if (slot === undefined) setNotice("没有可放入背包的物品");
      else if (data.prizes[slot]?.resource.kind === "fluid") setNotice("请手持兼容的流体容器取出");
      return;
    }
    window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
    setInventory(result.inventory);
    setNodes((nodes) => nodes.flatMap((current) => {
      if (current.id !== id || current.type !== "loot") return [current];
      return result.prizes.length ? [{ ...current, data: { ...current.data, prizes: result.prizes } }] : [];
    }));
  };
  if (remaining === 0) return null;
  return <div className="cc-card base-empty-card chest-card loot-card" data-chest-inline="" data-node-glance-root=""
    data-selected={selected ? "" : undefined}>
    <div className="cc-head card-drag"><span className="cc-name">{data.title} {!permanent && <span className="loot-countdown" title="剩余时间">{countdown}</span>}</span>
      <button type="button" className="cc-key loot-take-all nodrag nopan"
        title="一键取出" aria-label="一键取出" onClick={(event) => { event.stopPropagation(); take(); }}>
        <ArrowDownToLine size={14} aria-hidden />
      </button>
    </div>
    <div className="cc-pic chest-inline-content">
      <InlineChest id={id} slots={data.prizes} onTake={take} compactCounts={data.title === "机器掉落物" || data.title === "掉落物"} />
      {notice && <span role="status">{notice}</span>}
    </div>
    <LootCountdownFace countdown={countdown} title={data.title} />
  </div>;
}
