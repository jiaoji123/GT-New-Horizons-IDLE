import { twilightStructureAt } from "../world/twilight-structures";
import type { ResourceRule } from "./chunk-gathering";
import { randomAt, type Chunk, type Expedition } from "../world/world";

const tf="twilightforest:";
const tree=(meta:number,sapling=meta,logs=8)=>({sapling:tf+"tile.tfsapling"+(sapling?"@"+sapling:""),leaves:tf+(meta===3?"tile.darkleaves":"tile.tfleaves"+(meta?"@"+meta:"")),logs});
export const twilightTrees={
 [tf+"tile.tflog"]:tree(0,0,8), [tf+"tile.tflog@1"]:tree(1,1,24),
 [tf+"tile.tflog@2"]:tree(2,2,12), [tf+"tile.tflog@3"]:tree(3,3,12),
};
const r=(id:string,name:string,min:number,max:number,extra:Partial<ResourceRule>={}):ResourceRule=>({id,name,min,max,...extra});
const plant=(m:number,name:string,min:number,max:number,extra:Partial<ResourceRule>={})=>r(tf+"tile.tfplant@"+m,name,min,max,extra);
const oak=r("minecraft:log","橡木",16,40),birch=r("minecraft:log@2","白桦木",0,15),spruce=r("minecraft:log@1","云杉木",14,49);
const canopy=r(tf+"tile.tflog@1","苍穹树原木",0,72),tfoak=r(tf+"tile.tflog","暮色橡木",8,24);
const grass=r("minecraft:tallgrass@1","草",8,24,{tool:"shears"}),fern=r("minecraft:tallgrass@2","蕨",0,16,{tool:"shears"});
const mushroom=[r("minecraft:brown_mushroom","棕色蘑菇",2,20),r("minecraft:red_mushroom","红色蘑菇",2,20)];
const flowers=[r("minecraft:yellow_flower","蒲公英",0,12),r("minecraft:red_flower","虞美人",0,12)];
const flora=[grass,fern,plant(3,"苔藓",0,8,{tool:"shears"}),plant(5,"三叶草",0,8,{tool:"shears"}),plant(8,"暮色森林蕨类",0,7,{tool:"shears"})];
const forest=[oak,birch,canopy,...flora,...flowers];
const ground=[r("minecraft:grass","草方块",96,256,{shovel:"faster",drop:"minecraft:dirt"}),r("minecraft:dirt","泥土",160,640,{shovel:"faster"}),r("minecraft:stone","石头",512,1536,{tool:"pickaxe",drop:"minecraft:cobblestone"})];
const water=r("minecraft:water_bucket","水源",48,128,{bucket:true,action:"盛水",unit:"桶"});
const snow=r("minecraft:snow_layer","雪层",40,220,{shovel:"for-drop",drop:"minecraft:snowball"});
const stone=ground[2];
const surface:Record<string,ResourceRule[]>={
 "170":[grass,...flowers], "171":[r(tf+"tile.tflog@3","黑树原木",60,140),oak,birch],
 "172":[r(tf+"tile.tflog@3","黑树原木",48,120)], "173":[...mushroom,plant(9,"暮色森林蘑菇",3,20),oak,canopy],
 "175":[r(tf+"tile.tflog@2","红树原木",4,36),plant(11,"枯死的灌木",2,12,{tool:"shears"})],
 "176":[], "177":[spruce,fern,grass], "178":[], "179":[],
 "180":[...forest,plant(9,"暮色森林蘑菇",0,8),r(tf+"tile.tffirefly","萤火虫",0,4)],
 "181":[...forest,...mushroom], "182":[r("minecraft:log","橡木",0,28),grass,fern,...flowers],
 "184":[r("minecraft:reeds","甘蔗",0,8)], "185":[r(tf+"tile.tflog@2","红树原木",4,36),grass,fern,plant(4,"鬼臼果",1,8)],
 "186":[r(tf+"tile.tfthorns","荆棘",12,64),r(tf+"tile.tfthornrose","荆棘玫瑰",0,4)],
 "187":forest, "188":[{...oak,min:60,max:125},birch,canopy,...flora,...flowers,plant(4,"鬼臼果",0,10)],
 "189":[...forest,r("minecraft:vine","藤蔓",0,20,{tool:"shears"}),r(tf+"tile.tfleaves@3","彩虹橡树树叶",0,12,{tool:"shears"})],
 "196":[spruce,fern],
};
export function twilightGatherables(world:Expedition,chunk:Chunk,id:string,category:"surface"|"blocks"):ResourceRule[]{
 const roll=(n:number)=>randomAt(world.seed,chunk.x,chunk.z,n);
 if(category==="surface"){
   const rules=[...(surface[id]??[])];
   if(["187","188","180","181","173","189","182"].includes(id)&&roll(53501)<1/64) rules.push(tfoak);
   return rules;
 }
 const wet=["179","184","185"].includes(id);
 const rules:ResourceRule[]=id==="176"?[snow,r("minecraft:ice","冰",64,256,{tool:"pickaxe"}),stone]:
 id==="178"||id==="186"?[r(tf+"tile.tfdeadrock","风化废石",128,512,{tool:"pickaxe"}),stone]:
 wet?[stone,r("minecraft:gravel","砂砾",16,180,{shovel:"faster"}),r("minecraft:clay","黏土块",0,48,{shovel:"faster",drop:"minecraft:clay_ball",count:4}),water]:
 [...ground,...(id==="196"?[snow]:[])];
 if(!["176","179","184","178"].includes(id)){
   rules.push(plant(14,"须根",0,12,{tool:"shears"}),plant(13,"火炬浆果植物",0,8,{drop:tf+"item.torchberries"}),r(tf+"tile.tfroots","根茎",0,14,{tool:"pickaxe"}),r(tf+"tile.tfroots@1","鲜活根茎",0,3,{tool:"pickaxe",drop:tf+"item.liveroot"}));
 }
 const structure=twilightStructureAt(world,chunk);
 const hill=structure?.id==="twilightforest:hill_small"?1:structure?.id==="twilightforest:hill_medium"?2:structure?.id==="twilightforest:hill_large"?3:0;
 if(hill&&structure){
   // The source specifies 128/256/512 placement attempts and tiered chances.
   // One successful cluster is approximated by 1–4 accessible ore blocks.
   const totals=new Map<string,number>();
   const attempts=[0,128,256,512][hill];
   for(let i=0;i<attempts;i++){
     const salt=53600+i*6;
     let ore="";
     if(hill===3||hill===2&&roll(salt)<.2){
       const pick=Math.floor(roll(salt+1)*13);
       if(pick<2)ore="diamond";else if(pick<4)ore="lapis";else if(pick===4)ore="emerald";
     }
     if(!ore&&(hill>=2||roll(salt+2)<.2)){
       const pick=Math.floor(roll(salt+3)*6);
       if(pick===0)ore="gold";else if(pick<3)ore="redstone";
     }
     if(!ore){const pick=Math.floor(roll(salt+4)*5);ore=pick<2?"iron":pick<4?"coal":"glowstone";}
     totals.set(ore,(totals.get(ore)??0)+1+Math.floor(roll(salt+5)*4));
   }
   const definitions:Record<string,[string,string,number,string?,number?]>={
      diamond:["minecraft:diamond_ore","空心矿山 · 钻石矿石",2,"minecraft:diamond"],
      lapis:["minecraft:lapis_ore","空心矿山 · 青金石矿石",1,"minecraft:dye@4",4],
      emerald:["minecraft:emerald_ore","空心矿山 · 绿宝石矿石",2,"minecraft:emerald"],
      gold:["minecraft:gold_ore","空心矿山 · 金矿石",2],
      redstone:["minecraft:redstone_ore","空心矿山 · 红石矿石",2,"minecraft:redstone",4],
      iron:["minecraft:iron_ore","空心矿山 · 铁矿石",1],
      coal:["minecraft:coal_ore","空心矿山 · 煤矿石",0,"minecraft:coal"],
      glowstone:["minecraft:glowstone","空心矿山 · 荧石",0,"minecraft:glowstone_dust",4],
   };
   for(const [ore,total] of totals){const [id,name,tier,drop,count]=definitions[ore];const amount=total*structure.remaining;
     rules.push(r(id,name,amount,amount,{tool:"pickaxe",tier,drop,count}));}
 }
 if(id==="175")rules.push(r("minecraft:lava_bucket","岩浆",4,12,{bucket:true,action:"装岩浆",unit:"桶"}));
 return rules;
}
