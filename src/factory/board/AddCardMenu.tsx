import { matchesPinyinSearch } from "../../localization/pinyin-search";
import { memo, useMemo, useState } from "react";
import { MenuPortal, anchorOf, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { MenuRow } from "../../items/board-menu/BoardMenu";
import { ResourceArt } from "../../items/ResourceArt";
import { useMachinePicture } from "../machines/useMachinePicture";
import "./add-card-menu.css";

export interface CardChoice {
  id: string;
  label: string;
  itemId?: string;
  art?: string;
  searchText?: string;
  disabled?: boolean;
}
function Preview({ choice, quantity }: { choice: CardChoice; quantity: string }) {
  const picture = useMachinePicture(choice.itemId);
  const [failedArt, setFailedArt] = useState<string>();
  const art = choice.art && choice.art !== failedArt ? choice.art : undefined;
  return (
    <div className="add-card-preview">
      <div className="cc-pic">
        {art ? (
          <img
            className="cc-art"
            src={art}
            alt=""
            draggable={false}
            onError={() => setFailedArt(art)}
          />
        ) : picture ? (
          <span className="cc-machine base-machine-art">
            <ResourceArt resource={picture} iconPixelSize={109} />
          </span>
        ) : (
          <div className="base-machine-placeholder" aria-label="加载图片" />
        )}
        <div className="cc-count base-machine-count" data-run={quantity} />
      </div>
      <div className="add-card-preview-name">{choice.label}</div>
    </div>
  );
}
export const AddCardMenu = memo(function AddCardMenu({
  label,
  choices,
  selected,
  onSelect,
  onAdd,
  quantity,
  anchor,
  onAnchorChange,
  disabled,
}: {
  label: string;
  choices: readonly CardChoice[];
  selected: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  quantity: string;
  anchor?: MenuAnchor;
  onAnchorChange: (anchor: MenuAnchor | undefined) => void;
  /** A card that only belongs on the main board keeps its menu shut inside a pack's sub-canvas. */
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return choices.filter((choice) =>
      terms.every((term) =>
        matchesPinyinSearch(
          `${choice.label} ${choice.id} ${choice.itemId ?? ""} ${choice.searchText ?? ""}`,
          term,
        ),
      ),
    );
  }, [choices, query]);
  const choice = choices.find((option) => option.id === selected);
  return (
    <>
      <button
        className="add-card-trigger"
        data-menu-anchor=""
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        disabled={disabled}
        title={disabled ? "矿脉只能放在主画布" : undefined}
        onClick={(event) => {
          if (disabled) return;
          setQuery("");
          onAnchorChange(anchor ? undefined : anchorOf(event.currentTarget));
        }}
      >
        {label}
      </button>
      {anchor && (
        <MenuPortal
          anchor={anchor}
          width={490}
          maxHeight={430}
          label={label}
          className="add-card-menu"
          onClose={() => onAnchorChange(undefined)}
        >
          <div className="cm-head">{label}</div>
          <div className="add-card-columns">
            <div className="add-card-options">
              <input
                autoFocus
                type="search"
                aria-label="搜索类型"
                placeholder="搜索名称或ID…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <div className="add-card-list" aria-label="可选类型">
                {filtered.map((option) => (
                  <MenuRow
                    key={option.id}
                    label={option.label}
                    checked={selected === option.id}
                    disabled={option.disabled}
                    detail={option.disabled ? "暂不可用" : undefined}
                    onClick={() => onSelect(option.id)}
                  />
                ))}
                {!filtered.length && <div className="add-card-no-results">没有匹配项</div>}
              </div>
            </div>
            <div className="add-card-details">
              {choice && <Preview key={choice.id} choice={choice} quantity={quantity} />}
              <button
                className="add-card-confirm"
                disabled={!choice || choice.disabled}
                onClick={() => {
                  onAdd();
                  onAnchorChange(undefined);
                }}
              >
                添加到画布
              </button>
            </div>
          </div>
        </MenuPortal>
      )}
    </>
  );
});
