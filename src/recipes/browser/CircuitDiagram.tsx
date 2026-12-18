import type { IndexedResource } from "../../items/types";
import type { BrowserQuery } from "../types";
import { CropRecipeSlot } from "./CropBreedingPreview";
import type { LookupHandlers } from "./LookupRow";
import data from "./gt-circuit-data.json";
import "./circuit-diagram.css";

export const GT_CIRCUIT_MAP = "GT电路板";
const resources: Record<string, IndexedResource> = data.items;

export const circuitDiagramTab = {
  id: GT_CIRCUIT_MAP,
  count: 1,
  icon: resources["gregtech:gt.metaitem.01@32702"],
};

export function matchesCircuitDiagram(query: BrowserQuery) {
  return query.clauses.every(({ kind, id, wildcardMetadata }) => {
    if (kind !== "item") return false;
    const key = id.toLowerCase().replace(/@0$/, "");
    return wildcardMetadata
      ? Object.keys(resources).some((item) => item.split("@")[0] === key.split("@")[0])
      : Object.hasOwn(resources, key);
  });
}

function CircuitSlot({ ids, handlers }: { ids: string[]; handlers: LookupHandlers }) {
  return <CropRecipeSlot label="空槽" resources={ids.map((id) => resources[id])} handlers={handlers} />;
}

export function CircuitDiagram({ handlers }: { handlers: LookupHandlers }) {
  return <div className="gt-circuit-diagram nowheel" tabIndex={0} aria-label={GT_CIRCUIT_MAP}>
    <table aria-label={GT_CIRCUIT_MAP}>
      <thead><tr>
        <th scope="col">等级</th>
        {data.columns.map(({ boards }, index) =>
          <th key={index} scope="col"><CircuitSlot ids={boards} handlers={handlers} /></th>)}
      </tr></thead>
      <tbody>{data.tiers.map((tier, row) =>
        <tr key={tier}>
          <th scope="row"><CircuitSlot ids={[tier]} handlers={handlers} /></th>
          {data.columns.map(({ start, circuits }, column) => {
            const id = circuits[row - start];
            return <td key={column}><CircuitSlot ids={id ? [id] : []} handlers={handlers} /></td>;
          })}
        </tr>)}</tbody>
    </table>
  </div>;
}
