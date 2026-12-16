import type { ComponentProps } from "react";
import { chestForItem } from "../factory/containers/chests/chests";
import { ResourceArt } from "../items/ResourceArt";
import { largeFluidCellCapacity } from "./fluid-containers";

export function BackpackItemArt(props: ComponentProps<typeof ResourceArt>) {
  const { resource, iconPixelSize = 40, showBeforeFit } = props;
  const compact = resource.kind === "item" && (chestForItem(resource.id) || largeFluidCellCapacity(resource));
  return <ResourceArt {...props} iconPixelSize={compact ? Math.min(iconPixelSize, 28) : iconPixelSize}
    showBeforeFit={compact ? false : showBeforeFit} />;
}
