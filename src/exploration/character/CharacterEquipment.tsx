import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from "react";
import {
  Axe, Backpack, Circle, Diamond, Ear, Feather, Footprints, Gem, Hand, HardHat,
  Heart, Link, Pickaxe, RectangleHorizontal, Shield, Shirt, Sword, Scissors, Shovel, type LucideIcon,
} from "lucide-react";
import { openRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";
import { fitsEquipmentSlot, type EquipmentSlot, type Expedition } from "../world/world";
import { CharacterSkinPreview } from "./CharacterSkinPreview";
import type { Stack } from "../../inventory/model";
import { inventoryTipLines } from "../../inventory/stack-tip";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { McFloatingTip } from "../../items/nei/McTip";

const slotDragType = "application/x-fzgtnh-inventory-slot";
const armor = [
  ["helm", "头部", HardHat], ["body", "胸部", Shirt],
  ["legs", "腿部", RectangleHorizontal], ["boots", "靴子", Footprints],
  ["weapon", "主手", Sword], ["offhand", "副手", Shield],
] as const;
const accessories: readonly [string, LucideIcon, EquipmentSlot?][] = [
  ["左耳饰", Ear], ["右耳饰", Ear], ["头饰", HardHat],
  ["项链", Link, "amulet"], ["徽章", Diamond], ["腰带", RectangleHorizontal, "belt"],
  ["左手套", Hand], ["右手套", Hand], ["护符", Gem],
  ["左戒指", Circle, "ringLeft"], ["右戒指", Circle, "ringRight"], ["背饰", Backpack],
  ["胸饰", Shirt], ["盾饰", Shield], ["披风", Feather],
  ["羽翼", Feather], ["吊饰", Heart], ["通用饰品", Diamond],
];

function CharacterPortrait({ gear }: { gear: Expedition["gear"] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 24, 36);
    const paint = (color: string, x: number, y: number, width: number, height: number) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, width, height);
    };
    paint("#221f24", 4, 33, 16, 2);
    paint("#8e552e", 7, 4, 10, 9);
    paint("#d09565", 8, 6, 8, 6);
    paint("#77472f", 8, 10, 2, 2);
    paint("#33292c", 9, 8, 1, 1);
    paint("#33292c", 14, 8, 1, 1);
    paint(gear.helm ? "#8d9aa4" : "#d08a30", 7, 3, 10, 4);
    paint(gear.helm ? "#c5cfd5" : "#f1b456", 6, 6, 12, 2);
    paint(gear.body ? "#8d9aa4" : "#385467", 7, 13, 10, 10);
    paint(gear.body ? "#c5cfd5" : "#bd7437", 8, 13, 8, 5);
    paint("#49616d", 3, 14, 4, 8);
    paint("#304753", 17, 14, 4, 8);
    paint("#ba7d52", 3, 22, 4, 3);
    paint("#a46649", 17, 22, 4, 3);
    paint(gear.legs ? "#8d9aa4" : "#343d50", 7, 23, 4, 7);
    paint(gear.legs ? "#75838d" : "#2b3242", 13, 23, 4, 7);
    paint(gear.boots ? "#8796a4" : "#523b32", 6, 30, 5, 3);
    paint(gear.boots ? "#687986" : "#423029", 13, 30, 5, 3);
  }, [gear]);
  return <canvas ref={canvas} width={24} height={36} role="img" aria-label="角色装备预览" />;
}

