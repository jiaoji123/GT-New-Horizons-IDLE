import type { ReactFlowState } from "@xyflow/react";
import { flushSync } from "react-dom";
import { CARD_VISIBILITY_EVENT, CARD_GLANCE_ATTRIBUTE, hasOpenCardDialog } from "./OffscreenCard";
import { CardSpatialIndex, growCardView } from "./card-spatial-index";
import { applyZoomTo, releaseZoomTarget, setZoomTargets } from "./zoom-var";
import { getPublishedNodeDetailLevel, NODE_DETAIL_GLANCE } from "../node-detail";
import { isWiringConnection, onWiringConnectionChange } from "../connection-drag";
import type { BoardNode } from "../../factory/board/node-types";
import { cardLayoutKey } from "./card-layout-key";
import type { VRect } from "./edge-culler";

type Store = {getState:()=>ReactFlowState;subscribe:(listener:(state:ReactFlowState,previous:ReactFlowState)=>void)=>()=>void};
type Phase=0|1|2;
const FULL_CAP=150,SELECTED_CAP=60,BATCH=12,RELEASE_MS=250;
// Group frames and annotations have their own geometry/interaction; leave them intact.
const managed=(type:string|undefined)=>!!type&&type!=="annotation"&&type!=="group-frame";

export function installCardVisibility(pane:HTMLElement,nodes:Element,store:Store){
  const index=new CardSpatialIndex();
  const wrappers=new Map<string,HTMLElement>(), active=new Set<string>(), shown=new Set<HTMLElement>();
  const phases=new Map<string,Phase>(), releaseAt=new Map<string,number>();
  const pins=new Set<string>(), dragging=new Set<string>(), unmeasured=new Set<string>();
  const layouts=new Map<string,{data:unknown,key:string}>();
  const pendingMeasure=new Set<string>(), measuring=new Map<string,number>();
  let lastCameraMove=performance.now();
  let hover:string|undefined, focus:string|undefined;
  let dirty=true, frame=0, timer:number|undefined, disposed=false;
  const schedule=()=>{
    if(disposed)return;
    window.clearTimeout(timer);timer=undefined;
    if(!frame)frame=requestAnimationFrame(step);
  };
  const readId=(target:EventTarget|null)=>target instanceof Element?target.closest<HTMLElement>(".react-flow__node")?.dataset.id:undefined;
  const register=(element:Node)=>{
    if(!(element instanceof HTMLElement)||!element.matches(".react-flow__node"))return;
    const id=element.dataset.id;
    if(!id||!managed(store.getState().nodeLookup.get(id)?.type))return;
    wrappers.set(id,element);active.add(id);shown.add(element);phases.set(id,2);dirty=true;schedule();
  };
  const remove=(element:Node)=>{
    if(!(element instanceof HTMLElement))return;
    const id=element.dataset.id;if(!id||wrappers.get(id)!==element)return;
    wrappers.delete(id);active.delete(id);shown.delete(element);phases.delete(id);releaseAt.delete(id);
    index.remove(id);layouts.delete(id);pendingMeasure.delete(id);measuring.delete(id);pins.delete(id);dragging.delete(id);unmeasured.delete(id);releaseZoomTarget(element);
    if(hover===id)hover=undefined;if(focus===id)focus=undefined;
  };
  const syncGeometry=()=>{
    pins.clear();dragging.clear();unmeasured.clear();
    const lookup=store.getState().nodeLookup;
    for(const [id] of wrappers){
      const n=lookup.get(id);
      if(!n){index.remove(id);continue;}
      const {x,y}=n.internals.positionAbsolute;
      const w=n.measured?.width||n.width||320,h=n.measured?.height||n.height||200;
      if([x,y,w,h].every(Number.isFinite)&&w>0&&h>0)index.set(id,{x,y,w,h});else index.remove(id);
      const previous=layouts.get(id);
      if(!previous||previous.data!==n.data){
        const key=cardLayoutKey(n as unknown as BoardNode);
        if(previous&&previous.key!==key&&phases.get(id)!==2)pendingMeasure.add(id);
        layouts.set(id,{data:n.data,key});
      }
      if(n.selected)pins.add(id);
      if(n.dragging)dragging.add(id);
      if(!n.measured?.width||!n.measured?.height||!n.internals.handleBounds)unmeasured.add(id);
    }
    dirty=false;
  };
  function publish(id:string,phase:Phase,force=false){
    const el=wrappers.get(id);if(!el||!el.isConnected||(!force&&phases.get(id)===phase))return;
    if(phase!==2&&el.contains(document.activeElement)){focus=id;schedule();return;}
    phases.set(id,phase);el.toggleAttribute("data-offscreen-card",phase===0);
    el.toggleAttribute(CARD_GLANCE_ATTRIBUTE,phase===1);
    if(phase===0){active.delete(id);shown.delete(el);releaseZoomTarget(el);}
    else{active.add(id);shown.add(el);if(phase===1||getPublishedNodeDetailLevel()===NODE_DETAIL_GLANCE)applyZoomTo(el);else releaseZoomTarget(el);}
    el.dispatchEvent(new Event(CARD_VISIBILITY_EVENT));
  }
  function step(){
    frame=0;
    if(dirty)syncGeometry();
    const {transform:[tx,ty,zoom],width,height}=store.getState();
    if(!(zoom>0&&width>0&&height>0))return;
    const view:VRect={x:-tx/zoom,y:-ty/zoom,w:width/zoom,h:height/zoom};
    const onScreen=index.query(view);
    const near=index.query(growCardView(view,160/zoom));
    const keep=index.query(growCardView(view,240/zoom));
    const shell=index.query(growCardView(view,400/zoom));
    const glance=getPublishedNodeDetailLevel()===NODE_DETAIL_GLANCE;
    const cx=view.x+view.w/2,cy=view.y+view.h/2;
    const rank=(id:string)=>{const b=index.get(id);return b?Math.hypot(b.x+b.w/2-cx,b.y+b.h/2-cy):Infinity;};
    const candidates=new Set(near);
    for(const id of active)if(phases.get(id)===2&&keep.has(id))candidates.add(id);
    const full=new Set<string>();
    const priority=(id:string)=>rank(id)-(phases.get(id)===2?64/zoom:0);
    if(!glance)for(const id of [...candidates].sort((a,b)=>Number(onScreen.has(b))-Number(onScreen.has(a))||priority(a)-priority(b)).slice(0,FULL_CAP))full.add(id);
    // Pins are a bounded extra budget, except active pointer/focus and as-yet unmeasured cards.
    for(const id of [...pins].filter(id=>keep.has(id)).sort((a,b)=>rank(a)-rank(b)).slice(0,SELECTED_CAP))full.add(id);
    for(const id of dragging)if(phases.get(id)===2||keep.has(id))full.add(id);
    for(const id of unmeasured)full.add(id);
    if(hover)full.add(hover);
    if(focus)full.add(focus);
    const busy=isWiringConnection()||hasOpenCardDialog();
    const now=performance.now();
    let left=BATCH, again=false, due=Infinity;
    for(const [id,until] of measuring){
      if(until<=now && phases.get(id)===2)measuring.delete(id);
      else if(until<=now){full.add(id);due=Math.min(due,now+180);}
      else {full.add(id);due=Math.min(due,until);}
    }
    for(const id of full)pendingMeasure.delete(id);
    // A layout change while a card is hidden is measured in a bounded idle pass.
    // No production data is touched; the measured dimensions and handles remain authoritative.
    if(pendingMeasure.size){
      const idleAt=lastCameraMove+150;
      if(busy||idleAt>now)due=Math.min(due,busy?now+150:idleAt);
      else {
        let count=Math.min(4,Math.max(0,8-measuring.size));
        for(const id of pendingMeasure){
          if(count<=0)break;
          pendingMeasure.delete(id);full.add(id);measuring.set(id,now+180);
          due=Math.min(due,now+180);count--;
        }
        if(pendingMeasure.size)due=Math.min(due,now+180);
      }
    }
    // Restore the cards being interacted with, followed by nearest visible cards.
    const desired=new Set([...shell,...full]);
    const ordered=[...desired].sort((a,b)=>Number(full.has(b))-Number(full.has(a))||rank(a)-rank(b));
    for(const id of ordered){
      releaseAt.delete(id);
      const target:Phase=full.has(id)?2:1;
      const old=phases.get(id);
      const missed=target===1&&old===1&&!wrappers.get(id)?.hasAttribute("data-virtual-shell");
      if((old===target&&!missed)||old===undefined)continue;
      if(missed&&busy){due=Math.min(due,now+150);continue;}
      if(old===2&&target===1&&busy){due=Math.min(due,now+150);continue;}
      if(left<=0){again=true;continue;}
      if(measuring.has(id)&&target===2)measuring.set(id,now+180);
      publish(id,target,missed);left--;
    }
    for(const id of [...active]){
      if(desired.has(id))continue;
      if(busy){due=Math.min(due,now+150);continue;}
      let at=releaseAt.get(id);
      if(at===undefined){at=now+RELEASE_MS;releaseAt.set(id,at);}
      if(at>now){due=Math.min(due,at);continue;}
      if(left<=0){again=true;continue;}
      releaseAt.delete(id);publish(id,0);left--;
    }
    if(again&&!frame)frame=requestAnimationFrame(step);
    else if(!frame&&due<Infinity)timer=window.setTimeout(()=>{timer=undefined;schedule();},Math.max(1,due-now));
  }
  function pointer(event:PointerEvent){
    const id=readId(event.target);
    if(id===hover)return;
    hover=id;
    if(id&&wrappers.has(id)&&phases.get(id)!==2){
      // The next click must see the real slot, not a placeholder.
      flushSync(()=>publish(id,2));
    }
    schedule();
  }
  const leave=()=>{hover=undefined;schedule();};
  const focusIn=(event:FocusEvent)=>{focus=readId(event.target);schedule();};
  const focusOut=(event:FocusEvent)=>{focus=readId(event.relatedTarget);schedule();};
  nodes.childNodes.forEach(register);
  const observer=new MutationObserver(records=>{
    for(const record of records){record.removedNodes.forEach(remove);record.addedNodes.forEach(register);}
    dirty=true;schedule();
  });
  observer.observe(nodes,{childList:true});
  pane.addEventListener("pointerover",pointer);pane.addEventListener("pointerleave",leave);
  pane.addEventListener("focusin",focusIn);pane.addEventListener("focusout",focusOut);
  const wireMove=(event:PointerEvent)=>{if(!isWiringConnection())return;const el=document.elementFromPoint(event.clientX,event.clientY);const id=readId(el);if(id===hover)return;hover=id;if(id&&wrappers.has(id)&&phases.get(id)!==2)flushSync(()=>publish(id,2));schedule();};
  window.addEventListener("pointermove",wireMove,true);
  const layoutEvent=(event:Event)=>{
    const detail=(event as CustomEvent<{type:string}>).detail;
    const lookup=store.getState().nodeLookup;
    for(const id of wrappers.keys())if(lookup.get(id)?.type===detail?.type&&phases.get(id)!==2)pendingMeasure.add(id);
    schedule();
  };
  window.addEventListener("fzgtnh:virtual-layout",layoutEvent);
  const unsubscribeWire=onWiringConnectionChange(()=>schedule());
  const unsubscribe=store.subscribe((state,previous)=>{
    const camera=state.transform!==previous.transform||state.width!==previous.width||state.height!==previous.height;
    // Pure camera movement never scans the node list; measurement and node publications do.
    if(camera)lastCameraMove=performance.now();
    if(state.nodes!==previous.nodes||state.nodeLookup!==previous.nodeLookup||!camera)dirty=true;
    schedule();
  });
  setZoomTargets(()=>shown);schedule();
  return {refresh:schedule,dispose:()=>{
    disposed=true;unsubscribe();unsubscribeWire();observer.disconnect();cancelAnimationFrame(frame);window.clearTimeout(timer);
    pane.removeEventListener("pointerover",pointer);pane.removeEventListener("pointerleave",leave);
    pane.removeEventListener("focusin",focusIn);pane.removeEventListener("focusout",focusOut);
    window.removeEventListener("pointermove",wireMove,true);window.removeEventListener("fzgtnh:virtual-layout",layoutEvent);setZoomTargets(undefined);
    for(const el of wrappers.values()){el.removeAttribute("data-offscreen-card");el.removeAttribute(CARD_GLANCE_ATTRIBUTE);el.removeAttribute("data-virtual-far");el.removeAttribute("data-virtual-shell");el.dispatchEvent(new Event(CARD_VISIBILITY_EVENT));}
  }};
}
