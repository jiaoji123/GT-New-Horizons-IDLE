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
import { assembleRocket, nasaResourceMatches, nasaStack, rocketMaterialUse, rocketMaterials, rocketPageUnlocked, rocketPages,
  unlockRocketPage } from "./model";
import "../tinkers/tool-assembly.css";
import "./nasa.css";

export function NasaWorkbench({ nodeId, close }: { nodeId: string; close: () => void }) {
  const guest = useContext(LanGuestActions);
  const { inventory } = useInventory();
  const browser = useRecipeBrowser();
  const dialog = useRef<HTMLElement>(null);
  const [pageIndex, setPage] = useState(0);
  const [variant, setVariant] = useState(0);
  const [hover, setHover] = useState<{ stack: Stack; x: number; y: number }>();
  const [message, setMessage] = useState("");
  const page = rocketPageUnlocked(inventory, rocketPages[pageIndex]) ? rocketPages[pageIndex] : rocketPages[0];
  const recipe = page.recipes[variant];
  const output = nasaStack(recipe.output);
  const blueprint = inventory.held;
  const unlockPage = blueprint && rocketPages.find((entry) => entry.schematic &&
    !rocketPageUnlocked(inventory, entry) && nasaResourceMatches(blueprint.resource, entry.schematic));
  const inputs = rocketMaterials(recipe).map(nasaStack);
  const display = useStackDisplay([...inventory.slots, ...inputs, blueprint, output], hover?.stack.resource.id);
  const ready = !inventory.held && !!rocketMaterialUse(inventory, recipe);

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

  const clearFeedback = () => { setHover(undefined); setMessage(""); };
  const show = (event: PointerEvent, stack: Stack | null) =>
    setHover(stack ? { stack, x: event.clientX, y: event.clientY } : undefined);
  const art = (stack: Stack | null) => stack && <>
    <BackpackItemArt resource={display(stack.resource)} iconPixelSize={32} showBeforeFit />
    {stack.count > 1 && <small className="inventory-count">{stack.count}</small>}
  </>;
  const clickBag = (index: number, right: boolean) => {
    if (guest) guest({ type: "bag", slot: index, right });
    else setInventory((current) => clickSlot(current, index, right));
  };
  const unlock = () => {
    if (!unlockPage) return;
    const next = unlockRocketPage(getInventory(), unlockPage.pageId);
    if (!next) { setMessage("请手持尚未解锁的火箭蓝图"); return; }
    if (guest) guest({ type: "nasa-unlock", id: nodeId, pageId: unlockPage.pageId }, (ok) => {
      if (ok) clearFeedback();
    });
    else {
      setInventory(next);
      clearFeedback();
    }
  };
  const assemble = () => {
    const next = assembleRocket(getInventory(), page.pageId, variant);
    if (!next) { setMessage("请检查装配材料并空手取出火箭"); return; }
    if (guest) guest({ type: "nasa-assemble", id: nodeId, pageId: page.pageId, variant }, (ok) => {
      if (ok) clearFeedback();
    });
    else {
      setInventory(next);
      recordQuestCraft(output.resource.id, output.count);
      clearFeedback();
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
      <nav aria-label="已解锁火箭等级">
        {rocketPages.map((entry, index) => rocketPageUnlocked(inventory, entry) &&
          <button type="button" key={entry.pageId} aria-pressed={entry === page}
            onClick={() => { setPage(index); setVariant(0); clearFeedback(); }}>{entry.tier} 阶</button>)}
      </nav>
      <article className="cc-card nasa-recipe" data-recipe="" aria-label="火箭合成配方">
        <div className="cc-head">
          <strong className="cc-name">{page.tier} 阶火箭</strong>
          <div className="nasa-pages">
            <button type="button" aria-label="上一页" disabled={variant === 0}
              onClick={() => { setVariant(variant - 1); clearFeedback(); }}>‹</button>
            <span>{variant + 1} / {page.recipes.length}</span>
            <button type="button" aria-label="下一页" disabled={variant + 1 === page.recipes.length}
              onClick={() => { setVariant(variant + 1); clearFeedback(); }}>›</button>
          </div>
        </div>
        <div className="nasa-recipe-body">
          <div className="cc-rail" data-side="input">
            {inputs.map((stack) => <div className="cc-row" key={stack.resource.id} data-side="input"
              onPointerMove={(event) => show(event, stack)} onPointerLeave={() => setHover(undefined)}>
              <span className="cc-icon recipe-resource-art"><BackpackItemArt resource={display(stack.resource)} iconPixelSize={32} showBeforeFit /></span>
              <span className="cc-num">{stack.count}×</span>
              <span className="cc-pname">{resourceLabel(display(stack.resource))}</span>
            </div>)}
          </div>
          <span className="nrw-card-arrow" aria-hidden>→</span>
          <div className="cc-rail" data-side="output">
            <div className="cc-row" data-side="output" onPointerMove={(event) => show(event, output)}
              onPointerLeave={() => setHover(undefined)}>
              <span className="cc-icon recipe-resource-art"><BackpackItemArt resource={display(output.resource)} iconPixelSize={32} showBeforeFit /></span>
              <span className="cc-num">{output.count}×</span>
              <span className="cc-pname">{resourceLabel(display(output.resource))}</span>
            </div>
            <button type="button" onClick={assemble} disabled={!ready}>装配火箭</button>
          </div>
        </div>
      </article>
      {message && <div role="status">{message}</div>}
      <div className="nasa-inventory">
      <div className="inventory-grid tinkers-assembly-inventory nasa-bag" aria-label="背包">
        {inventory.slots.map((stack, index) => <button type="button" className="inventory-slot" key={index}
          data-hotbar={index >= HOTBAR_START ? "" : undefined}
          aria-label={stack ? resourceLabel(display(stack.resource)) : "空"}
          onClick={() => clickBag(index, false)} onContextMenu={() => clickBag(index, true)}
          onPointerMove={(event) => show(event, stack)} onPointerLeave={() => setHover(undefined)}>{art(stack)}</button>)}
      </div>
        <aside className="nasa-blueprint" aria-label="提交蓝图">
          <span>蓝图</span>
          <button type="button" className="inventory-slot" aria-label="提交手持蓝图"
            aria-disabled={!unlockPage} onClick={unlock}
            onPointerMove={(event) => show(event, unlockPage ? blueprint : null)}
            onPointerLeave={() => setHover(undefined)}>
            {unlockPage ? art(blueprint) : "＋"}
          </button>
          <button type="button" disabled={!unlockPage} onClick={unlock}>提交蓝图</button>
        </aside>
      </div>
    </section>
    {hover && !browser.open && <McFloatingTip x={hover.x} y={hover.y}
      lines={inventoryTipLines(hover.stack, display(hover.stack.resource))} />}
  </div>, document.body);
}
