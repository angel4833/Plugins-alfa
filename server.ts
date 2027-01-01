import "dotenv/config";
import express from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createServer as createViteServer } from "vite";
import {
  getBundleInfo,
  getPluginPaths,
  invokePluginMethod,
  listPlugins,
  normalizePluginId,
} from "./runtime/pluginHost.js";
import { resolveVimeosEmbed } from "./runtime/vimeosResolver.js";
import { buildZipBuffer } from "./runtime/zipBuilder.js";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";

app.use(express.json({ limit: "2mb" }));

function resolveBaseFromQuery(raw: unknown, allowDefaultLocal = true): string {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "none") return "";
    if (trimmed.length > 0) return trimmed;
  }
  if (allowDefaultLocal) {
    return `http://127.0.0.1:${PORT}`;
  }
  return "";
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "hedon-haven-plugins-workbench",
    plugins: listPlugins().map((p) => p.codeName),
    appUrl: process.env.APP_URL || "",
  });
});

app.get("/api/plugins", (_req, res) => {
  res.json({ plugins: listPlugins() });
});

app.get("/api/resolve/vimeos", async (req, res) => {
  const url = typeof req.query.url === "string" ? req.query.url.trim() : "";
  if (!url) {
    res.status(400).json({ ok: false, error: "Missing required ?url= query parameter" });
    return;
  }
  const resolved = await resolveVimeosEmbed(url);
  res.json(resolved);
});

app.get("/api/plugin/info", (req, res) => {
  try {
    const pluginId = normalizePluginId(req.query.plugin);
    const resolverBase = resolveBaseFromQuery(req.query.resolverBase, false);
    const info = getBundleInfo(resolverBase, pluginId);
    res.json({
      ...info,
      suggestedResolverUrl: process.env.APP_URL || `http://127.0.0.1:${PORT}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

app.get("/api/plugin/bundle.js", (req, res) => {
  try {
    const pluginId = normalizePluginId(req.query.plugin);
    const resolverBase = resolveBaseFromQuery(req.query.resolverBase, false);
    const info = getBundleInfo(resolverBase, pluginId);
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${pluginId}-bundle.js"`);
    res.send(info.bundleCode);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

app.get("/api/plugin/zip", (req, res) => {
  try {
    const pluginId = normalizePluginId(req.query.plugin);
    const paths = getPluginPaths(pluginId);
    const resolverBase = resolveBaseFromQuery(req.query.resolverBase, false);
    const info = getBundleInfo(resolverBase, pluginId);
    const pluginYamlBuf = fs.readFileSync(paths.pluginYamlPath);
    const entries: Array<{ name: string; content: Buffer | string }> = [
      { name: "plugin.yaml", content: pluginYamlBuf },
      { name: "bundle.js", content: info.bundleCode },
    ];
    for (const file of info.sourceFiles) {
      const rel = file.name.replace(/^\.\//, "");
      const filename = path.basename(rel);
      entries.push({
        name: rel,
        content: fs.readFileSync(path.join(paths.srcDir, filename)),
      });
    }
    const zipBuffer = buildZipBuffer(entries);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${paths.zipFilename}"`);
    res.send(zipBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

app.post("/api/plugin/invoke", async (req, res) => {
  const pluginId = normalizePluginId(req.body?.plugin);
  const method = typeof req.body?.method === "string" ? req.body.method : "";
  const args = Array.isArray(req.body?.args) ? req.body.args : [];
  const useResolver = req.body?.useResolver !== false;
  const allowPost = Boolean(req.body?.allowPost);
  const customResolver = typeof req.body?.resolverBase === "string" ? req.body.resolverBase.trim() : "";

  if (!method) {
    res.status(400).json({ error: "Missing required 'method' field." });
    return;
  }

  const resolverBase = useResolver ? (customResolver || `http://127.0.0.1:${PORT}`) : "";
  const outcome = await invokePluginMethod(method, args, resolverBase, pluginId, { allowPost });
  res.json(outcome);
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== "production") {
    const hmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Hedon Haven plugin workbench listening on http://${HOST}:${PORT}`);
  });
}

startServer();
