import { foldworksLayers } from "@foldworks/ui/vite";
import stylex from "@stylexjs/unplugin";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  base: "/forma/",
  plugins: [
    stylex.vite({
      dev: mode === "development",
      runtimeInjection: false,
      useCSSLayers: { before: foldworksLayers },
    }),
  ],
  build: {
    sourcemap: true,
  },
  optimizeDeps: {
    entries: ["src/main.ts"],
    // Foldworks packages ship StyleX; the plugin transforms them, so Vite must not prebundle them.
    exclude: [
      "@foldworks/agent",
      "@foldworks/code-editor",
      "@foldworks/outliner",
      "@foldworks/text-intelligence",
      "@foldworks/ui",
      "effect",
    ],
  },
}));
