import { McFloatingTip, itemTipLines } from "../../../items/nei/McTip";
import { chineseResourceName } from "../../../localization/resource-names";
import { resourceLabel } from "../../../items/types";
import { useMachinePicture } from "../useMachinePicture";
import { Box, BoxSelect, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  AmbientLight, BoxGeometry, Color, DirectionalLight, EdgesGeometry, LineBasicMaterial,
  InstancedMesh, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, NearestFilter, OrthographicCamera,
  Raycaster, Scene, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer,
} from "three";
import structureTextures from "./structure-textures.json";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type ViewBlock = {
  key: string; x: number; y: number; z: number;
  art: string; faces?: readonly string[]; overlay?: { art: string; face: 0 | 1 | 2 | 3 | 4 | 5 };
  hoverItemId?: string;
  installed: boolean; shared?: boolean; blocked?: boolean; neighbor?: "solid" | "ghost";
};
const artColors: Record<string, number> = { coil: 0xcc794c, firebricks: 0x9b7a54, heatproof: 0x93969d, lava: 0xff681f };
const textures = new Set(["firebricks", "heatproof", "brick-controller", "electric-controller", "coil", ...Object.keys(structureTextures.sources)]);

function sameBlocks(previous: ViewBlock[], next: ViewBlock[]) {
  return previous === next || previous.length === next.length && previous.every((a, i) => {
    const b = next[i];
    return a.key === b.key && a.x === b.x && a.y === b.y && a.z === b.z && a.art === b.art &&
      a.faces?.join(",") === b.faces?.join(",") &&
      a.overlay?.art === b.overlay?.art && a.overlay?.face === b.overlay?.face && a.installed === b.installed &&
      a.hoverItemId === b.hoverItemId && a.shared === b.shared && a.blocked === b.blocked && a.neighbor === b.neighbor;
  });
}

