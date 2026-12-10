import { useRef } from "react";
import type { BoardNode } from "./node-types";
import { isGroup, nodeSize } from "./groups/group-model";

/**
 * A projection is deliberately read-only: the retained rows may contain old runtime data.
 * Consumers may only read the fields included in the equality function.
 */
export function useStableRows<T>(next:T[], same:(a:T,b:T)=>boolean = Object.is):T[] {
  const previous=useRef({input:next,value:next});
  if(previous.current.input===next)return previous.current.value;
  const current=previous.current.value;
  previous.current={input:next,value:current.length===next.length&&next.every((row,index)=>same(row,current[index]))?current:next};
  return previous.current.value;
}
export function sameMembership(a:BoardNode,b:BoardNode) {
  return a.id===b.id && a.type===b.type && a.board===b.board && a.groupId===b.groupId &&
    (!isGroup(a) || isGroup(b)&&a.data.collapsed===b.data.collapsed);
}
export function sameGeometry(a:BoardNode,b:BoardNode) {
  if(!sameMembership(a,b)||a.position.x!==b.position.x||a.position.y!==b.position.y)return false;
  const before=nodeSize(a),after=nodeSize(b);
  return before.width===after.width&&before.height===after.height;
}
export function samePortData(a:BoardNode,b:BoardNode) {
  return a.id===b.id&&a.type===b.type&&a.board===b.board&&a.data===b.data;
}
export function sameAERouteData(a:BoardNode,b:BoardNode) {
  if(a.id!==b.id||a.type!==b.type||a.board!==b.board)return false;
  if(a.type==="ae"&&b.type==="ae") {
    const x=a.data.ae,y=b.data.ae;
    return x.showLines===y.showLines&&x.links.length===y.links.length&&x.links.every((link,i)=>link.target===y.links[i].target);
  }
  if(a.type==="pack"&&b.type==="pack")return a.data.pack.boardId===b.data.pack.boardId;
  if(a.type==="machine"&&b.type==="machine")return a.data.machineItemId===b.data.machineItemId;
  if(a.type==="chest"&&b.type==="chest")return a.data.chestId===b.data.chestId;
  return true;
}
