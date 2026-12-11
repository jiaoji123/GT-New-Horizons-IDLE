import { isDebugMode } from "../../factory/board/debug-mode";
import { useEffect, useRef, useState } from "react";
import { loadItemResource } from "../../factory/machines/useMachinePicture";
import { putInto } from "../../factory/containers/chests/chest-transfer";
import { recordQuestKill } from "../../quests/progress";
import { getInventory, setInventory } from "../../inventory/store";
import { animalCollection, animalCombat, animalDamageKey, animalDrops, animalKey, animalQuestIds, chunkAnimals, collectKey, type AnimalId } from "./animals";
import { armoredDamage, hurtCharacter, playerCombat, spendEnergy, survivalOf } from "../survival/survival";
import { fillExplorationBucket } from "../gathering/buckets";
import { chunkKey, equippedGatheringTool, randomAt, type Chunk, type Expedition } from "../world/world";

import { attackDurationMs, CombatHealth } from "../combat/MonsterCombat";

export function AnimalGathering({ world, chunk, onMessage, onStartHunt, onDeath }: {
  world: Expedition;
  chunk: Chunk;
  onMessage: (message: string) => void;
  onStartHunt: () => void;
  onDeath: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const request = useRef(0);
  const [hunt, setHunt] = useState<AnimalId>();
  const huntFrame = useRef<number | undefined>(undefined);
  const huntProgress = useRef<HTMLProgressElement>(null);
  const key = chunkKey(chunk);
  const here = chunkKey(world.position) === key;
  const groups = chunkAnimals(world, chunk);
  const canShear = !!equippedGatheringTool(world.gear, "shears");

  useEffect(() => {
    active.current = true;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active.current = false;
      request.current++;
      window.clearInterval(timer);
      if (huntFrame.current !== undefined) cancelAnimationFrame(huntFrame.current);
      huntFrame.current = undefined;
    };
  }, []);

  async function act(id: AnimalId, action: "kill" | "collect") {
    const current = getInventory().expedition;
    if (!current || chunkKey(current.position) !== key || busy) return;
    const state = current.chunks[key];
    const group = chunkAnimals(current, chunk).find((entry) => entry.id === id);
    if (!state || !group?.remaining) return;
    const time = Date.now();
    const collection = id === "cow" || id === "chicken" || (id === "sheep" || id === "bighorn") ? animalCollection[id] : undefined;
    const individual = action === "kill" ? group.killed :
      Array.from({ length: group.remaining }, (_, index) => group.killed + index)
        .find((index) => (state[collectKey(id, index)] ?? 0) <= time);
    if (individual === undefined || (action === "collect" && (!collection || ((id === "sheep" || id === "bighorn") && !canShear)))) return;
    const update = { ...state };
    if (action === "kill") {
      const animal = animalCombat(current, chunk, id, individual);
      const player = playerCombat(current.gear);
      const hit = armoredDamage(player.attack, animal.armor);
      if (Math.round(hit * 100) < Math.round(animal.health * 100)) {
        const damageKey = animalDamageKey(id, individual);
        const remaining = animal.health - hit;
        update[damageKey] = Math.round((animal.maxHealth - remaining) * 100);
        const debug = isDebugMode();
        const damage = debug ? 0 : armoredDamage(animal.attack, player.defense);
        const died = damage >= survivalOf(current).hp;
        const bag = getInventory();
        const afterHit = { ...current, chunks: { ...current.chunks, [key]: update } };
        const spent = debug ? afterHit : spendEnergy(afterHit);
        setInventory({ ...bag, expedition: damage ? hurtCharacter(spent, damage) : spent });
        if (died) {
          onDeath();
          onMessage("你已复活并回到初始区块。");
          return;
        }
        onMessage(`造成 ${Number(hit.toFixed(2))} 点伤害${damage ? `，受到 ${Number(damage.toFixed(2))} 点反击伤害` : ""}。`);
        return true;
      }
    }
    const milking = action === "collect" && id === "cow";
    const loot = action === "kill" ? animalDrops(current, chunk, id, individual, time) :
      [{ id: collection!.item, count: (id === "sheep" || id === "bighorn") ? 1 + Math.floor(randomAt(current.seed, chunk.x, chunk.z, 12300 + individual + time % 8191) * 3) : 1 }];
    const token = ++request.current;
    setBusy(true);
    onMessage("");
    try {
      const stacks = await Promise.all(loot.map(async ({ id: item, count }) => ({
        resource: await loadItemResource(item), count,
      })));
      const bag = getInventory();
      const latest = bag.expedition;
      if (!active.current || request.current !== token || !latest || latest.seed !== current.seed ||
        chunkKey(latest.position) !== key || latest.chunks[key] !== state ||
        (action === "collect" && (id === "sheep" || id === "bighorn") && !equippedGatheringTool(latest.gear, "shears"))) return;
      let slots = bag.slots;
      if (milking) {
        const filled = fillExplorationBucket(slots, stacks[0]);
        if (!filled.slots) {
          onMessage(filled.error);
          return;
        }
        slots = filled.slots;
      } else {
        for (const stack of stacks) {
          const added = putInto(slots, stack);
          if (added.rest) { onMessage("背包空间不足。"); return; }
          slots = added.slots;
        }
      }
      if (action === "kill") {
        update[animalKey(id)] = group.killed + 1;
        delete update[collectKey(id, individual)];
        delete update[animalDamageKey(id, individual)];
      } else {
        const delay = id === "chicken"
          ? Math.floor(randomAt(current.seed, chunk.x, chunk.z, 12400 + individual + time % 8191) * 300_001)
          : 0;
        update[collectKey(id, individual)] = time + collection!.cooldown + delay;
      }
      const survival = survivalOf(latest);
      const xp = action === "kill" ? 1 + Math.floor(randomAt(latest.seed, chunk.x, chunk.z, 12700 + individual) * 3) : 0;
      const afterAction = { ...latest,
        survival: { ...survival, xp: Math.min(1_000_000_000, survival.xp + xp) },
        chunks: { ...latest.chunks, [key]: update },
      };
      const expedition = action === "kill" && isDebugMode() ? afterAction : spendEnergy(afterAction);
      setInventory({ ...bag, slots, expedition });
      if (action === "kill" && getInventory().expedition?.chunks[key] === update) {
        recordQuestKill(animalQuestIds[id]);
        onMessage(`击杀${group.name}，获得 ${xp} XP。${stacks.length ? "" : "没有掉落物。"}`);
      }
      setNow(Date.now());
    } catch {
      if (active.current && request.current === token) onMessage("无法读取生物掉落数据。");
    } finally {
      if (active.current && request.current === token) setBusy(false);
    }
  }

  function cancelHunt() {
    if (huntFrame.current !== undefined) cancelAnimationFrame(huntFrame.current);
    huntFrame.current = undefined;
    request.current++;
    setBusy(false);
    setHunt(undefined);
  }

  function startHunt(id: AnimalId) {
    if (!here || busy || huntFrame.current !== undefined) return;
    onStartHunt();
    onMessage("");
    setHunt(id);
    scheduleRound();

    function scheduleRound() {
      const start = performance.now();
      if (huntProgress.current) huntProgress.current.value = 0;
      huntFrame.current = requestAnimationFrame(function advance(now) {
        const current = getInventory().expedition;
        if (!current || current.seed !== world.seed || chunkKey(current.position) !== key) {
          cancelHunt();
          return;
        }
        const elapsed = Math.min(now - start, attackDurationMs);
        if (huntProgress.current) huntProgress.current.value = elapsed;
        if (elapsed < attackDurationMs) {
          huntFrame.current = requestAnimationFrame(advance);
          return;
        }
        const pendingFrame = huntFrame.current;
        void act(id, "kill").then((repeat) => {
          if (!active.current || huntFrame.current !== pendingFrame) return;
          if (repeat) scheduleRound();
          else cancelHunt();
        });
      });
    }
  }

  if (!groups.length) return <p>这个区块没有发现中立生物。</p>;
  return <>{groups.map(({ id, name, remaining, killed }) => {
    const collection = id === "cow" || id === "chicken" || (id === "sheep" || id === "bighorn") ? animalCollection[id] : undefined;
    const state = world.chunks[key];
    const ready = Array.from({ length: remaining }, (_, index) => killed + index)
      .filter((individual) => (state?.[collectKey(id, individual)] ?? 0) <= now).length;
    const animal = animalCombat(world, chunk, id, killed);
    return <div className="expedition-ore expedition-monster" key={id}>
      <div>{name}<small>剩余 {remaining} 只{collection && ` · 可采集 ${ready} 只`}</small>
        {remaining > 0 && <CombatHealth name={name} health={animal.health} maxHealth={animal.maxHealth} />}
      </div>
      <div className="expedition-gather-actions">
        {hunt === id ? <button type="button" onClick={cancelHunt}>取消攻击</button>
          : <button type="button" disabled={!here || busy || !!hunt || !remaining} onClick={() => startHunt(id)}>攻击</button>}
        {collection && <button type="button" disabled={!here || busy || !!hunt || !ready || ((id === "sheep" || id === "bighorn") && !canShear)}
          title={(id === "sheep" || id === "bighorn") && !canShear ? "请在工具栏装备剪刀" : undefined}
          onClick={() => void act(id, "collect")}>{collection.label}</button>}
      </div>
      {hunt === id && <progress className="expedition-hunt-progress" ref={huntProgress}
        max={attackDurationMs} value={0} aria-label={`攻击${name}进度`} />}
    </div>;
  })}</>;
}
