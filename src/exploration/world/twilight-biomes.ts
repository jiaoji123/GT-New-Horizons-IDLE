/** Chunk-scale, layered Twilight terrain. Base grid 16 chunks; key grid 4×4
 * base cells, four different centres per 8×8. Edge warp is a deterministic
 * approximation of the six Minecraft zoom layers, not block-exact parity. */
import { randomAt, type Chunk } from "./world";

const common = ["187","188","181","182","180"] as const;
const rare = ["179","173","189","170"] as const;
const keys = ["176","175","172","178"] as const;
const companions = { "176":"196", "175":"185", "172":"171", "178":"177" } as const;
function keyAt(seed:number,x:number,z:number) {
  const rx=Math.floor(x/4), rz=Math.floor(z/4);
  if (x !== rx*4+1+Math.floor(randomAt(seed,rx,rz,53101)*3) ||
      z !== rz*4+1+Math.floor(randomAt(seed,rx,rz,53102)*3)) return;
  const quarter=(rx&1)*2+(rz&1);
  const offset=Math.floor(randomAt(seed,Math.floor(rx/2),Math.floor(rz/2),53103)*4);
  return keys[(quarter+offset)%4];
}
function baseAt(seed:number,x:number,z:number):string {
  const key=keyAt(seed,x,z);
  if (key) return key;
  for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    const neighbor=keyAt(seed,x+dx,z+dz);
    if(neighbor) return companions[neighbor];
  }
  const pool=randomAt(seed,x,z,53104)<1/15 ? rare : common;
  return pool[Math.floor(randomAt(seed,x,z,53105)*pool.length)];
}
function smooth(seed:number,x:number,z:number,salt:number) {
  const i=Math.floor(x/8),j=Math.floor(z/8),u=x/8-i,v=z/8-j;
  const a=u*u*(3-2*u), b=v*v*(3-2*v);
  return (randomAt(seed,i,j,salt)*(1-a)+randomAt(seed,i+1,j,salt)*a)*(1-b)+
    (randomAt(seed,i,j+1,salt)*(1-a)+randomAt(seed,i+1,j+1,salt)*a)*b;
}
function raw(seed:number,x:number,z:number) {
  return baseAt(seed,Math.floor((x+(smooth(seed,x,z,53106)-.5)*8)/16),
    Math.floor((z+(smooth(seed,x,z,53107)-.5)*8)/16));
}
const cache=new Map<string,string>();
export function twilightBiomeId(seed:number,chunk:Chunk) {
  const key=seed+":"+chunk.x+","+chunk.z;
  const hit=cache.get(key);if(hit) return hit;
  let id=raw(seed,chunk.x,chunk.z);
  const near=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,z])=>raw(seed,chunk.x+x,chunk.z+z));
  if(id==="177" && near.includes("178")) id="186";
  else if(!["178","186","176","175","172","179"].includes(id) && near.some(other=>other!==id && !["178","186","176","175","172","179"].includes(other)) &&
    smooth(seed,chunk.x,chunk.z,53108)<.72) id="184";
  if(cache.size>=65536) cache.clear();cache.set(key,id);return id;
}
