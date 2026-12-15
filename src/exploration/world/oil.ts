import { dimensionOf, randomAt, type Chunk, type Expedition } from "./world";

export const OIL_REGION_SIZE = 8;

export function oilForRegion(world: Expedition, regionX: number, regionZ: number): Chunk | undefined {
  if (dimensionOf(world) !== "overworld") return;
  if (randomAt(world.seed, regionX, regionZ, 27510) >= 0.5) return;
  return {
    x: regionX * OIL_REGION_SIZE + Math.floor(randomAt(world.seed, regionX, regionZ, 27511) * OIL_REGION_SIZE),
    z: regionZ * OIL_REGION_SIZE + Math.floor(randomAt(world.seed, regionX, regionZ, 27512) * OIL_REGION_SIZE),
  };
}

export function hasOil(world: Expedition, chunk: Chunk): boolean {
  const oil = oilForRegion(world, Math.floor(chunk.x / OIL_REGION_SIZE), Math.floor(chunk.z / OIL_REGION_SIZE));
  return oil?.x === chunk.x && oil.z === chunk.z;
}

// Dreamcraft's reservoir uses x² + 3y² + z² <= r² with the vertical range clipped by two blocks.
const reservoirBlocks = Array.from({ length: 8 }, (_, index) => {
  const radius = 8 + index;
  let blocks = 0;
  for (let y = 2 - radius; y <= radius - 2; y++) {
    for (let x = -radius; x <= radius; x++) {
      const zSquared = radius ** 2 - x ** 2 - 3 * y ** 2;
      if (zSquared >= 0) blocks += 2 * Math.floor(Math.sqrt(zSquared)) + 1;
    }
  }
  return blocks;
});

export function oilDepositAmount(world: Expedition, chunk: Chunk) {
  if (!hasOil(world, chunk)) return 0;
  return reservoirBlocks[Math.floor(randomAt(world.seed, chunk.x, chunk.z, 27513) * reservoirBlocks.length)];
}
