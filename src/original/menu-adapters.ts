// UI adapters: native hints and silent sound hooks until the original sound/tooltip hosts are connected.
export function tipAttrs(tip: { id: string; title?: string; sub?: string }) {
  return { title: [tip.title, tip.sub].filter(Boolean).join(" · ") };
}
export function playBoardSound(_name: string) {}
export function playSfx(_name: string) {}

export function getSoundLevel() {
  return 2;
}
export function setSoundLevel(_level: number) {}
export function sfxClick() {}
export function sfxTick(_up?: boolean) {}
export function sfxToggle(_enabled: boolean) {}
