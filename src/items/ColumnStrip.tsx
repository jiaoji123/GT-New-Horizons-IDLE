import { FoldGlyph } from "./fold/FoldKey";
import "./column-strip.css";
export function ColumnStrip({
  label,
  open,
  side,
  helpAnchor,
  onOpen,
}: {
  label: string;
  /** What a click does, for the tooltip and screen readers. */
  open: string;
  /** The side of the board the column folds to. */
  side: "left" | "right";
  helpAnchor?: string;
  onOpen: () => void;
}) {
  return (
    <div
      className="rail-strip"
      role="button"
      tabIndex={0}
      aria-label={open}
      data-side={side}
      data-help-anchor={helpAnchor}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onOpen();
      }}
      title={open}
    >
      <FoldGlyph direction={side === "left" ? "right" : "left"} />
      <span className="rail-strip-label">{label}</span>
    </div>
  );
}
