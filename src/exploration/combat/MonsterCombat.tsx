import { isDebugMode } from "../../factory/board/debug-mode";
import { useEffect, useRef, useState } from "react";
import { loadItemResource } from "../../factory/machines/useMachinePicture";
import { putInto } from "../../factory/containers/chests/chest-transfer";
import { getInventory, setInventory } from "../../inventory/store";
import { recordQuestKill } from "../../quests/progress";
import { chunkMonsters, strikeMonster } from "./combat";
import { chunkKey, type Chunk, type Expedition } from "../world/world";

export const attackDurationMs = 1000;

export function CombatHealth({ name, health, maxHealth }: { name: string; health: number; maxHealth: number }) {
  return <div className="expedition-monster-health">
    <progress className="expedition-health-bar" aria-label={`${name}生命值`} value={health} max={maxHealth} />
    <small>生命 {Number(health.toFixed(2))} / {maxHealth}</small>
  </div>;
}

export function MonsterCombat({ world, chunk, onMessage, onStart, onDeath }: {
  world: Expedition;
  chunk: Chunk;
  onMessage: (message: string) => void;
  onStart: () => void;
  onDeath: () => void;
}) {
  const [target, setTarget] = useState<number>();
  const action = useRef<AbortController | undefined>(undefined);
  const frame = useRef(0);
  const progress = useRef<HTMLProgressElement>(null);
  const key = chunkKey(chunk);
  const here = chunkKey(world.position) === key;
  const monsters = chunkMonsters(world, chunk);

  useEffect(() => () => {
    action.current?.abort();
    cancelAnimationFrame(frame.current);
  }, []);

  function stop() {
    action.current?.abort();
    action.current = undefined;
    cancelAnimationFrame(frame.current);
    setTarget(undefined);
  }

  useEffect(() => {
    if (!here) stop();
  }, [here]);

  function start(index: number) {
    if (!here || action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setTarget(index);
    onStart();
    onMessage("");
    scheduleRound();

    function scheduleRound() {
      const started = performance.now();
      if (progress.current) progress.current.value = 0;
      frame.current = requestAnimationFrame(function advance(now) {
        if (controller.signal.aborted) return;
        const elapsed = Math.min(attackDurationMs, now - started);
        if (progress.current) progress.current.value = elapsed;
        if (elapsed === attackDurationMs) void settleRound();
        else frame.current = requestAnimationFrame(advance);
      });
    }

    async function settleRound() {
      const current = getInventory().expedition;
      if (!current || current.seed !== world.seed || chunkKey(current.position) !== key) {
        stop();
        return;
      }
      const mob = chunkMonsters(current, chunk).find((monster) => monster.index === index);
      if (!mob) {
        stop();
        return;
      }
      try {
        const debug = isDebugMode();
        let result = strikeMonster(current, mob, debug);
        const drops = await Promise.all(result.loot.map(async (loot) => ({
          count: loot.count, resource: await loadItemResource(loot.id),
        })));
        if (controller.signal.aborted) return;
        const latest = getInventory();
        const currentWorld = latest.expedition;
        const latestDebug = isDebugMode();
        if (currentWorld !== current || latestDebug !== debug) {
          if (!currentWorld || currentWorld.seed !== current.seed || currentWorld.position !== current.position ||
            currentWorld.chunks !== current.chunks || currentWorld.gear !== current.gear) {
            stop();
            return;
          }
          result = strikeMonster(currentWorld, mob, latestDebug);
        }
        let slots = latest.slots;
        for (const drop of drops) {
          const added = putInto(slots, drop);
          if (added.rest) {
            onMessage("背包空间不足，未结算此次攻击。");
            stop();
            return;
          }
          slots = added.slots;
        }
        setInventory({ ...latest, slots, expedition: result.world });
        if (getInventory().expedition !== result.world) {
          stop();
          return;
        }
        if (result.killed) recordQuestKill(mob.id);
        if (result.died) onDeath();
        onMessage(result.died ? "你已复活并回到初始区块。" :
          result.killed ? `击杀${mob.name}，获得 ${result.xp} XP。` :
            result.exploded ? `苦力怕爆炸，受到 ${Number(result.damage.toFixed(2))} 点伤害。` :
              `造成 ${Number(result.hit.toFixed(2))} 点伤害，受到 ${Number(result.damage.toFixed(2))} 点伤害。`);
        if (result.killed || result.exploded || result.died) stop();
        else scheduleRound();
      } catch {
        if (controller.signal.aborted) return;
        onMessage("无法读取怪物掉落数据。");
        stop();
      }
    }
  }

  if (!monsters.length) return <p>此区块没有可战斗的怪物。</p>;
  return <>{monsters.map((mob) => <div className="expedition-ore expedition-monster" key={mob.index}>
    <div>
      {mob.rank && `${mob.rank} · `}{mob.name}
      <CombatHealth name={mob.name} health={mob.health / 100} maxHealth={mob.maxHealth / 100} />
      <small>护甲 {mob.armor} · 基础伤害 {mob.attack}</small>
      {mob.traits.length > 0 && <small>{mob.traits.join("、")}</small>}
    </div>
    {target === mob.index
      ? <button type="button" onClick={stop}>取消攻击</button>
      : <button type="button" disabled={!here || target !== undefined} onClick={() => start(mob.index)}>攻击</button>}
    {target === mob.index && <progress className="expedition-hunt-progress" ref={progress}
      aria-label="攻击进度" value={0} max={attackDurationMs} />}
  </div>)}</>;
}
