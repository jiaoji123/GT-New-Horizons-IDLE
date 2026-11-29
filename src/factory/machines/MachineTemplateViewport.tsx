import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";

type Axis = "x" | "y";
type Horizontal = "top" | "bottom";
type Vertical = "left" | "right";
type AxisMeasure = { origin: number; size: number };
type Guide = { id: number; axis: Axis; position: number };
type Drag = { pointer: number; axis: Axis; origin: number; guide?: Guide; started: boolean };
type Popup = { left: number; top: number } & ({ kind: "ruler"; axis: Axis } | { kind: "guide"; id: number; input: string });
const hidden: AxisMeasure = { origin: 0, size: 0 };
const sideNames = { top: "上边", bottom: "下边", left: "左边", right: "右边" };

function marks({ origin, size }: AxisMeasure, zoom: number) {
  if (size <= 0) return [];
  const desired = 11 / zoom;
  const power = 10 ** Math.floor(Math.log10(desired));
  const step = power * ([1, 2, 5, 10].find((factor) => factor * power >= desired) ?? 10);
  const spacing = step * zoom;
  const start = Math.ceil(-origin / spacing);
  const end = Math.floor((size - origin) / spacing);
  return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => {
    const number = start + index;
    return { value: number * step, position: origin + number * spacing, major: number % 5 === 0 };
  });
}

function Ruler({ axis, side, measure, zoom, open, start }: {
  axis: Axis; side: Horizontal | Vertical; measure: AxisMeasure; zoom: number; open: (event: MouseEvent) => void; start: (event: ReactPointerEvent) => void;
}) {
  const label = axis === "x" ? "横向标尺" : "纵向标尺";
  return <button type="button" className="machine-template-ruler" data-axis={axis} data-side={side}
    aria-label={label + "，当前在" + sideNames[side] + "，打开位置菜单"}
    title={label + "（像素），左键拖出标线，右键换边"}
    onPointerDown={start}
    onContextMenu={open}
    onKeyDown={(event) => {
      if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
      event.preventDefault();
      event.currentTarget.click();
    }}
    onClick={(event) => { if (event.detail === 0) open(event); }}>
    {marks(measure, zoom).map(({ value, position, major }) => <span aria-hidden key={value}
      className="machine-template-ruler-mark" data-major={major || undefined} data-origin={value === 0 || undefined}
      style={axis === "x" ? { left: position } : { top: position }}>
      {major && <span>{value}</span>}
    </span>)}
  </button>;
}

