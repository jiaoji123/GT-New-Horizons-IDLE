import { CRAFTING_STATION_ICON } from "../../machines/crafting-station-access";
import { CLEANROOM } from "../../machines/construction/spatial";
import { CLEANROOM_ART, cleanroomCycle } from "../../machines/cleanroom";
import { LAUNCH_ART, LAUNCH_PAD, isLaunchPad } from "../../machines/rocket-launch";
import { isSteamConsumer } from "../../machines/steam-buffer";
import { SteamBufferBar } from "../../machines/SteamBufferBar";
import { memo, useEffect, useState, type CSSProperties } from "react";
import type { NodeProps } from "@xyflow/react";
import type { MachineNode } from "../../machines/MachineCard";
import type { BufferNode } from "../../wires/BufferCard";
import type { TankNode } from "../../containers/fluids/FluidBufferCard";
import { useMachineCatalog } from "../../machines/useMachineCatalog";
import { useMachinePicture, loadResource } from "../../machines/useMachinePicture";
import { isCraftingStation, machineProfile } from "../../machines/machine-recipes";
import { tunedMachineItem } from "../../energy/machine-tuning";
import { isElectricMachine } from "../../energy/model";
import { sharedRecipeDraw, productionEnergy, productionInputAmps } from "../../energy/production-power";
import { electricRoundPreview } from "../../energy/runtime";
import { sourceInputAmps, sourceInputEnergy, sourceOutputAmps, sourceOutputEnergy } from "../../energy/power-devices";
import { EnergyBar } from "../../energy/EnergyBar";
import { CAULDRON_ITEM } from "../../containers/cauldron/cauldron";
import { NASA_WORKBENCH, NASA_WORKBENCH_ART } from "../../../recipes/nasa/model";
import { VENDING_ART, VENDING_ITEM } from "../../machines/vending/vending";
import { RcTankCapacityBar } from "../../machines/rc-tank/RcTankCard";
import { ResourceArt } from "../../../items/ResourceArt";
import { formatStoredLitres } from "../../../items/fluid-amount";
import type { IndexedResource } from "../../../items/types";
import { tankCapacity } from "../../containers/fluids/tank-upgrades";
import { boilerFlowFor } from "../../power/boiler";
import { nonRecipeEnergy, nonRecipeGenerator } from "../../power/generator";
import { isSteamTurbine, steamTurbineItem } from "../../power/source-buffers";
import { getPowerStructureArt } from "../../power/structure-art";
import { railcraftBoilerArt } from "../../power/railcraft-art";
import { TWILIGHT_PORTAL_ITEM } from "../../machines/nether-portal";
import { chineseResourceName } from "../../../localization/resource-names";
import type { BoardNode } from "../node-types";
import { chestById } from "../../containers/chests/chests";
import { remainingTotal } from "../../resource-cards/veins/vein-core";
import { plantDefinition } from "../../agriculture/definitions";
import type { PlantNode } from "../../agriculture/PlantCard";
import { cropManagerDevice } from "../../agriculture/breeding/crop-manager";
import { farmPower, INDUSTRIAL_FARM_ART } from "../../agriculture/breeding/industrial-farm";
import { CONTROLLER_ART, aeStorage } from "../../../ae/storage/model";
import { ASSEMBLER_ART, assemblyLanes } from "../../../ae/crafting/assembler";
import { WATER_TANK_ART } from "../../resource-cards/water/water-core";
import { oilFluidId } from "../../resource-cards/oil/oil-core";
import { powerCapacity, type PowerBufferNode } from "../../power/PowerBufferCard";
import { PixelBolt } from "../../../items/chrome/pixel-icons";
import { constructionGlanceCount } from "../../machines/construction/construction-glance";
import { LootGlance } from "../../containers/loot/LootCard";

export const supportsMachineGlance = ({data}:NodeProps<MachineNode>) =>
  !data.awaitingDevice && !data.debugPower && (!data.rcTank || data.rcTank.built === true);
export const supportsPlantGlance = ({data}:NodeProps<PlantNode>) =>
  !data.breeding?.collapsed;
