import "dotenv/config";
import express from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import * as yaml from "js-yaml";
import { createServer as createViteServer } from "vite";
import {
  getBundleInfo,
  getPluginPaths,
  invokePluginMethod,
  listPlugins,
  normalizePluginId,
} from "./runtime/pluginHost.js";
import {
  buildRepositoryManifest,
  normalizeGithubRepo,
  readRepoConfig,
} from "./runtime/repoManifest.js";
import { resolveVimeosEmbed } from "./runtime/vimeosResolver.js";
import { buildZipBuffer } from "./runtime/zipBuilder.js";
import { buildAllPlugins } from "./scripts/build.js";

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

function getRequestOrigin(req: express.Request): string {
  const protoHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = protoHeader || req.protocol || "http";
  const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!hostHeader) return `http://127.0.0.1:${PORT}`;
  return `${proto}://${hostHeader}`;
}

function applyRepoCorsHeaders(res: express.Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-cache");
}

app.get("/api/health", (_req, res) => {
  const repoConfig = readRepoConfig();
  res.json({
    ok: true,
    service: "kinoyomi-plugins-repository",
    plugins: listPlugins().map((p) => p.codeName),
    githubRepo: repoConfig.githubRepo,
    branch: repoConfig.branch,
    appUrl: process.env.APP_URL || "",
  });
});

app.get("/api/plugins", (_req, res) => {
  res.json({ plugins: listPlugins() });
});

app.get("/api/repo/config", (req, res) => {
  const config = readRepoConfig();
  const githubManifest = buildRepositoryManifest({ config });
  const localManifest = buildRepositoryManifest({
    config,
    serverBaseUrl: getRequestOrigin(req),
  });
  res.json({
    config,
    githubManifest,
    localManifest,
  });
});

app.post("/api/repo/configure", (req, res) => {
  try {
    const rawRepo = typeof req.body?.githubRepo === "string" ? req.body.githubRepo.trim() : "";
    const normalizedRepo = normalizeGithubRepo(rawRepo);
    if (!normalizedRepo) {
      res.status(400).json({
        ok: false,
        error: "Ingresa un repositorio válido en formato usuario/repositorio o URL de GitHub.",
      });
      return;
    }
    const rawBranch = typeof req.body?.branch === "string" ? req.body.branch.trim() : "";
    const branch = rawBranch || "main";
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : undefined;

    const manifest = buildAllPlugins({
      githubRepo: normalizedRepo,
      branch,
      ...(name ? { name } : {}),
    });

    res.json({
      ok: true,
      config: readRepoConfig(),
      manifest,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ ok: false, error: message });
  }
});

// Serve Plugin-x compatible static repository layout under /repo and /public/repo
const publicRepoDir = path.join(process.cwd(), "public", "repo");
app.use("/repo", (_req, res, next) => {
  applyRepoCorsHeaders(res);
  next();
}, express.static(publicRepoDir));
app.use("/public/repo", (_req, res, next) => {
  applyRepoCorsHeaders(res);
  next();
}, express.static(publicRepoDir));

// Direct plugin repository index endpoints (compatible with GitHub Raw and live server connections)
app.get(["/plugins.json", "/repo.json", "/index.json", "/api/repo/index.json"], (req, res) => {
  applyRepoCorsHeaders(res);
  const sourceMode = String(req.query.source || "").toLowerCase();
  const config = readRepoConfig();
  const manifest = buildRepositoryManifest({
    config,
    ...(sourceMode === "relative"
      ? { mode: "relative" as const, relativePrefix: "public/repo/" }
      : { mode: "absolute" as const, serverBaseUrl: getRequestOrigin(req) }),
  });
  res.json(manifest);
});

app.get(["/plugins.yaml", "/repo.yaml"], (req, res) => {
  applyRepoCorsHeaders(res);
  const sourceMode = String(req.query.source || "").toLowerCase();
  const config = readRepoConfig();
  const manifest = buildRepositoryManifest({
    config,
    ...(sourceMode === "relative"
      ? { mode: "relative" as const, relativePrefix: "public/repo/" }
      : { mode: "absolute" as const, serverBaseUrl: getRequestOrigin(req) }),
  });
  res.setHeader("Content-Type", "text/yaml; charset=utf-8");
  res.send(yaml.dump(manifest, { lineWidth: -1, noRefs: true }));
});

// Direct per-plugin file endpoints mirroring GitHub's /plugins/:id/* layout
app.get("/plugins/:id/plugin.zip", (req, res) => {
  applyRepoCorsHeaders(res);
  try {
    const pluginId = normalizePluginId(req.params.id);
    const paths = getPluginPaths(pluginId);
    if (fs.existsSync(paths.zipOutPath)) {
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${paths.zipFilename}"`);
      res.send(fs.readFileSync(paths.zipOutPath));
      return;
    }
    const info = getBundleInfo("", pluginId);
    const entries: Array<{ name: string; content: Buffer | string }> = [
      { name: "plugin.yaml", content: fs.readFileSync(paths.pluginYamlPath) },
      { name: "bundle.js", content: info.bundleCode },
    ];
    for (const file of info.sourceFiles) {
      const rel = file.name.replace(/^\.\//, "");
      entries.push({
        name: rel,
        content: fs.readFileSync(path.join(paths.srcDir, path.basename(rel))),
      });
    }
    const zipBuffer = buildZipBuffer(entries);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${paths.zipFilename}"`);
    res.send(zipBuffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/plugins/:id/bundle.js", (req, res) => {
  applyRepoCorsHeaders(res);
  try {
    const pluginId = normalizePluginId(req.params.id);
    const paths = getPluginPaths(pluginId);
    const code = fs.existsSync(paths.bundleOutPath)
      ? fs.readFileSync(paths.bundleOutPath, "utf8")
      : getBundleInfo("", pluginId).bundleCode;
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.send(code);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/plugins/:id/plugin.yaml", (req, res) => {
  applyRepoCorsHeaders(res);
  try {
    const pluginId = normalizePluginId(req.params.id);
    const paths = getPluginPaths(pluginId);
    res.setHeader("Content-Type", "text/yaml; charset=utf-8");
    res.send(fs.readFileSync(paths.pluginYamlPath, "utf8"));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/plugins/:id/update.yaml", (req, res) => {
  applyRepoCorsHeaders(res);
  try {
    const pluginId = normalizePluginId(req.params.id);
    const paths = getPluginPaths(pluginId);
    res.setHeader("Content-Type", "text/yaml; charset=utf-8");
    res.send(fs.readFileSync(paths.updateYamlPath, "utf8"));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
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
    console.log(`KinoYomi plugin repository listening on http://${HOST}:${PORT}`);
  });
}

startServer();
