import { createContext } from "react";
import type { LanCommand } from "./protocol";
import type { Inventory } from "../inventory/model";

export type GuestActionSettled = (accepted: boolean, inventory?: Inventory) => void;
export type SendGuestAction = (command: LanCommand, onSettled?: GuestActionSettled) => void;

export const LanGuestActions = createContext<SendGuestAction | null>(null);
