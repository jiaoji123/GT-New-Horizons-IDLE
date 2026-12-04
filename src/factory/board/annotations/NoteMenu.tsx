"use client";

import type { FactoryNodeColorTag } from "./annotation-types";
import { BoardMenu, MenuLine, MenuRow } from "../../../items/board-menu/BoardMenu";
import { NOTE, NOTE_COLOR_MENU, notePalette } from "./note-model";

export interface NoteMenuState {
  x: number;
  y: number;
  view: "main" | "colour";
}

/** The sticky note's right-click menu, in the mod's words: write, colour, bigger and smaller text, delete. */
export function NoteMenu({
  state,
  colorTag,
  font,
  onView,
  onClose,
  onWrite,
  onColor,
  onFont,
  onDelete,
}: {
  state: NoteMenuState;
  colorTag: FactoryNodeColorTag | undefined;
  font: number;
  onView: (view: NoteMenuState["view"]) => void;
  onClose: () => void;
  onWrite: () => void;
  onColor: (tag: FactoryNodeColorTag) => void;
  onFont: (steps: number) => void;
  onDelete: () => void;
}) {
  const run = (action: () => void) => () => {
    action();
    onClose();
  };
  if (state.view === "colour") {
    const current = colorTag ?? NOTE.defaultColor;
    return (
      <BoardMenu x={state.x} y={state.y} label="便签颜色" title="颜色" onClose={onClose}>
        {NOTE_COLOR_MENU.map(([tag, name]) => (
          <MenuRow
            key={tag}
            label={name}
            swatch={notePalette(tag).paper}
            checked={tag === current}
            onClick={run(() => onColor(tag))}
          />
        ))}
      </BoardMenu>
    );
  }
  return (
    <BoardMenu x={state.x} y={state.y} label="便签" onClose={onClose}>
      <MenuRow label="编辑便签" onClick={run(onWrite)} />
      <MenuRow label="颜色…" onClick={() => onView("colour")} />
      <MenuRow label="放大文字" detail={`${font} px`} onClick={run(() => onFont(1))} />
      <MenuRow label="缩小文字" onClick={run(() => onFont(-1))} />
      <MenuLine />
      <MenuRow label="删除便签" danger onClick={run(onDelete)} />
    </BoardMenu>
  );
}
