import { Flag, RotateCcw, Shirt } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SkinViewer } from "skinview3d";
import type { Expedition } from "../world/world";
import { warmEquipmentAssets } from "./vanilla-preview-assets";

const skinKey = "fzgtnh.exploration.skin.v1";
const capeKey = "fzgtnh.exploration.show-cape.v1";
const maxSkinBytes = 128 * 1024;

function getSavedSkin() {
  try {
    const source = localStorage.getItem(skinKey);
    if (source?.startsWith("data:image/png;base64,") && source.length < maxSkinBytes * 2) return source;
  } catch {}
  return undefined;
}

async function readSkin(file: File) {
  if (file.size > maxSkinBytes) throw new Error("皮肤文件不能超过 128 KB。");
  const header = new DataView(await file.slice(0, 24).arrayBuffer());
  if (header.byteLength !== 24 || header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a || header.getUint32(12) !== 0x49484452) {
    throw new Error("请选择 PNG 皮肤。");
  }
  if (header.getUint32(16) !== 64 || ![32, 64].includes(header.getUint32(20))) {
    throw new Error("皮肤尺寸须为 64×32 或 64×64。");
  }
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("无法读取皮肤文件。"));
    reader.readAsDataURL(new Blob([file], { type: "image/png" }));
  });
  await decodeSkin(source);
  return source;
}

async function decodeSkin(source: string) {
  const image = new Image();
  image.src = source;
  try {
    await image.decode();
  } catch {
    throw new Error("无法读取这张 PNG 皮肤。");
  }
  return image;
}

function createDefaultSkin() {
  const texture = document.createElement("canvas");
  texture.width = 64;
  texture.height = 32;
  const ctx = texture.getContext("2d");
  if (!ctx) throw new Error("无法生成默认皮肤。");
  const paint = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  paint("#9f6543", 0, 0, 32, 16);
  paint("#d29361", 8, 8, 8, 8);
  paint("#c08331", 0, 0, 32, 10);
  paint("#e3a950", 8, 8, 8, 2);
  paint("#392f2b", 9, 11, 2, 1);
  paint("#392f2b", 13, 11, 2, 1);
  paint("#855238", 11, 14, 2, 1);
  paint("#385467", 16, 16, 24, 16);
  paint("#bd7437", 20, 20, 8, 5);
  paint("#e6ae52", 20, 22, 8, 1);
  paint("#49616d", 40, 16, 16, 16);
  paint("#ba7d52", 40, 28, 16, 4);
  paint("#343d50", 0, 16, 16, 16);
  paint("#523b32", 0, 28, 16, 4);
  return texture;
}

function createPreviewCape() {
  const texture = document.createElement("canvas");
  texture.width = 64;
  texture.height = 32;
  const ctx = texture.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#32465b";
  ctx.fillRect(0, 0, 22, 17);
  // The viewer turns the cape 180°, so the +Z face of its box faces away from the player.
  ctx.fillStyle = "#435970";
  ctx.fillRect(1, 1, 10, 16);
  ctx.fillStyle = "#c19b57";
  ctx.fillRect(1, 1, 1, 16);
  ctx.fillRect(10, 1, 1, 16);
  ctx.fillRect(2, 15, 8, 1);
  ctx.fillRect(5, 5, 2, 5);
  ctx.fillRect(3, 7, 6, 1);
  return texture;
}

export function warmCharacterPreview(gear: Expedition["gear"]) {
  void import("skinview3d").catch(() => {});
  if (warmEquipmentAssets(gear)) void import("./character-equipment-preview").catch(() => {});
}

