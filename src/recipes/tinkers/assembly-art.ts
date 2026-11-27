import { assembledTool } from "./assembly";
import type { IndexedResource } from "../../items/types";

type Assembly = NonNullable<ReturnType<typeof assembledTool>>;
const rendered = new Map<string, Promise<string | undefined>>();
const effectNames: Readonly<Record<number, string | undefined>> = {
  0: "emerald", 1: "diamond", 2: "redstone", 3: "piston", 4: "moss", 6: "lava",
  8: "necrotic", 11: "quartz",
};

export function assembledToolArt(resource: IndexedResource) {
  const assembly = assembledTool(resource);
  if (!assembly) return;
  const effects = Array.from({ length: 9 }, (_, i) => assembly.stats[`Effect${i + 1}`])
    .filter((id): id is number => typeof id === "number").map((id) => effectNames[id]).filter(Boolean);
  const key = JSON.stringify([resource.id, assembly.stats.Broken, effects,
    ...assembly.parts.map((part) => [part.id, part.color, part.explicitColor])]);
  const existing = rendered.get(key);
  if (existing) return existing;
  const pending = render(assembly, effects).catch(() => undefined);
  rendered.set(key, pending);
  if (rendered.size > 128) rendered.delete(rendered.keys().next().value!);
  return pending;
}

async function render({ tool, parts, stats }: Assembly, effects: Array<string | undefined>) {
  const art: Readonly<Record<string, string | undefined>> = (await import("./assembly-sprites.json")).default;
  const canvas = document.createElement("canvas"), layer = document.createElement("canvas");
  canvas.width = layer.width = 16;
  canvas.height = layer.height = 16;
  const ctx = canvas.getContext("2d");
  const overlay = layer.getContext("2d", { willReadFrequently: true });
  if (!ctx || !overlay) return;

  async function draw(encoded: string, tint?: number) {
    const image = new Image();
    image.src = "data:image/png;base64," + encoded;
    await image.decode();
    if (tint === undefined) {
      ctx!.drawImage(image, 0, 0, 16, 16);
      return;
    }
    overlay!.clearRect(0, 0, 16, 16);
    overlay!.drawImage(image, 0, 0, 16, 16);
    const pixels = overlay!.getImageData(0, 0, 16, 16);
    const rgb = [tint >>> 16 & 255, tint >>> 8 & 255, tint & 255];
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] *= rgb[0] / 255;
      pixels.data[i + 1] *= rgb[1] / 255;
      pixels.data[i + 2] *= rgb[2] / 255;
    }
    overlay!.putImageData(pixels, 0, 0);
    ctx!.drawImage(layer, 0, 0);
  }

  const directory = tool.folder + "/";
  const order = tool.id === "tconstruct:shuriken" ? [0] : [1, 0, 2, 3];
  for (const index of order) {
    const part = parts[index];
    let suffix = tool.layers[index];
    if (!part || !suffix) continue;
    if (stats.Broken && index === 0 && art[directory + suffix + "_broken"]) suffix += "_broken";
    const dedicated = art[directory + part.id + suffix];
    const encoded = dedicated ?? art[directory + suffix];
    if (!encoded) return;
    await draw(encoded, part.explicitColor || !dedicated ? part.color : undefined);
  }
  for (const effect of effects) {
    if (!effect) continue;
    const path = Object.keys(art).find((name) => name.startsWith(directory + effect + "_") && name.endsWith("_effect"));
    const encoded = path && art[path];
    if (encoded) await draw(encoded);
  }
  return canvas.toDataURL();
}
