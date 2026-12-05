import type { ReactNode } from "react";
import { getInventory, setInventory } from "../../inventory/store";
import type { Inventory } from "../../inventory/model";
import { resourceLabel } from "../../items/types";
import { eatFood, experienceBar, foodValues, maxHp, playerCombat, survivalOf } from "./survival";
import type { Expedition } from "../world/world";

export function CharacterVitals({ world, children, barsOnly = false }: { world?: Expedition; children?: ReactNode; barsOnly?: boolean }) {
  const state = survivalOf(world);
  const cap = maxHp(state);
  const { level, progress, needed } = experienceBar(state.xp);
  const { attack, defense } = playerCombat(world?.gear ?? {});
  return <dl className="expedition-character-stats">
    <dt>生命</dt><dd className="expedition-stat-line"><progress className="expedition-health-bar" aria-label="生命" value={state.hp} max={cap} /><span>{Number(state.hp.toFixed(2))} / {cap}</span></dd>
    <dt>饥饿</dt><dd className="expedition-stat-line"><progress className="expedition-hunger-bar" aria-label="饥饿" value={state.hunger} max={100} /><span>{Number(state.hunger.toFixed(1))} / 100</span></dd>
    <dt>饱和储备</dt><dd className="expedition-stat-line"><progress className="expedition-saturation-bar" aria-label="饱和储备" value={state.saturation} max={100} /><span>{Number(state.saturation.toFixed(1))} / 100</span></dd>
    <dt>经验</dt><dd className="expedition-stat-line"><progress className="expedition-experience-bar" aria-label="经验" value={progress} max={needed} /><span>{level} 级 · {progress} / {needed} XP</span></dd>
    {!barsOnly && <><dt>攻击力</dt><dd>{attack}</dd>
    <dt>防御值</dt><dd>{defense}</dd></>}
    {children}
  </dl>;
}

export function ExplorationFood({ slots, world }: { slots: Inventory["slots"]; world: Expedition }) {
  const food = new Map<string, { name: string; count: number }>();
  for (const stack of slots) {
    if (!stack || !Object.hasOwn(foodValues, stack.resource.id)) continue;
    const previous = food.get(stack.resource.id);
    food.set(stack.resource.id, { name: resourceLabel(stack.resource), count: (previous?.count ?? 0) + stack.count });
  }
  function eat(id: string) {
    setInventory((bag) => {
      const current = bag.expedition;
      const index = bag.slots.findIndex((stack) => stack?.resource.id === id);
      if (!current || index < 0) return bag;
      const survival = eatFood(survivalOf(current), id);
      if (!survival) return bag;
      const slots = bag.slots.slice();
      const stack = slots[index]!;
      slots[index] = stack.count > 1 ? { ...stack, count: stack.count - 1 } : null;
      return { ...bag, slots, expedition: { ...current, survival } };
    });
  }
  return <section aria-label="背包食物">
    <h3>背包食物</h3>
    {food.size ? Array.from(food, ([id, { name, count }]) => {
      const [points, modifier] = foodValues[id];
      return <div key={id} className="expedition-ore">
        <div>{name} ×{count}<small>饥饿 +{points * 5} · 饱和 +{Number((points * modifier * 10).toFixed(1))}</small></div>
        <button type="button" disabled={survivalOf(world).hunger >= 100} onClick={() => eat(id)}>进食</button>
      </div>;
    }) : <p>背包没有可食用的物品。</p>}
  </section>;
}
