import type { HopSpan } from "./wire-hops";

const ARROW_SETBACK = 10;
const ARROW_SPACING = 320;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function getPolylineSegments(points: Array<{ x: number; y: number }>) {
  const segments: Array<{
    start: { x: number; y: number };
    end: { x: number; y: number };
    length: number;
  }> = [];

  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    if (length > 0.5) {
      segments.push({ start, end, length });
    }
  }

  return segments;
}

export function getPointAtPolylineRatio(points: Array<{ x: number; y: number }>, ratio: number) {
  const segments = getPolylineSegments(points);
  const totalLength = segments.reduce((sum, segment) => sum + segment.length, 0);
  if (totalLength <= 0) {
    return points[0];
  }

  let remaining = totalLength * clamp(ratio, 0, 1);
  for (const segment of segments) {
    if (remaining <= segment.length) {
      const t = segment.length <= 0 ? 0 : remaining / segment.length;
      return {
        x: segment.start.x + (segment.end.x - segment.start.x) * t,
        y: segment.start.y + (segment.end.y - segment.start.y) * t,
      };
    }

    remaining -= segment.length;
  }

  return points[points.length - 1];
}

export function polylineArcPositionOf(
  points: Array<{ x: number; y: number }>,
  target: { x: number; y: number },
): number {
  let bestDistance = Infinity;
  let bestPosition = 0;
  let walked = 0;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.01) {
      continue;
    }
    const t = Math.min(
      Math.max(((target.x - a.x) * dx + (target.y - a.y) * dy) / (length * length), 0),
      1,
    );
    const distance = Math.hypot(target.x - (a.x + dx * t), target.y - (a.y + dy * t));
    if (distance < bestDistance) {
      bestDistance = distance;
      bestPosition = walked + length * t;
    }
    walked += length;
  }
  return bestPosition;
}

export function getRouteArrows(
  points: Array<{ x: number; y: number }>,
  strokeWidth: number,
  glance: boolean,
  hopSpans: ReadonlyArray<HopSpan> = [],
): string[] {
  const segments = getPolylineSegments(points);
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);
  if (!Number.isFinite(total) || total < 16) {
    return [];
  }
  const scale = glance ? 1.6 : 1;
  // The mod's heads (WireLayer.arrows): 1.25 x (2w + 3) long within 7..12, 1.25 x (0.9w + 1.5) half wide within 3.5..6.
  const length = 1.25 * Math.min(Math.max(7, 2 * strokeWidth + 3), 12) * scale;
  const halfWidth = 1.25 * Math.min(Math.max(3.5, strokeWidth * 0.9 + 1.5), 6) * scale;

  // Segment starts along the polyline, so an arrow can be kept inside one.
  const starts: number[] = [];
  let walked = 0;
  for (const segment of segments) {
    starts.push(walked);
    walked += segment.length;
  }
  const at = (distance: number): { x: number; y: number; dx: number; dy: number } => {
    for (let i = 0; i < segments.length; i += 1) {
      const segment = segments[i];
      if (distance <= starts[i] + segment.length || i === segments.length - 1) {
        const t = Math.min(Math.max((distance - starts[i]) / segment.length, 0), 1);
        return {
          x: segment.start.x + (segment.end.x - segment.start.x) * t,
          y: segment.start.y + (segment.end.y - segment.start.y) * t,
          dx: (segment.end.x - segment.start.x) / segment.length,
          dy: (segment.end.y - segment.start.y) / segment.length,
        };
      }
    }
    const lastPoint = points[points.length - 1];
    return { x: lastPoint.x, y: lastPoint.y, dx: 1, dy: 0 };
  };
  // A head over a hop would float straight while the wire bulges under it,
  // so it slides clear to the nearer side; undefined when neither has room.
  const overHop = (tip: number) =>
    hopSpans.some((span) => tip > span.from - 2 && tip - length < span.to + 2);
  const offHops = (tip: number): number | undefined => {
    const span = hopSpans.find((hop) => tip > hop.from - 2 && tip - length < hop.to + 2);
    if (!span) return tip;
    const candidates = [span.from - 2, span.to + 2 + length]
      .filter((candidate) => candidate - length >= 0 && candidate <= total && !overHop(candidate))
      .sort((left, right) => Math.abs(left - tip) - Math.abs(right - tip));
    return candidates[0];
  };
  // The arrow whose tip would sit at `tip` slid, if need be, so the whole
  // head lies on one straight run; undefined when no run there is long
  // enough to hold it.
  const settleOnRun = (tip: number): number | undefined => {
    for (let i = 0; i < segments.length; i += 1) {
      const start = starts[i];
      const end = start + segments[i].length;
      if (tip - length >= start - 0.01 && tip <= end + 0.01) {
        return tip;
      }
      if (tip > start && tip - length < start && i > 0) {
        // Folded over the corner at `start`: back onto the run before it
        // if that run can hold the head, else forward onto this one.
        const before = segments[i - 1];
        if (before.length >= length) return start;
        if (segments[i].length >= length) return start + length;
        return undefined;
      }
    }
    return undefined;
  };
  const settle = (wantedTip: number): number | undefined => {
    const clear = offHops(wantedTip);
    const tip = clear === undefined ? undefined : settleOnRun(clear);
    return tip === undefined || overHop(tip) ? undefined : tip;
  };
  const arrowAt = (tip: number): string => {
    const { x, y, dx, dy } = at(tip);
    const backX = x - dx * length;
    const backY = y - dy * length;
    const wingX = -dy * halfWidth;
    const wingY = dx * halfWidth;
    return `${x},${y} ${backX + wingX},${backY + wingY} ${backX - wingX},${backY - wingY}`;
  };

  // Short wire: one arrow in the middle says everything there is room for.
  if (total < 2 * ARROW_SETBACK + 3 * length) {
    const tip = settle(total / 2 + length / 2);
    return tip === undefined ? [] : [arrowAt(tip)];
  }
  const wanted: number[] = [ARROW_SETBACK + length];
  const spacing = Math.max(ARROW_SPACING * scale, total / 128);
  const last = total - ARROW_SETBACK;
  for (let tip = wanted[0] + spacing; tip < last - spacing / 2; tip += spacing) {
    wanted.push(tip);
  }
  wanted.push(last);
  const tips: number[] = [];
  for (const tip of wanted) {
    const settled = settle(tip);
    if (settled === undefined) continue;
    if (tips.some((other) => Math.abs(other - settled) < length * 1.5)) continue;
    tips.push(settled);
  }
  return tips.map(arrowAt);
}

export function brightenHexColor(color: string, amount: number) {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) {
    return color;
  }
  const value = Number.parseInt(match[1], 16);
  const lift = (channel: number) => Math.min(255, Math.round(channel + (255 - channel) * amount));
  const r = lift((value >> 16) & 0xff);
  const g = lift((value >> 8) & 0xff);
  const b = lift(value & 0xff);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

export function darkenHexColor(color: string, amount: number) {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) {
    return color;
  }
  const value = Number.parseInt(match[1], 16);
  const drop = (channel: number) => Math.max(0, Math.round(channel * (1 - amount)));
  const r = drop((value >> 16) & 0xff);
  const g = drop((value >> 8) & 0xff);
  const b = drop(value & 0xff);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
