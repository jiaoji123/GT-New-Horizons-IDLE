import { useCallback, useState, type CSSProperties } from "react";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import type { BoardNode } from "../../factory/board/node-types";
import { Cable } from "lucide-react";
import { openCardActions } from "../../factory/board/BoardContextMenu";
import { CardTitle } from "../../factory/board/CardTitle";
import { getInventory } from "../../inventory/store";
import { AETerminal } from "../ui/AETerminal";
import { startAECable } from "./cables";
import { CONTROLLER_ART, aeStorage, type AENode } from "../storage/model";
import "../ui/ae.css";

export function AECard({ id, data, selected }: NodeProps<AENode>) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { getNode } = useReactFlow<BoardNode>();
  const current = getNode(id);
  const { bytes, used, overflow } = aeStorage(data.ae);
  const percent = overflow ? 100 : bytes ? (used / bytes) * 100 : 0;
  return (
    <>
      <div
        className="cc-card base-empty-card ae-card"
        data-node-glance-root=""
        data-selected={selected || undefined}
        title="双击打开存储终端"
        onDoubleClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <div className="cc-head">
          <button
            className="cc-key nodrag"
            data-glyph="menu"
            aria-label="核心操作"
            onClick={(event) => openCardActions(id, event.currentTarget)}
          />
          <CardTitle id={id}>{data.title}</CardTitle>
          <button
            className="ae-cable-port nodrag nopan"
            aria-label="拖线连接AE设备"
            title="拖动AE线到机器、工厂或容器卡片"
            onPointerDown={(event) => {
              if (event.button !== 0 || getInventory().held) return;
              event.stopPropagation();
              event.preventDefault();
              startAECable({
                core: id,
                x: event.clientX,
                y: event.clientY,
                pointerId: event.pointerId,
              });
            }}
          >
            <Cable size={18} />
          </button>
        </div>
        <div className="cc-pic">
          <img className="cc-art" src={CONTROLLER_ART} alt="" draggable={false} />
          <div className="cc-count base-machine-count" data-run="×1" />
        </div>
        <div
          className="cc-glance"
          data-node-detail="glance"
          data-count={`${percent.toFixed(1)}%`}
          data-name={data.title}
          style={{ backgroundImage: `url("${CONTROLLER_ART}")` }}
        />
        <div
          className="cc-foot ae-storage-bar"
          data-ae-storage=""
          role="progressbar"
          aria-label="AE存储占用"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          title={`${used.toLocaleString()} / ${bytes.toLocaleString()} 字节${overflow ? ` · ${overflow.toLocaleString()} 个超出容量` : ""} · ${data.ae.enabled ? "运行中" : "已关闭"}`}
          style={{ "--fill": `calc((100% - 4px) * ${percent / 100})` } as CSSProperties}
        >
          <span>{percent.toFixed(1)}%</span>
        </div>
      </div>
      {open && current?.type === "ae" && <AETerminal node={{ ...current, data }} onClose={close} />}
    </>
  );
}