export function MachineTemplateViewport({ stage, card, zoom, camera, children, message }: {
  stage: RefObject<HTMLDivElement | null>; card: RefObject<HTMLDivElement | null>;
  zoom: number; camera: { x: number; y: number }; children: ReactNode; message?: { id: number; text: string };
}) {
  const host = useRef<HTMLDivElement>(null);
  const menuRoot = useRef<HTMLElement>(null);
  const [horizontal, setHorizontal] = useState<Horizontal>("top");
  const [vertical, setVertical] = useState<Vertical>("left");
  const [measure, setMeasure] = useState({ x: hidden, y: hidden });
  const [menu, setMenu] = useState<Popup>();
  const [guides, setGuides] = useState<Guide[]>([]);
  const [selectedGuides, setSelectedGuides] = useState<number[]>([]);
  const [draft, setDraft] = useState<(Guide & { cursor: { x: number; y: number } })>();
  const drag = useRef<Drag>();
  const nextId = useRef(0);

  useLayoutEffect(() => {
    const area = stage.current, wrapper = card.current;
    if (!area || !wrapper) return;
    let frame = 0;
    const update = () => {
      const viewport = area.getBoundingClientRect();
      const cardBox = wrapper.getBoundingClientRect();
      const next = {
        x: { origin: cardBox.left - viewport.left - area.clientLeft, size: area.clientWidth },
        y: { origin: cardBox.top - viewport.top - area.clientTop, size: area.clientHeight },
      };
      setMeasure((current) => current.x.origin === next.x.origin && current.x.size === next.x.size &&
        current.y.origin === next.y.origin && current.y.size === next.y.size ? current : next);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(area);
    observer.observe(wrapper);
    area.addEventListener("scroll", schedule, { passive: true });
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      area.removeEventListener("scroll", schedule);
    };
  }, [card, stage, zoom, horizontal, vertical, camera.x, camera.y]);

  const menuOpen = !!menu;
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRoot.current?.contains(event.target)) setMenu(undefined);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuOpen]);

  const popupPosition = (event: MouseEvent, width: number, height: number) => {
    event.preventDefault();
    const area = host.current?.getBoundingClientRect();
    if (!area) return;
    const ruler = event.currentTarget.getBoundingClientRect();
    const x = event.detail === 0 && event.type === "click" ? ruler.left + ruler.width / 2 : event.clientX;
    const y = event.detail === 0 && event.type === "click" ? ruler.top + ruler.height / 2 : event.clientY;
    return { left: Math.max(2, Math.min(area.width - width - 4, x - area.left)),
      top: Math.max(2, Math.min(area.height - height - 4, y - area.top)) };
  };
  const openMenu = (axis: Axis, event: MouseEvent) => {
    const place = popupPosition(event, 124, 76);
    if (place) setMenu({ ...place, kind: "ruler", axis });
  };
  const openGuide = (guide: Guide, event: MouseEvent) => {
    const place = popupPosition(event, 175, 100);
    if (!place) return;
    setMenu({ ...place, kind: "guide", id: guide.id, input: String(guide.position) });
  };
  const beginDrag = (axis: Axis, event: ReactPointerEvent, guide?: Guide) => {
    if (event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setMenu(undefined);
    drag.current = { pointer: event.pointerId, axis, origin: axis === "x" ? event.clientX : event.clientY,
      guide, started: false };
  };
  const positionAt = (event: ReactPointerEvent, active: Drag) => {
    const area = stage.current, wrapper = card.current;
    if (!area || !wrapper) return;
    const rect = area.getBoundingClientRect();
    const { clientX, clientY } = event;
    const left = rect.left + area.clientLeft, top = rect.top + area.clientTop;
    if (clientX < left || clientX >= left + area.clientWidth || clientY < top || clientY >= top + area.clientHeight) return;
    const client = active.axis === "x" ? clientX : clientY;
    const cardRect = wrapper.getBoundingClientRect();
    const origin = active.axis === "x" ? cardRect.left : cardRect.top;
    const position = active.guide ? active.guide.position + (client - active.origin) / zoom : (client - origin) / zoom;
    if (!event.altKey) {
      const face = wrapper.querySelector(".cc-card")?.getBoundingClientRect() ?? cardRect;
      const edges = active.axis === "x" ? [face.left, face.right] : [face.top, face.bottom];
      let closest = 6;
      let snapped = position;
      for (const edge of edges) {
        const gap = Math.abs(origin + position * zoom - edge);
        if (gap <= closest) {
          closest = gap;
          snapped = (edge - origin) / zoom;
        }
      }
      return Math.round(snapped);
    }
    return Math.round(position);
  };
  const updateDrag = (event: ReactPointerEvent) => {
    const active = drag.current;
    if (active?.pointer !== event.pointerId) return;
    const coordinate = active.axis === "x" ? event.clientX : event.clientY;
    active.started ||= Math.abs(coordinate - active.origin) >= 3;
    if (!active.started) return;
    const position = positionAt(event, active);
    const viewport = host.current?.getBoundingClientRect();
    setDraft(position === undefined || !viewport ? undefined : {
      id: active.guide?.id ?? -1, axis: active.axis, position,
      cursor: { x: event.clientX - viewport.left, y: event.clientY - viewport.top },
    });
  };
  const cancelDrag = (event: ReactPointerEvent) => {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = undefined;
    setDraft(undefined);
  };
  const moveGuide = (id: number, position: number) => {
    setGuides((current) => current.map((guide) => guide.id === id ? { ...guide, position } : guide));
  };
  const selectGuide = (guide: Guide, additive: boolean) => {
    setSelectedGuides((current) => {
      if (!additive) return [guide.id];
      if (current.includes(guide.id)) return current.filter((id) => id !== guide.id);
      const sameAxis = current.filter((id) => guides.some((entry) => entry.id === id && entry.axis === guide.axis));
      return [...sameAxis.slice(-1), guide.id];
    });
  };
  const removeGuide = (id: number) => {
    setGuides((current) => current.filter((guide) => guide.id !== id));
    setSelectedGuides((current) => current.filter((entry) => entry !== id));
    setMenu(undefined);
  };
  const finishDrag = (event: ReactPointerEvent) => {
    const active = drag.current;
    if (active?.pointer !== event.pointerId) return;
    const coordinate = active.axis === "x" ? event.clientX : event.clientY;
    const position = active.started || Math.abs(coordinate - active.origin) >= 3 ? positionAt(event, active) : undefined;
    if (active.guide) {
      if (position !== undefined) {
        moveGuide(active.guide.id, position);
      } else if (!active.started && Math.abs(coordinate - active.origin) < 3) {
        selectGuide(active.guide, event.shiftKey);
      }
    } else if (position !== undefined) {
      const id = ++nextId.current;
      setGuides((current) => [...current, { id, axis: active.axis, position }]);
    }
    cancelDrag(event);
  };
  const positions = menu?.kind === "ruler" && menu.axis === "x" ? (["top", "bottom"] as const) : (["left", "right"] as const);
  const visibleGuides = !draft ? guides : draft.id < 0 ? [...guides, draft]
    : guides.map((guide) => guide.id === draft.id ? draft : guide);
  const pair = selectedGuides.flatMap((id) => visibleGuides.filter((guide) => guide.id === id));
  const first = pair[0], second = pair[1];
  const axis = first?.axis;
  const distance = first && second && first.axis === second.axis ? Math.abs(first.position - second.position) : undefined;
  const midpoint = first && second && axis
    ? Math.min(Math.max(24, measure[axis].size - 24), Math.max(24, measure[axis].origin + (first.position + second.position) * zoom / 2))
    : 0;
  return <div ref={host} className="machine-template-viewport" data-horizontal={horizontal} data-vertical={vertical}
    onPointerMove={updateDrag} onPointerUp={finishDrag} onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}
    onPointerDown={(event) => { if (event.button === 0 && event.target === stage.current) setSelectedGuides([]); }}
    onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      if (menu) setMenu(undefined);
      else setSelectedGuides([]);
    }}>
    <Ruler axis="x" side={horizontal} measure={measure.x} zoom={zoom} open={(event) => openMenu("x", event)}
      start={(event) => beginDrag("y", event)} />
    <Ruler axis="y" side={vertical} measure={measure.y} zoom={zoom} open={(event) => openMenu("y", event)}
      start={(event) => beginDrag("x", event)} />
    {children}
    <div className="machine-template-manual-guides" style={{ width: measure.x.size, height: measure.y.size }}>
      {visibleGuides.map((guide) => {
        const { id, axis, position } = guide;
        const pixel = measure[axis].origin + position * zoom;
        if (!Number.isFinite(pixel) || drag.current?.guide?.id !== id && (pixel < 0 || pixel >= measure[axis].size)) return null;
        const label = (axis === "x" ? "竖向标线 X " : "横向标线 Y ") + position;
        return <button key={id} type="button" className="machine-template-manual-guide" data-axis={axis}
          data-draft={id < 0 || undefined}
          aria-label={label} aria-pressed={selectedGuides.includes(id)} tabIndex={id < 0 ? -1 : 0}
          style={axis === "x" ? { left: pixel } : { top: pixel }}
          onPointerDown={(event) => beginDrag(axis, event, guide)}
          onContextMenu={(event) => openGuide(guide, event)}
          onClick={(event) => { if (event.detail === 0) selectGuide(guide, event.shiftKey); }}
          onKeyDown={(event) => {
            if (event.key === "Delete") {
              event.preventDefault();
              removeGuide(id);
            } else if (event.key === "ContextMenu" || event.shiftKey && event.key === "F10") {
              event.preventDefault();
              const box = event.currentTarget.getBoundingClientRect();
              const hostBox = host.current?.getBoundingClientRect();
              if (!hostBox) return;
              setMenu({ kind: "guide", id, input: String(position),
                left: Math.max(2, Math.min(hostBox.width - 179, box.left - hostBox.left)),
                top: Math.max(2, Math.min(hostBox.height - 104, box.top - hostBox.top)) });
            }
          }} />;
      })}
      {distance !== undefined && <output className="machine-template-guide-distance" data-axis={axis}
        style={axis === "x" ? { left: midpoint } : { top: midpoint }}>间距 {distance} px</output>}
    </div>
    {draft && <output className="machine-template-guide-coordinate"
      style={{ left: Math.max(85, draft.cursor.x - 12), top: Math.max(24, draft.cursor.y - 12) }}>
      {draft.axis.toUpperCase()} {draft.position} px
    </output>}
    {message && <output key={message.id} className="machine-template-notice" role="status">{message.text}</output>}
    {menu?.kind === "ruler" && <div ref={(node) => { menuRoot.current = node; }} className="machine-template-ruler-menu" aria-label="标尺位置"
      style={{ left: menu.left, top: menu.top }}>
      {positions.map((side, index) => <button key={side} type="button" autoFocus={index === 0}
        aria-pressed={side === horizontal || side === vertical} onClick={() => {
          if (side === "top" || side === "bottom") setHorizontal(side);
          else setVertical(side);
          setMenu(undefined);
        }}>移到{sideNames[side]}</button>)}
    </div>}
    {menu?.kind === "guide" && <form ref={(node) => { menuRoot.current = node; }}
      className="machine-template-ruler-menu machine-template-guide-menu" aria-label="标线设置"
      style={{ left: menu.left, top: menu.top }}
      onSubmit={(event) => {
        event.preventDefault();
        const position = Number(menu.input);
        if (!menu.input.trim() || !Number.isInteger(position)) return;
        moveGuide(menu.id, position);
        setMenu(undefined);
      }}>
      <label>位置（px）<input type="number" step="1" required autoFocus value={menu.input}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setMenu({ ...menu, input: event.currentTarget.value })} /></label>
      <div><button type="submit">应用</button><button type="button" onClick={() => removeGuide(menu.id)}>删除标线</button></div>
    </form>}
  </div>;
}
