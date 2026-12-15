import { CleanroomDimensions } from "./construction/CleanroomDimensions";
import { replacementController } from "./construction/retired-controllers";
import { BlueprintPorts } from "./BlueprintPorts";
import { ModPick } from "../../items/chrome/ModPick";
import { moltenCapacity, smelteryChoices, smelteryComponentLimit, smelteryKind, smelteryLayout, slotCount } from "../smeltery/model";
import { railcraftFirebox, railcraftLayout, RAILCRAFT_BOILER_SIZES, RAILCRAFT_PRESSURES } from "../power/railcraft-structure";
import { useDebugMode } from "../board/debug-mode";
import { useContext, useMemo, useRef, useState } from "react";
import { useReactFlow, useStore, type NodeProps } from "@xyflow/react";
import { openCardActions } from "../board/BoardContextMenu";
import { CardTitle } from "../board/CardTitle";
import { getInventory, setInventory, useInventorySlots } from "../../inventory/store";
import { LanGuestActions } from "../../lan/guest-actions";
import { buildMachine } from "./construction/construction-actions";
import { CLEANROOM, applySpatialAction, MACERATION_ARRAY, MACERATION_UPGRADE, spatialStructureLevels, defaultSpatialStructureTier, spatialStructureControlLabel, spatialStructureValueLabel, BRICKED_FURNACE, NANO_FORGE, nanoCatalyst, OPEN_SPATIAL_CONSTRUCTION, spatialOverlap, spatialQuantityControls, spatialSnapshot, spatialTierChoices, structureCells, supportsSpatialBuild, type SpatialAction, type StructureCell } from "./construction/spatial";
import {
  quantityParts, adjustableQuantity, quantityChange, type ConstructionQuantities, hasSteamStructureTier, steamStructureTier,
  constructionStock,
  resolveConstructionPart,
  submittedPartCount,
} from "./construction/construction";
import type { MachineNode } from "./MachineCard";
import type { BoardNode } from "../board/node-types";
import { WATER_TANK_ART, WATER_TANK_WALL_ITEM } from "../resource-cards/water/water-core";
import { useMachinePicture } from "./useMachinePicture";
import { ConstructionPartRow } from "./construction/ConstructionPartRow";
import { constructionGlanceCount } from "./construction/construction-glance";
import "./construction/construction.css";

