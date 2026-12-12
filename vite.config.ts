import contentCollections from "@content-collections/vite";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const basePath = process.env.BASE_PATH || "/";

const config = defineConfig({
  base: basePath,
  resolve: { tsconfigPaths: true },
  plugins: [
    {
      name: "bypass-nitro-for-wasm",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (/\.wasm(\?|$)/.test(req.url ?? "")) {
            req.headers["sec-fetch-dest"] = "image";
          }
          next();
        });
      },
    },
    devtools(),
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      strategy: ["url", "baseLocale"],
    }),
    contentCollections(),
    tailwindcss(),
    tanstackStart({
      spa: {
        enabled: true,
      },
    }),
    nitro({
      baseURL: basePath,
      experimental: {
        websocket: true,
      },
      scanDirs: ["src/api"],
      rollupConfig: { external: [/^@sentry\//] },
    }),
    viteReact(),
  ],
});

export default config;
