import { randomAt, chunkBiome, type Chunk, type Expedition } from "./world";
import { structureInstanceCount } from "./resource-multipliers";

const features: Record<string,readonly [string,string]> = {
  "176":["ice_tower","极光宫殿"], "196":["yeti_cave","雪人洞穴"],
  "189":["quest_grove","谜题羊林地"], "175":["hydra_lair","九头蛇巢穴"],
  "185":["labyrinth","地下迷宫"], "171":["stronghold","地精骑士要塞"],
  "172":["dark_tower","黑暗高塔"], "177":["troll_cave","巨魔洞穴"],
  "178":["final_castle","最终城堡"], "173":["mushroom_tower","蘑菇塔"],
};
const randomFeatures = [
  ["hill_small","小型空心矿山",6], ["hill_medium","中型空心矿山",3], ["hill_large","大型空心矿山",1],
  ["hedge_maze","树篱迷宫",2], ["naga_courtyard","娜迦庭院",2], ["lich_tower","巫妖塔",2],
] as const;
// Low 32 bits are sufficient for the four 2-bit offsets extracted by the
// original signed-long coordinate hash; mirror negative regions as in the source.
function center(rx:number,rz:number):Chunk {
  const h=Math.imul(rx,3129871)^Math.imul(rz,116129781);
  const n=(Math.imul(Math.imul(h,h),42317861)+Math.imul(h,7))|0;
  const dx=((n>>>12)&3)-((n>>>15)&3),dz=((n>>>18)&3)-((n>>>21)&3);
  return {x:rx*16+(rx<0?-dx:dx),z:rz*16+(rz<0?-dz:dz)};
}
function featureRoll(seed:number,x:number,z:number){
  const initial=BigInt(seed)+BigInt(x)*25117n+BigInt(z)*151121n;
  const state=((initial^0x5deece66dn)*0x5deece66dn+11n)&((1n<<48n)-1n);
  return Number(state>>44n);
}
export function twilightStructureForRegion(world:Expedition,rx:number,rz:number) {
  if(world.dimension!=="twilight") return;
  const {seed}=world;
  const x=rx*16,z=rz*16;
  const biome=chunkBiome(world,{x,z}).id;
  if(biome==="179") return; // Quest Island is disabled in this version.
  let feature=features[biome];
  if(!feature){
    const mx=Math.abs((rx+4)%8),mz=Math.abs((rz+4)%8);
    if(mx===4 && (mz===3||mz===5)) feature=["lich_tower","巫妖塔"];
    else if(mz===4 && (mx===3||mx===5)) feature=["naga_courtyard","娜迦庭院"];
    else {
      let weight=featureRoll(seed,x,z);
      const chosen=randomFeatures.find(entry=>(weight-=entry[2])<0)!;
      feature=[chosen[0],chosen[1]];
    }
  }
  const chunk=center(rx,rz);
  const remaining=structureInstanceCount(world,randomAt(seed,rx,rz,53404));
  return remaining ? {id:"twilightforest:"+feature[0],name:feature[1],chunk,remaining}:undefined;
}
export function twilightStructureAt(world:Expedition,chunk:Chunk) {
  if(world.dimension!=="twilight")return;
  const rx=Math.floor((chunk.x+8)/16),rz=Math.floor((chunk.z+8)/16);
  const location=center(rx,rz);
  return location.x===chunk.x&&location.z===chunk.z?twilightStructureForRegion(world,rx,rz):undefined;
}
