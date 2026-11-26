import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
// Runtime batches may be lower than the structural limit because buffers are finite.
// Inject the actual paid parallel count into the shared pure calculator, without changing upstream.
const result = await build({metafile:true,banner:{js:"/* Derived from the original MIT-licensed planner. See original-machine-math.LICENSE and tools/sync-machine-rules.mjs. */"},entryPoints:[path.join(root,"FZGTNH-BASE/tools/machine-rules-entry.ts")],outfile:path.join(root,"FZGTNH-BASE/src/factory/energy/original-machine-math.js"),bundle:true,format:"esm",platform:"browser",target:"es2022",legalComments:"eof",plugins:[{name:"original-machine-rules",setup(b){
b.onResolve({filter:/^@\/lib\//},a=>({path:path.join(root,"src",a.path.slice(2))+".ts"}));
b.onLoad({filter:/solver[\\/]machine-effects\.ts$/},a=>({contents:fs.readFileSync(a.path,"utf8").replaceAll("\r\n", "\n").replace("return Math.min(\n    getMachineStructuralParallels(recipe, node),","if (node.runtimeParallels !== undefined) return node.runtimeParallels;\n  return Math.min(\n    getMachineStructuralParallels(recipe, node),"),loader:"ts"}));
}}]});
const data=JSON.parse(fs.readFileSync(path.join(root,"gtnh-planner-mod/src/main/resources/assets/gtnhplanner/machines/handlers.json"),"utf8"));
const records={};
for(const map of data.maps) for(const h of map.handlers??[]) for(const id of h.items??[]){
const controls=(h.controls??[]).map(key=>data.controls[key]).filter(Boolean).map(c=>({...c,tiers:c.tiers.map(t=>({...t,resource:{kind:"item",id:t.icon??"factoryflow:config/"+t.key,displayName:t.name??t.label,amount:1}}))}));
const old=records[id];
records[id]={...h,machineType:h.label,controls:undefined,items:undefined,machineConfigControls:controls.length?controls:old?.machineConfigControls};
}
const catalog=JSON.parse(fs.readFileSync(path.join(root,"FZGTNH-BASE/src/factory/energy/electric-machines.json"),"utf8"));
for(const m of catalog.machines) if(!records[m.itemId] && m.familyId.startsWith("map:")) {
 const name=m.familyId.slice(4);
 const source=data.maps.flatMap(map=>map.handlers??[]).find(h=>h.label===name);
 records[m.itemId]={...source,id:source?.id??m.familyId,label:name,machineType:name,kind:m.kind};
}
fs.writeFileSync(path.join(root,"FZGTNH-BASE/src/factory/energy/machine-rule-handlers.json"),JSON.stringify(records));

const { createHash } = await import("node:crypto");
const files=Object.keys(result.metafile.inputs).map(file=>({file,sha256:createHash("sha256").update(fs.readFileSync(path.resolve(file))).digest("hex")}));
fs.writeFileSync(path.join(root,"FZGTNH-BASE/docs/machine-rule-sources.json"),JSON.stringify({entry:"tools/machine-rules-entry.ts",adaptation:"Actual buffer-limited runtimeParallels injected into getMachineParallelMultiplier before overclocking",files},null,2));