export const MachineGlance = memo(function MachineGlance(props:NodeProps<MachineNode>) {
  const {data,selected}=props;
  if (isCraftingStation(data.machineItemId)) return <SimpleFace title={data.title} selected={selected}
    art={CRAFTING_STATION_ICON} count={`×${data.aePatterns?.copies ?? 1}`} />;
  if(data.rcTank?.built) return <div className="cc-card base-empty-card rc-tank-card" data-node-glance-root="" data-selected={selected?"":undefined}>
    <div className="cc-glance" data-node-detail="glance" data-name={data.title} aria-hidden style={{backgroundImage:"url(/power-art/railcraft-reservoir.png)"}}/>
    <RcTankCapacityBar tank={data.rcTank} itemId={data.machineItemId}/>
  </div>;
  return <ProductionGlance {...props}/>;
});
const ProductionGlance = memo(function ProductionGlance({data,selected}:NodeProps<MachineNode>){
  useMachineCatalog();
  const turbine=isSteamTurbine(data);
  const sourcePower=data.nonRecipe && !boilerFlowFor(data.nonRecipe.sourceId,data.boilerFuel) ? nonRecipeGenerator(data.nonRecipe) : undefined;
  const generator=sourcePower && sourcePower.euPerTick > 0 ? sourcePower : undefined;
  const sourceEnergy=!data.pendingConstruction ? sourceInputEnergy(data) : undefined;
  const visualId=isLaunchPad(data.machineItemId)&&!data.pendingConstruction?LAUNCH_PAD:(turbine?steamTurbineItem(nonRecipeEnergy(data.nonRecipe,data.energy).tier):undefined)??tunedMachineItem(data.machineItemId,data.debugTuning?.tier);
  const profile=machineProfile(visualId);
  const picture=useMachinePicture(visualId??null);
  const cleanroom=data.machineItemId===CLEANROOM && !data.pendingConstruction;
  const art=cleanroom?CLEANROOM_ART:data.netherPortal?(data.machineItemId===TWILIGHT_PORTAL_ITEM?"/power-art/Twilight_Portal.png":"/power-art/Nether_Portal.png"):
    data.machineItemId===CAULDRON_ITEM?"/power-art/Cauldron"+(data.cauldron?"_"+data.cauldron.fluid:"")+".png":
    data.machineItemId===VENDING_ITEM?VENDING_ART:
    data.machineItemId===NASA_WORKBENCH?NASA_WORKBENCH_ART:
    isLaunchPad(data.machineItemId)&&!data.pendingConstruction?LAUNCH_ART:
    data.rcTank?"/power-art/railcraft-reservoir.png":
    turbine?picture?.iconPath:data.nonRecipe?
      (data.nonRecipe.sourceId==="railcraft-boiler"?railcraftBoilerArt(data.machineItemId,{size:"3x3x4",...data.nonRecipe.settings}):undefined)??getPowerStructureArt(data.nonRecipe.sourceId)??profile?.structureArt??picture?.iconPath:
      profile?.structureArt??picture?.iconPath;
  const title=isLaunchPad(data.machineItemId)?data.title:visualId!==data.machineItemId?profile?.label??(visualId&&chineseResourceName({kind:"item",id:visualId}))??data.title:data.title==="机器"?profile?.label??"熔炉":data.title;
  const electric=!data.nonRecipe&&isElectricMachine(data.machineItemId)&&!data.pendingConstruction;
  const copies=data.dryingRack?.length??data.aePatterns?.copies??1;
  const count=data.netherPortal?"×1":data.pendingConstruction?constructionGlanceCount(data.importedCopies):
    data.powerDevice?Math.floor(data.powerDevice.stored).toLocaleString()+" EU":`×${copies}`;
  const runtime=data.sharedRecipes?.extra.find(state=>state.processing)??(data.aePatterns?.mode==="ae"?undefined:data.machineRecipe);
  const energy=generator?sourceOutputEnergy(data):sourceEnergy??(electric?productionEnergy(data):undefined);
  const draw=cleanroom&&sourceEnergy ? cleanroomCycle(data,sourceEnergy).eut : sourceEnergy ? -(sourcePower?.euPerTick ?? 0) : electric&&data.sharedRecipes ? sharedRecipeDraw(data) : electric&&energy&&runtime?.processing ? (runtime.processing.round?.eut ?? electricRoundPreview(runtime,energy,data.machineItemId,data.blastCoilId,copies).round.eut) : null;
  return <div className="cc-card base-empty-card production-machine-card" data-node-glance-root="" data-selected={selected?"":undefined}>
    <div className="cc-glance" data-node-detail="glance" data-count={count} data-count-on-energy={!!energy||(!data.pendingConstruction&&isSteamConsumer(data.machineItemId))||undefined}
      data-name={title} data-cleanroom-art={cleanroom || undefined} aria-hidden style={art?{backgroundImage:`url(${JSON.stringify(art)})`}:undefined}/>
    {!data.pendingConstruction&&isSteamConsumer(data.machineItemId)&&<SteamBufferBar data={data} runtime={runtime}/>}
    {energy && (!generator || energy.amps !== 0) && <EnergyBar energy={energy} inputAmps={generator ? undefined : sourceEnergy ? sourceInputAmps(data, sourceEnergy) : data.debugTuning?.amps??productionInputAmps(data)} outputAmps={generator ? sourceOutputAmps(energy, generator.euPerTick * copies) : undefined} recipeDraw={generator ? undefined : draw}/>}
    {(energy||(!data.pendingConstruction&&isSteamConsumer(data.machineItemId)))&&<span className="machine-glance-count" data-node-detail="glance" aria-hidden>×{copies}</span>}
  </div>;
});
export const supportsDrawerGlance = (_props:NodeProps<BufferNode>|NodeProps<TankNode>)=>true;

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

