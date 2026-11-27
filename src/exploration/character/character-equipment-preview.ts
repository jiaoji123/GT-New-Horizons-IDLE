import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace,
  type Object3D, type Texture,
} from "three";
import type { SkinViewer } from "skinview3d";
import type { Expedition, GearSlot } from "../world/world";

import { assembledToolArt } from "../../recipes/tinkers/assembly-art";
import { armorMaterial, heldAsset, loadEquipmentAsset, type ArmorSlot } from "./vanilla-preview-assets";

type ArmorPart = { parent: Object3D; offset: readonly [number, number]; size: readonly [number, number, number]; y?: number; uvWidth?: number; mirrored?: boolean };

async function asset(path: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const blob = path.startsWith("data:image/png;") ? await (await fetch(path)).blob() : await loadEquipmentAsset(path);
  signal.throwIfAborted();
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    return { canvas, ctx };
  } finally {
    bitmap.close();
  }
}

function textureFrom(canvas: HTMLCanvasElement) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = texture.minFilter = NearestFilter;
  return texture;
}

async function armorTexture(material: string, layer: number, signal: AbortSignal) {
  const path = `armor/${material}_layer_${layer}`;
  const [{ canvas, ctx }, overlay] = await Promise.all([
    asset(path + ".png", signal),
    material === "leather" ? asset(path + "_overlay.png", signal) : undefined,
  ]);
  if (overlay) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] *= 0.63;
      pixels.data[i + 1] *= 0.40;
      pixels.data[i + 2] *= 0.29;
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.drawImage(overlay.canvas, 0, 0);
  }
  return canvas;
}

function armorMesh(part: ArmorPart, material: MeshBasicMaterial, padding: number) {
  const [width, h, d] = part.size;
  const w = part.uvWidth ?? width;
  const [u, v] = part.offset;
  const geometry = new BoxGeometry(width + padding, h + padding, d + padding);
  const uv = geometry.attributes.uv;
  const faceRects = [
    [u + d + w, v + d, d, h], [u, v + d, d, h],
    [u + d, v, w, d], [u + d + w, v, w, d],
    [u + d, v + d, w, h], [u + 2 * d + w, v + d, w, h],
  ];
  const colors: number[] = [];
  // Bake the face shading so the preview lights do not brighten the armor texture.
  const shade = [0.62, 0.62, 0.82, 0.54, 0.69, 0.65];
  for (let face = 0; face < faceRects.length; face++) {
    const [x, y, width, height] = faceRects[part.mirrored && face < 2 ? 1 - face : face];
    const top = 1 - y / 32, bottom = top - height / 32;
    const left = x / 64, right = left + width / 64;
    const [start, end] = part.mirrored ? [right, left] : [left, right];
    const upper = face === 3 ? bottom : top, lower = face === 3 ? top : bottom;
    uv.setXY(face * 4, start, upper);
    uv.setXY(face * 4 + 1, end, upper);
    uv.setXY(face * 4 + 2, start, lower);
    uv.setXY(face * 4 + 3, end, lower);
    const factor = shade[face];
    const color = new Color(factor, factor, factor).convertSRGBToLinear();
    for (let vertex = 0; vertex < 4; vertex++) colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const mesh = new Mesh(geometry, material);
  mesh.position.y = part.y ?? 0;
  return mesh;
}

function heldMesh(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, pickaxe: boolean) {
  const texture = textureFrom(canvas);
  const material = new MeshBasicMaterial({ map: texture, side: DoubleSide, alphaTest: .5 });
  const { width, height } = canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const scale = 9 / width, thickness = .23;
  const left = -(pickaxe ? 3.5 : 2.5) * scale;
  const top = (pickaxe ? 12.5 : 13.5) * scale;
  const faces = new PlaneGeometry(width * scale, height * scale);
  const front = new Mesh(faces, material), back = new Mesh(faces, material);
  front.position.set(left + width * scale / 2, top - height * scale / 2, thickness);
  back.position.copy(front.position);
  back.position.z = -thickness;
  const group = new Group();
  group.add(front, back);

  const positions: number[] = [], colors: number[] = [];
  const color = new Color();
  const filled = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height &&
    pixels[(y * width + x) * 4 + 3] >= 128;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!filled(x, y)) continue;
      const i = (y * width + x) * 4;
      color.setRGB(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255)
        .convertSRGBToLinear().multiplyScalar(.74);
      const x0 = left + x * scale, x1 = x0 + scale, y0 = top - y * scale, y1 = y0 - scale;
      const sides = [
        [x - 1, y, x0, y0, x0, y1], [x + 1, y, x1, y0, x1, y1],
        [x, y - 1, x0, y0, x1, y0], [x, y + 1, x0, y1, x1, y1],
      ];
      for (const [nx, ny, ax, ay, bx, by] of sides) {
        if (filled(nx, ny)) continue;
        positions.push(ax, ay, thickness, bx, by, thickness, bx, by, -thickness,
          ax, ay, thickness, bx, by, -thickness, ax, ay, -thickness);
        for (let v = 0; v < 6; v++) colors.push(color.r, color.g, color.b);
      }
    }
  }
  const rim = new BufferGeometry();
  rim.setAttribute("position", new Float32BufferAttribute(positions, 3));
  rim.setAttribute("color", new Float32BufferAttribute(colors, 3));
  group.add(new Mesh(rim, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })));
  return group;
}

