export const appearanceFields = [
  { key: "width", label: "宽度", kind: "number", min: 1, max: 1000, css: "width" },
  { key: "height", label: "高度", kind: "number", min: 1, max: 1000, css: "height" },
  { key: "color", label: "前景色", kind: "color", css: "color" },
  { key: "background", label: "底色", kind: "color", css: "background-color" },
  { key: "borderColor", label: "边框颜色", kind: "color", css: "border-color" },
  { key: "borderWidth", label: "边框粗细", kind: "number", min: 0, max: 30, css: "border-width" },
  { key: "radius", label: "圆角半径", kind: "number", min: 0, max: 200, css: "border-radius" },
  { key: "round", label: "轮廓", kind: "shape", css: "border-radius" },
  { key: "fontSize", label: "字号", kind: "number", min: 6, max: 72, css: "font-size" },
  { key: "fontWeight", label: "文字粗细", kind: "number", min: 100, max: 900, css: "font-weight" },
  { key: "padding", label: "内边距", kind: "number", min: 0, max: 80, css: "padding" },
] as const;

type Field = typeof appearanceFields[number];
export type Appearance = Partial<Record<Field["key"], string | number>>;
export type AppearanceMap = Record<string, Appearance>;

export function validAppearanceValue(field: Field, value: unknown) {
  if (field.kind === "number")
    return typeof value === "number" && Number.isInteger(value) && value >= field.min && value <= field.max;
  if (field.kind === "shape") return value === "square" || value === "round";
  return typeof value === "string" && (/^#[a-f0-9]{6}$/i.test(value) || value === "transparent");
}

export function appearanceCss(appearance: Appearance) {
  const declarations = appearanceFields.flatMap((field) => {
    const value = appearance[field.key];
    if (value === undefined || !validAppearanceValue(field, value)) return [];
    const cssValue = field.kind === "shape" ? value === "round" ? "50%" : "0" :
      field.kind === "number" && field.key !== "fontWeight" ? value + "px" : value;
    return [field.css + ":" + cssValue + "!important"];
  });
  if (appearance.borderWidth !== undefined || appearance.borderColor !== undefined) declarations.push("border-style:solid!important");
  if (appearance.width !== undefined || appearance.height !== undefined) declarations.push("box-sizing:border-box");
  return declarations.join(";");
}

export function readAppearance(input: unknown, ids: ReadonlySet<string>): AppearanceMap {
  if (input === undefined) return {};
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("appearance 必须是对象");
  const map: AppearanceMap = {};
  for (const [id, props] of Object.entries(input)) {
    if (!ids.has(id)) throw new Error("未知控件 " + id);
    if (!props || typeof props !== "object" || Array.isArray(props)) throw new Error(id + " 的样式必须是对象");
    const appearance: Appearance = {};
    for (const [key, value] of Object.entries(props)) {
      const field = appearanceFields.find((entry) => entry.key === key);
      if (!field || !validAppearanceValue(field, value)) throw new Error(id + " 的 " + key + " 数值或格式有误");
      appearance[field.key] = value as string | number;
    }
    if (Object.keys(appearance).length) map[id] = appearance;
  }
  return map;
}
