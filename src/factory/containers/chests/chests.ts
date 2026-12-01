/** The chests offered by the card menu. Slots follow the capacities of the actual GTNH chests. */
export interface ChestDefinition {
  id: string;
  itemId: string;
  label: string;
  art: string;
  slots: number;
  patternOnly?: boolean;
  searchText: string;
}

const art = (name: string) => `/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/${name}`;

export const CHESTS: readonly ChestDefinition[] = [
  {
    id: "chest:minecraft:chest",
    itemId: "minecraft:chest",
    label: "箱子",
    art: art("chest-dea433e79c7b.png"),
    slots: 27,
    searchText: "箱子 chest 原版 27",
  },
  {
    id: "chest:appliedenergistics2:tile.blockskychest",
    itemId: "appliedenergistics2:tile.blockskychest",
    label: "陨石箱子",
    art: art("sky_stone_chest-79bf0cb22ec2.png"),
    slots: 36,
    searchText: "陨石箱子 AE2 sky stone chest 36",
  },
  {
    id: "chest:minecraft:trapped_chest",
    itemId: "minecraft:trapped_chest",
    label: "陷阱箱",
    art: art("trapped_chest-a0474d5b6c01.png"),
    slots: 27,
    searchText: "陷阱箱 trapped chest 原版 27",
  },
  {
    id: "chest:minecraft:ender_chest",
    itemId: "minecraft:ender_chest",
    label: "末影箱子",
    art: art("personal_ender_chest-c6526d015871.png"),
    slots: 27,
    searchText: "末影箱子 ender chest 27",
  },
  {
    id: "chest:ironchest:copper",
    itemId: "ironchest:blockironchest@3",
    label: "铜箱子",
    art: art("copper_chest-d0ea4cc901bd.png"),
    slots: 45,
    searchText: "铜箱子 copper chest ironchest 45",
  },
  {
    id: "chest:ironchest:iron",
    itemId: "ironchest:blockironchest",
    label: "铁箱子",
    art: art("iron_chest-bf25fa2dde91.png"),
    slots: 54,
    searchText: "铁箱子 iron chest ironchest 54",
  },
  {
    id: "chest:ironchest:steel",
    itemId: "ironchest:blockironchest@4",
    label: "钢箱子",
    art: art("steel_chest-f781eb1e0536.png"),
    slots: 72,
    searchText: "钢箱子 steel chest ironchest 72",
  },
  {
    id: "chest:ironchest:gold",
    itemId: "ironchest:blockironchest@1",
    label: "金箱子",
    art: art("gold_chest-6f579e9e7d34.png"),
    slots: 81,
    searchText: "金箱子 gold chest ironchest 81",
  },
  {
    id: "chest:ironchest:diamond",
    itemId: "ironchest:blockironchest@2",
    label: "钻石箱子",
    art: art("diamond_chest-a56facfddf8c.png"),
    slots: 108,
    searchText: "钻石箱子 diamond chest ironchest 108",
  },
  {
    id: "chest:ironchest:crystal",
    itemId: "ironchest:blockironchest@5",
    label: "水晶箱子",
    art: art("crystal_chest-d5a657179921.png"),
    slots: 108,
    searchText: "水晶箱子 crystal chest ironchest 108",
  },
  {
    id: "chest:ironchest:obsidian",
    itemId: "ironchest:blockironchest@6",
    label: "黑曜石箱子",
    art: art("obsidian_chest-18ee1be867d6.png"),
    slots: 108,
    searchText: "黑曜石箱子 obsidian chest ironchest 108",
  },
  {
    id: "chest:ironchest:dark_steel",
    itemId: "ironchest:blockironchest@9",
    label: "玄钢箱子",
    art: art("dark_steel_chest-7c68ccdd6d2e.png"),
    slots: 108,
    searchText: "玄钢箱子 dark steel chest ironchest 108",
  },
  {
    id: "chest:ironchest:dirt",
    itemId: "ironchest:blockironchest@7",
    label: "泥箱子9000",
    art: art("dirtchest_9000-6af9ee7cf029.png"),
    slots: 1,
    searchText: "泥箱子 dirt chest 9000 ironchest 1",
  },
  ...[
    ["tconstruct:toolstationblock@5", "pattern_chest-f41a2a774fbf.png"],
    ["tconstruct:craftingslab@4", "pattern_chest-b1a5cb43116b.png"],
  ].map(([itemId, image]) => ({
    id: "chest:" + itemId, itemId, label: "模具箱子", art: art(image), slots: 36,
    patternOnly: true, searchText: "匠魂 模具箱子 pattern chest",
  })),
];

export const chestById = (id: string | undefined) =>
  CHESTS.find((chest) => chest.id === id) ?? CHESTS[0];

export const chestForItem = (id: string) => {
  const itemId = id.toLowerCase().replace(/@(?:0|32767)$/, "");
  return CHESTS.find((chest) => chest.itemId === itemId);
};

export function chestGridColumns(slots: number) {
  if (slots >= 72 && slots % 12 === 0) return 12;
  return Math.min(9, slots);
}
