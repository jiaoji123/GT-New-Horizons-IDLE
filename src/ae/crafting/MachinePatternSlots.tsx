import type { MachineNode } from "../../factory/machines/MachineCard";
import { machineProfile } from "../../factory/machines/machine-recipes";
import { blastHeatAvailable, blastHeatRequired, blastHeatShortage } from "../../factory/energy/blast-heat";
import { productionEnergy } from "../../factory/energy/production-power";
import { openPatternRecipeBrowser } from "../../recipes/browser/browser-state";
import type { Recipe, ResourceAmount } from "../../recipes/types";
import { ResourceArt } from "../../items/ResourceArt";
import { resourceLabel } from "../../items/types";

export function MachinePatternSlots({ id, data, choose, onMessage }: {
  id: string;
  data: MachineNode["data"];
  choose: (index: number, recipe: Recipe | null) => string | undefined;
  onMessage: (message: string) => void;
}) {
  const settings = data.aePatterns;
  if (!settings?.installed) return null;
  const profile = machineProfile(data.machineItemId);
  const availableHeat = blastHeatAvailable(data.machineItemId, data.blastCoilId, productionEnergy(data).tier);
  const format = (items: ResourceAmount[]) =>
    items.map((item) => `${resourceLabel(item)} ×${item.amount}`).join("、");

  return (
    <div className="ae-grid">
      {settings.slots.map((recipe, index) => {
        const output = recipe?.outputs[0];
        const requiredHeat = blastHeatRequired(recipe ?? undefined);
        const tip = recipe
          ? [
              `产物 ${format(recipe.outputs)}`,
              `材料 ${format(recipe.inputs)}`,
              `${recipe.durationTicks / 20} 秒 · ${recipe.eut} EU/t`,
              ...(requiredHeat === undefined ? [] : [
                `最低炉温 ${requiredHeat.toLocaleString()} K${blastHeatShortage(requiredHeat, availableHeat) ? " · 炉温不足" : ""}`,
              ]),
              "点击重选 · 右键清除",
            ].join("\n")
          : "登记机器配方";
        return (
          <button
            type="button"
            key={index}
            className="inventory-slot ae-slot ae-pattern-slot"
            title={tip}
            aria-label={tip}
            disabled={!profile || !!data.pendingConstruction}
            onClick={() => {
              if (profile) openPatternRecipeBrowser((next) => choose(index, next), { ...profile, nodeId: id });
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              if (recipe && window.confirm("清除这个样板？")) onMessage(choose(index, null) ?? "");
            }}
          >
            {output ? <ResourceArt resource={output} iconPixelSize={36} /> : "+"}
          </button>
        );
      })}
    </div>
  );
}
