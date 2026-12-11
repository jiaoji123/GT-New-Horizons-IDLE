import { memo, useState } from "react";
import { MenuPortal, anchorOf, type MenuAnchor } from "../../items/board-menu/MenuPortal";
import { diagnoseProduction, PRODUCTION_ISSUES } from "./production-diagnostics";
import type { BoardNode } from "./node-types";
import type { Wire } from "../wires/model";

export const ProductionDiagnosticsMenu=memo(function ProductionDiagnosticsMenu({ readSnapshot, onLocate }: {
  readSnapshot:()=>{nodes:BoardNode[];edges:Wire[];worldNodes:BoardNode[]};
  onLocate: (id: string) => void;
}) {
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; results: ReturnType<typeof diagnoseProduction> }>();
  const [last, setLast] = useState<{ issue: string; card: number }>();
  return <>
    <button type="button" className="mb-key" data-menu-anchor="" aria-haspopup="menu" aria-expanded={!!menu}
      onClick={(event) => {
        setLast(undefined);
        const {nodes,edges,worldNodes}=readSnapshot();
        setMenu(menu ? undefined : { anchor: anchorOf(event.currentTarget), results: diagnoseProduction(nodes, edges, worldNodes) });
      }}>排查 ▾</button>
    {menu && <MenuPortal anchor={menu.anchor} width={268} maxHeight={430} label="生产排查"
      className="cm-actions cm-board" ignoreCameraMove onClose={() => setMenu(undefined)}>
      <div className="cm-head">生产排查 · 当前画布</div>
      <div className="cm-scroll">
        {PRODUCTION_ISSUES.map(([issue, label]) => {
          const cards = menu.results.get(issue) ?? [];
          const index = last?.issue === issue ? last.card : -1;
          return <button key={issue} type="button" className="cm-row" role="menuitem" disabled={!cards.length}
            data-disabled={!cards.length ? "" : undefined}
            title={cards.length > 1 ? "连续点击可依次定位" : undefined}
            onClick={() => {
              const next = (index + 1) % cards.length;
              setLast({ issue, card: next });
              onLocate(cards[next]);
            }}>
            <span className="cm-name">{label}</span>
            <span className="cm-note">{index >= 0 ? `${index + 1}/${cards.length}` : cards.length}</span>
          </button>;
        })}
      </div>
    </MenuPortal>}
  </>;
});
