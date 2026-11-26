import { createContext } from "react";
import type { BoardNode } from "./node-types";

export const WorldNodeAccess = createContext<{
  read: () => readonly BoardNode[];
  update: (id: string, edit: (node: BoardNode, nodes: readonly BoardNode[]) => BoardNode) => void;
} | null>(null);

export const WorldNodes = createContext<readonly BoardNode[]>([]);
