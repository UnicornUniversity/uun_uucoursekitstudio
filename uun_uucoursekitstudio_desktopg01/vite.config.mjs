// The window's code: built into one SystemJS module; uu5 libraries and React stay external and come from the uu5 loader.
import { defineConfig } from "vite";

export const EXTERNAL = ["react", "react-dom", "uu5g05", "uu5g05-elements", "uu5g05-forms"];

export default defineConfig({
  root: "src/renderer",
  logLevel: "warn",
  esbuild: { jsx: "transform", jsxFactory: "React.createElement", jsxFragment: "React.Fragment" },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    lib: { entry: "src/main.jsx", formats: ["system"], fileName: () => "app.js" },
    rollupOptions: { external: EXTERNAL },
  },
});
