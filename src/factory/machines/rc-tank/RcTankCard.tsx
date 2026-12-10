import { useEffect, useState } from "react";
import { useUpdateNodeInternals, type NodeProps } from "@xyflow/react";
import { CardTitle } from "../../board/CardTitle";
import { openCardActions } from "../../board/BoardContextMenu";
import { OPEN_SPATIAL_CONSTRUCTION } from "../construction/spatial";
import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import { PortHandle } from "../../wires/PortHandle";
import { portId } from "../../wires/model";
import { LookupRow, type LookupHandlers } from "../../../recipes/browser/LookupRow";
import { loadResource, useMachinePicture } from "../useMachinePicture";
import { ResourceArt } from "../../../items/ResourceArt";
import type { IndexedResource } from "../../../items/types";
import type { MachineNode } from "../MachineCard";
import { rcTankMaterial, tankCapacity, tankPorts } from "./model";
import "./rc-tank.css";
const handlers: LookupHandlers={onBrowseResource:()=>{},onHoverSlot:()=>{},onChipMenu:e=>{e.preventDefault();e.stopPropagation();}};
export function RcTankCard({id,data,selected}:NodeProps<MachineNode>){
  const tank=data.rcTank!, material=rcTankMaterial(data.machineItemId)!;
  const picture=useMachinePicture(data.machineItemId ?? material.ids[0]);
  const transfer=useCardFluidSlot(id);
  const update=useUpdateNodeInternals();
  const [loaded,setLoaded]=useState<IndexedResource>();
  useEffect(()=>{let alive=true;if(tank.resource)void loadResource("fluid",tank.resource.id).then(r=>{if(alive)setLoaded(r);},()=>{});return()=>{alive=false;};},[tank.resource?.id]);
  const resource=loaded?.id===tank.resource?.id?loaded:tank.resource;
  const inputs=tankPorts(tank,"inputs"),outputs=tankPorts(tank,"outputs"),capacity=tankCapacity(tank,data.machineItemId);
  useEffect(()=>{update(id);},[id,update,inputs.join(";"),outputs.join(";")]);
  const open=()=>window.dispatchEvent(new CustomEvent(OPEN_SPATIAL_CONSTRUCTION,{detail:id}));
  function rail(side:"inputs"|"outputs",keys:string[]){
    const dir=side==="inputs"?"input":"output";
    return <div className="cc-rail rc-tank-rail nowheel" data-side={dir} onScroll={()=>update(id)}>{keys.map(key=><div className="nodrag" key={key}>
      {resource?<LookupRow side={dir} resource={{...resource,amount:1}} amount={{text:tank.count.toLocaleString(),unit:"L"}} tip={`阀门 ${key.slice(9)} · 共用缓存 ${capacity.toLocaleString()} L`} handleId={portId(dir,key)} onSlotTransfer={right=>transfer(side,key,right)} keyboardBrowseOnly handlers={handlers}/>
      :<div className="rc-tank-empty-slot" title="空阀门 · 共用流体缓存" onClick={()=>transfer(side,key,false)} onContextMenu={e=>{e.preventDefault();e.stopPropagation();transfer(side,key,true);}}>
        <PortHandle side={dir} id={portId(dir,key)}/><span>＋</span></div>}
    </div>)}</div>;
  }
  return <div className="cc-card base-empty-card rc-tank-card" data-node-glance-root="" data-selected={selected?"":undefined}>
    <div className="cc-head card-drag"><button className="cc-key nodrag" data-glyph="menu" aria-label="卡片操作" onClick={e=>openCardActions(id,e.currentTarget)}/><button className="cc-key nodrag" data-glyph="gear" aria-label="三维搭建" onClick={open}/><CardTitle id={id}>{data.title}</CardTitle></div>
    <div className="rc-tank-body">{rail("inputs",inputs)}<div className="cc-pic">
      {picture?.iconPath?<ResourceArt resource={picture}/>:<img src={"/structure-blocks/rc-"+material.key+"-wall.png"} alt={material.name} draggable={false}/>}
      <div>{tank.size} × {tank.size} × {tank.height}</div><div>{tank.count.toLocaleString()} / {capacity.toLocaleString()} L</div>
      <progress max={capacity} value={tank.count}/>{!tank.built&&<button className="nodrag" onClick={open}>三维搭建</button>}
    </div>{rail("outputs",outputs)}</div>
  </div>;
}
