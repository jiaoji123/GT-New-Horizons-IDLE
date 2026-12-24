import specialData from "./hatch-special-data.json";
// GTNH 2.9.0 / GT5U 5.09.54.264; see docs/GTNH 2.9.0 仓室种类与容量.md.
export type HatchRole = "itemInput" | "itemOutput" | "fluidInput" | "fluidOutput" | "energy" | "dynamo" | "maintenance" | "muffler" | "special";
export type HatchDefinition = { id: string; role: HatchRole; tier: number; family: string; slots: number;
  capacity: number; exactCapacity?: string; capacityRule?: string; ratedAmps?: number; maxAmps?: number; operational?: boolean };
const tiers = ["ULV","LV","MV","HV","EV","IV","LuV","ZPM","UV","UHV","UEV","UIV","UMV","UXV","MAX"];
const volts = [8,32,128,512,2048,8192,32768,131072,524288,2097152,8388608,33554432,134217728,536870912,2147483640];
const definitions = new Map<string,HatchDefinition>();
const add = (meta: number, role: HatchRole, tier: number, family: string, slots: number, capacity: number,
  extra: Partial<HatchDefinition> = {}) => {
  const id = `gregtech:gt.blockmachines@${meta}`;
  definitions.set(id,{id,role,tier,family,slots,capacity,...extra});
};
for (let t=0;t<15;t++) {
  const v=volts[t];
  if(t<10) {
    add(70+t,"itemInput",t,"输入总线",(t+1)**2,64);
    add(80+t,"itemOutput",t,"输出总线",(t+1)**2,64);
    if(t) {
      add(30021+t,"itemInput",t,"超级输入总线",16*(t+1),64);
      add(30031+t,"itemOutput",t,"超级输出总线",16*(t+1),64);
      add(90+t,"muffler",t,"消声仓",0,0);
    }
  }
  add(t<10?50+t:[12097,12098,12099,12100,12102][t-10],"fluidInput",t,"输入仓",1,8000*2**t);
  add(t<10?60+t:[12103,12104,12105,12106,12108][t-10],"fluidOutput",t,"输出仓",1,8000*2**t);
  if(t<14) {
    add(t<10?40+t:11300+t-10,"energy",t,"能源仓",0,512+8*v,{ratedAmps:2,maxAmps:2});
    add(t<10?30+t:11290+t-10,"dynamo",t,"动力仓",0,512+2*volts[t+1],{ratedAmps:1,maxAmps:1});
  }
  if(t>=4&&t<=13) {
    add(t===4?200:710+t-5,"fluidInput",t,"四重输入仓",4,2000*2**t);
    for(const [i,a] of [4,16,64].entries()) {
      const n=t===4?9:t-5;
      add(15100+i*10+n,"energy",t,`${a}A 能源仓`,0,512+4*v*a,{ratedAmps:a,maxAmps:a+Math.floor(a/4)});
      add(15200+i*10+n,"dynamo",t,`${a}A 动力仓`,0,512+4*v*a,{ratedAmps:a,maxAmps:a});
    }
    if(t>=8) add(16030+t-8,"dynamo",t,"256A 动力仓",0,512+1024*v,{ratedAmps:256,maxAmps:256});
  }
}
for(const [i,m] of [256n,2048n,16384n,131072n,2097152n,33554431n,137438953408n,144115188075855871n].entries()) {
  const t=i+6, exact=m*64n, operational=exact<=BigInt(Number.MAX_SAFE_INTEGER);
  const details={exactCapacity:String(exact),operational};
  add(2751+i,"itemInput",t,(i<4?"压缩":"量子")+"输入总线",(t+1)**2,operational?Number(exact):0,details);
  add(2743+i,"itemOutput",t,(i<4?"压缩":"量子")+"输出总线",(t+1)**2,operational?Number(exact):0,details);
}
add(90,"maintenance",1,"维护仓",0,0);
add(15239,"dynamo",3,"4A 动力仓",0,8704,{ratedAmps:4,maxAmps:4});
add(719,"fluidInput",14,"巨型四重输入仓",4,500000000);
add(12736,"fluidInput",0,"液态空气仓",1,100000000,{operational:false});
add(12737,"fluidOutput",0,"巨型输出仓",1,100000000);
add(12799,"fluidInput",13,"巨型输入仓",1,2000000000);
add(31040,"fluidInput",0,"蒸汽仓",1,64000);
add(31046,"itemInput",0,"蒸汽输入总线",4,64);
add(31047,"itemOutput",0,"蒸汽输出总线",4,64);
for (const hatch of specialData as HatchDefinition[]) definitions.set(hatch.id,hatch);
export const hatchDefinition = (id?: string) => id ? definitions.get(id) : undefined;
export const HATCH_DEFINITIONS = [...definitions.values()];
export const hatchLabel = (h: HatchDefinition) => `${h.family}（${tiers[h.tier] ?? "专用"}）`;
export const usableHatch = (id?: string, laserOutput = false) => {
  const hatch = hatchDefinition(id);
  if (hatch?.family === "激光能源仓" || (laserOutput && hatch?.family === "激光动力仓"))
    return { ...hatch, capacity: Math.min(Number(hatch.exactCapacity), Number.MAX_SAFE_INTEGER), maxAmps: hatch.ratedAmps };
  return hatch?.operational === false ? undefined : hatch;
};

export function hatchCapacityText(id: string) {
  const h=hatchDefinition(id);
  if(!h) return "";
  if(h.role==="energy" || h.role==="dynamo") return `${h.ratedAmps} A · ${h.capacity.toLocaleString()} EU${h.maxAmps!==h.ratedAmps?" · 最大 "+h.maxAmps+" A":""}`;
  if(h.role.startsWith("fluid")) return `${h.slots}×${h.capacity.toLocaleString()} L`;
  if(h.role.startsWith("item")) return `${h.slots}格 · ${h.exactCapacity ?? h.capacity.toLocaleString()}/格`;
  return "";
}
