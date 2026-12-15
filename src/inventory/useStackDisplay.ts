import { useEffect, useState } from "react";
import { loadItemResource } from "../factory/machines/useMachinePicture";
import type { IndexedResource } from "../items/types";
import type { Stack } from "./model";

export function useStackDisplay(stacks: readonly (Stack | null)[], hoveredId?: string) {
  const [details, setDetails] = useState<Map<string, IndexedResource | null>>(() => new Map());
  const missing = new Set<string>();
  for (const stack of stacks) {
    const resource = stack?.resource;
    if (resource?.kind === "item" && !details.has(resource.id) &&
      (resource.id === hoveredId || !resource.iconPath || !resource.displayName || resource.displayName === resource.id)) missing.add(resource.id);
  }
  const key = JSON.stringify([...missing].sort());
  useEffect(() => {
    let active = true;
    const ids = JSON.parse(key) as string[];
    if (!ids.length) return;
    void Promise.all(ids.map(async (id) => {
      try {
        return [id, await loadItemResource(id)] as const;
      } catch {
        return [id, null] as const;
      }
    })).then((loaded) => {
      if (!active) return;
      setDetails((current) => {
        const next = new Map([...current, ...loaded]);
        while (next.size > 256) next.delete(next.keys().next().value!);
        return next;
      });
    });
    return () => { active = false; };
  }, [key]);

  return (resource: IndexedResource): IndexedResource => {
    const item = details.get(resource.id);
    return item ? { ...resource, iconPath: resource.iconPath || item.iconPath,
      displayName: item.displayName || resource.displayName,
      translatedName: resource.translatedName || item.translatedName,
      exportedName: item.exportedName ?? resource.exportedName,
      shiftTooltip: item.shiftTooltip ?? resource.shiftTooltip,
      nbtTooltips: item.nbtTooltips ?? resource.nbtTooltips,
      tooltip: item.tooltip ?? resource.tooltip } : resource;
  };
}
