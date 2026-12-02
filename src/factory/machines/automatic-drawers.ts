export const autoOutputKind = (key: string): "item" | "fluid" | undefined =>
  key === "special:machine-auto-output-item" ? "item" : key === "special:machine-auto-output-fluid" ? "fluid" : undefined;
export const autoOutputPort = (kind: string) => "special:machine-auto-output-" + kind;
export const autoDrawerKind = (key: string) =>
  key === "auto-drawer-in-item" || key === "auto-drawer-out-item" ? "item" :
  key === "auto-drawer-in-fluid" || key === "auto-drawer-out-fluid" ? "fluid" : undefined;
export const isAutoOutputDrawer = (key: string) => !!autoDrawerKind(key) && key.startsWith("auto-drawer-out-");