export async function attachVanillaEquipment(viewer: SkinViewer, gear: Expedition["gear"], signal: AbortSignal) {
  const skin = viewer.playerObject.skin;
  const arms = [skin.rightArm, skin.leftArm], legs = [skin.rightLeg, skin.leftLeg];
  const armWidth = skin.modelType === "slim" ? 3 : 4;
  const body: ArmorPart = { parent: skin.body, offset: [16, 16], size: [8, 12, 4] };
  const legParts = legs.map((leg, index): ArmorPart => ({
    parent: leg.innerLayer.parent ?? leg, offset: [0, 16], size: [4, 12, 4], mirrored: index === 1,
  }));
  const parts: Record<ArmorSlot, ArmorPart[]> = {
    helm: [{ parent: skin.head, offset: [0, 0], size: [8, 8, 8], y: 4 }],
    body: [body, ...arms.map((arm, index): ArmorPart => ({
      parent: arm.innerLayer.parent ?? arm, offset: [40, 16], size: [armWidth, 12, 4], uvWidth: 4, mirrored: index === 1,
    }))],
    legs: [body, ...legParts],
    boots: legParts,
  };
  const groups: Object3D[] = [];
  const armorSheets = new Map<string, Promise<HTMLCanvasElement>>();
  await Promise.allSettled([
    ...(Object.keys(parts) as ArmorSlot[]).map(async (slot) => {
      const materialName = armorMaterial(gear[slot]?.resource.id, slot);
      if (!materialName) return;
      const layer = slot === "legs" ? 2 : 1;
      const key = `${materialName}/${layer}`;
      let sheetRequest = armorSheets.get(key);
      if (!sheetRequest) {
        sheetRequest = armorTexture(materialName, layer, signal);
        armorSheets.set(key, sheetRequest);
      }
      const sheet = await sheetRequest;
      if (signal.aborted || viewer.disposed) return;
      const material = new MeshBasicMaterial({ map: textureFrom(sheet), alphaTest: .5, vertexColors: true, toneMapped: false });
      for (const part of parts[slot]) {
        const mesh = armorMesh(part, material, slot === "legs" ? .75 : 1.1);
        part.parent.add(mesh);
        groups.push(mesh);
      }
    }),
    ...(["weapon", "offhand"] as GearSlot[]).map(async (slot) => {
      const resource = gear[slot]?.resource;
      const composed = resource && await assembledToolArt(resource);
      const path = composed ?? heldAsset(resource?.id);
      if (!path || signal.aborted || viewer.disposed) return;
      const { canvas, ctx } = await asset(path, signal);
      if (signal.aborted || viewer.disposed) return;
      const offhand = slot === "offhand";
      const arm = offhand ? skin.leftArm : skin.rightArm;
      const model = heldMesh(canvas, ctx, resource?.id === "tconstruct:pickaxe" || path.endsWith("_pickaxe.png"));
      model.position.set(0, -5, 2);
      // Rotate the sprite's upward diagonal from the side into the character's forward axis.
      model.rotation.y = -Math.PI / 2;
      (arm.innerLayer.parent ?? arm).add(model);
      groups.push(model);
    }),
  ]);
  return () => {
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<MeshBasicMaterial>();
    const textures = new Set<Texture>();
    for (const group of groups) {
      group.removeFromParent();
      group.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        geometries.add(object.geometry);
        const material = object.material;
        if (!(material instanceof MeshBasicMaterial)) return;
        materials.add(material);
        if (material.map) textures.add(material.map);
      });
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
  };
}
