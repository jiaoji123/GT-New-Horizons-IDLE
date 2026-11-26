import { railcraftFirebox, railcraftLayout } from "./railcraft-structure";

export function railcraftBoilerArt(itemId?: string, settings?: Readonly<Record<string, string>>): string | undefined {
  const firebox = railcraftFirebox(itemId);
  if (!firebox) return;
  const { size, pressure } = railcraftLayout(settings);
  const variant = pressure.key === "high" ? "-high" : "";
  return "/power-art/railcraft-boiler-" + size.key + variant + "-" + firebox + ".png";
}
