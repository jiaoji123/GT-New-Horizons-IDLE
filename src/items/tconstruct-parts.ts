import { stencilPatterns } from "../recipes/tinkers/tinkers-stations";
import parts from "./tconstruct-parts.json";
import type { IndexedResource } from "./types";

const partsById = new Map<string, IndexedResource>([...parts, ...stencilPatterns].map((part) => [part.id, part]));
export const tinkersParts = [...partsById.values()];

export const tinkersPart = (id: string) => partsById.get(id.toLowerCase());
