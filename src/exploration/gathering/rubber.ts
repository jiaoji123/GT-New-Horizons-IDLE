import type { Stack } from "../../inventory/model";

export const RUBBER_LOG = "ic2:blockrubwood";
export const RUBBER_SAPLING = "ic2:blockrubsapling";
export const RUBBER_LOGS_PER_TREE = 5;
export const STICKY_RESIN = "ic2:itemharz";
export const TREETAP = "ic2:itemtreetap";
export const TREETAP_DURABILITY = 16;
export const RUBBER_TAPS_KEY = "resin/rubber-tree";

export const treetapRemaining = (stack: Stack) => Math.max(0, TREETAP_DURABILITY - (stack.wear ?? 0));
