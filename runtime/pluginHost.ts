import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import * as yaml from "js-yaml";

export type PluginId = "pelisplus" | "sololatino" | "pimpbunny" | "animelatinohd";

export interface PluginLogEntry {
  level: string;
  message: string;
  timestamp: string;
}

export interface NetworkTraceEntry {
  url: string;
  method?: string;
  status: number;
  durationMs: number;
  bytes: number;
  error?: string;
}

export interface InvocationResult {
  pluginId: PluginId;
  method: string;
  args: unknown[];
  result: unknown;
  logs: PluginLogEntry[];
  networkTrace: NetworkTraceEntry[];
  durationMs: number;
  error?: string;
}

export interface BundleInfo {
  pluginId: PluginId;
  pluginYaml: Record<string, unknown>;
  updateYaml: Record<string, unknown>;
  sourceFiles: Array<{ name: string; bytes: number; lines: number }>;
  bundleCode: string;
  exportedMethods: string[];
  resolverBase: string;
}

export interface PluginPaths {
  id: PluginId;
  srcDir: string;
  sourcePrefix: string;
  pluginYamlPath: string;
  updateYamlPath: string;
  bundleOutPath: string;
  zipOutPath: string;
  zipFilename: string;
  resolverVarName: string;
}

const ALLOWED_METHODS = [
  "init",
  "runFunctionalityTest",
  "parseExternalLink",
  "getHomePage",
  "getGenres",
  "getVideosByGenre",
  "getModels",
  "getChannels",
  "getStudios",
  "getVideosByStudio",
  "downloadThumbnail",
  "getSearchSuggestions",
  "getSearchResults",
  "getVideoUriFromID",
  "getVideoMetadata",
  "getProgressThumbnails",
  "cancelGetProgressThumbnails",
  "getCommentUriFromID",
  "getComments",
  "getVideoSuggestions",
  "getAuthorUriFromID",
  "getAuthorPage",
  "getAuthorVideos",
  "getSeriesEpisodes",
] as const;

const cacheStore = new Map<string, string>();
const FILE_ORDER = ["bridge-functions.js", "session.js", "main.js"];

export function normalizePluginId(raw: unknown): PluginId {
  if (raw === "sololatino") return "sololatino";
  if (raw === "pimpbunny") return "pimpbunny";
  if (raw === "animelatinohd") return "animelatinohd";
  return "pelisplus";
}

export function getPluginPaths(pluginId: PluginId = "pelisplus"): PluginPaths {
  const rootDir = process.cwd();

  if (pluginId === "sololatino") {
    const baseDir = path.join(rootDir, "plugins", "sololatino");
    return {
      id: "sololatino",
      srcDir: path.join(baseDir, "plugin-src"),
      sourcePrefix: "./plugin-src",
      pluginYamlPath: path.join(baseDir, "plugin.yaml"),
      updateYamlPath: path.join(baseDir, "update.yaml"),
      bundleOutPath: path.join(baseDir, "bundle.js"),
      zipOutPath: path.join(baseDir, "plugin.zip"),
      zipFilename: "sololatino-plugin.zip",
      resolverVarName: "SOLOLATINO_RESOLVER_BASE",
    };
  }

  if (pluginId === "pimpbunny") {
    const baseDir = path.join(rootDir, "plugins", "pimpbunny");
    return {
      id: "pimpbunny",
      srcDir: path.join(baseDir, "plugin-src"),
      sourcePrefix: "./plugin-src",
      pluginYamlPath: path.join(baseDir, "plugin.yaml"),
      updateYamlPath: path.join(baseDir, "update.yaml"),
      bundleOutPath: path.join(baseDir, "bundle.js"),
      zipOutPath: path.join(baseDir, "plugin.zip"),
      zipFilename: "pimpbunny-plugin.zip",
      resolverVarName: "PIMPBUNNY_RESOLVER_BASE",
    };
  }

  if (pluginId === "animelatinohd") {
    const baseDir = path.join(rootDir, "plugins", "animelatinohd");
    return {
      id: "animelatinohd",
      srcDir: path.join(baseDir, "plugin-src"),
      sourcePrefix: "./plugin-src",
      pluginYamlPath: path.join(baseDir, "plugin.yaml"),
      updateYamlPath: path.join(baseDir, "update.yaml"),
      bundleOutPath: path.join(baseDir, "bundle.js"),
      zipOutPath: path.join(baseDir, "plugin.zip"),
      zipFilename: "animelatinohd-plugin.zip",
      resolverVarName: "ANIMELATINOHD_RESOLVER_BASE",
    };
  }

  const pelisDir = path.join(rootDir, "plugins", "pelisplus");
  return {
    id: "pelisplus",
    srcDir: path.join(pelisDir, "plugin-src"),
    sourcePrefix: "./plugin-src",
    pluginYamlPath: path.join(pelisDir, "plugin.yaml"),
    updateYamlPath: path.join(pelisDir, "update.yaml"),
    bundleOutPath: path.join(pelisDir, "bundle.js"),
    zipOutPath: path.join(pelisDir, "plugin.zip"),
    zipFilename: "pelisplus-plugin.zip",
    resolverVarName: "PELISPLUS_RESOLVER_BASE",
  };
}

