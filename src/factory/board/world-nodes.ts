import { createContext, useContext, useCallback, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import type { HatchTopology } from "../machines/construction/hatch-topology";
import type { Wire } from "../wires/model";
import type { BoardNode } from "./node-types";

export const WorldNodeAccess = createContext<{
  read: () => readonly BoardNode[];
  readEdges: () => Wire[];
  apply: (updates: ReadonlyMap<string, BoardNode>) => void;
  update: (id: string, edit: (node: BoardNode, nodes: readonly BoardNode[]) => BoardNode) => void;
} | null>(null);

export const WorldNodes = createContext<readonly BoardNode[]>([]);

export const WorldHatchTopology = createContext<HatchTopology | null>(null);


// The full topology remains available for connection snapping. Machine renderers subscribe only
// to their own connected component, not to every other machine's runtime state.
type Listener=()=>void;
type Scope={members:readonly BoardNode[]; topology:HatchTopology};
function createHatchViews() {
  let scopes=new Map<string,Scope>();
  const listeners=new Map<string,Set<Listener>>();
  return {
    read:(id:string)=>scopes.get(id)?.topology??null,
    subscribe(id:string,listener:Listener) {
      let set=listeners.get(id);
      if(!set){set=new Set();listeners.set(id,set);}
      set.add(listener);
      return ()=>{set!.delete(listener);if(!set!.size)listeners.delete(id);};
    },
    publish(topology:HatchTopology,nodes:readonly BoardNode[]) {
      const next=new Map<string,Scope>(),byId=new Map(nodes.map(n=>[n.id,n]));
      const add=(ids:readonly string[],members:readonly BoardNode[])=>{
        const old=scopes.get(ids[0]);
        const same=old&&old.members.length===members.length&&members.every((n,i)=>
          n.id===old.members[i].id&&n.data===old.members[i].data&&n.board===old.members[i].board);
        let scope=old;
        if(!same||!scope){
          const byMachine=new Map(ids.flatMap(id=>{const entries=topology.byMachine.get(id);return entries?[[id,entries] as const]:[];}));
          const rows=new Map(ids.flatMap(id=>{const row=topology.rows.get(id);return row?[[id,row] as const]:[];}));
          scope={members,topology:{byMachine,rows,groups:rows.size?[topology.rows.get(ids[0])!.members]:[]}};
        }
        for(const id of ids)next.set(id,scope);
      };
      for(const group of topology.groups)add(group.map(n=>n.id),group);
      for(const id of topology.byMachine.keys()){
        const node=byId.get(id);
        if(!next.has(id)&&node)add([id],[node]);
      }
      const previous=scopes;scopes=next;
      for(const [id,set] of listeners)if(previous.get(id)!==next.get(id))for(const notify of set)notify();
    },
  };
}
const HatchViews=createContext<ReturnType<typeof createHatchViews>|null>(null);
export const WorldHatchViewsProvider=HatchViews.Provider;
export function useHatchViews(topology:HatchTopology,nodes:readonly BoardNode[]) {
  const store=useMemo(()=>{const result=createHatchViews();result.publish(topology,nodes);return result;},[]);
  useLayoutEffect(()=>store.publish(topology,nodes),[store,topology,nodes]);
  return store;
}
export function useHatchTopologyView(id:string|undefined) {
  const store=useContext(HatchViews);
  const subscribe=useCallback((listener:Listener)=>id&&store?store.subscribe(id,listener):()=>{},[id,store]);
  const read=useCallback(()=>id&&store?store.read(id):null,[id,store]);
  return useSyncExternalStore(subscribe,read);
}
