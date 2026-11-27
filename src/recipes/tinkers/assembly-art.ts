import { assembledTool } from "./assembly";
import type { IndexedResource } from "../../items/types";

const rendered = new Map<string, Promise<string | undefined>>();

export function assembledToolArt(resource: IndexedResource) {
  const assembly = assembledTool(resource);
  if (!assembly) return;
  const key = JSON.stringify([resource.id, ...assembly.parts.map((part) => part.materialId)]);
  const existing = rendered.get(key);
  if (existing) return existing;
  const pending = render(assembly).catch(() => undefined);
  rendered.set(key, pending);
  if (rendered.size > 128) rendered.delete(rendered.keys().next().value!);
  return pending;
}

async function render({ tool, parts }: NonNullable<ReturnType<typeof assembledTool>>) {
  const art: Readonly<Record<string, string | undefined>> = (await import("./assembly-sprites.json")).default;
  const canvas = document.createElement("canvas"), layer = document.createElement("canvas");
  canvas.width = layer.width = 16;
  canvas.height = layer.height = 16;
  const ctx = canvas.getContext("2d");
  const overlay = layer.getContext("2d", { willReadFrequently: true });
  if (!ctx || !overlay) return;
  for (const index of [1, 0, 2, 3]) {
    const part = parts[index], suffix = tool.layers[index];
    if (!part || !suffix) continue;
    const dedicated = art[`${tool.folder}/${part.id}${suffix}`];
    const encoded = dedicated ?? art[`${tool.folder}/${suffix}`];
    if (!encoded) return;
    const image = new Image();
    image.src = "data:image/png;base64," + encoded;
    await image.decode();
    if (dedicated) {
      ctx.drawImage(image, 0, 0, 16, 16);
      continue;
    }
    overlay.clearRect(0, 0, 16, 16);
    overlay.drawImage(image, 0, 0, 16, 16);
    const pixels = overlay.getImageData(0, 0, 16, 16);
    const rgb = [part.color >>> 16 & 255, part.color >>> 8 & 255, part.color & 255];
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] *= rgb[0] / 255;
      pixels.data[i + 1] *= rgb[1] / 255;
      pixels.data[i + 2] *= rgb[2] / 255;
    }
    overlay.putImageData(pixels, 0, 0);
    ctx.drawImage(layer, 0, 0);
  }
  return canvas.toDataURL();
}