export function listPlugins(): Array<{
  id: PluginId;
  codeName: string;
  prettyName: string;
  version: string;
  apiVersion: string;
  developer: string;
  iconUrl: string;
  serviceUrl: string;
  description: string;
  updateUrl: string;
  handleUrls: string[];
  initialPageCounts: Record<string, number>;
}> {
  const ids: PluginId[] = ["pelisplus", "sololatino", "pimpbunny", "animelatinohd"];
  return ids
    .map((id) => {
      const paths = getPluginPaths(id);
      if (!fs.existsSync(paths.pluginYamlPath)) return null;
      const raw = fs.readFileSync(paths.pluginYamlPath, "utf8");
      const parsed = (yaml.load(raw) as Record<string, Record<string, unknown>>) || {};
      const meta = parsed.metadata || {};
      const provider = parsed.providerData || {};
      const rawPageCounts = (parsed.initialPageCounts || {}) as Record<string, unknown>;
      const initialPageCounts: Record<string, number> = {
        initialHomePage: Number(rawPageCounts.initialHomePage ?? 0),
        initialSearchResultsPage: Number(rawPageCounts.initialSearchResultsPage ?? 0),
        initialCommentsPage: Number(rawPageCounts.initialCommentsPage ?? 0),
        initialVideoSuggestionsPage: Number(rawPageCounts.initialVideoSuggestionsPage ?? 0),
        initialAuthorVideosPage: Number(rawPageCounts.initialAuthorVideosPage ?? 0),
      };
      return {
        id,
        codeName: String(meta.codeName || id),
        prettyName: String(meta.prettyName || id),
        version: String(meta.version || "v0.1.0"),
        apiVersion: String(parsed.apiVersion ?? "1.0"),
        developer: String(meta.developer || "angel4833"),
        iconUrl: String(provider.iconUrl || ""),
        serviceUrl: String(provider.serviceUrl || ""),
        description: String(meta.description || ""),
        updateUrl: String(meta.updateUrl || ""),
        handleUrls: Array.isArray(provider.handleUrls)
          ? provider.handleUrls.map((u) => String(u))
          : [],
        initialPageCounts,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

export function assembleBundle(
  resolverBase = "",
  pluginId: PluginId = "pelisplus"
): {
  sourceFiles: Array<{ name: string; bytes: number; lines: number; fullPath: string }>;
  bundleCode: string;
} {
  const paths = getPluginPaths(pluginId);
  const jsFiles = fs
    .readdirSync(paths.srcDir)
    .filter((file) => file.endsWith(".js"))
    .sort((a, b) => {
      const ia = FILE_ORDER.indexOf(a);
      const ib = FILE_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

  const sourceFiles: Array<{ name: string; bytes: number; lines: number; fullPath: string }> = [];
  const cleanResolverBase = String(resolverBase || "").replace(/\/+$/, "");
  let bundleCode = cleanResolverBase
    ? `var ${paths.resolverVarName} = ${JSON.stringify(cleanResolverBase)};\n\n`
    : "";

  for (const file of jsFiles) {
    const fullPath = path.join(paths.srcDir, file);
    const content = fs.readFileSync(fullPath, "utf8");
    const displayName = `${paths.sourcePrefix}/${file}`;
    sourceFiles.push({
      name: displayName,
      bytes: Buffer.byteLength(content, "utf8"),
      lines: content.split(/\r?\n/).length,
      fullPath,
    });
    bundleCode += `// ==== START: ${displayName} ====\n`;
    bundleCode += content;
    bundleCode += `\n// ==== END: ${displayName} ====\n\n`;
  }

  return { sourceFiles, bundleCode };
}

export function getBundleInfo(resolverBase = "", pluginId: PluginId = "pelisplus"): BundleInfo {
  const paths = getPluginPaths(pluginId);
  const pluginYamlRaw = fs.readFileSync(paths.pluginYamlPath, "utf8");
  const updateYamlRaw = fs.existsSync(paths.updateYamlPath)
    ? fs.readFileSync(paths.updateYamlPath, "utf8")
    : "";
  const pluginYaml = (yaml.load(pluginYamlRaw) as Record<string, unknown>) || {};
  const updateYaml = (yaml.load(updateYamlRaw) as Record<string, unknown>) || {};
  const { sourceFiles, bundleCode } = assembleBundle(resolverBase, pluginId);

  return {
    pluginId,
    pluginYaml,
    updateYaml,
    sourceFiles: sourceFiles.map(({ name, bytes, lines }) => ({ name, bytes, lines })),
    bundleCode,
    exportedMethods: [...ALLOWED_METHODS],
    resolverBase: String(resolverBase || "").replace(/\/+$/, ""),
  };
}

export async function invokePluginMethod(
  methodName: string,
  args: unknown[] = [],
  resolverBase = "",
  pluginId: PluginId = "pelisplus",
  options?: { allowPost?: boolean }
): Promise<InvocationResult> {
  const start = Date.now();
  const logs: PluginLogEntry[] = [];
  const networkTrace: NetworkTraceEntry[] = [];

  if (!ALLOWED_METHODS.includes(methodName as (typeof ALLOWED_METHODS)[number])) {
    return {
      pluginId,
      method: methodName,
      args,
      result: null,
      logs,
      networkTrace,
      durationMs: Date.now() - start,
      error: `Method "${methodName}" is not an exported Hedon Haven plugin contract method.`,
    };
  }

  const { bundleCode } = assembleBundle(resolverBase, pluginId);

  async function sendMessage(action: string, payloadJson: string): Promise<string> {
    let payload: Record<string, unknown> = {};
    try {
      payload = payloadJson ? (JSON.parse(payloadJson) as Record<string, unknown>) : {};
    } catch {
      payload = {};
    }

    if (action === "consoleLog") {
      logs.push({
        level: String(payload.level || "info"),
        message: String(payload.message || ""),
        timestamp: new Date().toISOString(),
      });
      return JSON.stringify({ ok: true });
    }

    if (action === "writeCacheFile") {
      const filePath = `${pluginId}:${String(payload.filePath || "")}`;
      const contents = String(payload.contentAsBytes || "");
      cacheStore.set(filePath, contents);
      return JSON.stringify({ status: "success", message: filePath });
    }

    if (action === "readCacheFile") {
      const filePath = `${pluginId}:${String(payload.filePath || "")}`;
      const found = cacheStore.get(filePath);
      return JSON.stringify({
        status: found ? "success" : "failure",
        message: found ?? "Not found",
      });
    }

    if (action === "httpRequest") {
      const targetUrl = String(payload.url || "");
      const reqHeaders = (payload.headers as Record<string, string>) || {};
      const requestedMethod = String(payload.method || "GET").toUpperCase();
      const useMethod =
        options?.allowPost && requestedMethod === "POST" ? "POST" : "GET";
      const reqStart = Date.now();
      try {
        const parsed = new URL(targetUrl);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new Error(`Unsupported protocol: ${parsed.protocol}`);
        }
        const fetchInit: RequestInit = {
          method: useMethod,
          headers: reqHeaders,
          redirect: "follow",
          signal: AbortSignal.timeout(12000),
        };
        if (useMethod === "POST" && typeof payload.body === "string") {
          fetchInit.body = payload.body;
        }
        const response = await fetch(targetUrl, fetchInit);
        const arrayBuf = await response.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        const contentType = String(response.headers.get("content-type") || "").toLowerCase();
        const isTextOrJson =
          contentType.includes("json") ||
          contentType.includes("text") ||
          contentType.includes("xml") ||
          contentType.includes("javascript");
        const bodyText = buf.toString("utf8");
        const bodyBytes =
          !isTextOrJson || buf.byteLength <= 512 * 1024 ? Array.from(buf) : [];

        const respHeaders: Record<string, string | string[]> = {};
        response.headers.forEach((value, key) => {
          respHeaders[key] = value;
        });
        if (typeof response.headers.getSetCookie === "function") {
          const cookies = response.headers.getSetCookie();
          if (cookies.length > 0) {
            respHeaders["set-cookie"] = cookies;
          }
        }

        networkTrace.push({
          url: targetUrl,
          method: useMethod,
          status: response.status,
          durationMs: Date.now() - reqStart,
          bytes: buf.byteLength,
        });

        return JSON.stringify({
          statusCode: response.status,
          status: response.status,
          headers: respHeaders,
          body: bodyText,
          bodyBytes,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        networkTrace.push({
          url: targetUrl,
          method: useMethod,
          status: 0,
          durationMs: Date.now() - reqStart,
          bytes: 0,
          error: message,
        });
        return JSON.stringify({
          statusCode: 0,
          status: 0,
          headers: {},
          body: "",
          bodyBytes: [],
          error: message,
        });
      }
    }

    return JSON.stringify({ error: `Unknown bridge action: ${action}` });
  }

  const sandbox: Record<string, unknown> = {
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    console,
    setTimeout,
    clearTimeout,
    sendMessage,
  };

  try {
    const context = vm.createContext(sandbox);
    vm.runInContext(bundleCode, context, { filename: "bundle.js", timeout: 5000 });
    const fn = context[methodName];
    if (typeof fn !== "function") {
      throw new Error(`Function "${methodName}" was not found in bundle.js`);
    }
    const rawResult = await (fn as (...callArgs: unknown[]) => unknown)(...args);
    const result = rawResult instanceof Uint8Array ? Array.from(rawResult) : rawResult;
    return {
      pluginId,
      method: methodName,
      args,
      result,
      logs,
      networkTrace,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      pluginId,
      method: methodName,
      args,
      result: null,
      logs,
      networkTrace,
      durationMs: Date.now() - start,
      error: message,
    };
  }
}
