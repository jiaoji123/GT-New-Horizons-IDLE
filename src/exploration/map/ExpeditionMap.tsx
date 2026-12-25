import { Crosshair, Eye, EyeOff, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChromeMenu } from "../../items/chrome/ChromeMenu";
import type { IndexedResource } from "../../items/types";
import { loadItemResource } from "../../factory/machines/useMachinePicture";
import { lootDungeonForRegion, netherFortressForRegion } from "../world/structures";
import { meteoriteForRegion, meteoriteRegionBlocks } from "../world/meteorites";
import { oilForRegion, OIL_REGION_SIZE } from "../world/oil";
import { twilightStructureForRegion } from "../world/twilight-structures";
import { chunkMonsters } from "../combat/combat";
import { oreFinderMarkers } from "../ore-finder";
import { chunkBiome, chunkKey, MAP_MARKER_RADIUS, RevealIndex, validChunk, type Chunk, type Expedition } from "../world/world";

type MapMiner = { center: Chunk; range: number; resource: IndexedResource };
const noMiners: readonly MapMiner[] = [];
type View = Chunk & { step: number };
type ThreatCache = Map<string, { state: Expedition["chunks"][string]; active: boolean }>;
type Size = { width: number; height: number; ratio: number };
const limit = (value: number) => Math.max(-1_875_000, Math.min(1_875_000, value));

