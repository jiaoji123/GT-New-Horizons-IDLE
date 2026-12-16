import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ORE_FINDER_WAND } from "../items/ore-finder";
import { ResourceArt } from "../items/ResourceArt";
import { BackpackItemArt } from "../inventory/BackpackItemArt";
import { resourceLabel } from "../items/types";
import type { Inventory } from "../inventory/model";
import { getInventory, setInventory } from "../inventory/store";
import { useStackDisplay } from "../inventory/useStackDisplay";
import type { LanCommand } from "../lan/protocol";
import { configureOreFinder, oreFinderSample, oreSampleTarget } from "./ore-finder";

export function OreFinderDialog({ inventory, guest }: {
  inventory: Pick<Inventory,"slots"|"held">; guest?: ((command: LanCommand, complete: (accepted: boolean) => void) => void) | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef(false);
  const sample = oreFinderSample(inventory.held);
  const display = useStackDisplay(open ? [...inventory.slots, sample ?? null] : []);

  useEffect(() => {
    const activate = (event: PointerEvent) => {
      const held = getInventory().held;
      if (event.button !== 0 || !event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
        held?.resource.id !== ORE_FINDER_WAND || !(event.target instanceof Element) ||
        !event.target.closest(".expedition-map-panel canvas, .react-flow__pane, .inventory-panel .inventory-slot, .inventory-hotbar .inventory-slot")) return;
      const modal = dialog.current;
      if (!modal || modal.open) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setMessage("");
      setOpen(true);
      modal.showModal();
    };
    window.addEventListener("pointerdown", activate, true);
    return () => window.removeEventListener("pointerdown", activate, true);
  }, []);

  useEffect(() => {
    if (open && inventory.held?.resource.id !== ORE_FINDER_WAND) dialog.current?.close();
  }, [open, inventory.held?.resource.id]);

  function changeSample(slot: number | null) {
    if (pending.current) return;
    const next = configureOreFinder(getInventory(), slot);
    if (!next) {
      setMessage("背包需要有空间收回原样本或多余魔杖。");
      return;
    }
    if (guest) {
      pending.current = true;
      guest({ type: "ore-finder-sample", slot }, (accepted) => {
        pending.current = false;
        setMessage(accepted ? "" : "样本未更新，请重试。");
      });
    } else {
      setInventory(next);
      setMessage("");
    }
  }

  return <dialog ref={dialog} className="ore-finder-dialog inventory-panel" aria-label="配置寻矿魔杖"
    onClose={() => setOpen(false)} onKeyDown={(event) => event.stopPropagation()}>
    <header><strong>配置寻矿魔杖</strong><button type="button" aria-label="关闭" onClick={() => dialog.current?.close()}><X size={18} /></button></header>
    <div className="ore-finder-sample">
      <button type="button" className="inventory-slot" disabled={!sample} onClick={() => changeSample(null)}
        aria-label={sample ? `取回${resourceLabel(display(sample.resource))}` : "空样本槽"}>
        {sample && <ResourceArt resource={display(sample.resource)} />}
      </button>
      <span>{sample ? resourceLabel(display(sample.resource)) : "从背包放入一个矿石或粗矿"}</span>
    </div>
    <div className="inventory-grid" aria-label="背包">
      {open && inventory.slots.map((stack, index) => <button key={index} type="button" className="inventory-slot"
        title={stack ? resourceLabel(display(stack.resource)) : undefined}
        disabled={!stack || stack.resource.kind !== "item" || !oreSampleTarget(stack.resource.id)}
        onClick={() => changeSample(index)}>
        {stack && <><BackpackItemArt resource={display(stack.resource)} /><span className="inventory-count">{stack.count}</span></>}
      </button>)}
    </div>
    {message && <p role="status">{message}</p>}
  </dialog>;
}
