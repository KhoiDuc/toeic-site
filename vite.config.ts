import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import preact from "@preact/preset-vite";

function serveAndCopyData(): Plugin {
  const dataDir = path.resolve(__dirname, "data");
  return {
    name: "serve-and-copy-data",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url ?? "").split("?")[0];
        const base = server.config.base.replace(/\/$/, "");
        const rel = base && rawUrl.startsWith(base) ? rawUrl.slice(base.length) : rawUrl;
        if (!rel.startsWith("/data/")) return next();
        const filePath = path.join(dataDir, rel.slice("/data/".length));
        if (!filePath.startsWith(dataDir) || !existsSync(filePath) || !statSync(filePath).isFile()) {
          return next();
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        createReadStream(filePath).pipe(res);
      });
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, "dist", "data");
      if (existsSync(dataDir)) {
        cpSync(dataDir, outDir, {
          recursive: true,
          filter: (src) => !src.endsWith("manifest.json"),
        });
      }
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: [preact(), serveAndCopyData()],
});