function drawMap(canvas: HTMLCanvasElement, size: Size, view: View, world: Expedition, selected: Chunk,
  reveal: RevealIndex, colors: Map<string, string>, threats: ThreatCache,
  miners: readonly MapMiner[], icons: Map<string, HTMLImageElement>, oreMarkers: ReturnType<typeof oreFinderMarkers>) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height, ratio } = size;
  const { step } = view;
  const left = width / 2 - (view.x + 0.5) * step;
  const top = height / 2 - (view.z + 0.5) * step;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = "#202329";
  ctx.fillRect(0, 0, width, height);
  const x0 = Math.floor(-left / step), x1 = Math.ceil((width - left) / step);
  const z0 = Math.floor(-top / step), z1 = Math.ceil((height - top) / step);
  for (let z = z0; z < z1; z++) {
    for (let region = x0 >> 5; region <= ((x1 - 1) >> 5); region++) {
      const bits = reveal.row(region, z);
      if (!world.mapLit && !bits) continue;
      for (let x = Math.max(x0, region * 32); x < Math.min(x1, (region + 1) * 32); x++) {
        if (!world.mapLit && !(bits & (1 << (x & 31)))) continue;
        const chunk = { x, z };
        if (!validChunk(chunk)) continue;
        const px = left + x * step, py = top + z * step;
        const key = chunkKey(chunk);
        let color = colors.get(key);
        if (!color) {
          color = chunkBiome(world, chunk).color;
          if (colors.size >= 32_768) colors.clear();
          colors.set(key, color);
        }
        ctx.fillStyle = color;
        ctx.fillRect(px, py, step, step);
      }
    }
  }
  ctx.beginPath();
  for (let x = x0; x <= x1; x++) {
    const px = (Math.floor((left + x * step) * ratio) + .5) / ratio;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
  }
  for (let z = z0; z <= z1; z++) {
    const py = (Math.floor((top + z * step) * ratio) + .5) / ratio;
    ctx.moveTo(0, py);
    ctx.lineTo(width, py);
  }
  ctx.lineWidth = 1 / ratio;
  ctx.strokeStyle = "#aeb8bd45";
  ctx.stroke();

  if (step >= 16) {
    const { x: centerX, z: centerZ } = world.position;
    const radius = MAP_MARKER_RADIUS;
    for (let z = Math.max(z0, centerZ - radius); z < Math.min(z1, centerZ + radius + 1); z++) {
      for (let x = Math.max(x0, centerX - radius); x < Math.min(x1, centerX + radius + 1); x++) {
        const chunk = { x, z };
        if (!validChunk(chunk)) continue;
        const key = chunkKey(chunk);
        const state = world.chunks[key];
        let threat = threats.get(key);
        if (!threat || threat.state !== state) {
          threat = { state, active: chunkMonsters(world, chunk).length > 0 };
          if (threats.size >= 4096) threats.clear();
          threats.set(key, threat);
        }
        if (threat.active) {
          ctx.fillStyle = "#ff3434";
          ctx.fillRect(left + (x + 1) * step - 7, top + z * step + 3, 4, 4);
        }
      }
    }
  }

  if (step >= 16) for (const { chunk, all } of oreMarkers) {
    if (chunk.x < x0 || chunk.x >= x1 || chunk.z < z0 || chunk.z >= z1) continue;
    ctx.fillStyle = all ? "#0025ff" : "#0093ff";
    ctx.fillRect(left + chunk.x * step + 3, top + chunk.z * step + 3, 4, 4);
  }

  if (step >= 6) {
    const drawn = new Set<string>();
    const revealed = (x: number, z: number) => !!(reveal.row(x >> 5, z) & (1 << (x & 31)));
    const marker = (chunk: Chunk, footprint = 0) => {
      const { x, z } = chunk;
      if (x < x0 || x >= x1 || z < z0 || z >= z1 || !validChunk(chunk)) return;
      let discovered = false;
      for (let dz = -footprint; dz <= footprint && !discovered; dz++)
        for (let dx = -footprint; dx <= footprint && !discovered; dx++) discovered = revealed(x + dx, z + dz);
      const key = chunkKey(chunk);
      if (!discovered || drawn.has(key)) return;
      drawn.add(key);
      const px = left + (x + .5) * step, py = top + (z + .5) * step, r = Math.min(5, step * .32);
      ctx.fillStyle = "#f4c36a"; ctx.strokeStyle = "#392c1d"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px, py-r); ctx.lineTo(px+r, py); ctx.lineTo(px, py+r);
      ctx.lineTo(px-r, py); ctx.closePath(); ctx.fill(); ctx.stroke();
    };
    const twilight = world.dimension === "twilight", nether = world.dimension === "nether";
    const offset = twilight ? 8 : 0;
    for (let rz = Math.floor((z0+offset)/16); rz <= Math.floor((z1+offset)/16); rz++)
      for (let rx = Math.floor((x0+offset)/16); rx <= Math.floor((x1+offset)/16); rx++) {
        const structure = twilight ? twilightStructureForRegion(world, rx, rz) :
          nether ? netherFortressForRegion(world, rx, rz) : lootDungeonForRegion(world, rx, rz);
        if (structure) marker(structure.chunk, nether ? 1 : 0);
      }
    if (!twilight && !nether) {
      const region = (coordinate: number) => Math.floor(coordinate * 16 / meteoriteRegionBlocks);
      for (let rz = region(z0); rz <= region(z1); rz++)
        for (let rx = region(x0); rx <= region(x1); rx++) {
          const meteorite = meteoriteForRegion(world, rx, rz);
          if (meteorite) marker(meteorite.chunk);
        }
      const oilRegion = (coordinate: number) => Math.floor(coordinate / OIL_REGION_SIZE);
      const arm = Math.min(6, step * 0.34);
      ctx.beginPath();
      for (let rz = oilRegion(z0); rz <= oilRegion(z1 - 1); rz++) {
        for (let rx = oilRegion(x0); rx <= oilRegion(x1 - 1); rx++) {
          const oil = oilForRegion(world, rx, rz);
          if (!oil || !validChunk(oil) || oil.x < x0 || oil.x >= x1 || oil.z < z0 || oil.z >= z1 ||
            !revealed(oil.x, oil.z)) continue;
          const px = left + (oil.x + 0.5) * step, py = top + (oil.z + 0.5) * step;
          ctx.moveTo(px - arm, py);
          ctx.lineTo(px + arm, py);
          ctx.moveTo(px, py - arm);
          ctx.lineTo(px, py + arm);
        }
      }
      ctx.lineWidth = step < 10 ? 2 : 3.5;
      ctx.strokeStyle = "#d4cbb4";
      ctx.stroke();
      ctx.lineWidth = step < 10 ? 1 : 2;
      ctx.strokeStyle = "#080808";
      ctx.stroke();
    }
  }
  ctx.strokeStyle = "#e9d689";
  ctx.lineWidth = 2;
  ctx.strokeRect(left + selected.x * step + 1, top + selected.z * step + 1, step - 2, step - 2);
  for (const { center, range, resource } of miners) {
    const half = (range - 1) / 2;
    const x = left + (center.x + .5) * step, y = top + (center.z + .5) * step;
    if (center.x + half < x0 || center.x - half >= x1 || center.z + half < z0 || center.z - half >= z1) continue;
    const span = range * step;
    ctx.strokeStyle = "#ffb552";
    ctx.strokeRect(x - span / 2 + 1, y - span / 2 + 1, span - 2, span - 2);
    const icon = icons.get(resource.id);
    const size = Math.min(step * .8, 54);
    if (icon?.naturalWidth) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(icon, x - size / 2, y - size / 2, size, size);
    } else {
      ctx.fillStyle = "#ffb552";
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
  }
  const px = left + (world.position.x + .5) * step;
  const py = top + (world.position.z + .5) * step;
  ctx.beginPath();
  ctx.arc(px, py, Math.min(7, step / 3), 0, Math.PI * 2);
  ctx.fillStyle = "#66bfff";
  ctx.fill();
  ctx.strokeStyle = "#e7f6ff";
  ctx.stroke();
}

