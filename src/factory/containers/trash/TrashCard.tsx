import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { openCardActions } from "../../board/BoardContextMenu";
import { CardTitle } from "../../board/CardTitle";
import { useMachinePicture } from "../../machines/useMachinePicture";
import { ResourceArt } from "../../../items/ResourceArt";
import { TRASH_INPUT } from "../../wires/model";
import "../../../original/clean/clean.css";
import "./trash.css";

export type TrashKind = "item" | "fluid" | "power";

export type TrashNode = Node<
  {
    title: string;
    /** Legacy save counters. The simulation no longer increments them. */
    destroyed: number;
    destroyedEu: number;
    /** Every resource a wire has ever delivered here, by id, with its kind. */
    resources: Record<string, TrashKind>;
  },
  "trash"
>;

/**
 * A trash card: one input that accepts items, fluids and power, and destroys whatever arrives. Each resource that
 * arrives gets its own hidden port so the wire has something to dock on; the big invisible handle is what a new
 * wire is dropped onto.
 */
export const TrashCard = memo(function TrashCard({ id, data, selected }: NodeProps<TrashNode>) {
  const picture = useMachinePicture("extrautilities:trashcan");
  return (
    <div
      className="cc-card base-empty-card trash-card"
      data-node-glance-root=""
      data-selected={selected ? "" : undefined}
    >
      <div className="cc-head card-drag">
        <button
          className="cc-key nodrag"
          data-glyph="menu"
          aria-label="垃圾桶操作"
          onClick={(e) => openCardActions(id, e.currentTarget)}
        />
        <CardTitle id={id}>{data.title}</CardTitle>
      </div>
      <div className="cc-pic trash-pic">
        {picture ? (
          <span className="cc-machine base-machine-art">
            <ResourceArt resource={picture} iconPixelSize={109} />
          </span>
        ) : (
          <div className="base-machine-placeholder" aria-label="加载垃圾桶图片" />
        )}
      </div>
      <div className="trash-feet">
        接物品 / 流体 / 电力
      </div>
      {/* One input for everything: any material or power wire may dock here. */}
      <Handle
        id={TRASH_INPUT}
        type="target"
        position={Position.Left}
        className="trash-drop-handle nodrag nopan"
        isConnectableStart={false}
        isConnectableEnd
      />
      <div
        className="cc-glance"
        data-node-detail="glance"
        data-name={data.title}
        aria-hidden
        style={picture?.iconPath ? { backgroundImage: `url(${JSON.stringify(picture.iconPath)})` } : undefined}
      />
    </div>
  );
});
