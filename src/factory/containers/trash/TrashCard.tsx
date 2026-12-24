import { memo, type MouseEventHandler, type ReactNode } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { useMachinePicture } from "../../machines/useMachinePicture";
import { useCardFluidSlot } from "../../wires/use-card-fluid-slot";
import { TRASH_INPUT } from "../../wires/model";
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

type TrashFaceProps = Pick<NodeProps<TrashNode>, "data" | "selected"> & {
  glance?: boolean;
  children?: ReactNode;
  onClick?: MouseEventHandler<HTMLDivElement>;
};

function TrashFace({ data, selected, glance, children, onClick }: TrashFaceProps) {
  const kind = data.kind ?? "item";
  const picture = useMachinePicture(trashVariants[kind].itemId);
  return (
    <div className="cd-wrap wire-tank trash-drawer" data-trash-glance={glance ? "" : undefined}>
      <div className="cd card-drag" data-kind={kind === "item" ? "buffer" : kind}
        onClick={onClick} data-trash-kind={kind} data-selected={selected ? "" : undefined} title={data.title}>
        <div className="cd-edge" aria-hidden />
        <div className="cd-fill" aria-hidden>
          {!glance && <div className="cd-bar" />}
          {picture?.iconPath && <div className="trash-drawer-art"><img src={picture.iconPath} alt="" draggable={false} /></div>}
        </div>
        {children}
      </div>
    </div>
  );
}

export const TrashCard = memo(function TrashCard({ id, data, selected }: NodeProps<TrashNode>) {
  const transfer = useCardFluidSlot(id);
  return (
    <TrashFace data={data} selected={selected} onClick={data.kind === "fluid" ? (event) => {
      if (!(event.target as Element).closest(".react-flow__handle")) transfer("inputs", TRASH_INPUT, false);
    } : undefined}>
      <Handle id={TRASH_INPUT} type="target" position={Position.Left} className="trash-drop-handle nodrag nopan"
        isConnectableStart={false} isConnectableEnd />
    </TrashFace>
  );
});

export const TrashGlance = memo(function TrashGlance({ data, selected }: NodeProps<TrashNode>) {
  return <TrashFace data={data} selected={selected} glance />;
});
