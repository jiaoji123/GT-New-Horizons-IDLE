export type QuestItem = { id: string; count: number; name?: string; icon?: string; ore?: string; nbt?: unknown };
export type QuestEntry = { type: string; items: QuestItem[]; data: Record<string, unknown> };
export type Chapter = { id: string; title: string; description: string; icon: QuestItem };
export type Quest = {
  id: string;
  title: string;
  description: string;
  icon: QuestItem;
  parents: string[];
  main: boolean;
  flags: Record<string, unknown>;
  tasks: QuestEntry[];
  rewards: QuestEntry[];
};
export type Placement = { id: string; x: number; y: number; width: number; height: number };
export type QuestIndex = {
  dataset: string;
  chapters: Chapter[];
  quests: Record<string, { title: string; chapters: string[]; main: boolean; parents: string[]; logic?: string }>;
};
export type QuestChapter = { placements: Placement[]; quests: Record<string, Quest> };
