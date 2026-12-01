/** A single self-contained script can be embedded by any business website. */
import { defineConfig } from "vite";
export default defineConfig({
  build: {
    lib: { entry: "src/widget.ts", name: "SupportWidget", formats: ["iife"], fileName: () => "widget.js" },
  },
});
