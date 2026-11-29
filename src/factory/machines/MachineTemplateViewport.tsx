import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";

type Axis = "x" | "y";
type Horizontal = "top" | "bottom";
type Vertical = "left" | "right";
type AxisMeasure = { origin: number; size: number };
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

function Ruler({ axis, side, measure, zoom, open }: {
  axis: Axis; side: Horizontal | Vertical; measure: AxisMeasure; zoom: number; open: (event: MouseEvent) => void;
}) {
  const label = axis === "x" ? "横向标尺" : "纵向标尺";
  return <button type="button" className="machine-template-ruler" data-axis={axis} data-side={side}
    aria-label={label + "，当前在" + sideNames[side] + "，打开位置菜单"}
    title={label + "（像素），右键可换边"}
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
  const menuRoot = useRef<HTMLDivElement>(null);
  const [horizontal, setHorizontal] = useState<Horizontal>("top");
  const [vertical, setVertical] = useState<Vertical>("left");
  const [measure, setMeasure] = useState({ x: hidden, y: hidden });
  const [menu, setMenu] = useState<{ axis: Axis; left: number; top: number }>();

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

  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRoot.current?.contains(event.target)) setMenu(undefined);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);

  const openMenu = (axis: Axis, event: MouseEvent) => {
    event.preventDefault();
    const area = host.current?.getBoundingClientRect();
    if (!area) return;
    const ruler = event.currentTarget.getBoundingClientRect();
    const x = event.detail === 0 && event.type === "click" ? ruler.left + ruler.width / 2 : event.clientX;
    const y = event.detail === 0 && event.type === "click" ? ruler.top + ruler.height / 2 : event.clientY;
    setMenu({ axis, left: Math.max(2, Math.min(area.width - 124, x - area.left)),
      top: Math.max(2, Math.min(area.height - 76, y - area.top)) });
  };
  const positions = menu?.axis === "x" ? (["top", "bottom"] as const) : (["left", "right"] as const);
  return <div ref={host} className="machine-template-viewport" data-horizontal={horizontal} data-vertical={vertical}
    onKeyDown={(event) => { if (event.key === "Escape" && menu) setMenu(undefined); }}>
    <Ruler axis="x" side={horizontal} measure={measure.x} zoom={zoom} open={(event) => openMenu("x", event)} />
    <Ruler axis="y" side={vertical} measure={measure.y} zoom={zoom} open={(event) => openMenu("y", event)} />
    {children}
    {message && <output key={message.id} className="machine-template-notice" role="status">{message.text}</output>}
    {menu && <div ref={menuRoot} className="machine-template-ruler-menu" aria-label="标尺位置"
      style={{ left: menu.left, top: menu.top }}>
      {positions.map((side, index) => <button key={side} type="button" autoFocus={index === 0}
        aria-pressed={side === horizontal || side === vertical} onClick={() => {
          if (side === "top" || side === "bottom") setHorizontal(side);
          else setVertical(side);
          setMenu(undefined);
        }}>移到{sideNames[side]}</button>)}
    </div>}
  </div>;
}
