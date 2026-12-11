import type { VRect } from "./edge-culler";
const CELL=512;
const meets=(a:VRect,b:VRect)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
const key=(x:number,y:number)=>x+","+y;
const bounds=(box:VRect)=>[Math.floor(box.x/CELL),Math.floor(box.y/CELL),Math.floor((box.x+box.w)/CELL),Math.floor((box.y+box.h)/CELL)] as const;
export class CardSpatialIndex {
  private boxes=new Map<string,VRect>();
  private cells=new Map<string,Set<string>>();
  private large=new Set<string>();
  get(id:string){return this.boxes.get(id);}
  private each(box:VRect,visit:(key:string)=>void){
    const [x0,y0,x1,y1]=bounds(box);
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)visit(key(x,y));
  }
  remove(id:string){
    const old=this.boxes.get(id);if(!old)return;
    this.boxes.delete(id);
    if(this.large.delete(id))return;
    this.each(old,k=>{const bucket=this.cells.get(k);if(bucket){bucket.delete(id);if(!bucket.size)this.cells.delete(k);}});
  }
  set(id:string,box:VRect){
    const old=this.boxes.get(id);
    if(old&&old.x===box.x&&old.y===box.y&&old.w===box.w&&old.h===box.h)return;
    this.remove(id);this.boxes.set(id,box);
    const [x0,y0,x1,y1]=bounds(box);
    if((x1-x0+1)*(y1-y0+1)>128){this.large.add(id);return;}
    this.each(box,k=>{let bucket=this.cells.get(k);if(!bucket){bucket=new Set();this.cells.set(k,bucket);}bucket.add(id);});
  }
  query(rect:VRect){
    const [x0,y0,x1,y1]=bounds(rect);
    const found=new Set<string>();
    const add=(id:string)=>{const box=this.boxes.get(id);if(box&&meets(box,rect))found.add(id);};
    if((x1-x0+1)*(y1-y0+1)>Math.max(64,this.cells.size*2))this.boxes.forEach((_,id)=>add(id));
    else {this.each(rect,k=>this.cells.get(k)?.forEach(add));this.large.forEach(add);}
    return found;
  }
}
export const growCardView=(rect:VRect,pad:number):VRect=>({x:rect.x-pad,y:rect.y-pad,w:rect.w+2*pad,h:rect.h+2*pad});
