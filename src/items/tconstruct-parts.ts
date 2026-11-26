import parts from "./tconstruct-parts.json";
import type { IndexedResource } from "./types";

export const tinkersParts: readonly IndexedResource[] = parts;
const partsById = new Map(tinkersParts.map((part) => [part.id, part]));

export const tinkersPart = (id: string) => partsById.get(id.toLowerCase());
