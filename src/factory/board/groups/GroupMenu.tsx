import { useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { BoardMenu, MenuLine, MenuRow } from "../../../items/board-menu/BoardMenu";
import { NOTE_COLOR_MENU } from "../annotations/note-model";
import { editCardTitle } from "../CardTitle";
import type { BoardNode } from "../node-types";
import { fitGroups, groupSwatch, type GroupNode } from "./group-model";

export function GroupMenu({ group, x, y, onClose }: { group: GroupNode & BoardNode; x: number; y: number; onClose: () => void }) {
  const [colorMenu, setColorMenu] = useState(false);
  const flow = useReactFlow<BoardNode>();
  const run = (action: () => void) => () => { onClose(); action(); };
  return <BoardMenu x={x} y={y} label={colorMenu ? "分组颜色" : "分组操作"} onClose={onClose}>
    {colorMenu ? NOTE_COLOR_MENU.map(([tag, name]) => <MenuRow key={tag} label={name} checked={group.data.color === tag}
      swatch={groupSwatch(tag)} onClick={run(() => flow.updateNodeData(group.id, { color: tag }))} />) : <>
      <MenuRow label="重命名" onClick={run(() => editCardTitle(group.id, group.data.title))} />
      <MenuRow label={group.data.collapsed ? "展开" : "折叠"} onClick={run(() =>
        flow.updateNodeData(group.id, { collapsed: !group.data.collapsed }))} />
      <MenuRow label="颜色…" onClick={() => setColorMenu(true)} />
      <MenuLine />
      <MenuRow label="解散分组" onClick={run(() => flow.setNodes((nodes) => fitGroups(nodes
        .filter((node) => node.id !== group.id)
        .map((node) => node.groupId === group.id ? { ...node, groupId: group.groupId } : node))))} />
      <MenuRow label="删除分组及内容" danger onClick={run(() => { void flow.deleteElements({ nodes: [{ id: group.id }] }); })} />
    </>}
  </BoardMenu>;
}
