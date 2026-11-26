import { carryRuleStructure } from "../energy/machine-rules";
import type { PackState } from "./pack-core";
import type { BoardNode } from "../board/node-types";
import type { EnergyState } from "../energy/model";

export const packPowerSide = (pack: PackState) =>
  (pack.simulation ?? pack).euT < 0 ? "output" : pack.energyCapacity > 0 ? "input" : undefined;

export type FactoryNode = Extract<BoardNode, { type: "pack" }>;

// Lend for a single operation and settle only what it actually used. Local EU always pays first.
export function spendFactoryEnergy<T extends { energy: EnergyState }>(
  machine: BoardNode,
  energy: EnergyState,
  nodes: Map<string, BoardNode>,
  owners: ReadonlyMap<string, FactoryNode>,
  run: (available: EnergyState) => T,
): T {
  const pools: FactoryNode[] = [];
  const seen = new Set<string>();
  let board = machine.board;
  while (board && !seen.has(board)) {
    seen.add(board);
    const owner = owners.get(board);
    const current = owner && nodes.get(owner.id);
    if (current?.type !== "pack") break;
    if (current.data.pack.energy > 0) pools.push(current);
    board = current.board;
  }
  if (!pools.length) return run(energy);
  const available = energy.stored + pools.reduce((sum, pool) => sum + pool.data.pack.energy, 0);
  const result = run(carryRuleStructure(energy, { ...energy, stored: available }));
  const used = Math.max(0, available - result.energy.stored);
  if (!used) return { ...result, energy };
  let deficit = Math.max(0, used - energy.stored);
  for (const pool of pools) {
    if (!deficit) break;
    const pack = pool.data.pack;
    const debit = Math.min(deficit, pack.energy);
    nodes.set(pool.id, { ...pool, data: { ...pool.data, pack: { ...pack, energy: pack.energy - debit } } });
    deficit -= debit;
  }
  return { ...result, energy: { ...result.energy, stored: Math.max(0, energy.stored - used) } };
}