export function CharacterSkinPreview({ fallback, gear }: { fallback: ReactNode; gear: Expedition["gear"] }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const redraw = useRef<() => void>(undefined);
  const sceneReady = useRef(false);
  const [viewer, setViewer] = useState<SkinViewer>();
  const [source, setSource] = useState(getSavedSkin);
  const [skinRevision, setSkinRevision] = useState(0);
  const [showCape, setShowCape] = useState(() => {
    try { return localStorage.getItem(capeKey) === "1"; } catch { return false; }
  });
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => warmCharacterPreview(gear), [gear]);

  useEffect(() => {
    const host = stage.current;
    const surface = canvas.current;
    if (!host || !surface) return;
    let cancelled = false;
    let instance: SkinViewer | undefined;
    let resize: ResizeObserver | undefined;
    let frame: number | undefined;
    let contextLost = false;

    function schedule() {
      if (cancelled || contextLost || !sceneReady.current || frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (cancelled || contextLost || !sceneReady.current || !instance?.playerObject.skin.visible) return;
        try {
          // Draw pixel art directly so Three applies the canvas sRGB output conversion.
          instance.renderer.render(instance.scene, instance.camera);
          setFailure("");
          setReady(true);
        } catch (error) {
          setReady(false);
          setFailure("3D 角色绘制失败。");
          console.warn("Character preview render failed", error);
        }
      });
    }
    function loseContext(event: Event) {
      event.preventDefault();
      contextLost = true;
      setReady(false);
      setFailure("3D 图形连接已中断，等待浏览器恢复。");
    }
    function restoreContext() {
      contextLost = false;
      setFailure("");
      schedule();
    }

    void import("skinview3d").then(({ SkinViewer }) => {
      if (cancelled) return;
      try {
        instance = new SkinViewer({ canvas: surface, renderPaused: true, pixelRatio: 1, zoom: 0.91 });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setFailure(/error creating webgl context/i.test(detail)
          ? "浏览器无法开启 WebGL。请检查图形加速设置。"
          : "3D 角色初始化失败。");
        console.warn("Character preview initialization failed", error);
        return;
      }
      instance.controls.enableDamping = false;
      instance.controls.enableZoom = false;
      instance.controls.addEventListener("change", schedule);
      surface.addEventListener("webglcontextlost", loseContext);
      surface.addEventListener("webglcontextrestored", restoreContext);
      redraw.current = schedule;
      const size = () => {
        const width = host.clientWidth, height = host.clientHeight;
        if (!instance || !width || !height) return;
        // Keep the same framing as the shorter portrait when the box grows vertically.
        instance.zoom = 0.91 * Math.min(1, (Math.min(width, 160) * 4) / (height * 3));
        instance.setSize(width, height);
        schedule();
      };
      resize = new ResizeObserver(size);
      resize.observe(host);
      size();
      setViewer(instance);
    }, (error) => {
      if (cancelled) return;
      setFailure("3D 预览模块加载失败，请刷新页面。");
      console.warn("Character preview module failed to load", error);
    });

    return () => {
      cancelled = true;
      request.current++;
      redraw.current = undefined;
      resize?.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      surface.removeEventListener("webglcontextlost", loseContext);
      surface.removeEventListener("webglcontextrestored", restoreContext);
      if (instance) {
        instance.controls.removeEventListener("change", schedule);
        instance.composer.dispose();
        instance.dispose();
        instance.renderer.forceContextLoss();
      }
    };
  }, []);

  useEffect(() => {
    if (!viewer) return;
    let cancelled = false;
    void (async () => {
      try {
        const image = source ? await decodeSkin(source) : createDefaultSkin();
        if (cancelled || viewer.disposed) return;
        sceneReady.current = false;
        viewer.loadSkin(image, { model: source ? "auto-detect" : "default" });
        const skinMap = viewer.playerObject.skin.map;
        if (skinMap) {
          skinMap.colorSpace = viewer.renderer.outputColorSpace;
          skinMap.needsUpdate = true;
        }
        setSkinRevision((revision) => revision + 1);
      } catch {
        if (!cancelled) {
          if (source) {
            setMessage("无法加载皮肤，已恢复默认预览。");
            setSource(undefined);
          } else {
            setReady(false);
            setFailure("默认皮肤加载失败。");
          }
        }
      }
    })();
    return () => { cancelled = true; };
  }, [viewer, source]);

  useEffect(() => {
    if (!viewer || !skinRevision) return;
    sceneReady.current = false;
    const controller = new AbortController();
    let cleanup: (() => void) | undefined;
    const showScene = () => {
      if (controller.signal.aborted) return;
      sceneReady.current = true;
      redraw.current?.();
    };
    if (gear.helm || gear.body || gear.legs || gear.boots || gear.weapon || gear.offhand) {
      void import("./character-equipment-preview").then(async ({ attachVanillaEquipment }) => {
        if (controller.signal.aborted) return;
        const dispose = await attachVanillaEquipment(viewer, gear, controller.signal);
        if (controller.signal.aborted) {
          dispose();
          return;
        }
        cleanup = dispose;
        showScene();
      }).catch(() => {
        if (controller.signal.aborted) return;
        setMessage("部分装备无法预览。");
        showScene();
      });
    } else showScene();
    return () => {
      sceneReady.current = false;
      controller.abort();
      cleanup?.();
    };
  }, [viewer, gear, skinRevision]);

  useEffect(() => {
    if (!viewer || viewer.disposed) return;
    if (showCape) {
      const texture = createPreviewCape();
      if (!texture) return;
      viewer.loadCape(texture);
      const map = viewer.playerObject.cape.map;
      if (map) {
        map.colorSpace = viewer.renderer.outputColorSpace;
        map.needsUpdate = true;
      }
    } else viewer.loadCape(null);
    redraw.current?.();
  }, [viewer, showCape]);

  function toggleCape() {
    const next = !showCape;
    setShowCape(next);
    try {
      if (next) localStorage.setItem(capeKey, "1");
      else localStorage.removeItem(capeKey);
    } catch {}
  }

  function selectSkin(next?: string) {
    setSource(next);
    try {
      if (next) localStorage.setItem(skinKey, next);
      else localStorage.removeItem(skinKey);
    } catch {
      setMessage("当前浏览器无法保存皮肤偏好。");
    }
  }

  return <>
    <div className="expedition-skin-stage">
      <div ref={stage} className="expedition-skin-view">
        <canvas ref={canvas} className="expedition-skin-canvas" data-ready={ready || undefined}
          role="img" aria-label="可拖动旋转的角色预览" title={ready ? "拖动旋转角色" : undefined} />
        {failure && !ready && <div className="expedition-skin-fallback">{fallback}</div>}
      </div>
      <div className="expedition-skin-actions">
        <button type="button" title="换肤" aria-label="换肤" onClick={() => picker.current?.click()}>
          <Shirt size={15} aria-hidden />
        </button>
        <button type="button" title="还原默认皮肤" aria-label="还原默认皮肤" disabled={!source} onClick={() => {
          request.current++;
          setMessage("");
          selectSkin();
        }}>
          <RotateCcw size={15} aria-hidden />
        </button>
        <button type="button" title={showCape ? "隐藏披风" : "显示披风"} aria-label="显示披风"
          aria-pressed={showCape} disabled={!viewer || !!failure} onClick={toggleCape}>
          <Flag size={15} aria-hidden />
        </button>
      </div>
    </div>
    <input ref={picker} type="file" hidden accept=".png,image/png" aria-label="选择本地皮肤"
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file) return;
        const id = ++request.current;
        setMessage("");
        void readSkin(file).then((next) => {
          if (request.current === id) selectSkin(next);
        }).catch((error: Error) => {
          if (request.current === id) setMessage(error.message);
        });
      }} />
    {(failure || message) && <small className="expedition-skin-message" role="status">
      {failure ? failure + "已显示二维角色。" : message}
    </small>}
  </>;
}
