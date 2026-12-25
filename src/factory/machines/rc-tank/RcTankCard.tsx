import { useBatchedNodeInternals } from "../../../original/virtual/batched-node-internals";
import { useContext, useEffect, useState, type CSSProperties } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { MachineSettings } from "../MachineSettings";
import type { MenuAnchor } from "../../../items/board-menu/MenuPortal";
import { CardTitle } from "../../board/CardTitle";
import { openCardActions } from "../../board/BoardContextMenu";
import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import { PortHandle } from "../../wires/PortHandle";
import { portId } from "../../wires/model";
import { loadResource } from "../useMachinePicture";
import { useDebugMode } from "../../board/debug-mode";
import { McFloatingTip, type McTipLine } from "../../../items/nei/McTip";
import { fluidSwatchColor } from "../../../original/clean/fluid-swatch";
import { resourceLabel, type IndexedResource } from "../../../items/types";
import { getInventory, setInventory, useInventorySlots } from "../../../inventory/store";
import { LanGuestActions } from "../../../lan/guest-actions";
import { ConstructionPartRow } from "../construction/ConstructionPartRow";
import type { MachineNode } from "../MachineCard";
import { buildRcTank, canonical, rcTankMaterial, tankCapacity, tankPorts, tankCells, tankQuantities, tankWithCounts, tankOutputValves, setTankFluidLock } from "./model";
import "../construction/construction.css";
import "./rc-tank.css";

function RcTankConstruction({id,data,selected}:NodeProps<MachineNode>){
  const guest=useContext(LanGuestActions);
  const debug=useDebugMode()&&!guest;
  const {getNode,updateNode}=useReactFlow<MachineNode>();
  const slots=useInventorySlots();
  const [draft,setDraft]=useState(()=>tankWithCounts(data.rcTank!,data.rcTank!.size,data.rcTank!.height,data.rcTank!.gauges.length,data.rcTank!.valves.length));
  const [message,setMessage]=useState("");
  const material=rcTankMaterial(data.machineItemId)!;
  const maxParts=tankCells(draft).filter(c=>!c.edge).length;
  const quantities=tankQuantities(draft);
  function change(size:number,height:number,gauges:number,valves:number){
    const next=tankWithCounts(draft,size,height,gauges,valves);
    setDraft(next);setMessage("");
    if(!guest){const node=getNode(id);if(node&&!node.data.rcTank?.built)updateNode(id,{data:{...node.data,rcTank:next}});}
  }
  const rows=material.ids.map((itemId,i)=>{
    const owned=slots.reduce((n,item)=>n+(item?.resource.kind==="item"&&canonical(item.resource.id)===canonical(itemId)?item.count:0),0);
    const paid=i===0?Object.entries(data.paidDevices??{}).reduce((n,[key,value])=>n+(canonical(key)===canonical(itemId)?value:0),0):0;
    return {id:itemId,label:material.name+["壁板","量计","阀门"][i],owned,remaining:Math.max(0,quantities[i]-paid)};
  });
  function submit(){
    if(guest){guest({type:"rc-tank-build",id,draft});return;}
    const node=getNode(id);if(!node)return;
    const next=buildRcTank(node,getInventory(),draft,debug);
    if(typeof next==="string"){setMessage(next);return;}
    updateNode(id,next.node);setInventory(next.inventory);
  }
  return <div className="cc-card base-empty-card construction-card rc-tank-construction-card" data-selected={selected?"":undefined}>
    <div className="cc-head card-drag"><button className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作" onClick={e=>openCardActions(id,e.currentTarget)}/><CardTitle id={id}>{data.title} · 待搭建</CardTitle></div>
    <div className="construction-body nodrag">
      <div className="railcraft-construction-options">
        <label htmlFor={id+"-size"}>底面规格</label><select id={id+"-size"} value={draft.size} onChange={e=>change(+e.target.value,draft.height,draft.gauges.length,draft.valves.length)}>{[3,5,7,9].map(n=><option key={n} value={n}>{n} × {n}</option>)}</select>
        <label htmlFor={id+"-height"}>高度</label><select id={id+"-height"} value={draft.height} onChange={e=>change(draft.size,+e.target.value,draft.gauges.length,draft.valves.length)}>{[4,5,6,7,8].map(n=><option key={n} value={n}>{n}</option>)}</select>
        <label htmlFor={id+"-gauge"}>量计数量</label><input id={id+"-gauge"} type="number" min={0} max={maxParts-draft.valves.length} value={draft.gauges.length} onChange={e=>change(draft.size,draft.height,Math.min(maxParts-draft.valves.length,+e.target.value),draft.valves.length)}/>
        <label htmlFor={id+"-valve"}>阀门数量</label><input id={id+"-valve"} type="number" min={2} max={maxParts-draft.gauges.length} value={draft.valves.length} onChange={e=>change(draft.size,draft.height,draft.gauges.length,Math.min(maxParts-draft.gauges.length,+e.target.value))}/>
        <span>流体容量</span><span>{tankCapacity(draft,data.machineItemId).toLocaleString()} L</span>
        <span>输出速率</span><span>{(tankOutputValves(draft)*1000).toLocaleString()} L/t</span>
      </div>
      <div className="construction-list">
        <div className="construction-row"><strong>所需部件</strong><span>背包 / 剩余需求</span></div>
        {rows.map(row=><ConstructionPartRow key={row.id} {...row} locked onSelect={()=>{}}/>)}
      </div>
      <div className="construction-footer">{message&&<small role="status">{message}</small>}<button type="button" disabled={!debug&&rows.some(row=>row.owned<row.remaining)} onClick={submit}>提交搭建</button></div>
    </div>
  </div>;
}

