import type { StructureStackAction } from "../factory/machines/construction/structure-stack";
import type { WorldDelta } from "./world-delta";
import type { AELink } from "../ae/storage/model";
import type { AssemblyOfferId } from "../ae/crafting/assembly-orders";
import type { Inventory } from "../inventory/model";
import type { SpatialAction } from "../factory/machines/construction/spatial";
import type { EquipmentSlot } from "../exploration/world/world";
import type { EquipmentSource } from "../exploration/character/equipment";
import type { QuestProgress } from "../quests/progress";
import type { BoardSave } from "../factory/board/persistence";
import type { BreedingLayer } from "../factory/agriculture/breeding/core";
import type { FarmAction } from "../factory/agriculture/breeding/industrial-farm";

export type QuestAction =
  | { kind: "confirm"; index: number }
  | { kind: "complete" }
  | { kind: "claim"; choices: Record<number, number> };

export type PendingRecipeWire = { nodeId: string; handleId: string; recipe: string; side: "input" | "output" };

export type LanCommand =
  | { type: "station-access"; id: string; access: import("../factory/machines/crafting-station-access").StationAccess }
  | { type: "structure-stack"; id: string; action: StructureStackAction }
  | { type: "spatial-construction"; id: string; action: SpatialAction }
  | { type: "quest"; id: string; chapterId: string; action: QuestAction }
  | { type: "bag-return-held"; preferred: number | null }
  | { type: "bag-hotbar"; slot: number; previous: number | null }
  | { type: "bag"; slot: number; right: boolean; mode?: "shift" | "gather" }
  | { type: "bag-distribute"; slots: number[]; right: boolean }
  | { type: "toolbox-slot"; slot: number; right: boolean }
  | { type: "trash-filter"; id: string; filter: import("../factory/wires/wire-filter").WireFilter }
  | { type: "bag-sort" }
  | { type: "ore-finder-sample"; slot: number | null }
  | { type: "equipment-slot"; slot: EquipmentSlot; source: EquipmentSource }
  | { type: "bag-trash-slot"; slot: number; toolbox: boolean }
  | { type: "bag-trash"; right: boolean; heldOnly?: boolean }
  | { type: "special-place"; card: "empty-drawer" | "vein" | "oil" | "plant" | "trash" | "ae" | "assembler" | "debug-power" | "non-recipe"; choice?: string; tier?: string; board?: string; x: number; y: number }
  | { type: "breeding-plot"; id: string; index: number; remove?: boolean; layer?: BreedingLayer }
  | { type: "breeding-fill" | "breeding-reclaim"; id: string; indexes: number[]; layer: BreedingLayer; itemId: string }
  | { type: "breeding-resize"; id: string; width: number; height: number }
  | { type: "breeding-collapse"; id: string; collapsed: boolean }
  | { type: "breeding-till"; id: string }
  | { type: "breeding-harvest"; id: string }
  | { type: "breeding-discard"; id: string; indexes: number[] }
  | { type: "crop-manager-toggle"; id: string }
  | { type: "industrial-farm"; id: string; edit: FarmAction }
  | { type: "crop-manager-tier"; id: string; tier: number }
  | { type: "crop-manager-supply"; id: string; key: "water" | "fertilizer"; enabled: boolean }
  | { type: "special-action"; id: string; action: "produce" | "expand" | "toggle" | "upgrade" | "output" | "cover" | "crop" | "merge" | "disableOre" | "deleteOre" | "manualVein" | "manualMode" | "veinPin"; choice?: string | null }
  | { type: "debug"; id: string; slot?: number; fromResourceIndex?: boolean }
  | { type: "pack"; ids: string[] }
  | { type: "unpack"; id: string }
  | { type: "pack-rename"; id: string; title: string }
  | { type: "delete-nodes"; ids: string[]; wireIds?: string[] }
  | { type: "move"; id: string; x: number; y: number; lootChestId?: string }
  | { type: "place"; itemId?: string; defaultAutoRecipe?: boolean; free?: boolean; bulk?: boolean; adjacentTo?: string; board?: string; x: number; y: number }
  | { type: "loot-open"; board?: string; x: number; y: number }
  | { type: "loot-take-selected"; ids: string[] }
  | { type: "loot-take-all"; id: string }
  | { type: "loot-take"; id: string; slot: number }
  | { type: "place-chest"; chestId: string; fromHand?: boolean; board?: string; x: number; y: number }
  | { type: "harvest-output"; id: string; resourceId: string; right: boolean }
  | { type: "machine-rename"; id: string; title: string }
  | { type: "nonrecipe-toggle"; id: string; paused: boolean }
  | { type: "nonrecipe-clear-slot"; id: string; side: "inputs" | "outputs"; key: string }
  | { type: "nonrecipe-setting"; id: string; key: string; value: string }
  | { type: "giant-output-hatch"; id: string; key: string }
  | { type: "liquid-air-hatch"; id: string }
  | { type: "shared-recipe-remove"; id: string; section: number }
  | { type: "shared-recipe-move"; id: string; section: number; direction: -1 | 1 }
  | { type: "shared-recipe-copy-limit"; id: string; section: number; limit: number | null; expectedRecipe: string }
  | { type: "shared-recipe-priority"; id: string; section: number; priority: number; expectedRecipe: string }
  | { type: "machine-pin-setting"; id: string; setting: import("../factory/machines/machine-setting-pins").MachineSettingId }
  | { type: "machine-clear-energy"; id: string }
  | { type: "machine-virtual-circuit"; id: string; value: number }
  | { type: "machine-unique-inputs"; id: string; enabled: boolean }
  | { type: "machine-clear-cache"; id: string; side: "inputs" | "outputs" }
  | { type: "machine-automatic"; id: string; enabled: boolean }
  | { type: "machine-auto-lock-slot"; id: string; index: number }
  | { type: "furnace-mode"; id: string; automatic: boolean }
  | { type: "furnace-fuel"; id: string; fuelId: string }
  | { type: "slot"; id: string; side: "inputs" | "outputs" | "fuel"; key: string; right: boolean; outputLimit?: number }
  | { type: "recipe"; id: string; recipeId: string; pendingWire?: PendingRecipeWire; recipeEdit?: import("../factory/machines/edit-machine-recipes").RecipeEdit }
  | { type: "craft"; recipeId: string; target?: number | "all"; station?: string }
  | { type: "vending-slot"; id: string; area: import("../factory/machines/vending/vending").VendingArea; indices: number[]; mode: "click" | "shift" | "drag" | "gather" | "collect-output"; right: boolean }
  | { type: "vending-deposit"; id: string; slot: number }
  | { type: "vending-withdraw"; id: string; currency?: string }
  | { type: "vending-eject-items"; id: string }
  | { type: "vending-buy"; id: string; trade: string }
  | { type: "drying-rack"; id: string; indices: number[]; shift: boolean; collect?: boolean }
  | { type: "rocket-launch"; id: string; action: import("../factory/machines/rocket-launch").LaunchAction }
  | { type: "card-fluid"; id: string; side: "inputs" | "outputs"; key: string; right: boolean }
  | { type: "cauldron"; id: string; action: import("../factory/containers/cauldron/cauldron").CauldronAction }
  | { type: "tinkers-smeltery"; id: string; action: import("../factory/smeltery/actions").SmelteryAction }
  | { type: "tinkers-part"; id: string; materialSlot: number } & ({ patternSlot: number; patternId?: never } | { patternId: string; patternSlot?: never })
  | { type: "tinkers-stencil"; id: string; output: string; slot: number }
  | { type: "nasa-blueprint-slot"; id: string; pageId: number }
  | { type: "nasa-unlock"; id: string; pageId: number }
  | { type: "nasa-assemble"; id: string; pageId: number; variant: number }
  | { type: "tinkers-assemble"; id: string; tool: string; parts: import("../recipes/tinkers/assembly").AssemblySelection[] }
  | { type: "chest-slot"; id: string; area: "chest" | "bag"; slot: number; right: boolean; shift: boolean }
  | { type: "chest-close"; id: string }
  | { type: "chest-sort"; id: string }
  | { type: "chest-gesture"; id: string; slots: number[]; right: boolean; collect: boolean }
  | { type: "ae-disk"; id: string; row: number; cell: number | null; fromBag?: number }
  | { type: "ae-lines"; id: string }
  | { type: "ae-link-add" | "ae-link-remove"; id: string; target: string }
  | { type: "ae-link-edit"; id: string; target: string; edit: Pick<Partial<AELink>, "supply" | "receive" | "batches" | "rate" | "whitelist"> }
  | { type: "ae-pattern"; id: string; slot: number; recipeId: string | null; core?: string; group?: number }
  | { type: "ae-machine-mode"; id: string; mode: "fixed" | "ae" }
  | { type: "ae-assembler-slot"; id: string; group: number; slot: number | null }
  | { type: "ae-order"; id: string; offer: AssemblyOfferId; quantity: number; preview: string }
  | { type: "ae-deposit"; id: string; right: boolean; fromBag?: number }
  | { type: "ae-withdraw"; id: string; itemKey: string; right: boolean; shift: boolean }
  | { type: "drawer-switch-kind"; id: string }
  | { type: "buffer-overflow"; id: string; enabled: boolean }
  | { type: "drawer-manager-tank-upgrade"; id: string; index: number; shift: boolean }
  | { type: "drawer-manager-take"; id: string; drawers: string[]; shift?: boolean; right?: boolean }
  | { type: "drawer-manager-toggle"; id: string; drawer: string }
  | { type: "buffer-slot"; id: string; right: boolean }
  | { type: "rc-tank-lock-fluid"; id: string; locked: boolean }
  | { type: "rc-tank-clear"; id: string }
  | { type: "rc-tank-build"; id: string; draft: import("../factory/machines/rc-tank/model").RcTankState }
  | { type: "construction"; id: string; choices: Record<string, string> }
  | { type: "structure"; id: string; key: string; oldId: string; replacementId: string }
  | { type: "buffer-upgrade"; id: string; shift?: boolean; remove?: number; install?: number }
  | { type: "machine-stack"; id: string; bulk?: boolean }
  | { type: "machine-withdraw"; id: string; amount: number }
  | { type: "debug-power"; id: string; patch: { tier?: number; amps?: number; enabled?: boolean; globalSupply?: boolean } }
  | { type: "boiler-fuel"; id: string; fuel: string }
  | { type: "power-device-toggle"; id: string; setting: "enabled" | "stepUp" }
  | { type: "power-device-fuel"; id: string; fuelId: string }
  | { type: "power-device-clear-slot"; id: string; slot: "fuel" | "empty" }
  | { type: "power-device-slot"; id: string; slot: "fuel" | "empty" | "battery"; right: boolean }
  | { type: "smeltery-drawer-deposit"; id: string }
  | { type: "smeltery-drawer-select"; id: string; kind: "item" | "fluid"; resourceId: string }
  | { type: "wire-container"; id: string; handle: string; x: number; y: number }
  | { type: "wire-insert"; id: string; x: number; y: number }
  | { type: "wire-points"; id: string; points: { x: number; y: number }[] }
  | { type: "wire-material-settings"; id: string; limit?: number | null; filter?: import("../factory/wires/wire-filter").WireFilter }
  | { type: "wire-remove-pipe"; id: string }
  | { type: "wire-install"; id: string; fromBag?: number }
  | { type: "wire-rate"; id: string; rate: number; unit: string; powerLimit?: { voltage: number; amps: number } }
  | { type: "wire-delete" | "wire-clear-path"; id: string }
  | { type: "wire-delete-many"; ids: string[] }
  | { type: "wire-hide"; id: string; hidden: boolean }
  | { type: "wire-pause"; id: string; paused: boolean }
  | { type: "wire"; replaceId?: string; source: string; sourceHandle: string; target: string; targetHandle: string };

