import type { IndexedResource } from "../items/types";

export const TOOLBOX_SIZE = 27;

// GT5U IDMetaTool01, including the electric tiers and pocket-tool modes.
const gregTechTools = new Set([
  10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 44, 46,
  100, 102, 104, 110, 112, 114, 120, 122, 124, 130, 132, 134,
  140, 142, 144, 150, 152, 154, 160, 162, 164, 180, 182, 184, 186, 188, 190, 192, 194,
  196, 198, 200, 202, 204, 206,
]);

const toolFamilies = new Set([
  "ic2:itemtoolforgehammer", "ic2:itemtoolcutter", "ic2:itemtoolwrench", "ic2:itemtoolwrenchelectric",
  "ic2:itemtooldrill", "ic2:itemtooldiamonddrill",
  "ic2:itemtooliridiumdrill", "ic2:itemtoolchainsaw",
  "forestry:scoop", "forestry:grafter", "forestry:grafterproven", "forestry:wrench",
  "railcraft:tool.crowbar", "railcraft:tool.crowbar.reinforced", "railcraft:tool.crowbar.magic", "railcraft:tool.crowbar.void",
  "appliedenergistics2:item.toolcertusquartzwrench", "appliedenergistics2:item.toolnetherquartzwrench",
  "appliedenergistics2:item.toolcertusquartzcuttingknife", "appliedenergistics2:item.toolnetherquartzcuttingknife",
]);

export function fitsToolbox(resource: IndexedResource) {
  if (resource.kind !== "item") return false;
  const id = resource.id.toLowerCase();
  const gregTech = /^gregtech:gt\.metatool\.01@(\d+)$/.exec(id);
  if (gregTech) return gregTechTools.has(Number(gregTech[1]));
  return toolFamilies.has(id.replace(/@\d+$/, "")) ||
    id === "miscutils:gt.plusplus.metatool.01@7834" || id === "miscutils:gt.plusplus.metatool.01@7934";
}