function SimpleFace({title,selected,art,itemId,count,fluidId,energy}:{title:string;selected:boolean;art?:string;itemId?:string;count?:string;fluidId?:string;
  energy?: ReturnType<typeof farmPower>}){
  const picture=useMachinePicture(art?null:fluidId??itemId??null,fluidId?"fluid":"item");
  const image=art??picture?.iconPath;
  return <div className="cc-card base-empty-card" data-node-glance-root="" data-selected={selected||undefined}>
    <div className="cc-glance" data-node-detail="glance" data-name={title} data-count={count} data-count-on-energy={!!energy || undefined} aria-hidden
      style={image?{backgroundImage:`url(${JSON.stringify(image)})`}:undefined}>
      {fluidId && !image && <span className="cc-glance-fluid-swatch">
        <ResourceArt resource={picture ?? {id:fluidId,kind:"fluid",recipeCount:0}}/>
      </span>}
    </div>
    {energy && <>
      <EnergyBar energy={energy} capacity={energy.capacity} inputAmps={energy.amps}/>
      <span className="machine-glance-count" data-node-detail="glance" aria-hidden>{count}</span>
    </>}
  </div>;
}
// One cheap face for the remaining ordinary card families. Data is read only
// from the current node; no dialogs, inventory subscriptions or slot components.
export const SimpleCardGlance=memo(function SimpleCardGlance(props:NodeProps<BoardNode>){
  const {selected}=props;
  // NodeProps flattens the node union, but type and data came from the same node.
  const node=props as unknown as BoardNode;
  switch(node.type){
    case "chest": return <SimpleFace title={node.data.title} selected={selected} art={chestById(node.data.chestId).art} count="×1"/>;
    case "vein": return <SimpleFace title={node.data.title} selected={selected} itemId={node.data.vein.coverId} count={remainingTotal(node.data.vein).toLocaleString()}/>;
    case "plant": return <SimpleFace title={node.data.title} selected={selected} count={node.data.breeding||node.data.cropManager||node.data.industrialFarm?"×1":"∞"}
      energy={node.data.industrialFarm?.built ? farmPower(node.data.industrialFarm) : undefined}
      art={node.data.breeding?"/power-art/crop-breeding-field.png":node.data.industrialFarm?INDUSTRIAL_FARM_ART:cropManagerDevice(node.data.cropManager?.itemId)?.art}
      itemId={node.data.cropManager?.itemId??plantDefinition(node.data.plant.plantId).seedId}/>;
    case "oil": return <SimpleFace title={node.data.title} selected={selected} fluidId={oilFluidId(node.data.oil)}
      count={Math.floor(node.data.oil.remaining).toLocaleString()}/>;
    case "water":return <SimpleFace title={node.data.title} selected={selected} art={WATER_TANK_ART} count={Math.floor(node.data.water.buffer).toLocaleString()}/>;
    case "pack":return <SimpleFace title={node.data.title} selected={selected} art="/power-art/factory-pack.png" count={`${node.data.pack.machines} 台`}/>;
    case "factoryLink":return <SimpleFace title={node.data.title} selected={selected} art="/power-art/factory-pack.png" count="×1"/>;
    case "loot":return <div className="cc-card base-empty-card" data-node-glance-root="" data-selected={selected||undefined}>
      <LootGlance data={node.data}/>
    </div>;
    case "ae":{const {bytes,used,overflow}=aeStorage(node.data.ae);return <SimpleFace title={node.data.title} selected={selected} art={CONTROLLER_ART} count={(overflow?100:bytes?100*used/bytes:0).toFixed(1)+"%"}/>;}
    case "assembler":return <SimpleFace title={node.data.title} selected={selected} art={ASSEMBLER_ART} count={"×"+node.data.assembler.groups.reduce((sum,g)=>sum+assemblyLanes(g),0)}/>;
    default:return <SimpleFace title={"设备"} selected={selected}/>;
  }
});
export const PowerBufferGlance=memo(function PowerBufferGlance({data,selected}:NodeProps<PowerBufferNode>){
 const count=Math.floor(data.stored).toLocaleString();
 return <div className="cd-wrap wire-tank power-tank"><div className="cd" data-node-glance-root="" data-kind="power" data-selected={selected||undefined}>
   <div className="cd-edge" aria-hidden data-rate={count} data-zero={data.stored<=0?"":undefined}/>
   <span className="buffer-glance-count" data-node-detail="glance" data-zero={data.stored<=0?"":undefined}>{count}</span>
   <div className="cd-fill" aria-hidden><span className="tank-level" style={{height:`${Math.min(100,100*data.stored/powerCapacity(data.tier))}%`}}/><div className="cd-bar"/></div>
   <span className="cd-icon"><PixelBolt className="power-tank-bolt"/></span>
 </div></div>;
});