export function ExpeditionMap({ world, selected, focus, onSelect, miners = noMiners, onChunkClick, onTeleport, chunkInfo, dimensionControl }: {
  world: Expedition; selected: Chunk; chunkInfo: ReactNode; dimensionControl?: ReactNode; focus?: Chunk; onSelect: (chunk: Chunk) => void;
  miners?: readonly MapMiner[]; onChunkClick?: (chunk: Chunk) => boolean; onTeleport: (chunk: Chunk) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | undefined>(undefined);
  const lastClick = useRef<Chunk | undefined>(undefined);
  const doubleClick = useRef<Chunk | undefined>(undefined);
  const [menu, setMenu] = useState<{ chunk: Chunk; x: number; y: number }>();
  const cache = useRef<{ seed: number; reveal: RevealIndex; colors: Map<string, string>; threats: ThreatCache } | undefined>(undefined);
  const [showMiners, setShowMiners] = useState(true);
  const oreMarkers = useMemo(() => oreFinderMarkers(world), [world]);
  const visibleMiners = showMiners ? miners : noMiners;
  const icons = useRef(new Map<string, HTMLImageElement>());
  const [iconRevision, setIconRevision] = useState(0);
  useEffect(() => {
    for (const { resource } of visibleMiners) {
      if (icons.current.has(resource.id)) continue;
      const icon = new Image();
      icons.current.set(resource.id, icon);
      icon.onload = () => setIconRevision((value) => value + 1);
      if (resource.iconPath) icon.src = resource.iconPath;
      else void loadItemResource(resource.id).then((item) => {
        if (item.iconPath) icon.src = item.iconPath;
      }).catch(() => {});
    }
  }, [visibleMiners]);
  const [size, setSize] = useState<Size>({ width: 0, height: 0, ratio: 1 });
  const [view, setView] = useState<View>({ ...world.position, step: 36 });

  useLayoutEffect(() => {
    if (focus) setView((current) => ({ ...current, ...focus }));
  }, [focus]);

  function chunkAt(element: HTMLCanvasElement, x: number, y: number) {
    const rect = element.getBoundingClientRect();
    return {
      x: Math.floor(view.x + .5 + (x - rect.left - rect.width / 2) / view.step),
      z: Math.floor(view.z + .5 + (y - rect.top - rect.height / 2) / view.step),
    };
  }

  function zoom(factor: number, dx = 0, dz = 0) {
    setView((current) => {
      const step = Math.max(12, Math.min(112, current.step * factor));
      const anchor = 1 / current.step - 1 / step;
      return { x: limit(current.x + dx * anchor), z: limit(current.z + dz * anchor), step };
    });
  }

  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      setSize({ width: rect.width, height: rect.height, ratio: window.devicePixelRatio || 1 });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY || (event.target instanceof Element && event.target.closest("[data-map-scroll]"))) return;
      event.preventDefault();
      setMenu(undefined);
      const rect = element.getBoundingClientRect();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
      zoom(Math.exp(-Math.max(-160, Math.min(160, delta)) * .002),
        event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      element.removeEventListener("wheel", wheel);
    };
  }, []);

  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!canvas.current || !size.width || !size.height) return;
      if (!cache.current || cache.current.seed !== world.seed) {
        cache.current = { seed: world.seed, reveal: new RevealIndex(), colors: new Map(), threats: new Map() };
      }
      const { reveal, colors, threats } = cache.current;
      reveal.sync(world.chunks);
      drawMap(canvas.current, size, view, world, selected, reveal, colors, threats, visibleMiners, icons.current, oreMarkers);
    });
    return () => cancelAnimationFrame(frame);
  }, [size, view, world, selected, visibleMiners, iconRevision, oreMarkers]);

  return <div className="expedition-map-panel" ref={panel}>
    <canvas ref={canvas} width={Math.round(size.width * size.ratio)} height={Math.round(size.height * size.ratio)}
      tabIndex={0} aria-label="主世界地图，WASD 移动角色，红点标记怪物，蓝点标记寻矿结果"
      onPointerDown={(event) => {
        if (event.button !== 0 && event.button !== 1) return;
        if (event.button === 1) event.preventDefault();
        doubleClick.current = undefined;
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (!active || active.id !== event.pointerId) return;
        const dx = event.clientX - active.x, dz = event.clientY - active.y;
        if (!active.moved && Math.hypot(dx, dz) < 5) return;
        active.moved = true;
        lastClick.current = undefined;
        active.x = event.clientX;
        active.y = event.clientY;
        setView((current) => ({ ...current, x: limit(current.x - dx / current.step), z: limit(current.z - dz / current.step) }));
      }}
      onPointerUp={(event) => {
        const active = drag.current;
        drag.current = undefined;
        if (!active || active.id !== event.pointerId || active.moved || event.button !== 0) return;
        const chunk = chunkAt(event.currentTarget, event.clientX, event.clientY);
        if (!validChunk(chunk)) { lastClick.current = undefined; return; }
        onSelect(chunk);
        if (onChunkClick?.(chunk)) { lastClick.current = undefined; return; }
        const previous = lastClick.current;
        if (previous && previous.x === chunk.x && previous.z === chunk.z) doubleClick.current = chunk;
        lastClick.current = chunk;
      }}
      onDoubleClick={(event) => {
        const chunk = doubleClick.current;
        doubleClick.current = undefined;
        lastClick.current = undefined;
        if (event.button === 0 && chunk) onTeleport(chunk);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        lastClick.current = undefined;
        const chunk = chunkAt(event.currentTarget, event.clientX, event.clientY);
        if (!validChunk(chunk)) { setMenu(undefined); return; }
        onSelect(chunk);
        setMenu({ chunk, x: event.clientX, y: event.clientY });
      }}
      onPointerCancel={() => { drag.current = undefined; lastClick.current = undefined; }}
      onLostPointerCapture={() => { drag.current = undefined; }}
      onKeyDown={(event) => {
        const offsets: Record<string, Chunk> = {
          ArrowLeft: { x: -1, z: 0 }, ArrowRight: { x: 1, z: 0 },
          ArrowUp: { x: 0, z: -1 }, ArrowDown: { x: 0, z: 1 },
        };
        const offset = offsets[event.key];
        if (!offset) return;
        event.preventDefault();
        const chunk = { x: selected.x + offset.x, z: selected.z + offset.z };
        if (validChunk(chunk)) {
          onSelect(chunk);
          setView((current) => ({ ...current, ...chunk }));
        }
      }}
    />
    {chunkInfo}
    {dimensionControl}
    {menu && <ChromeMenu anchor={{ left: menu.x, top: menu.y, bottom: menu.y }}
      label="区块菜单" zIndex={60} onClose={() => setMenu(undefined)}
      entries={[{ label: "传送", onSelect: () => onTeleport(menu.chunk) }]} />}
    <div className="expedition-map-controls">
      <button type="button" aria-label="定位角色" title="定位角色"
        onClick={() => { setView((current) => ({ ...current, ...world.position })); onSelect(world.position); }}>
        <Crosshair size={22} aria-hidden />
      </button>
      <button type="button" aria-label="放大" title="放大" onClick={() => zoom(1.25)}><ZoomIn size={20} aria-hidden /></button>
      <button type="button" aria-label="缩小" title="缩小" onClick={() => zoom(0.8)}><ZoomOut size={20} aria-hidden /></button>
      <button type="button" aria-label="显示地图采矿机和范围" aria-pressed={showMiners}
        title={showMiners ? "隐藏采矿机和范围" : "显示采矿机和范围"}
        onClick={() => setShowMiners((shown) => !shown)}>
        {showMiners ? <Eye size={20} aria-hidden /> : <EyeOff size={20} aria-hidden />}
      </button>
    </div>
  </div>;
}
