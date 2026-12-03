"use client";

import "./mod-panel.css";

import { useCallback, useState, type ReactNode } from "react";
import { wheelChangesValues } from "../../original/device-settings";
import { ChromeMenu, chromeAnchorOf, MENU_ANCHOR_ATTR, type ChromeAnchor } from "./ChromeMenu";

/**
 * A choice among a few, the mod's way: a flat key naming the choice that opens the compact list menu (the mod's
 * PickList) under it. Replaces a native select, whose popup nothing in the page's style can reach.
 */
export function ModPick<T extends string>({
  value,
  options,
  onChange,
  label,
  title,
  searchable = false,
  nested = false,
  disabled = false,
  className,
  content,
  hideArrow = false,
  onStep,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  /** The accessible name of the key. */
  label: string;
  title?: string;
  /** Show a search box above a long list. */
  searchable?: boolean;
  nested?: boolean;
  disabled?: boolean;
  className?: string;
  content?: ReactNode;
  hideArrow?: boolean;
  onStep?: (direction: -1 | 1) => void;
}) {
  const [anchor, setAnchor] = useState<ChromeAnchor>();
  const close = useCallback(() => setAnchor(undefined), []);
  const current = options.find((option) => option.value === value);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        className={["pn-pick-key", className, onStep && "nowheel"].filter(Boolean).join(" ")}
        data-wheel-value={onStep ? "" : undefined}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={anchor !== undefined}
        title={title}
        data-open={anchor ? "" : undefined}
        {...{ [MENU_ANCHOR_ATTR]: "" }}
        onClick={(event) => {
          const next = chromeAnchorOf(event.currentTarget);
          setAnchor((open) => (open ? undefined : next));
        }}
        onContextMenu={onStep && ((event) => { event.preventDefault(); event.stopPropagation(); onStep(-1); })}
        onWheel={onStep && ((event) => {
          if (!event.deltaY || !wheelChangesValues()) return;
          event.stopPropagation();
          onStep(event.deltaY < 0 ? 1 : -1);
        })}
      >
        {content ?? <span>{current?.label ?? value}</span>}
        {!hideArrow && <span className="pn-pick-arrow" aria-hidden />}
      </button>
      {anchor && !disabled ? (
        <ChromeMenu
          anchor={anchor}
          label={label}
          zIndex={nested ? 10000 : 80}
          nested={nested}
          minWidth={Math.max(nested && searchable ? 240 : 120, (anchor.right ?? anchor.left) - anchor.left)}
          searchable={searchable}
          entries={options.map((option) => ({
            label: option.label,
            current: option.value === value,
            onSelect: () => onChange(option.value),
          }))}
          onClose={close}
        />
      ) : null}
    </>
  );
}
