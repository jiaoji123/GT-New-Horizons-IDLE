import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useReactFlow } from "@xyflow/react";
import { LanGuestActions } from "../../lan/guest-actions";
import type { Wire } from "../wires/model";
import type { BoardNode } from "./node-types";
import "./card-title.css";

const editTitleEvent = "fzgtnh-base:edit-card-title";

export function editCardTitle(id: string, title: string) {
  window.dispatchEvent(new CustomEvent(editTitleEvent, { detail: { id, title } }));
}

export function CardTitle({ id, children, title }: { id: string; children: ReactNode; title?: string }) {
  const [draft, setDraft] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const editing = draft !== undefined;
  const guest = useContext(LanGuestActions);
  const { getNode, updateNodeData } = useReactFlow<BoardNode, Wire>();

  useEffect(() => {
    const edit = (event: Event) => {
      const target = (event as CustomEvent<{ id: string; title: string }>).detail;
      if (target.id === id) setDraft(target.title);
    };
    window.addEventListener(editTitleEvent, edit);
    return () => window.removeEventListener(editTitleEvent, edit);
  }, [id]);

  useEffect(() => {
    if (editing) {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    }
  }, [editing]);

  function save() {
    setDraft(undefined);
    const name = draft?.trim().slice(0, 40);
    const node = getNode(id);
    if (!name || !node || name === node.data.title) return;
    if (guest) guest({ type: "machine-rename", id, title: name });
    else updateNodeData(id, node.type === "pack" ? { title: name, pack: { ...node.data.pack, title: name } } : { title: name });
  }

  return <div className="cc-name" title={title} data-editing-title={editing || undefined}>
    {editing ? <input ref={input} className="card-title-input nodrag nopan" aria-label="卡片名称" maxLength={40}
      value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={save}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
        if (event.key === "Escape") { event.preventDefault(); setDraft(undefined); }
      }} /> : children}
  </div>;
}