export function ConstructionCard({ id, data, selected }: NodeProps<MachineNode>) {
  const guest = useContext(LanGuestActions);
  const { getNode, getNodes, updateNode, setNodes } = useReactFlow<BoardNode>();
  const slots = useInventorySlots();
  const [message, setMessage] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const submitted = useRef(false);
  const [busy, setBusy] = useState(false);
  const copies = data.importedCopies ?? 1;
  const railcraft = !!railcraftFirebox(data.machineItemId);
  const locked = data.pendingConstruction !== true;
  const steamTier=data.spatialBuild?.steamTier??steamStructureTier(data.machineItemId,data.pendingConstruction,data.installedStructure)??(choices.structureTier==="2"?2:1);
  const tierChoices:Record<string,string>=spatialTierChoices(data.machineItemId, { steamTier, structureTier: data.spatialBuild?.structureTier });
  const structure = railcraft ? railcraftLayout(locked ? data.nonRecipe?.settings : choices) : undefined;
  const smeltery = smelteryKind(data.machineItemId) === "furnace"
    ? data.smeltery?.layout ?? smelteryLayout(choices) : undefined;
  const [draftQuantities,setDraftQuantities]=useState<ConstructionQuantities>();
  const quantities=data.constructionQuantities??draftQuantities;
  const parts = quantityParts(data.machineItemId, copies, smeltery ? smelteryChoices(smeltery) : structure && {
    size: structure.size.key, pressure: structure.pressure.key,
  }, quantities);
  const useSpatialList = copies === 1 && supportsSpatialBuild(data.machineItemId) &&
    (data.machineItemId !== BRICKED_FURNACE || !!data.spatialBuild);
  // Neighbor changes only invalidate grouped pending lists, never every
  // construction card when unrelated machines transport resources.
  const groupGeometry = useStore(state => data.spatialBuild?.group ?
    (state.nodes as BoardNode[]).flatMap(node => node.type==="machine" && node.data.spatialBuild?.group===data.spatialBuild?.group
      ? [{id:node.id,build:node.data.spatialBuild,pending:!!node.data.pendingConstruction}] : []) : [],
    (a,b)=>a.length===b.length && a.every((entry,i)=>entry.id===b[i].id && entry.build===b[i].build && entry.pending===b[i].pending));
  const plan = useMemo(() => {
    if (!useSpatialList) return;
    const node = getNode(id);
    if (node?.type !== "machine") return;
    const state = spatialSnapshot(node), layout = structureCells(data.machineItemId,state);
    const overlap = spatialOverlap(node,state,state.group ? getNodes() : [], choices[parts?.[1]?.id ?? ""]);
    const cells = { ...state.cells, ...overlap.shared };
    const controls = spatialQuantityControls(data.machineItemId,layout,overlap.shared);
    return { state,layout,overlap,cells,controls };
  }, [useSpatialList,id,data,choices,parts,getNode,getNodes,groupGeometry]);
  const rows = parts?.map((part, role) => {
    if (!plan) {
      const resolved = resolveConstructionPart(part,data.pendingConstruction,tierChoices[part.id]??choices[part.id]);
      const adjustable=copies===1 && adjustableQuantity(data.machineItemId,part.id);
      return {key:part.id,role,part:resolved,remaining:resolved.count-submittedPartCount(data.pendingConstruction,resolved.id),
        add:undefined,remove:undefined,adjustable};
    }
    const matching = plan.layout.filter(cell=>cell.part===role);
    const installed = matching.map(cell=>plan.cells[cell.key]).find(Boolean);
    const resolved = resolveConstructionPart({...part,count:matching.length},true,installed ?? tierChoices[part.id] ?? choices[part.id]);
    const adjustable = plan.controls.adjustable(role);
    return {key:part.id,role,part:{...resolved,locked:!!installed},
      remaining:matching.filter(cell=>!plan.cells[cell.key]).length,adjustable,
      add:adjustable ? plan.controls.targetFor(role,true) : undefined,
      remove:adjustable ? plan.controls.targetFor(role,false) : undefined};
  }).filter(({part,adjustable})=>part.count>0 || adjustable);
  const debug = useDebugMode() && !guest;
  const conflict = !!plan && (!!plan.overlap.blocked.size || plan.overlap.cavityConflict);
  const sharedUnsubmitted = !!plan && Object.keys(plan.overlap.shared).some(key=>!plan.state.cells[key]);
  const canSubmit = !busy && !conflict && ((debug && !!rows?.length) || sharedUnsubmitted || rows?.some(
    ({ part,remaining }) => remaining > 0 && constructionStock({slots},part.id) > 0,
  ));
  const applySpatial = (action:SpatialAction) => {
    if (busy) return;
    const current = getNode(id);
    if (current?.type !== "machine" || !current.data.pendingConstruction) return;
    if (guest) {
      setBusy(true);
      guest({type:"spatial-construction",id,action},ok=>{setBusy(false);setMessage(ok?"":"无法提交此操作");});
      return;
    }
    const next = applySpatialAction(current,getNodes(),getInventory(),action,debug);
    if (typeof next === "string") {setMessage(next);return;}
    setNodes(nodes=>nodes.map(node=>next.nodes.find(entry=>entry.id===node.id)??node));
    setInventory(next.inventory);
    setMessage("");
  };
  const changeQuantity = (cell:StructureCell,role:number) => {
    const item = rows?.find(row=>row.role===role)?.part ?? parts?.[role];
    if (!item) return;
    const requiredItem = spatialTierChoices(data.machineItemId, plan?.state)[parts?.[role]?.id ?? ""];
    applySpatial({ kind: "change-site", key: cell.key, part: role, itemId: requiredItem ?? item.id });
  };
  const picture = useMachinePicture(data.machineItemId);
  const picturePath = data.machineItemId === WATER_TANK_WALL_ITEM ? WATER_TANK_ART : picture?.iconPath;
  const finish = () => {
    const current = getNode(id);
    if (submitted.current || current?.type !== "machine" || !current.data.pendingConstruction) return;
    if (plan) {
      applySpatial({kind:"fill",choices:Object.fromEntries((rows??[]).map(({key,part})=>[key,part.id]))});
      return;
    }
    const submissionChoices={...choices,...tierChoices,structureTier:String(steamTier),...Object.fromEntries(Object.entries(quantities??{}).map(([key,value])=>[`quantity:${key}`,String(value)]))};
    if (guest) {
      guest({ type: "construction", id, choices:submissionChoices });
      return;
    }
    const next = buildMachine(current, getInventory(), submissionChoices, debug);
    if (typeof next === "string") {
      setMessage(next);
      return;
    }
    submitted.current = next.complete;
    updateNode(id, next.node);
    setInventory(next.inventory);
    setMessage(next.complete ? "" : "已提交材料");
  };
  return (
    <div
      className="cc-card base-empty-card construction-card"
      data-variable-hatches={rows?.some(row=>row.adjustable) ? "" : undefined}
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
    >
      <BlueprintPorts data={data} />
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="卡片操作"
          onClick={(event) => openCardActions(id, event.currentTarget)}
        />
        <CardTitle id={id}>{data.title} · 待搭建{copies > 1 ? ` ×${copies}` : ""}</CardTitle>
      </div>
      <div className="construction-body nodrag">
        {structure && <div className="railcraft-construction-options">
          <label>锅炉规格</label>
          <ModPick label="锅炉规格" value={structure.size.key} disabled={locked}
            options={RAILCRAFT_BOILER_SIZES.map((size) => ({ value: size.key, label: size.label }))}
            onChange={(size) => setChoices((previous) => ({ ...previous, size }))} />
          <label>罐体类型</label>
          <ModPick label="罐体类型" value={structure.pressure.key} disabled={locked}
            options={RAILCRAFT_PRESSURES.map((pressure) => ({ value: pressure.key, label: pressure.label }))}
            onChange={(pressure) => setChoices((previous) => ({ ...previous, pressure }))} />
          <span>蒸汽缓存</span>
          <span>{structure.steamCapacity.toLocaleString()} L</span>
        </div>}
        {smeltery && <div className="railcraft-construction-options">
          {([["width", "内宽", 5], ["length", "内长", 5], ["height", "有效层数", 16],
            ["drains", "排液口", Math.min(smelteryComponentLimit(smeltery.width, smeltery.length), smelteryComponentLimit(smeltery.width, smeltery.length) * smeltery.height - 1) - smeltery.tanks],
            ["tanks", "储罐", Math.min(smelteryComponentLimit(smeltery.width, smeltery.length), smelteryComponentLimit(smeltery.width, smeltery.length) * smeltery.height - 1) - smeltery.drains]] as const)
            .map(([key, label, max]) => <label key={key}>{label}
              <input type="number" min={1} max={max} value={smeltery[key]} disabled={locked}
                onChange={(event) => setChoices((previous) => ({ ...previous, ...smelteryChoices(smeltery), [key]: event.target.value }))} />
            </label>)}
          <span>熔炼槽 {slotCount(smeltery)}</span><span>熔液 {moltenCapacity(smeltery).toLocaleString()} L</span>
        </div>}
        {plan && data.machineItemId === NANO_FORGE && (
          <div className="railcraft-construction-options">
            <label>结构等级</label>
            <ModPick label="纳米锻炉结构等级"
              value={String(plan.state.nanoTier ?? 1)}
              options={[1,2,3,4].map(tier=>({value:String(tier),label:`T${tier}`}))}
              disabled={busy || Object.keys(plan.state.cells).length > 0}
              title={Object.keys(plan.state.cells).length ? "已提交材料，不能更改等级" : "切换等级会更新结构及所需材料，并恢复该等级默认仓室配置"}
              onChange={tier=>{
                if (Number(tier)!==(plan.state.nanoTier??1)) applySpatial({kind:"nano-tier",tier:Number(tier)});
              }} />
          </div>
        )}
        {plan && data.machineItemId === "gregtech:gt.blockmachines@1126" && <div className="railcraft-construction-options">
          <label>结构高度</label><ModPick label="蒸馏塔结构高度" value={String(plan.state.height??3)}
            options={Array.from({length:10},(_,i)=>({value:String(i+3),label:`${i+3} 层`}))}
            disabled={busy || Object.keys(plan.state.cells).length>0}
            onChange={height=>applySpatial({kind:"height",height:Number(height)})}/>
        </div>}
        {plan && data.machineItemId === CLEANROOM && <div className="railcraft-construction-options">
          <CleanroomDimensions tier={plan.state.structureTier ?? 1} disabled={busy || !!Object.keys(plan.state.cells).length}
            onChange={tier => applySpatial({ kind: "structure-tier", tier })} />
        </div>}
        {plan && data.machineItemId !== CLEANROOM && spatialStructureLevels(data.machineItemId).length>0 && <div className="railcraft-construction-options">
          <label>{spatialStructureControlLabel(data.machineItemId)}</label><ModPick label={spatialStructureControlLabel(data.machineItemId)}
            value={String(plan.state.structureTier ?? defaultSpatialStructureTier(data.machineItemId))}
            options={spatialStructureLevels(data.machineItemId).map(tier=>({value:String(tier),label:spatialStructureValueLabel(data.machineItemId,tier)}))}
            disabled={busy||Object.keys(plan.state.cells).length>0} onChange={tier=>applySpatial({kind:"structure-tier",tier:Number(tier)})}/>
        </div>}
        {hasSteamStructureTier(data.machineItemId)&&<div className="railcraft-construction-options">
          <label>结构等级</label><ModPick label="蒸汽机器结构等级" value={String(steamTier)} disabled={locked||busy}
            options={[{value:"1",label:"T1 · 青铜"},{value:"2",label:"T2 · 钢"}]}
            onChange={structureTier=>plan?applySpatial({kind:"steam-tier",tier:Number(structureTier)}):setChoices(previous=>({...previous,structureTier}))}/>
        </div>}
        {rows ? (
          <>
            <div className="construction-list">
              <div className="construction-row">
                <strong>所需部件</strong>
                <span>背包 / 剩余需求</span>
              </div>
              {rows.map(({key,part,role,remaining,adjustable,add,remove}) => (
                <ConstructionPartRow
                  key={role}
                  {...part}
                  locked={part.locked || busy || conflict || Object.hasOwn(tierChoices, key)}
                  owned={constructionStock({slots},part.id)}
                  remaining={remaining}
                  total={plan || quantities ? part.count : undefined}
                  onSelect={(id) => setChoices((previous) => ({ ...previous, [key]:id }))}
                  quantityControl={adjustable && plan ? <span className="construction-quantity">
                    <button type="button" aria-label={`减少${part.label}`} disabled={!remove || busy || conflict}
                      onClick={()=>remove && changeQuantity(remove,plan.controls.removalRole(remove))}>−</button>
                    <button type="button" aria-label={`增加${part.label}`} disabled={!add || busy || conflict}
                      onClick={()=>add && changeQuantity(add,role)}>＋</button>
                  </span> : adjustable ? <span className="construction-quantity">
                    {[-1,1].map(delta=><button key={delta} type="button" aria-label={`${delta<0?"减少":"增加"}${part.label}`}
                      disabled={locked || busy || !quantityChange(data.machineItemId,quantities,key,delta)}
                      onClick={()=>setDraftQuantities(quantityChange(data.machineItemId,quantities,key,delta))}>{delta<0?"−":"＋"}</button>)}
                  </span> : undefined}
                />
              ))}
              {plan && data.machineItemId===MACERATION_ARRAY && plan.state.structureTier===2 && <ConstructionPartRow
                id={MACERATION_UPGRADE} label="粉碎升级芯片" remaining={1} owned={constructionStock({slots},MACERATION_UPGRADE)} locked onSelect={()=>{}}/>}
              {plan && data.machineItemId===NANO_FORGE && <ConstructionPartRow id={nanoCatalyst(plan.state)}
                label="该等级所需纳米蜂群" remaining={1} owned={constructionStock({slots},nanoCatalyst(plan.state))}
                locked onSelect={()=>{}} /> }
            </div>
            <div className="construction-footer">
              {message && <small role="status">{message}</small>}
              {supportsSpatialBuild(data.machineItemId) && copies === 1 &&
                <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SPATIAL_CONSTRUCTION, { detail: id }))}>三维搭建</button>}
              {(plan || !data.spatialBuild) && <button type="button" disabled={!canSubmit} onClick={finish}>
                提交搭建
              </button>}
            </div>
          </>
        ) : (
          <p>{replacementController(data.machineItemId) ? "该控制器已弃用，请使用新版控制器" : "搭建清单未配置"}</p>
        )}
      </div>
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-count={constructionGlanceCount(copies)}
        data-name={data.title}
        style={
          picturePath
            ? { backgroundImage: `url(${JSON.stringify(picturePath)})` }
            : undefined
        }
      />
    </div>
  );
}
