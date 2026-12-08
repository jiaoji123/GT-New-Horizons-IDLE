import { overworldOreTier } from "../../../exploration/world/overworld-ores";
import { equippedGatheringTool, miningTool, type Expedition } from "../../../exploration/world/world";
import { availableOutput, canMine, extractVein, selectedVeinOre, veinOreEnabled, veinStateDefinition, type VeinState } from "./vein-core";

type Job = { id: string; progress: number; status: string };
let job: Job | undefined;
let remoteTool: ReturnType<typeof miningTool> | null | undefined;
const listeners = new Set<() => void>();
export const manualVeinJob = () => job;
export const subscribeManualVein = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function publish(next: Job | undefined) {
  if (next?.id === job?.id && next?.progress === job?.progress && next?.status === job?.status) return;
  job = next;
  for (const listener of listeners) listener();
}
export function stopManualVein(id?: string) {
  if (id !== undefined && job?.id !== id) return;
  remoteTool = undefined;
  publish(undefined);
}
export function toggleManualVein(id: string, remote?: Expedition | null) {
  if (job?.id === id) stopManualVein();
  else {
    remoteTool = remote === undefined ? undefined : miningTool(equippedGatheringTool(remote?.gear, "pickaxe")) ?? null;
    publish({ id, progress: 0, status: "手动采掘" });
  }
}

export const manualVeinTool = (world?: Expedition) =>
  remoteTool === undefined ? miningTool(equippedGatheringTool(world?.gear, "pickaxe")) : remoteTool;

export function advanceManualVein(id: string, vein: VeinState, seconds: number, world?: Expedition, eligibleStock?: Record<string, number>): VeinState {
  if (job?.id !== id) return vein;
  if (!vein.continuousMining) { stopManualVein(id); return vein; }
  if (!availableOutput(vein)) {
    stopManualVein();
    return vein;
  }
  const tool = manualVeinTool(world);
  const ores = veinStateDefinition(vein).ores;
  const eligible = ores.filter((ore) => vein.remaining[ore.id] > 0 && veinOreEnabled(vein, ore.id) &&
    (!selectedVeinOre(vein) || vein.outputId === ore.id));
  const allowed = new Set(eligible.filter((ore) => tool &&
    (eligibleStock ? eligibleStock[ore.id] > 0 : tool.tier >= (ore.tier ?? overworldOreTier(ore.id) ?? 1))).map((ore) => ore.id));
  const accepts = (oreId: string) => allowed.has(oreId);
  if (!tool || !allowed.size || !canMine(vein, accepts)) {
    publish({ ...job, status: !tool ? "请装备镐" : !allowed.size ? "镐的采掘等级不足" : "输出缓存已满，等待腾出空间" });
    return vein;
  }
  const budget = job.progress + seconds * tool.speed / 12;
  const count = Math.floor(budget + 1e-9);
  let next = vein;
  for (let index = 0; index < count; index++) {
    const result = extractVein(next, Math.random(), (ore) =>
      accepts(ore) && (!eligibleStock || vein.remaining[ore] - next.remaining[ore] < eligibleStock[ore]));
    if (!result.drop) break;
    next = result.vein;
  }
  publish({ ...job, progress: Math.max(0, budget - count), status: "手动采掘" });
  return next;
}
