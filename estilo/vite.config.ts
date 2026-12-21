import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { api } from "./api";
import { panel } from "./servidor";

const ARCHIVO = resolve(__dirname, "marca.json");

/** Endpoint local: la galería guarda aquí la elección (estilo/marca.json). */
function guardarMarca(): Plugin {
  return {
    name: "guardar-marca",
    configureServer(servidor) {
      servidor.middlewares.use("/api/marca", (req, res) => {
        if (req.method === "GET") {
          res.setHeader("content-type", "application/json");
          res.end(existsSync(ARCHIVO) ? readFileSync(ARCHIVO, "utf8") : "null");
          return;
        }
        if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }
        let cuerpo = "";
        req.on("data", (c) => { cuerpo += c; if (cuerpo.length > 100_000) req.destroy(); });
        req.on("end", () => {
          try {
            writeFileSync(ARCHIVO, JSON.stringify(JSON.parse(cuerpo), null, 2) + "\n");
            res.end('{"ok":true}');
          } catch { res.statusCode = 400; res.end('{"ok":false}'); }
        });
      });
    },
  };
}

export default defineConfig({ plugins: [react(), guardarMarca(), api(), panel()], server: { host: "127.0.0.1", port: 5173, strictPort: true } });
