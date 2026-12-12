import { useContext, useEffect } from "react";
import { isCropFieldWire } from "../agriculture/breeding/crop-manager";
import { useReactFlow } from "@xyflow/react";
import { LanGuestActions } from "../../lan/guest-actions";
import { getInventory, setInventory } from "../../inventory/store";
import type { BoardNode } from "../board/node-types";
import { isAccessWire, readPort, wireMaterialKind, type Wire } from "./model";
import { installWireTransport, transportDevice } from "./transport-devices";

export function WireTransportInstaller({ notice }: { notice: (message: string) => void }) {
  const guest = useContext(LanGuestActions);
  const { getEdge, getNode, setEdges } = useReactFlow<BoardNode, Wire>();
  useEffect(() => {
    let installedAt = 0;
    const edgeAt = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return;
      const id = target.closest(".react-flow__edge")?.getAttribute("data-id") ??
        target.closest("[data-wire-install-id]")?.getAttribute("data-wire-install-id");
      const edge = id ? getEdge(id) : undefined;
      return edge && !isCropFieldWire(edge) && !isAccessWire(edge) ? edge : undefined;
    };
    const install = (edge: Wire, fromBag?: number) => {
      const kind = wireMaterialKind(edge, getNode) ?? readPort(getNode(edge.source), edge.sourceHandle)?.resource.kind;
      try {
        if (guest) {
          guest({ type: "wire-install", id: edge.id, fromBag });
          installedAt = Date.now();
          return;
        }
        const next = installWireTransport(edge, getInventory(), kind, fromBag);
        if (next.wire === edge) return;
        setEdges((edges) => edges.map((entry) => entry.id === edge.id ? next.wire : entry));
        setInventory(next.inventory);
        installedAt = Date.now();
        window.dispatchEvent(new Event("fzgtnh-base:inventory-external-transfer"));
        notice("已安装传输设备");
      } catch (error) {
        notice(error instanceof Error ? error.message : String(error));
      }
    };
    const pointer = (event: PointerEvent) => {
      if (Date.now() - installedAt < 100 || event.button !== 0 || !getInventory().held || !transportDevice(getInventory().held!.resource)) return;
      const edge = edgeAt(event.target);
      if (!edge) return;
      event.preventDefault();
      event.stopPropagation();
      install(edge);
    };
    const dragOver = (event: DragEvent) => {
      if (!edgeAt(event.target) || !event.dataTransfer?.types.includes("application/x-fzgtnh-inventory-slot")) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "move";
    };
    const drop = (event: DragEvent) => {
      const edge = edgeAt(event.target);
      const slot = event.dataTransfer?.getData("application/x-fzgtnh-inventory-slot");
      if (!edge || !slot) return;
      event.preventDefault();
      event.stopPropagation();
      install(edge, Number(slot));
    };
    const click = (event: MouseEvent) => {
      if (Date.now() - installedAt >= 500 || !edgeAt(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("click", click, true);
    document.addEventListener("dblclick", click, true);
    document.addEventListener("pointerup", pointer, true);
    document.addEventListener("dragover", dragOver, true);
    document.addEventListener("drop", drop, true);
    return () => {
      document.removeEventListener("click", click, true);
      document.removeEventListener("dblclick", click, true);
      document.removeEventListener("pointerup", pointer, true);
      document.removeEventListener("dragover", dragOver, true);
      document.removeEventListener("drop", drop, true);
    };
  }, [guest, getEdge, getNode, setEdges, notice]);
  return null;
}
