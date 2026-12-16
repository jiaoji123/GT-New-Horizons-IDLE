import { getFallbackFluidColor } from "../original/clean/fluid-colors";
import { fluidSwatchColor } from "../original/clean/fluid-swatch";
import { assembledToolArt } from "../recipes/tinkers/assembly-art";
import { useEffect, useState, type CSSProperties } from "react";
import { getSpriteFitScale, peekSpriteFit, spriteFitStyle } from "./nei/sprite-fit";
import type { IndexedResource } from "./types";
import { supplementalItemIcon } from "./supplemental-item-icons";
import { useIndexedFluidArt, useMachinePicture } from "../factory/machines/useMachinePicture";
import { containedFluid, largeFluidCellCapacity } from "../inventory/fluid-containers";
import fluidTextures from "../factory/smeltery/fluid-textures.json";

const cellLiquidMask = 'url("/nei/large-fluid-cell-inner.png")';
const cellLayerStyle: CSSProperties = {
  position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", imageRendering: "pixelated",
};
const textureByFluid: Readonly<Record<string, readonly string[] | undefined>> = fluidTextures;
// Adapter for the indexed resource subset; fit measurements use the original sprite-fit module.
export function ResourceArt({
  resource: source,
  iconPixelSize = 40,
  showBeforeFit = false,
  fillSprite = false,
  fitVisibleSprite = false,
  onIconError,
}: {
  resource: IndexedResource;
  iconPixelSize?: number;
  showBeforeFit?: boolean;
  fillSprite?: boolean;
  fitVisibleSprite?: boolean;
  onIconError?: (path: string) => void;
}) {
  const resource = useIndexedFluidArt(source);
  const cellPath = resource.kind === "item" && largeFluidCellCapacity(resource)
    ? `/nei/large-fluid-cell-${Number(resource.id.split("@")[1]) - 32000}` : undefined;
  const cellContent = cellPath ? containedFluid(resource) : undefined;
  const indexedCellFluid = useMachinePicture(cellContent?.id ?? null, "fluid");
  const [toolArt, setToolArt] = useState<{ key: string; url: string }>();
  const artKey = resource.id + (resource.nbt ?? "");
  useEffect(() => {
    const request = assembledToolArt(resource);
    if (!request) return;
    let live = true;
    void request.then((url) => { if (live && url) setToolArt({ key: artKey, url }); });
    return () => { live = false; };
  }, [artKey]);
  const [failed, setFailed] = useState<string[]>([]);
  const [fit, setFit] = useState<{ path: string; value: number | undefined }>();
  const supported = (path: string | undefined) =>
    !!path && (
      path.startsWith("/datasets/") ||
      path.startsWith("/nei/") ||
      path.startsWith("/tconstruct-parts/") ||
      path.startsWith("/loot-games/")
    );
  const faces = [
    resource,
    ...(resource.alternatives || []).flatMap((face) => [face, ...(face.alternatives || [])]),
  ];
  const iconPath = (face: IndexedResource) =>
    cellPath && face.id === resource.id
      ? `${cellPath}.png`
      : face.iconPath ?? (face.kind === "item" ? supplementalItemIcon(face.id) : undefined);
  const face =
    faces.find((face) => supported(iconPath(face)) && !failed.includes(iconPath(face)!)) ?? resource;
  const toolPath = toolArt?.key === artKey ? toolArt.url : undefined;
  const path = toolPath ?? iconPath(face);
  const valid = (toolPath || supported(path)) && !failed.includes(path!);
  if (toolPath && !fitVisibleSprite)
    return <img src={toolPath} alt="" draggable={false}
      style={{ width: iconPixelSize, height: iconPixelSize, maxWidth: "100%", maxHeight: "100%", imageRendering: "pixelated" }} />;
  if (resource.kind === "fluid" && !valid)
    return (
      <span
        role="img"
        aria-label={resource.displayName}
        style={{
          display: "block",
          width: 24,
          height: 24,
          flexShrink: 0,
          background: resource.dominantColor ?? getFallbackFluidColor(resource.id),
        }}
      />
    );
  if (!valid)
    return (
      <span
        className="resource-missing"
        style={{ background: face.dominantColor || "#555" }}
        aria-label="本地数据未提供图标"
      >
        ?
      </span>
    );
  const fitState = fit && fit.path === path
    ? { value: fit.value, measured: true }
    : { value: peekSpriteFit(path), measured: false };
  const size = pictureSize(
    fitState,
    iconPixelSize,
    showBeforeFit,
    fillSprite,
  );
  const visibleSize: CSSProperties | undefined = fitVisibleSprite && !cellPath && fitState.value !== undefined
    ? {
      ...spriteFitStyle(fitState.value, iconPixelSize * 0.8 * fitState.value),
      position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)",
      maxWidth: "none", maxHeight: "none", pointerEvents: "none",
    }
    : undefined;
  const image = (
    <img
      src={path}
      alt=""
      draggable={false}
      style={cellPath ? cellLayerStyle : visibleSize ?? size}
      onLoad={(e) => setFit({ path: path!, value: getSpriteFitScale(e.currentTarget) })}
      onError={() => {
        if (path) {
          setFailed((paths) => (paths.includes(path) ? paths : [...paths, path]));
          onIconError?.(path);
        }
      }}
    />
  );
  if (!cellPath) return image;
  const color = cellContent && fluidSwatchColor(indexedCellFluid ?? { id: cellContent.id, dominantColor: cellContent.dominantColor });
  const texture = cellContent ? textureByFluid[cellContent.id] : undefined;
  const needsTint = !texture || texture.length > 1;
  return <span aria-hidden="true" style={{ ...size, display: "block", position: "relative", flexShrink: 0,
    height: "auto", aspectRatio: "1", margin: "auto" }}>
    {image}
    {cellContent ? <span style={{ position: "absolute", inset: 0, pointerEvents: "none",
      backgroundImage: `url("/smeltery-fluids/${texture?.[0] ?? "fluid.molten.autogenerated.png"}")`,
      backgroundSize: "100% auto", backgroundPosition: "left top", backgroundRepeat: "no-repeat",
      backgroundColor: color, backgroundBlendMode: needsTint ? "multiply" : undefined,
      imageRendering: "pixelated", maskImage: cellLiquidMask, maskRepeat: "no-repeat", maskSize: "100% 100%" }} />
      : <img src={`${cellPath}-empty.png`} alt="" draggable={false} style={cellLayerStyle} />}
  </span>;
}

/**
 * A fresh picture is drawn at the slot's size, never at the file's full size: an unmeasured one waits hidden for the
 * frame it takes to measure its opaque bounds, and one measured earlier in the session is sized straight away. Without
 * this a card switching its item paints a 256 px icon and then snaps it down to the slot.
 */
function pictureSize(
  state: { value: number | undefined; measured: boolean },
  pixels: number,
  showBeforeFit: boolean,
  fillSprite: boolean,
): CSSProperties {
  if (state.value === undefined && !state.measured)
    return showBeforeFit ? { width: "100%", height: "100%", objectFit: "contain" } : { width: pixels, height: pixels, visibility: "hidden" };
  if (fillSprite) {
    const size = (state.value ?? 1) * 100 + "%";
    return { width: size, height: size, maxWidth: "none" };
  }
  return spriteFitStyle(state.value, pixels) ?? { width: pixels, height: pixels };
}