function BuiltRcTankCard({id,data,selected}:NodeProps<MachineNode>){
  const tank=data.rcTank!;
  const guest = useContext(LanGuestActions);
  const { updateNode } = useReactFlow<MachineNode>();
  const [settings, setSettings] = useState<MenuAnchor>();
  const toggleFluidLock = () => {
    const locked = !tank.lockedFluid;
    if (guest) guest({ type: "rc-tank-lock-fluid", id, locked });
    else updateNode(id, (node) => {
      const state = node.data.rcTank;
      if (!state) return node;
      const rcTank = setTankFluidLock(state, locked);
      return rcTank === state ? node : { ...node, data: { ...node.data, rcTank } };
    });
  };
  const clear = () => {
    if (guest) guest({ type: "rc-tank-clear", id });
    else updateNode(id, (node) => node.data.rcTank ? {
      ...node, data: { ...node.data, rcTank: { ...node.data.rcTank, resource: undefined, count: 0 } },
    } : node);
  };
  const art="/power-art/railcraft-reservoir.png";
  const transfer=useCardFluidSlot(id);
  const update=useBatchedNodeInternals();
  useEffect(()=>{update(id);},[id,update]);
  function rail(side:"inputs"|"outputs"){
    const dir=side==="inputs"?"input":"output";
    return <div className="cc-rail rc-tank-rail" data-side={dir}>{tankPorts(tank,side).map(key=>
      <div className="cc-row machine-recipe-picker nodrag" data-side={dir} data-port="" key={key} title={side==="inputs"?"流体输入":`流体输出 · ${(tankOutputValves(tank)*1000).toLocaleString()} L/t`} onClick={()=>transfer(side,key,false)} onContextMenu={e=>{e.preventDefault();e.stopPropagation();transfer(side,key,true);}}>
        <span className="machine-recipe-plus" aria-hidden>＋</span><PortHandle side={dir} id={portId(dir,key)}/>
      </div>)}</div>;
  }
  return <div className="cc-card base-empty-card rc-tank-card" data-node-glance-root="" data-selected={selected?"":undefined}>
    <div className="cc-head card-drag"><button className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作" onClick={e=>openCardActions(id,e.currentTarget)}/>
      <button type="button" className="cc-key nodrag" data-glyph="gear" aria-label="蓄水器设置"
        onClick={(event) => setSettings(settings ? undefined : event.currentTarget.getBoundingClientRect())} />
      <CardTitle id={id}>{data.title}</CardTitle></div>
    <div className="rc-tank-body">{rail("inputs")}<div className="cc-pic">
      <img className="cc-art" src={art} alt={data.title} draggable={false}/>
      <div>{tank.size} × {tank.size} × {tank.height}</div>
    </div>{rail("outputs")}</div>
    <RcTankCapacityBar tank={tank} itemId={data.machineItemId}/>
    {settings && <MachineSettings anchor={settings} onClose={() => setSettings(undefined)} settingsOnly
      label="蓄水器设置" pins={[]} togglePin={() => {}} controls={[{
        id: "lock-fluid", label: "锁定流体",
        control: <button type="button" className="machine-settings-action"
          disabled={!tank.lockedFluid && !tank.count} aria-pressed={!!tank.lockedFluid}
          title={tank.lockedFluid ? resourceLabel(tank.lockedFluid) : "先装入需要锁定的流体"}
          onClick={toggleFluidLock}>{tank.lockedFluid ? "解除锁定" : "锁定当前流体"}</button>,
      }, { id: "clear-fluid", label: "清空流体",
        control: <button type="button" className="machine-settings-action" onClick={clear}>清空</button> }]} />}
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} aria-hidden style={{backgroundImage:`url(${art})`}}/>
  </div>;
}
export function RcTankCapacityBar({tank,itemId}:{tank:import("./model").RcTankState;itemId?:string}) {
  const [loaded,setLoaded]=useState<IndexedResource>();
  const [hover,setHover]=useState<{x:number;y:number}>();
  useEffect(()=>{let alive=true;if(tank.resource)void loadResource("fluid",tank.resource.id).then(r=>{if(alive)setLoaded(r);},()=>{});return()=>{alive=false;};},[tank.resource?.id]);
  const resource=loaded?.id===tank.resource?.id?loaded:tank.resource;
  const capacity=tankCapacity(tank,itemId);
  const colour=resource?fluidSwatchColor(resource):"#555960";
  const stored=`${tank.count.toLocaleString()} / ${capacity.toLocaleString()} L`;
  const lines:McTipLine[]=[
    {text:"流体缓存",tone:"name"},
    {text:resource?resourceLabel(resource):"空蓄水器"},
    {text:stored},
    ...(tank.lockedFluid ? [{ text: `锁定流体 · ${resourceLabel(tank.lockedFluid)}` }] : []),
    {text:`基础输出速率 · ${(tankOutputValves(tank)*1000).toLocaleString()} L/t`},
  ];
  return (
    <div className="cc-foot cc-row energy-bar rc-tank-capacity nodrag"
      data-node-energy=""
      role="progressbar" aria-label="流体缓存" aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={tank.count}
      onPointerMove={event=>{if(event.buttons===0)setHover({x:event.clientX,y:event.clientY});}}
      onPointerLeave={()=>setHover(undefined)} onPointerDown={()=>setHover(undefined)} style={{"--fill":`calc((100% - 4px) * ${capacity?tank.count/capacity:0})`,"--tone":colour,"--cc-foot-fill":colour} as CSSProperties}>
      <span>{resource?resourceLabel(resource):"流体容量"}</span><span>{stored}</span>
      {hover&&<McFloatingTip lines={lines} x={hover.x} y={hover.y}/>}
    </div>
  );
}
export function RcTankCard(props:NodeProps<MachineNode>){
  return props.data.rcTank?.built?<BuiltRcTankCard {...props}/>:<RcTankConstruction {...props}/>;
}
