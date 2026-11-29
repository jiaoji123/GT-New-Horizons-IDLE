import { defineConfig } from "vite";
import { resourcesPlugin } from "./server/resources/resources-plugin";
import { fileURLToPath } from "node:url";
const local = (name: string) => fileURLToPath(new URL(`./src/original/${name}`, import.meta.url));
export default defineConfig({
  plugins: [resourcesPlugin()],
  build: { rollupOptions: { input: {
    game: fileURLToPath(new URL("./index.html", import.meta.url)),
    cardEditor: fileURLToPath(new URL("./card-editor.html", import.meta.url)),
  } } },
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@/components/flow/grid-edge-router": fileURLToPath(new URL("./src/original/routing/grid-edge-router.ts", import.meta.url)),
      "@/lib/route-metrics": fileURLToPath(new URL("./src/original/routing/route-metrics.ts", import.meta.url)),
      "@/components/flow/router-tuning": fileURLToPath(new URL("./src/original/routing/router-tuning.ts", import.meta.url)),
      "@/lib/hooks/use-dropdown-dismiss": local("hooks/use-dropdown-dismiss.ts"),
      "@/lib/hooks/button-keys": local("hooks/button-keys.ts"),
      "@/lib/board-sounds": local("menu-adapters.ts"),
      "@/lib/sound/sfx": local("menu-adapters.ts"),
      "@/lib/model/types": fileURLToPath(new URL("./src/recipes/types.ts", import.meta.url)),
      "@/lib/ui-scale-boot": local("ui-scale-boot.ts"),
      "@/lib/viewport-breakpoints": local("viewport-breakpoints.ts"),
      "@/lib/app-font": local("app-font.ts"),
      "@/components/flow/clean/text-measure": local("clean/text-measure.ts"),
      "@/components/flow/clean/interaction/TipPanel": local("MouseIcon.tsx"),
      "@/components/flow/clean/minimap/MinimapSettingsPanel": fileURLToPath(
        new URL("./src/items/minimap/MinimapSettingsPanel.tsx", import.meta.url),
      ),
      "@/components/flow/clean/interaction": local("menu-adapters.ts"),
      "@/lib/ui-scale": local("ui-scale.ts"),
      "@/lib/board-grid": local("board-grid.ts"),
      "@/lib/board-camera-signal": local("board-camera-signal.ts"),
      "@/lib/device-settings": local("device-settings.ts"),
    },
  },
  // Editors save through temporary folders beside the file; watching those crashes the watcher with EBUSY.
  server: {
    host: "127.0.0.1",
    port: 3400,
    strictPort: true,
    fs: { allow: [
      fileURLToPath(new URL(".", import.meta.url)),
    ] },
    watch: {
      ignored: ["**/.*.tmpdir/**", "**/*.tmp", "**/Official_spreadsheet/**"],
    },
  },
});
