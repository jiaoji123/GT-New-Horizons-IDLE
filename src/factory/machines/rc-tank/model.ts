import type { IndexedResource } from "../../../items/types";
import type { Inventory } from "../../../inventory/model";
import type { MachineNode } from "../MachineCard";

export const rcTankMaterials = [
  ["iron","铁质","beta",0,16000], ["steel","钢质","beta",13,32000],
  ["aluminium","铝质","zeta",0,64000], ["stainless","不锈钢","zeta",3,128000],
  ["titanium","钛质","zeta",6,256000], ["tungstensteel","钨钢","zeta",9,512000],
  ["palladium","钯质","zeta",12,1024000], ["iridium","铱质","eta",0,1536000],
  ["osmium","锇质","eta",3,2048000], ["neutronium","中子","eta",6,3072000],
].map(([key,name,family,meta,capacity]) => ({
  key: String(key), name: String(name) + "蓄水器", capacity: Number(capacity),
  ids: [0,1,2].map(i => "railcraft:machine." + family + (Number(meta)+i ? "@" + (Number(meta)+i) : "")),
}));
export type RcTankState = { size: number; height: number; gauges: string[]; valves: string[]; built: boolean; resource?: IndexedResource; count: number };
export const canonical = (id?: string) => id?.toLowerCase().replace(/@0$/, "");
export const rcTankMaterial = (id?: string) => rcTankMaterials.find(m => canonical(m.ids[0]) === canonical(id));
export const newRcTank = (): RcTankState => ({size:3,height:4,gauges:[],valves:["1,0,1"],built:false,count:0});
export function tankCells(s: RcTankState) {
  const cells: {key:string;x:number;y:number;z:number;edge:boolean}[] = [];
  for(let y=0;y<s.height;y++) for(let z=0;z<s.size;z++) for(let x=0;x<s.size;x++) {
    const faces=Number(x===0||x===s.size-1)+Number(y===0||y===s.height-1)+Number(z===0||z===s.size-1);
    if(faces) cells.push({key:[x,y,z].join(","),x,y,z,edge:faces>=2});
  }
  return cells;
}
export const tankCapacity = (s: RcTankState, id?: string) => s.size*s.size*s.height*(rcTankMaterial(id)?.capacity ?? 0);
export const tankRole = (s: RcTankState,key:string) => s.valves.includes(key)?2:s.gauges.includes(key)?1:0;
export const tankQuantities = (s: RcTankState) => [tankCells(s).length-s.gauges.length-s.valves.length,s.gauges.length,s.valves.length];
export function validRcTank(s:RcTankState,id?:string) {
  if(!s || !rcTankMaterial(id) || ![3,5,7,9].includes(s.size) || !Number.isInteger(s.height) || s.height<4 || s.height>8 ||
    !Array.isArray(s.gauges)||!Array.isArray(s.valves)||typeof s.built!=="boolean"||!Number.isInteger(s.count)||s.count<0||s.count>tankCapacity(s,id)) return false;
  const allowed=new Set(tankCells(s).filter(c=>!c.edge).map(c=>c.key)), keys=[...s.gauges,...s.valves];
  return keys.every(k=>allowed.has(k)) && new Set(keys).size===keys.length &&
    (!s.built || s.valves.some(k=>k.split(",")[1]==="0")) &&
    (!s.count || s.built && s.resource?.kind==="fluid" && typeof s.resource.id==="string");
}
export function tankPorts(s:RcTankState,side:"inputs"|"outputs") {
  return s.built ? s.valves.filter(k=>Number(k.split(",")[1]) <= (side==="inputs"?0:1)).map(k=>"rc-valve:"+k) : [];
}
export function tankRoom(node:MachineNode,r:IndexedResource) {
  const s=node.data.rcTank;
  return s?.built && r.kind==="fluid" && (!s.count || s.resource?.id===r.id) ? tankCapacity(s,node.data.machineItemId)-s.count : 0;
}
export function depositTank(node:MachineNode,r:IndexedResource,count:number):MachineNode {
  const s=node.data.rcTank!;
  return {...node,data:{...node.data,rcTank:{...s,resource:r,count:s.count+count}}};
}
export function drainTank(node:MachineNode,count:number):MachineNode {
  const s=node.data.rcTank!, remaining=s.count-count;
  return {...node,data:{...node.data,rcTank:{...s,count:remaining,resource:remaining?s.resource:undefined}}};
}
export function buildRcTank(node:MachineNode,inventory:Inventory,draft:RcTankState) {
  const m=rcTankMaterial(node.data.machineItemId);
  if(!draft || !m || !node.data.rcTank || node.data.rcTank.built || !validRcTank({...draft,built:true,count:0,resource:undefined},node.data.machineItemId)) return "结构无效：至少需要一个底层阀门";
  const slots=inventory.slots.slice(), paidParts:Record<string,number>={};
  const required=tankQuantities(draft);
  for(let role=0;role<3;role++){
    let left=required[role]-(role===0?Object.entries(node.data.paidDevices??{}).reduce((n,[id,c])=>n+(canonical(id)===canonical(m.ids[0])?c:0),0):0);
    for(let i=0;i<slots.length&&left>0;i++){
      const item=slots[i]; if(!item||item.resource.kind!=="item"||canonical(item.resource.id)!==canonical(m.ids[role])) continue;
      const used=Math.min(item.count,left); left-=used;
      paidParts[item.resource.id]=(paidParts[item.resource.id]??0)+used;
      slots[i]=used===item.count?null:{...item,count:item.count-used};
    }
    if(left>0) return "背包缺少"+["壁板","量计","阀门"][role]+" ×"+left;
  }
  return {node:{...node,data:{...node.data,paidParts,rcTank:{size:draft.size,height:draft.height,gauges:[...draft.gauges],valves:[...draft.valves],built:true,count:0}}},inventory:{...inventory,slots}};
}
