import { registerPerformanceGauge } from "../../performance/metrics";
import { useEffect, useState } from "react";
import type { IndexedResource } from "../../items/types";
const requests = new Map<string, Promise<IndexedResource>>();
const pictures = new Map<string, Promise<IndexedResource>>();
registerPerformanceGauge("物品信息缓存（上限128）", () => pictures.size);
registerPerformanceGauge("物品信息在途请求", () => requests.size);
export function loadResource(kind: "item" | "fluid", id: string): Promise<IndexedResource> {
  const key = `${kind}:${id}`;
  const cached = pictures.get(key);
  if (cached) return cached;
  const inflight = requests.get(key);
  if (inflight) return inflight;
  const request = fetch(`/api/resource?kind=${kind}&id=${encodeURIComponent(id)}`)
    .then(async (response) => {
      if (!response.ok) throw new Error("本地物品信息读取失败");
      const resource = await response.json() as IndexedResource;
      pictures.set(key, Promise.resolve(resource));
      if (pictures.size > 128) pictures.delete(pictures.keys().next().value!);
      return resource;
    })
    .finally(() => requests.delete(key));
  requests.set(key, request);
  return request;
}
export const loadItemResource = (id: string) => loadResource("item", id);
export function useMachinePicture(id: string | null = "minecraft:furnace", kind: "item" | "fluid" = "item") {
  const [picture, setPicture] = useState<{ id: string; resource: IndexedResource }>();
  useEffect(() => {
    if (!id) return;
    let active = true;
    const pending = loadResource(kind, id);
    void pending.then(
      (resource) => {
        if (active) setPicture({ id, resource });
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [id, kind]);
  return picture?.id === id && picture.resource.kind === kind ? picture.resource : undefined;
}

export function useIndexedFluidArt<T extends IndexedResource>(resource: T): T {
  const indexed = useMachinePicture(resource.kind === "fluid" ? resource.id : null, "fluid");
  return indexed ? { ...resource, iconPath: indexed.iconPath, dominantColor: indexed.dominantColor } : resource;
}
