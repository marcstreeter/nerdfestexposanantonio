import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import compressor from "astro-compressor";

// https://astro.build/config
export default defineConfig({
  compressHTML: true,
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      dedupe: ["react", "react-dom"],
    },
    optimizeDeps: {
      // Astro islands can discover these imports on different routes in dev.
      include: [
        "@radix-ui/react-accordion",
        "@radix-ui/react-checkbox",
        "@radix-ui/react-slot",
        "@radix-ui/react-tabs",
        "class-variance-authority",
        "clsx",
        "lucide-react",
        "react",
        "react-dom/client",
        "react/jsx-dev-runtime",
        "react/jsx-runtime",
        "tailwind-merge",
        "zustand",
        "zustand/middleware",
        "zustand/vanilla",
      ],
    },
  },
  integrations: [
    react(),
    compressor({
      gzip: false,
      brotli: true,
      zstd: false,
    }),
  ],
});