export default function StructureViewport({ blocks, selected, secondary, onBlock, structureHeight = 4, previewDisplay, pickNeighbors = false }: {
  pickNeighbors?: boolean;
  previewDisplay?: { solid: boolean; toggle: () => void };
  blocks: ViewBlock[]; structureHeight?: number; selected: string; secondary: string; onBlock: (key: string, right: boolean) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const click = useRef(onBlock);
  click.current = onBlock;
  const pickNearby = useRef(pickNeighbors);
  pickNearby.current = pickNeighbors;
  const drawing = useRef<((blocks: ViewBlock[], selected: string, secondary: string) => void) | undefined>(undefined);
  const latest = useRef({ blocks, selected, secondary, structureHeight });
  latest.current = { blocks, selected, secondary, structureHeight };
  const frameHeight = useRef<((height: number) => void) | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<{ id: string; x: number; y: number }>();
  const indexedItem = useMachinePicture(hover?.id ?? null);

  useEffect(() => {
    const host = element.current;
    if (!host) return;
    let renderer: WebGLRenderer;
    try { renderer = new WebGLRenderer({ antialias: true }); }
    catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    host.appendChild(renderer.domElement);
    const scene = new Scene();
    scene.background = new Color(0x191c20);
    const height = latest.current.structureHeight;
    const camera = new OrthographicCamera(-5, 5, 5, -5, 0.05, 275);
    camera.position.set(-7, 7 + (height - 4) / 2, -11);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, (height - 1) / 2, 0);
    camera.zoom = Math.min(1, 8 / height);
    controls.minZoom = 0.065;
    controls.maxZoom = 4;
    controls.update();
    frameHeight.current = (nextHeight) => {
      controls.target.set(0, (nextHeight - 1) / 2, 0);
      camera.position.set(-7, 7 + (nextHeight - 4) / 2, -11);
      camera.zoom = Math.min(1, 8 / nextHeight);
      camera.updateProjectionMatrix();
      controls.update();
      controls.saveState();
      render();
    };
    const reset = () => { controls.reset(); render(); };
    controls.saveState();
    host.addEventListener("structure-reset", reset);
    scene.add(new AmbientLight(0xffffff, 1.4));
    const sun = new DirectionalLight(0xffffff, 2);
    sun.position.set(-6, 9, -10);
    scene.add(sun);
    const box = new BoxGeometry(1, 1, 1);
    const edges = new EdgesGeometry(box);
    const materials = new Map<string, MeshLambertMaterial>();
    const maps = new TextureLoader();
    const outlines = { shared: new LineBasicMaterial({ color: 0x59e275 }), blocked: new LineBasicMaterial({ color: 0xff4545 }), selected: new LineBasicMaterial({ color: 0xf1ce70 }),
      secondary: new LineBasicMaterial({ color: 0x58beff }) };
    const hitBox = new MeshBasicMaterial({ visible: false });
    let meshes: Mesh[] = [];
    let previousBlocks: ViewBlock[] = [];
    let selectable = new Map<string, ViewBlock>();
    const selectedFrame = new LineSegments(edges, outlines.selected);
    const secondaryFrame = new LineSegments(edges, outlines.secondary);
    for (const frame of [selectedFrame, secondaryFrame]) {
      frame.visible = false;
      frame.scale.setScalar(1.014);
      scene.add(frame);
    }
    function positionFrame(frame: LineSegments, key: string) {
      const block = selectable.get(key);
      frame.visible = !!block && !block.blocked;
      if (block) frame.position.set(block.x, block.y, block.z);
    }
    const clearMeshes = () => {
      for (const mesh of meshes) {
        scene.remove(mesh);
        if (mesh instanceof InstancedMesh) mesh.dispose();
      }
    };
    let active = true;
    function render() { if (active) renderer.render(scene, camera); }
    function material(art: string, solid: boolean, passive: boolean) {
      const key = [art, solid, passive].join("/");
      const existing = materials.get(key);
      if (existing) return existing;
      const glass = art.startsWith("glass-");
      const imported = art.startsWith("block-") || /^glass-[0-9a-f]{20}$/.test(art);
      const cutout = art.startsWith("frame-") || (imported && !glass);
      const overlay = art.endsWith("controller") || art.startsWith("hatch-");
      const mat = new MeshLambertMaterial({ color: artColors[art] ?? 0xbfc8d1,
        opacity: passive ? 0.28 : solid ? 1 : 0.24,
        transparent: passive || !solid || glass,
        depthWrite: !passive && solid && !glass,
        alphaTest: cutout || overlay ? 0.08 : 0 });
      if (imported || textures.has(art) || art.startsWith("coil-") || overlay) {
        const map = maps.load("/structure-blocks/" + (imported ? "imported/" : "") + art + ".png", render);
        map.colorSpace = SRGBColorSpace;
        map.magFilter = map.minFilter = NearestFilter;
        mat.map = map;
        mat.color.set((structureTextures.tints as Readonly<Record<string, string>>)[art] ?? 0xffffff);
      }
      materials.set(key, mat);
      return mat;
    }
    function rebuild(cells: ViewBlock[]) {
      clearMeshes();
      meshes = [];
      const batches = new Map<MeshLambertMaterial | MeshLambertMaterial[], ViewBlock[]>();
      const faceMaterials = new Map<string, MeshLambertMaterial[]>();
      const blockMaterial = (cell: ViewBlock) => {
        const passive = cell.neighbor === "ghost";
        if (!cell.faces || cell.faces.every(face => face === cell.faces?.[0]))
          return material(cell.faces?.[0] ?? cell.art, cell.installed, passive);
        const key = JSON.stringify([cell.faces, cell.installed, passive]);
        let surface = faceMaterials.get(key);
        if (!surface) {
          surface = cell.faces.map(face => material(face, cell.installed, passive));
          faceMaterials.set(key, surface);
        }
        return surface;
      };
      for (const cell of cells) {
        const outlined = cell.key && (cell.blocked || cell.shared);
        if (cells.length > 500 && !cell.overlay && !outlined) {
          const surface = blockMaterial(cell);
          const entries = batches.get(surface);
          if (entries) entries.push(cell);
          else batches.set(surface, [cell]);
          continue;
        }
        const surface = blockMaterial(cell);
        const mesh = new Mesh(box, surface);
        mesh.position.set(cell.x, cell.y, cell.z);
        mesh.userData.key = cell.key;
        mesh.userData.neighbor = !!cell.neighbor;
        mesh.userData.hoverItemId = cell.hoverItemId;
        if (cell.overlay) {
          const faces = Array.from({ length: 6 }, () => hitBox as MeshBasicMaterial | MeshLambertMaterial);
          faces[cell.overlay.face] = material(cell.overlay.art, cell.installed, cell.neighbor === "ghost");
          const overlay = new Mesh(box, faces);
          overlay.scale.setScalar(1.002);
          mesh.add(overlay);
        }
        if (outlined) {
          const frame = new LineSegments(edges, cell.blocked ? outlines.blocked : outlines.shared);
          frame.scale.setScalar(1.006);
          mesh.add(frame);
        }
        scene.add(mesh);
        meshes.push(mesh);
      }
      const matrix = new Matrix4();
      for (const [surface, entries] of batches) {
        const mesh = new InstancedMesh(box, surface, entries.length);
        for (const [index, cell] of entries.entries()) mesh.setMatrixAt(index, matrix.makeTranslation(cell.x, cell.y, cell.z));
        mesh.userData.keys = entries.map(({ key }) => key);
        mesh.userData.neighbors = entries.map(({ neighbor }) => !!neighbor);
        mesh.userData.hoverItemIds = entries.map(({ hoverItemId }) => hoverItemId);
        mesh.instanceMatrix.needsUpdate = true;
        meshes.push(mesh);
        scene.add(mesh);
      }
    }
    drawing.current = (cells, target, second) => {
      if (!sameBlocks(previousBlocks, cells)) {
        previousBlocks = cells;
        selectable = new Map(cells.filter(({ key }) => key).map((cell) => [cell.key, cell] as const));
        rebuild(cells);
      }
      positionFrame(selectedFrame, target);
      positionFrame(secondaryFrame, second);
      render();
    };
    const measure = () => {
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height) return;
      const aspect = width / height;
      camera.left = -4 * aspect; camera.right = 4 * aspect; camera.top = 4; camera.bottom = -4;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      render();
    };
    const resize = new ResizeObserver(measure);
    resize.observe(host);
    controls.addEventListener("change", render);
    const cursor = new Vector2();
    const ray = new Raycaster();
    let starting: { x: number; y: number; id: number; right: boolean } | undefined;
    function hitsAt(x: number, y: number) {
      const bounds = renderer.domElement.getBoundingClientRect();
      cursor.set((x - bounds.left) / bounds.width * 2 - 1, 1 - (y - bounds.top) / bounds.height * 2);
      ray.setFromCamera(cursor, camera);
      return ray.intersectObjects(meshes.filter(({ userData }) => userData.key || userData.keys), false);
    }
    let hoverFrame = 0;
    const hideTip = () => {
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      hoverFrame = 0;
      setHover(undefined);
    };
    const move = (event: PointerEvent) => {
      if (event.buttons || event.pointerType === "touch") { hideTip(); return; }
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      const { clientX: x, clientY: y } = event;
      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0;
        const hit = hitsAt(x, y)[0];
        const id = hit && (hit.instanceId === undefined ? hit.object.userData.hoverItemId :
          hit.object.userData.hoverItemIds?.[hit.instanceId]);
        setHover(id ? { id, x, y } : undefined);
      });
    };
    const down = (event: PointerEvent) => {
      hideTip();
      if (event.button === 0 || event.button === 2) starting = { x: event.clientX, y: event.clientY, id: event.pointerId, right: event.button === 2 };
    };
    const cancel = () => { starting = undefined; };
    const up = (event: PointerEvent) => {
      const origin = starting;
      cancel();
      if (!origin || origin.id !== event.pointerId || Math.hypot(origin.x - event.clientX, origin.y - event.clientY) > 4) return;
      const hits = hitsAt(event.clientX, event.clientY);
      const key = hits.map(({ object, instanceId }) => {
        const neighbor = instanceId === undefined ? object.userData.neighbor : object.userData.neighbors?.[instanceId];
        if (neighbor && !pickNearby.current) return undefined;
        return instanceId === undefined ? object.userData.key : object.userData.keys?.[instanceId];
      }).find(Boolean);
      click.current(key ?? "", origin.right);
    };
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointerup", up);
    renderer.domElement.addEventListener("pointermove", move);
    renderer.domElement.addEventListener("pointerleave", hideTip);
    renderer.domElement.addEventListener("wheel", hideTip);
    renderer.domElement.addEventListener("pointercancel", cancel);
    measure();
    drawing.current(latest.current.blocks, latest.current.selected, latest.current.secondary);
    return () => {
      active = false;
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      drawing.current = undefined;
      frameHeight.current = undefined;
      clearMeshes();
      resize.disconnect();
      controls.dispose();
      box.dispose();
      edges.dispose();
      hitBox.dispose();
      Object.values(outlines).forEach((line) => line.dispose());
      materials.forEach((mat) => { mat.map?.dispose(); mat.dispose(); });
      renderer.dispose();
      renderer.domElement.remove();
      host.removeEventListener("structure-reset", reset);
    };
  }, []);
  useEffect(() => frameHeight.current?.(structureHeight), [structureHeight]);
  useEffect(() => drawing.current?.(blocks, selected, secondary), [blocks, selected, secondary]);
  useEffect(() => {
    setHover(current => current && !blocks.some(block => block.hoverItemId === current.id) ? undefined : current);
  }, [blocks]);

  const tip = hover && (indexedItem ?? { id: hover.id, kind: "item", recipeCount: 0 });
  return <div className="structure-viewport">
    {hover && tip && <McFloatingTip x={hover.x} y={hover.y} lines={itemTipLines({
      id: tip.id, name: chineseResourceName(tip) ?? resourceLabel(tip), extra: [hover.id],
    })} />}
    <div ref={element} className="structure-viewport-canvas" aria-label="三维结构" />
    {failed ? <div className="structure-fallback"><p>三维视图不可用，请按层点击坐标。</p>
      {blocks.filter((cell) => !cell.neighbor).map((cell) => <button type="button" key={cell.key}
        onClick={() => onBlock(cell.key, false)} onContextMenu={(event) => { event.preventDefault(); onBlock(cell.key, true); }}>
        {cell.key}
      </button>)}</div> :
      <div className="structure-view-tools">
        {previewDisplay && <button type="button" aria-label="待搭建方块实体显示" aria-pressed={previewDisplay.solid}
          title={previewDisplay.solid ? "虚化待搭建方块" : "实体显示待搭建方块"} onClick={previewDisplay.toggle}>
          {previewDisplay.solid ? <Box size={16} aria-hidden /> : <BoxSelect size={16} aria-hidden />}
        </button>}
        <button type="button" aria-label="复位视角" title="复位视角"
          onClick={() => element.current?.dispatchEvent(new Event("structure-reset"))}>
          <RotateCcw size={16} aria-hidden />
        </button>
      </div>}
  </div>;
}
