import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import type { BoardNode } from "../node-types";
import type { Wire } from "../../wires/model";
import { isGroup } from "./group-model";
import { sameGeometry } from "../presentation-selectors";

type View = { nodes: readonly BoardNode[]; edges: readonly Wire[]; collapsed: boolean };
const EMPTY: View = { nodes: [], edges: [], collapsed: false };
const machineCount=(node:BoardNode)=>node.type==="machine"?
  node.data.aePatterns?.copies??node.data.importedCopies??1:node.type==="pack"?node.data.pack.machines:0;
function sameMembers(a:View,b:View) {
  return a.collapsed===b.collapsed&&a.nodes.length===b.nodes.length&&a.nodes.every((node,i)=>{
    const next=b.nodes[i];
    return a.collapsed?node.id===next.id&&node.type===next.type&&node.groupId===next.groupId&&node.data===next.data:
      sameGeometry(node,next)&&machineCount(node)===machineCount(next);
  })&&a.edges.length===b.edges.length&&a.edges.every((edge,i)=>edge===b.edges[i]);
}
function createGroupViews() {
  let views=new Map<string,View>();
  const listeners=new Map<string,Set<()=>void>>();
  return {
    read:(id:string)=>views.get(id)??EMPTY,
    subscribe(id:string,notify:()=>void){
      const set=listeners.get(id)??new Set<()=>void>();
      listeners.set(id,set);set.add(notify);
      return ()=>{set.delete(notify);if(!set.size)listeners.delete(id);};
    },
    publish(nodes:readonly BoardNode[],edges:readonly Wire[]){
      const groups=nodes.filter(isGroup),next=new Map<string,View>();
      if(groups.length){
        const children=new Map<string,BoardNode[]>(),outgoing=new Map<string,Wire[]>();
        const nodeOrder=new Map(nodes.map((node,index)=>[node.id,index]));
        const edgeOrder=new Map(edges.map((edge,index)=>[edge.id,index]));
        for(const node of nodes)if(node.groupId){
          const entries=children.get(node.groupId)??[];entries.push(node);children.set(node.groupId,entries);
        }
        for(const edge of edges){
          const entries=outgoing.get(edge.source)??[];entries.push(edge);outgoing.set(edge.source,entries);
        }
        for(const group of groups){
          const family:BoardNode[]=[group],ids=new Set([group.id]);
          for(const node of family)for(const child of children.get(node.id)??[]){
            if(ids.has(child.id))continue;ids.add(child.id);family.push(child);
          }
          family.sort((a,b)=>nodeOrder.get(a.id)!-nodeOrder.get(b.id)!);
          const scoped:View={nodes:family,collapsed:group.data.collapsed,edges:group.data.collapsed?
            family.flatMap(node=>(outgoing.get(node.id)??[]).filter(edge=>ids.has(edge.target)))
              .sort((a,b)=>edgeOrder.get(a.id)!-edgeOrder.get(b.id)!):[]};
          const old=views.get(group.id);
          next.set(group.id,old&&sameMembers(old,scoped)?old:scoped);
        }
      }
      const previous=views;views=next;
      for(const [id,set] of listeners)if(previous.get(id)!==next.get(id))for(const notify of set)notify();
    },
  };
}
export const GroupCanvas=createContext<ReturnType<typeof createGroupViews>|null>(null);
export function useGroupViews(nodes:readonly BoardNode[],edges:readonly Wire[]){
  const store=useMemo(()=>{const result=createGroupViews();result.publish(nodes,edges);return result;},[]);
  useLayoutEffect(()=>store.publish(nodes,edges),[store,nodes,edges]);
  return store;
}
export function useGroupCanvas(id:string){
  const store=useContext(GroupCanvas);
  const subscribe=useCallback((notify:()=>void)=>store?store.subscribe(id,notify):()=>{},[store,id]);
  const read=useCallback(()=>store?.read(id)??EMPTY,[store,id]);
  return useSyncExternalStore(subscribe,read);
}
