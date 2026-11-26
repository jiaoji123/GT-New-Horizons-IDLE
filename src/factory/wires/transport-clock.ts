export const TRANSPORT_INTERVAL_MS = 50;

let completed = 0;
let running = false;

export function recordTransportStep() {
  completed++;
  running = true;
}

export function markTransportPaused() {
  running = false;
}

export function readTransportClock() {
  return { completed, running };
}
