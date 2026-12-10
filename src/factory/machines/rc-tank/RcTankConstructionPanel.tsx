import { lazy, Suspense, useMemo, useState, useContext } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import "../construction/spatial.css";
import { getInventory, setInventory, useInventory } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import type { MachineNode } from "../MachineCard";
import { buildRcTank, canonical, rcTankMaterial, tankCapacity, tankCells, tankQuantities, tankRole, type RcTankState } from "./model";
import "./rc-tank.css";
const Viewport=lazy(()=>import("../construction/StructureViewport"));
const roles=["壁板","量计","阀门"];
const artRoles=["wall","gauge","valve"];
export function RcTankConstructionPanel({node,onClose}:{node:MachineNode;onClose:()=>void}) {
  const {getNode,updateNode}=useReactFlow<MachineNode>();
  const guest=useContext(LanGuestActions);
  const {inventory}=useInventory();
  const [draft,setDraft]=useState(node.data.rcTank!);
  const [selected,setSelected]=useState("");
  const [layer,setLayer]=useState(-1);
  const [message,setMessage]=useState("");
  const material=rcTankMaterial(node.data.machineItemId)!;
  const built=node.data.rcTank!.built;
  const s=built?node.data.rcTank!:draft;
  const cells=useMemo(()=>tankCells(s),[s]);
  const view=useMemo(()=>cells.filter(c=>layer<0||c.y===layer).map(c=>({...c,x:c.x-(s.size-3)/2,z:c.z-(s.size-3)/2,art:"rc-"+material.key+"-"+artRoles[tankRole(s,c.key)],installed:true})),[cells,layer,material,s]);
  const quantities=tankQuantities(s);
  const update=(next:RcTankState)=>{setDraft(next);setMessage("");if(!guest){const current=getNode(node.id);if(current&&!current.data.rcTank?.built)updateNode(node.id,{data:{...current.data,rcTank:next}});}};
  function resize(size:number,height:number){
    const next={...s,size,height};
    const allowed=new Set(tankCells(next).filter(c=>!c.edge).map(c=>c.key));
    next.gauges=s.gauges.filter(k=>allowed.has(k));
    next.valves=s.valves.filter(k=>allowed.has(k));
    if(!next.valves.some(k=>k.split(",")[1]==="0")){
      const k=[Math.floor(size/2),0,Math.floor(size/2)].join(",");
      next.gauges=next.gauges.filter(v=>v!==k);next.valves.push(k);
    }
    setSelected("");setLayer(-1);update(next);
  }
  function change(key:string,role:number){
    if(built||!cells.some(c=>c.key===key&&!c.edge))return;
    update({...s,gauges:[...s.gauges.filter(k=>k!==key),...(role===1?[key]:[])],valves:[...s.valves.filter(k=>k!==key),...(role===2?[key]:[])]});
  }
  function adjust(role:number,add:boolean){
    const candidates=cells.filter(c=>!c.edge&&tankRole(s,c.key)===(add?0:role));
    const target=add?candidates[0]:candidates.at(-1);
    if(target)change(target.key,add?role:0);
  }
  function submit(){
    if(guest){guest({type:"rc-tank-build",id:node.id,draft:s});return;}
    const current=getNode(node.id);if(!current)return;
    const next=buildRcTank(current,getInventory(),s);
    if(typeof next==="string"){setMessage(next);return;}
    updateNode(node.id,next.node);setInventory(next.inventory);setMessage("结构已成型");
  }
  const cell=cells.find(c=>c.key===selected);
  return createPortal(<div className="ae-overlay ui-zoom" onPointerDown={e=>{e.stopPropagation();if(e.target===e.currentTarget)onClose();}}>
    <section className="ae-window spatial-construction rc-tank-construction" role="dialog" aria-label="蓄水器三维搭建" onClick={e=>e.stopPropagation()} onContextMenu={e=>e.preventDefault()}>
      <header><strong>{node.data.title} · 三维搭建</strong><button onClick={onClose}>关闭</button></header>
      <div className="spatial-layout"><div className="spatial-preview">
        <Suspense fallback={<p>加载三维视图…</p>}><Viewport blocks={view} structureHeight={Math.max(s.size,s.height)} selected={selected} secondary="" onBlock={(key)=>setSelected(key)}/></Suspense>
        <div className="spatial-sliders">
          <label><span>规格 · {s.size} × {s.size}</span><input type="range" min={0} max={3} value={[3,5,7,9].indexOf(s.size)} disabled={built} onChange={e=>resize([3,5,7,9][Number(e.target.value)],s.height)}/></label>
          <label><span>高度 · {s.height}</span><input type="range" min={4} max={8} value={s.height} disabled={built} onChange={e=>resize(s.size,Number(e.target.value))}/></label>
          <label><span>层数 · {layer<0?"全部":layer+1}</span><input type="range" min={-1} max={s.height-1} value={layer} onChange={e=>{setLayer(Number(e.target.value));setSelected("");}}/></label>
        </div>
      </div><aside>
        <strong>{built?"结构已成型":"所需部件"}</strong>
        <p>容积：{tankCapacity(s,node.data.machineItemId).toLocaleString()} L</p>
        <p>输入阀门：{s.valves.filter(k=>k.split(",")[1]==="0").length} · 输出阀门：{s.valves.filter(k=>+k.split(",")[1]<=1).length}</p>
        {roles.map((name,i)=>{const id=material.ids[i],owned=inventory.slots.reduce((n,stack)=>n+(stack?.resource.kind==="item"&&canonical(stack.resource.id)===canonical(id)?stack.count:0),0);
          const paid=i===0?Object.entries(node.data.paidDevices??{}).reduce((n,[k,v])=>n+(canonical(k)===canonical(id)?v:0),0):0;
          return <div className="rc-tank-part" key={name}><img src={"/structure-blocks/rc-"+material.key+"-"+artRoles[i]+".png"} alt={name} draggable={false}/><span>{name}<br/>{built?quantities[i]:`${owned} / ${Math.max(0,quantities[i]-paid)}`}</span>
          {i>0&&!built&&<><button onClick={()=>adjust(i,false)}>−</button><button onClick={()=>adjust(i,true)}>＋</button></>}</div>;
        })}
        <p>棱边必须使用壁板；底层阀门双向，第二层仅输出，其余层不参与连线。</p>
        {cell&&<label>位置 {cell.key}<select value={tankRole(s,cell.key)} disabled={built||cell.edge} onChange={e=>change(cell.key,+e.target.value)}>{roles.map((r,i)=><option key={r} value={i}>{r}</option>)}</select></label>}
      </aside></div>
      <footer><button disabled={built||!s.valves.some(k=>k.split(",")[1]==="0")} onClick={submit}>一键提交</button></footer>
      {message&&<p role="status">{message}</p>}
    </section></div>,document.body);
}
