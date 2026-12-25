import { useContext, useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { BackpackItemArt } from "../../inventory/BackpackItemArt";
import { clickSlot, HOTBAR_START, type Stack } from "../../inventory/model";
import { inventoryTipLines } from "../../inventory/stack-tip";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { useStackDisplay } from "../../inventory/useStackDisplay";
import { McFloatingTip } from "../../items/nei/McTip";
import { resourceLabel } from "../../items/types";
import { LanGuestActions } from "../../lan/guest-actions";
import { isEditableKeyboardTarget } from "../../original/keyboard";
import { recordQuestCraft } from "../../quests/progress";
import { openRecipeBrowser, useRecipeBrowser } from "../browser/browser-state";
import { assembleRocket, nasaResourceMatches, nasaStack, rocketMaterialUse, rocketPageUnlocked, rocketPages,
  unlockRocketPage, type RocketSelection } from "./model";
import "../tinkers/tool-assembly.css";
import "./nasa.css";

export function NasaWorkbench({ nodeId, close }: { nodeId: string; close: () => void }) {
  const guest = useContext(LanGuestActions);
  const { inventory } = useInventory();
  const browser = useRecipeBrowser();
  const dialog = useRef<HTMLElement>(null);
  const [pageIndex, setPage] = useState(0);
  const [variant, setVariant] = useState(0);
  const [selection, setSelection] = useState<RocketSelection>({});
  const [active, setActive] = useState<number>();
  const [hover, setHover] = useState<{ stack: Stack; x: number; y: number }>();
  const [message, setMessage] = useState("");
  const page = rocketPages[pageIndex];
  const recipe = page.recipes[variant];
  const unlocked = rocketPageUnlocked(inventory, page);
  const output = nasaStack(recipe.output);
  const schematic = page.schematic ? nasaStack(page.schematic) : null;
  const inputs = recipe.slots.map(([slot, ingredient]) => {
    const selected = inventory.slots[selection[slot]];
    return { slot, ingredient, stack: ingredient ? nasaStack(ingredient) : null,
      assigned: ingredient && selected && nasaResourceMatches(selected.resource, ingredient) ? selection[slot] : undefined };
  });
  const display = useStackDisplay([...inventory.slots, ...inputs.map(({ stack }) => stack), schematic, output], hover?.stack.resource.id);
  const ready = unlocked && !inventory.held && !!rocketMaterialUse(inventory, recipe, selection);

  useEffect(() => {
    if (!browser.open) dialog.current?.focus();
  }, [browser.open]);
  useEffect(() => {
    if (browser.open) return;
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key !== "escape" && isEditableKeyboardTarget(event.target)) return;
      if (key === "enter" || key === " " || key === "tab" || (key === "escape" && getInventory().held)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat || event.isComposing) return;
      if (key === "escape") close();
      if (hover && dialog.current?.matches(":hover") && (key === "r" || key === "u") &&
          !event.ctrlKey && !event.altKey && !event.metaKey) {
        setHover(undefined);
        openRecipeBrowser(hover.stack.resource, key === "r" ? "recipes" : "uses");
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [browser.open, close, hover]);

  const clearSelection = () => { setSelection({}); setActive(undefined); setHover(undefined); setMessage(""); };
  const show = (event: PointerEvent, stack: Stack | null) =>
    setHover(stack ? { stack, x: event.clientX, y: event.clientY } : undefined);
  const art = (stack: Stack | null) => stack && <>
    <BackpackItemArt resource={display(stack.resource)} iconPixelSize={32} showBeforeFit />
    {stack.count > 1 && <small className="inventory-count">{stack.count}</small>}
  </>;
  const clickBag = (index: number, right: boolean) => {
    const bag = getInventory();
    if (bag.held || !unlocked || right) {
      if (guest) guest({ type: "bag", slot: index, right });
      else setInventory((current) => clickSlot(current, index, right));
      return;
    }
    const stack = bag.slots[index];
    if (!stack) return;
    const target = active === undefined
      ? inputs.find(({ assigned, ingredient }) => assigned === undefined && ingredient && nasaResourceMatches(stack.resource, ingredient))
      : inputs.find(({ slot }) => slot === active);
    if (!target?.ingredient || !nasaResourceMatches(stack.resource, target.ingredient)) {
      setMessage("该物品与所选装配槽不匹配");
      return;
    }
    const reserved = inputs.reduce((sum, entry) =>
      sum + (entry.slot !== target.slot && entry.assigned === index ? entry.ingredient![1] : 0), 0);
    if (reserved + target.ingredient[1] > stack.count) { setMessage("这组物品剩余数量不足"); return; }
    setSelection({ ...selection, [target.slot]: index });
    setActive(undefined);
    setMessage("");
  };
  const unlock = () => {
    const next = unlockRocketPage(getInventory(), page.pageId);
    if (!next) { setMessage("请手持本阶对应图纸"); return; }
    if (guest) guest({ type: "nasa-unlock", id: nodeId, pageId: page.pageId });
    else setInventory(next);
    setMessage("");
  };
  const assemble = () => {
    const next = assembleRocket(getInventory(), page.pageId, variant, selection);
    if (!next) { setMessage("请检查装配材料并空手取出火箭"); return; }
    if (guest) guest({ type: "nasa-assemble", id: nodeId, pageId: page.pageId, variant, selection }, (ok) => {
      if (ok) clearSelection();
    });
    else {
      setInventory(next);
      recordQuestCraft(output.resource.id, output.count);
      clearSelection();
    }
  };

  return createPortal(<div className="tinkers-assembly-overlay" data-browser-open={browser.open || undefined}
    onPointerDown={(event) => {
      event.stopPropagation();
      if (event.target === event.currentTarget) event.preventDefault();
    }} onPointerUp={(event) => event.stopPropagation()}
    onMouseDown={(event) => event.stopPropagation()} onMouseUp={(event) => event.stopPropagation()}
    onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}
    onWheel={(event) => event.stopPropagation()}
    onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}>
    <section ref={dialog} className="tinkers-assembly-workspace nasa-workbench" role="dialog" aria-modal="true"
      aria-label="NASA 工作台" tabIndex={-1}
      onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()}>
      <header><strong>NASA 工作台</strong><button type="button" aria-label="关闭" onClick={close}>×</button></header>
      <nav aria-label="火箭阶数">
        {rocketPages.map((entry, index) => <button type="button" key={entry.pageId} aria-pressed={index === pageIndex}
          onClick={() => { setPage(index); setVariant(0); clearSelection(); }}>
          {entry.tier} 阶{rocketPageUnlocked(inventory, entry) ? "" : " · 未解锁"}
        </button>)}
      </nav>
      {!unlocked ? <div className="nasa-result">
        <div className="inventory-slot" onPointerMove={(event) => show(event, schematic)} onPointerLeave={() => setHover(undefined)}>
          {art(schematic)}
        </div>
        <button type="button" onClick={unlock}>提交图纸并解锁</button>
      </div> : <>
        <label>货舱变体 <select value={variant} onChange={(event) => {
          setVariant(Number(event.currentTarget.value)); clearSelection();
        }}>{page.recipes.map((entry, index) => <option value={index} key={entry.output[0]}>{index}</option>)}</select></label>
        <div className="nasa-slots" aria-label="火箭装配槽">
          {inputs.map(({ slot, stack, assigned }) => <button type="button" key={slot} className="inventory-slot"
            aria-label={stack ? `槽位 ${slot} ${resourceLabel(display(stack.resource))}` : `槽位 ${slot} 留空`}
            aria-pressed={slot === active} data-assigned={assigned !== undefined || undefined}
            onClick={() => {
              if (!stack) return;
              const next = { ...selection };
              delete next[slot];
              setSelection(next);
              setActive(slot);
            }}
            onPointerMove={(event) => show(event, stack)} onPointerLeave={() => setHover(undefined)}>
            {art(stack)}
          </button>)}
        </div>
        <div className="nasa-result">
          <button type="button" className="inventory-slot" aria-label="取出火箭" aria-disabled={!ready}
            onClick={ready ? assemble : undefined} onPointerMove={(event) => show(event, output)} onPointerLeave={() => setHover(undefined)}>
            {art(output)}
          </button>
          <button type="button" onClick={assemble} disabled={!ready}>装配火箭</button>
        </div>
      </>}
      <div role="status" className="nasa-status">{message ||
        (unlocked ? "点击背包材料分配到装配槽，点击已填槽可取消。" : "从背包拿起该阶图纸，再提交解锁。")}</div>
      <div className="inventory-grid tinkers-assembly-inventory nasa-bag" aria-label="背包">
        {inventory.slots.map((stack, index) => <button type="button" className="inventory-slot" key={index}
          data-hotbar={index >= HOTBAR_START ? "" : undefined}
          aria-label={stack ? resourceLabel(display(stack.resource)) : "空"}
          onClick={() => clickBag(index, false)} onContextMenu={() => clickBag(index, true)}
          onPointerMove={(event) => show(event, stack)} onPointerLeave={() => setHover(undefined)}>{art(stack)}</button>)}
      </div>
    </section>
    {hover && !browser.open && <McFloatingTip x={hover.x} y={hover.y}
      lines={inventoryTipLines(hover.stack, display(hover.stack.resource))} />}
  </div>, document.body);
}
