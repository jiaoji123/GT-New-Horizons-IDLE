import { createContext } from "react";
import type { LanCommand } from "./protocol";

export type SendGuestAction = (command: LanCommand, onSettled?: (accepted: boolean) => void) => void;

export const LanGuestActions = createContext<SendGuestAction | null>(null);
