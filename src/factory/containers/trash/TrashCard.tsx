import { memo, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Settings } from "lucide-react";
import { openCardActions } from "../../board/BoardContextMenu";
import { useMachinePicture } from "../../machines/useMachinePicture";
import { ResourceArt } from "../../../items/ResourceArt";
import { TRASH_INPUT } from "../../wires/model";
import { WireSettings } from "../../wires/WireSettings";
import type { WireFilter } from "../../wires/wire-filter";
import { trashVariants, type TrashKind } from "./model";
import "../../../original/drawer.css";
import "../fluids/fluids.css";
import "../../power/power-buffer.css";
import "./trash.css";

export type { TrashKind } from "./model";

export type TrashNode = Node<{
  title: string;
  kind?: TrashKind;
  filter?: WireFilter;
  paidDevices?: Record<string, number>;
  destroyed: number;
  destroyedEu: number;
  resources: Record<string, TrashKind>;
}, "trash">;

export const TrashCard = memo(function TrashCard({ id, data, selected }: NodeProps<TrashNode>) {
  const [editing, setEditing] = useState(false);
  const kind = data.kind ?? "item";
  const picture = useMachinePicture(trashVariants[kind].itemId);
  return (
    <div className="cd-wrap wire-tank trash-drawer" data-node-glance-root=""
      onContextMenu={event => { event.preventDefault(); event.stopPropagation(); openCardActions(id, event.currentTarget); }}>
      <div className="cd" data-kind={kind === "item" ? "buffer" : kind}
        data-trash-kind={kind} data-selected={selected ? "" : undefined}>
        <div className="cd-edge" />
        <div className="cd-fill" />
        <div className="cd-bar card-drag" title={data.title} />
        {picture && <div className="trash-drawer-art"><ResourceArt resource={picture} iconPixelSize={32} /></div>}
        <button type="button" className="trash-drawer-settings nodrag nopan" aria-label="垃圾桶过滤"
          title="垃圾桶过滤" onClick={() => setEditing(true)}><Settings size={10} aria-hidden /></button>
        <Handle id={TRASH_INPUT} type="target" position={Position.Left} className="trash-drop-handle nodrag nopan"
          isConnectableStart={false} isConnectableEnd />
      </div>
      {editing && <WireSettings kind={kind} trash={{ id, data }}
        onClose={() => setEditing(false)} />}
    </div>
  );
});
