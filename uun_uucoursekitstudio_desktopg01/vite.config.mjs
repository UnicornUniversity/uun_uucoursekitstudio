// The window's code: built into one SystemJS module; uu5 libraries and React stay external and come from the uu5 loader.
// @uun/uustudio-ui (the shared window) is bundled in; its plugin puts the shared look and theme.js into dist/ui/ (index.html loads them).
import { defineConfig } from "vite";
import { studioUi, UI_EXTERNAL } from "@uun/uustudio-ui/vite";

export const EXTERNAL = UI_EXTERNAL;

export default defineConfig({
  root: "src/renderer",
  logLevel: "warn",
  plugins: [studioUi()],
  esbuild: { jsx: "transform", jsxFactory: "React.createElement", jsxFragment: "React.Fragment" },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    lib: { entry: "src/main.jsx", formats: ["system"], fileName: () => "app.js" },
    rollupOptions: { external: EXTERNAL },
  },
});
