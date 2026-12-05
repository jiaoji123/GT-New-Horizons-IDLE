import { useEffect, useState } from "react";
import { PixelIcon } from "../../items/chrome/pixel-icons";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import type { SendGuestAction } from "../../lan/guest-actions";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { isRecipeBrowserOpen } from "../../recipes/browser/browser-state";
import { CharacterVitals } from "../survival/CharacterVitals";
import type { EquipmentSlot, Expedition } from "../world/world";
import { CharacterEquipment } from "./CharacterEquipment";
import { warmCharacterPreview } from "./CharacterSkinPreview";
import { changeEquipment, type EquipmentSource } from "./equipment";

const emptyGear: Expedition["gear"] = {};

export function BoardEquipment({ guest, locked }: { guest: SendGuestAction | null; locked: boolean }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const { inventory } = useInventory();
  const gear = inventory.expedition?.gear ?? emptyGear;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (locked || event.defaultPrevented || event.repeat || event.isComposing || event.shiftKey ||
        event.ctrlKey || event.metaKey || event.altKey || isEditableKeyboardTarget(event.target) ||
        isRecipeBrowserOpen() || document.querySelector('[role="dialog"], dialog[open], [data-cm]')) return;
      if (event.code !== "KeyB") return;
      event.preventDefault();
      setMessage("");
      setOpen((shown) => !shown);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked]);

  function equip(slot: EquipmentSlot, source: EquipmentSource) {
    if (guest) {
      guest({ type: "equipment-slot", slot, source }, (ok) => setMessage(ok ? "" : "无法更换这件装备。"));
      return;
    }
    const result = changeEquipment(getInventory(), slot, source);
    if (!result) return;
    if ("error" in result) setMessage(result.error);
    else {
      setInventory(result);
      setMessage("");
    }
  }

  return <div className="board-equipment">
    <button type="button" className="mb-key" data-icon data-open={open || undefined} title="装备（B）" aria-label="装备"
      aria-keyshortcuts="B" aria-expanded={open}
      onPointerEnter={() => warmCharacterPreview(gear)}
      onClick={() => { setMessage(""); setOpen(!open); }}>
      <PixelIcon name="chestplate" />
    </button>
    {open && <section className="board-equipment-panel nodrag nopan nowheel" aria-label="装备与状态">
      <header><h3>装备</h3><button type="button" aria-label="关闭装备" onClick={() => setOpen(false)}>×</button></header>
      <CharacterEquipment gear={gear} held={inventory.held}
        onSlot={(slot, unload) => equip(slot, unload ? "unload" : "hand")} onBackpackSlot={equip} />
      <h3>状态与属性</h3>
      <CharacterVitals world={inventory.expedition} barsOnly />
      {message && <p role="status">{message}</p>}
    </section>}
  </div>;
}