export function CharacterEquipment({ gear, held, onSlot, onBackpackSlot }: {
  gear: Expedition["gear"]; held: Stack | null;
  onSlot: (slot: EquipmentSlot, unload: boolean) => void;
  onBackpackSlot: (slot: EquipmentSlot, index: number) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ slot: EquipmentSlot; x: number; y: number }>();
  const hoverRef = useRef(hover);
  hoverRef.current = hover;
  const browserOpen = useRecipeBrowser().open;
  const hovered = hover && gear[hover.slot];

  useEffect(() => {
    function browse(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if ((key !== "r" && key !== "u") || browserOpen || event.defaultPrevented || event.repeat ||
        event.isComposing || event.ctrlKey || event.altKey || event.metaKey || isEditableKeyboardTarget(event.target) ||
        document.querySelector('[data-mod-settings], [role="menu"], .inventory-panel:hover')) return;
      const pointer = hoverRef.current;
      const pointerTarget = pointer && document.elementFromPoint(pointer.x, pointer.y);
      const focusTarget = event.target instanceof Element ? event.target : null;
      const target = (pointerTarget?.closest("[data-expedition-equipment]") ??
        focusTarget?.closest("[data-expedition-equipment]")) as HTMLElement | null;
      if (!target || !grid.current?.contains(target)) return;
      const slot = target.dataset.expeditionEquipment as EquipmentSlot;
      const stack = gear[slot];
      if (!stack) return;
      event.preventDefault();
      event.stopPropagation();
      setHover(undefined);
      openRecipeBrowser(stack.resource, key === "r" ? "recipes" : "uses");
    }
    window.addEventListener("keydown", browse, true);
    return () => window.removeEventListener("keydown", browse, true);
  }, [browserOpen, gear]);

  function slotButton(label: string, Icon: LucideIcon, slot?: EquipmentSlot) {
    const stack = slot ? gear[slot] : undefined;
    const title = stack ? `${label} · ${resourceLabel(stack.resource)}`
      : slot ? label : `${label}（待适配）`;
    function trackPointer(event: PointerEvent<HTMLButtonElement>) {
      if (slot) setHover({ slot, x: event.clientX, y: event.clientY });
    }
    function drop(event: DragEvent<HTMLButtonElement>) {
      if (!slot || !event.dataTransfer.types.includes(slotDragType)) return;
      event.preventDefault();
      const index = event.dataTransfer.getData(slotDragType);
      if (/^\d+$/.test(index)) onBackpackSlot(slot, Number(index));
    }
    return <button key={label} className="expedition-equipment-slot" type="button"
      title={stack ? undefined : title} aria-label={title} disabled={!slot}
      data-expedition-equipment={slot}
      onPointerEnter={trackPointer} onPointerMove={trackPointer}
      onPointerLeave={() => setHover(undefined)}
      data-compatible={held && slot && fitsEquipmentSlot(slot, held) ? "" : undefined}
      onClick={() => { if (slot) onSlot(slot, false); }}
      onContextMenu={(event) => {
        if (!slot || !stack) return;
        event.preventDefault();
        onSlot(slot, true);
      }}
      onDragOver={(event) => {
        if (slot && event.dataTransfer.types.includes(slotDragType)) event.preventDefault();
      }} onDrop={drop}>
      {stack ? <ResourceArt resource={stack.resource} iconPixelSize={64} /> : <Icon size={18} aria-hidden />}
    </button>;
  }

  return <div ref={grid} className="expedition-equipment-grid">
    <div className="expedition-armor" role="group" aria-label="护甲和手持装备">
      {armor.map(([slot, name, icon]) => slotButton(name, icon, slot))}
    </div>
    <div className="expedition-character-column">
      <CharacterSkinPreview gear={gear} fallback={<CharacterPortrait gear={gear} />} />
    </div>
    <div className="expedition-tool-slots" role="group" aria-label="采集工具">
      {slotButton("镐", Pickaxe, "pickaxe")}
      {slotButton("斧", Axe, "axe")}
      {slotButton("铲子", Shovel, "shovel")}
      {slotButton("剪刀", Scissors, "shears")}
      {slotButton("备用工具 1", Hand, "spare1")}
      {slotButton("备用工具 2", Hand, "spare2")}
    </div>
    <div className="expedition-accessories" role="group" aria-label="饰品">
      {accessories.map(([name, icon, slot]) => slotButton(name, icon, slot))}
    </div>
    {(["tool", "spare3"] as const).map((slot) => {
      const stack = gear[slot];
      return stack && <button key={slot} type="button" onClick={() => onSlot(slot, true)}>
        取回旧工具 · {resourceLabel(stack.resource)}
      </button>;
    })}
    {hover && hovered && !held && !browserOpen && (
      <McFloatingTip x={hover.x} y={hover.y} lines={inventoryTipLines(hovered)} />
    )}
  </div>;
}
