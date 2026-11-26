import { createContext } from "react";

export const LocateBoardNode = createContext<((id: string) => void) | null>(null);