export const LAN_PROTOCOL = 3;
export type LanState = {
  epoch: string;
  world?: LanWorld;
  deltas?: WorldDelta[];
  revision: number;
  inventory?: Inventory;
  receipts?: LanReceipt[];
  bagRevision: number;
};

export type LanWorld = BoardSave & { quests?: QuestProgress };
export type LanRequest = { id: string; player: string; command: LanCommand };
export type LanReceipt = { id: string; message?: string };
export type LanResult = LanReceipt & { player: string; inventory?: Inventory };
export type HostRoom = { code: string; token: string };

export class LanHttpError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function lanCall<T>(action: string, data: object, signal?: AbortSignal, host?: string, transfer?: (sent: number, received: number) => void): Promise<T> {
  const url = host ? `/api/lan/remote/${action}?host=${encodeURIComponent(host)}` : `/api/lan/${action}`;
  const body = JSON.stringify({ ...data, protocol: LAN_PROTOCOL });
  if (transfer) transfer(new TextEncoder().encode(body).byteLength, 0);
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body, signal,
  });
  const payload = transfer ? await response.arrayBuffer() : undefined;
  if (payload) transfer?.(0, payload.byteLength);
  const result = payload ? JSON.parse(new TextDecoder().decode(payload)) : await response.json();
  if (!response.ok) throw new LanHttpError(result.error ?? "联机请求失败", response.status);
  return result as T;
}
