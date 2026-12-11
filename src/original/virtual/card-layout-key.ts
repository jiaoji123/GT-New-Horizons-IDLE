import type { BoardNode } from "../../factory/board/node-types";
/** Keys describe layout, not quantities or progress. Offscreen geometry must
 * be measured again when actual ports/rows change, never on every production tick. */
const identities=new WeakMap<object,number>();let sequence=0;
function ref(value:object|undefined){if(!value)return 0;let id=identities.get(value);if(id===undefined){id=++sequence;identities.set(value,id);}return id;}
export function cardLayoutKey(node:BoardNode):string {
 switch(node.type){
  case "machine":{
   const d=node.data,a=d.automatic;
   return JSON.stringify([node.type,d.machineItemId,!!d.pendingConstruction,!!d.awaitingDevice,d.netherPortal,
     ref(d.installedStructure),d.spatialBuild?.group,ref(d.spatialBuild?.roles),d.spatialBuild?.height,d.aePatterns?.mode,d.aePatterns?.installed,d.aePatterns?.copies,
     a?["auto",a.inputs.length,Object.keys(a.outputs).sort()]:d.machineRecipe?.recipe.id,
     d.sharedRecipes?.extra.map(r=>r.recipe.id),d.sharedRecipes?.order,d.pinnedSettings,d.furnace?.autoRecipe,
     d.rcTank?.built,d.smeltery?.layout.drains,d.dryingRack?.length,ref(d.nonRecipe?.settings)]);
  }
  case "vein":return JSON.stringify([node.data.vein.expanded,node.data.vein.merged,node.data.vein.outputId,
    Object.keys(node.data.vein.remaining).filter(id=>node.data.vein.remaining[id]>0||node.data.vein.buffer[id]>0),node.data.vein.pinnedSettings]);
  case "plant":return JSON.stringify([node.data.plant.plantId,node.data.plant.outputId,!!node.data.breeding,!!node.data.cropManager,!!node.data.industrialFarm]);
  case "chest":return JSON.stringify([node.data.chestId,node.data.slots.length,node.data.routing?.mode,node.data.routing?.input,node.data.routing?.output]);
  case "loot":return String(node.data.prizes.length);
  case "pack":return (node.data.pack.simulation?.flows??node.data.pack.flows).map(f=>f.direction+":"+f.resourceKind+":"+f.resourceId).join("|");
  case "factoryLink":return JSON.stringify([Object.keys(node.data.inputs),Object.keys(node.data.outputs)]);
  case "buffer":case "tank":return node.data.resource.id;
  default:return node.type??"";
 }
}
