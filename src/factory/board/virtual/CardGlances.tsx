import { isSteamConsumer } from "../../machines/steam-buffer";
import { SteamBufferBar } from "../../machines/SteamBufferBar";
import { memo, useEffect, useState, type CSSProperties } from "react";
import type { NodeProps } from "@xyflow/react";
import type { MachineNode } from "../../machines/MachineCard";
import type { BufferNode } from "../../wires/BufferCard";
import type { TankNode } from "../../containers/fluids/FluidBufferCard";
import { useMachineCatalog } from "../../machines/useMachineCatalog";
import { useMachinePicture, loadResource } from "../../machines/useMachinePicture";
import { isManualWorkbench, machineProfile } from "../../machines/machine-recipes";
import { tunedMachineItem } from "../../energy/machine-tuning";
import { isElectricMachine } from "../../energy/model";
import { productionEnergy, productionInputAmps } from "../../energy/production-power";
import { electricRoundPreview } from "../../energy/runtime";
import { EnergyBar } from "../../energy/EnergyBar";
import { powerDeviceKind } from "../../energy/power-devices";
import { CAULDRON_ITEM } from "../../containers/cauldron/cauldron";
import { VENDING_ITEM } from "../../machines/vending/vending";
import { isDryingRack } from "../../machines/drying-rack/drying-rack";
import { smelteryKind } from "../../smeltery/model";
import { RcTankCapacityBar } from "../../machines/rc-tank/RcTankCard";
import { isSmelteryDrawerKey } from "../../smeltery/ports";
import { ResourceArt } from "../../../items/ResourceArt";
import { formatStoredLitres } from "../../../items/fluid-amount";
import type { IndexedResource } from "../../../items/types";
import { tankCapacity } from "../../containers/fluids/tank-upgrades";

export function supportsMachineGlance({data}:NodeProps<MachineNode>) {
  if (data.rcTank) return data.rcTank.built;
  const id=data.machineItemId;
  // These cards have separate UI/state/energy layouts. Leave their existing glance renderer intact.
  return !data.pendingConstruction && !data.awaitingDevice && !data.netherPortal &&
    !data.spatialBuild?.group && !data.aePatterns?.installed && !data.nonRecipe &&
    !data.debugPower && !powerDeviceKind(id) && !isManualWorkbench(id) &&
    id!==CAULDRON_ITEM && id!==VENDING_ITEM && !isDryingRack(id) && !smelteryKind(id);
}
export const MachineGlance = memo(function MachineGlance(props:NodeProps<MachineNode>) {
  const {data,selected}=props;
  if(data.rcTank?.built) return <div className="cc-card base-empty-card rc-tank-card" data-node-glance-root="" data-selected={selected?"":undefined}>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} aria-hidden style={{backgroundImage:"url(/power-art/railcraft-reservoir.png)"}}/>
    <RcTankCapacityBar tank={data.rcTank} itemId={data.machineItemId}/>
  </div>;
  return <ProductionGlance {...props}/>;
});
const ProductionGlance = memo(function ProductionGlance({data,selected}:NodeProps<MachineNode>){
  useMachineCatalog();
  const visualId=tunedMachineItem(data.machineItemId,data.debugTuning?.tier);
  const profile=machineProfile(visualId);
  const picture=useMachinePicture(visualId);
  const art=profile?.structureArt??picture?.iconPath;
  const title=visualId!==data.machineItemId?profile?.label??data.title:data.title==="机器"?profile?.label??"熔炉":data.title;
  const electric=isElectricMachine(data.machineItemId);
  const copies=data.aePatterns?.copies??1;
  const runtime=data.sharedRecipes?.extra.find(state=>state.processing)??(data.aePatterns?.mode==="ae"?undefined:data.machineRecipe);
  const energy=electric?productionEnergy(data):undefined;
  const draw=energy&&runtime?electricRoundPreview(runtime,energy,data.machineItemId,data.blastCoilId,copies).round.eut:null;
  return <div className="cc-card base-empty-card production-machine-card" data-node-glance-root="" data-selected={selected?"":undefined}>
    <div className="cc-glance" data-node-detail="glance" data-count={`×${copies}`} data-count-on-energy={electric||isSteamConsumer(data.machineItemId)||undefined}
      data-name={title} aria-hidden style={art?{backgroundImage:`url(${JSON.stringify(art)})`}:undefined}/>
    {isSteamConsumer(data.machineItemId)&&<SteamBufferBar data={data} runtime={runtime}/>}
    {energy&&<EnergyBar energy={energy} inputAmps={data.debugTuning?.amps??productionInputAmps(data)} recipeDraw={draw}/>}
    {(energy||isSteamConsumer(data.machineItemId))&&<span className="machine-glance-count" data-node-detail="glance" aria-hidden>×{copies}</span>}
  </div>;
});
export const supportsDrawerGlance = ({data}:NodeProps<BufferNode>|NodeProps<TankNode>)=>!isSmelteryDrawerKey(data.resource.id);

function DrawerFace({resource,count,unlimited,selected,fluid,capacity}:{resource:IndexedResource;count:number;unlimited?:boolean;selected:boolean;fluid:boolean;capacity?:number}){
  const shown=unlimited?"∞":fluid?formatStoredLitres(count):count.toLocaleString();
  const style={"--cd-chars":shown.length} as CSSProperties;
  const zero=!unlimited&&count<=0?"":undefined;
  return <div className={`cd-wrap ${fluid?"wire-tank":"wire-buffer"}`}>
    <div className="cd" data-node-glance-root="" data-kind={fluid?"fluid":"buffer"} data-selected={selected||undefined}>
      <div className="cd-edge" data-rate={shown} data-zero={zero} style={style} aria-hidden/>
      <span className="buffer-glance-count" data-node-detail="glance" data-zero={zero} style={style}>{shown}</span>
      <div className="cd-fill" aria-hidden>{fluid&&<span className="tank-level" style={{height:`${unlimited?100:Math.min(100,100*count/(capacity||1))}%`}}/>}<div className="cd-bar"/></div>
      <span className="cd-icon"><ResourceArt resource={resource} iconPixelSize={40}/></span>
    </div>
  </div>;
}
export const BufferGlance = memo(function BufferGlance({data,selected}:NodeProps<BufferNode>){
  const picture=useMachinePicture(data.resource.id);
  return <DrawerFace resource={picture?{...data.resource,...picture}:data.resource} count={data.count} unlimited={data.debugUnlimited} selected={selected} fluid={false}/>;
});
export const TankGlance = memo(function TankGlance({data,selected}:NodeProps<TankNode>){
  const [loaded,setLoaded]=useState<IndexedResource>();
  useEffect(()=>{let live=true;void loadResource("fluid",data.resource.id).then(r=>{if(live)setLoaded(r);},()=>{});return()=>{live=false;};},[data.resource.id]);
  const resource=loaded?.id===data.resource.id?{...data.resource,...loaded}:data.resource;
  return <DrawerFace resource={resource} count={data.count} unlimited={data.debugUnlimited} selected={selected} fluid capacity={tankCapacity(data.upgrade?.resource,data.debugUnlimited)}/>;
});
