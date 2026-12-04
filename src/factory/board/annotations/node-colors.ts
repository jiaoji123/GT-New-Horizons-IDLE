import type { FactoryNodeColorTag } from "./annotation-types";

export const GT_NODE_COLORS: Record<
  FactoryNodeColorTag,
  { swatch: string; panel: string; header: string; border: string; shadow: string }
> = {
  white: {
    swatch: "#f0f0f0",
    panel: "#d8d8d8",
    header: "#c8c8c8",
    border: "#9f9f9f",
    shadow: "#f0f0f0",
  },
  orange: {
    swatch: "#f9801d",
    panel: "#d4945d",
    header: "#c96b1e",
    border: "#914811",
    shadow: "#f9801d",
  },
  magenta: {
    swatch: "#c74ebd",
    panel: "#b983b4",
    header: "#a8439f",
    border: "#7d2c76",
    shadow: "#c74ebd",
  },
  light_blue: {
    swatch: "#3ab3da",
    panel: "#9eb6ce",
    header: "#7f99b8",
    border: "#637999",
    shadow: "#9eb6ce",
  },
  yellow: {
    swatch: "#fed83d",
    panel: "#d2bd68",
    header: "#c8a929",
    border: "#957912",
    shadow: "#fed83d",
  },
  lime: {
    swatch: "#80c71f",
    panel: "#9db76e",
    header: "#68a31c",
    border: "#487612",
    shadow: "#80c71f",
  },
  pink: {
    swatch: "#f38baa",
    panel: "#d0a0b0",
    header: "#c66f89",
    border: "#955168",
    shadow: "#f38baa",
  },
  gray: {
    swatch: "#474f52",
    panel: "#6b6f70",
    header: "#565e61",
    border: "#33383a",
    shadow: "#474f52",
  },
  light_gray: {
    swatch: "#9d9d97",
    panel: "#a6a6a0",
    header: "#85857f",
    border: "#62625e",
    shadow: "#9d9d97",
  },
  cyan: {
    swatch: "#169c9c",
    panel: "#73a6a6",
    header: "#168282",
    border: "#0e6262",
    shadow: "#169c9c",
  },
  purple: {
    swatch: "#8932b8",
    panel: "#9275a7",
    header: "#74309a",
    border: "#562172",
    shadow: "#8932b8",
  },
  blue: {
    swatch: "#3c44aa",
    panel: "#8f9ab8",
    header: "#6f7ea6",
    border: "#586484",
    shadow: "#3c44aa",
  },
  brown: {
    swatch: "#835432",
    panel: "#8b735f",
    header: "#70482d",
    border: "#50331f",
    shadow: "#835432",
  },
  green: {
    swatch: "#5e7c16",
    panel: "#788767",
    header: "#536c16",
    border: "#394b0d",
    shadow: "#5e7c16",
  },
  red: {
    swatch: "#b02e26",
    panel: "#a87572",
    header: "#962a24",
    border: "#6f1c18",
    shadow: "#b02e26",
  },
  black: {
    swatch: "#1d1d21",
    panel: "#555559",
    header: "#303033",
    border: "#111114",
    shadow: "#1d1d21",
  },
  // The system swatches: the app's own ink offered as paint, so a note or a
  // box speaks the board's language. Scarlet is the alarm/source red, amber
  // the warning, emerald the output green, azure the app blue, steel the card
  // face (--mc-78) and onyx the panel surface. Derived with the red dye's own
  // panel/header/border transforms so they sit in the palette as equals.
  scarlet: {
    swatch: "#ef4444",
    panel: "#d0a5a5",
    header: "#e82d2d",
    border: "#d01212",
    shadow: "#ef4444",
  },
  amber: {
    swatch: "#e0a63a",
    panel: "#c4b598",
    header: "#d59827",
    border: "#ad7a1b",
    shadow: "#e0a63a",
  },
  emerald: {
    swatch: "#10b981",
    panel: "#5fac93",
    header: "#11996c",
    border: "#0a6e4d",
    shadow: "#10b981",
  },
  azure: {
    swatch: "#3b82f6",
    panel: "#a2b4d1",
    header: "#2371ef",
    border: "#0a57d6",
    shadow: "#3b82f6",
  },
  steel: {
    swatch: "#3c3e45",
    panel: "#5f6064",
    header: "#2e2f34",
    border: "#161719",
    shadow: "#3c3e45",
  },
  onyx: {
    swatch: "#303238",
    panel: "#535458",
    header: "#222327",
    border: "#0c0c0e",
    shadow: "#303238",
  },
};
