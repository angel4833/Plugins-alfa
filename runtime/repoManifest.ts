import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as yaml from "js-yaml";
import { getPluginPaths, listPlugins, type PluginId } from "./pluginHost.js";

export interface RepoConfig {
  githubRepo: string; // e.g. "angel4833/Plugins-alfa"
  branch: string;     // e.g. "main"
  name: string;
  description: string;
  author: string;
}

export interface RepoPluginFiles {
  zip: string;
  bundle: string;
  manifest: string;
  update: string;
}

export interface RepoPluginEntry {
  id: PluginId;
  codeName: string;
  name: string;
  prettyName: string;
  version: string;
  versionCode: number;
  apiVersion: string;
  description: string;
  developer: string;
  serviceUrl: string;
  iconUrl: string;
  handleUrls: string[];
  initialPageCounts: Record<string, number>;
  capabilities: string[];
  changelog: string[];
  sha256: string;
  sha256Sum: string;
  sizeBytes: number;
  bundleBytes: number;
  downloadUrl: string;
  zipUrl: string;
  bundleUrl: string;
  manifestUrl: string;
  updateUrl: string;
  files: RepoPluginFiles;
}

export interface RepositoryManifest {
  schemaVersion: number;
  name: string;
  description: string;
  generatedAt: string;
  repository: {
    github: string | null;
    branch: string;
    mode: "relative" | "absolute";
    baseUrl: string | null;
  };
  endpoints: {
    manifest: string;
    index: string;
    pluginZipTemplate: string;
    bundleTemplate: string;
    updateYamlTemplate: string;
  };
  pluginsCount: number;
  plugins: RepoPluginEntry[];
}

const DEFAULT_CONFIG: RepoConfig = {
  githubRepo: "angel4833/Plugins-alfa",
  branch: "main",
  name: "KinoYomi Plugins Repository",
  description:
    "Repositorio de plugins compilados (plugin.zip, bundle.js, plugin.yaml, update.yaml) para KinoYomi y Hedon Haven.",
  author: "angel4833",
};

const PLUGIN_CAPABILITIES: Record<PluginId, string[]> = {
  pelisplus: [
    "home",
    "search",
    "suggestions",
    "metadata",
    "seasons",
    "episodes",
    "multiAudio",
    "multiServer",
    "streamHttpHeaders",
  ],
  sololatino: [
    "home",
    "search",
    "suggestions",
    "metadata",
    "seasons",
    "episodes",
    "embed69",
    "vidhigh",
    "streamHttpHeaders",
  ],
  pimpbunny: [
    "home",
    "sortMode",
    "search",
    "suggestions",
    "metadata",
    "actors",
    "models",
    "channels",
    "studios",
    "genres",
    "streamHttpHeaders",
  ],
  animelatinohd: [
    "home",
    "search",
    "suggestions",
    "metadata",
    "seasons",
    "episodes",
    "multiAudio",
    "multiServer",
    "streamHttpHeaders",
  ],
};

export function getRepoConfigPath(): string {
  return path.join(process.cwd(), "repo.config.json");
}

export function normalizeGithubRepo(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const urlMatch = trimmed.match(/github\.com\/([^/\s]+\/[^/\s#?]+?)(?:\.git)?\/?$/i);
  if (urlMatch && urlMatch[1]) return urlMatch[1];
  const rawMatch = trimmed.match(/raw\.githubusercontent\.com\/([^/\s]+\/[^/\s]+)\//i);
  if (rawMatch && rawMatch[1]) return rawMatch[1];
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) return trimmed;
  return "";
}

export function readRepoConfig(overrides?: Partial<RepoConfig>): RepoConfig {
  let fileConfig: Partial<RepoConfig> = {};
  const configPath = getRepoConfigPath();
  if (fs.existsSync(configPath)) {
    try {
      fileConfig = JSON.parse(fs.readFileSync(configPath, "utf8")) as Partial<RepoConfig>;
    } catch {
      fileConfig = {};
    }
  }

  const envRepo = normalizeGithubRepo(
    process.env.GITHUB_REPO || process.env.GITHUB_REPOSITORY || ""
  );
  const overrideRepo = normalizeGithubRepo(overrides?.githubRepo || "");
  const fileRepo = normalizeGithubRepo(fileConfig.githubRepo || "");

  const githubRepo = overrideRepo || envRepo || fileRepo || DEFAULT_CONFIG.githubRepo;
  const branch =
    String(
      overrides?.branch ||
        process.env.GITHUB_BRANCH ||
        process.env.GITHUB_REF_NAME ||
        fileConfig.branch ||
        DEFAULT_CONFIG.branch
    ).trim() || "main";

  return {
    githubRepo,
    branch,
    name: String(overrides?.name || fileConfig.name || DEFAULT_CONFIG.name),
    description: String(
      overrides?.description || fileConfig.description || DEFAULT_CONFIG.description
    ),
    author: String(
      overrides?.author ||
        githubRepo.split("/")[0] ||
        fileConfig.author ||
        DEFAULT_CONFIG.author
    ),
  };
}

export function saveRepoConfig(config: RepoConfig): void {
  fs.writeFileSync(getRepoConfigPath(), JSON.stringify(config, null, 2) + "\n", "utf8");
}

function parseVersionCode(version: string): number {
  const m = String(version || "").match(/(\d+)\.(\d+)\.(\d+)/);
  if (!m) return 1;
  const major = Number.parseInt(m[1], 10) || 0;
  const minor = Number.parseInt(m[2], 10) || 0;
  const patch = Number.parseInt(m[3], 10) || 0;
  return major * 10000 + minor * 100 + patch;
}

function readFileStats(filePath: string): { sha256: string; sizeBytes: number } {
  if (!fs.existsSync(filePath)) {
    return { sha256: "", sizeBytes: 0 };
  }
  const buf = fs.readFileSync(filePath);
  return {
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    sizeBytes: buf.length,
  };
}

function extractChangelog(updateYamlPath: string, version: string): string[] {
  if (!fs.existsSync(updateYamlPath)) return [`Version ${version}`];
  try {
    const parsed = (yaml.load(fs.readFileSync(updateYamlPath, "utf8")) || {}) as Record<
      string,
      unknown
    >;
    if (Array.isArray(parsed.changelog) && parsed.changelog.length > 0) {
      return parsed.changelog.map((item) => String(item).trim()).filter(Boolean);
    }
    const meta = (parsed.metadata || {}) as Record<string, unknown>;
    if (typeof meta.releaseNotes === "string" && meta.releaseNotes.trim()) {
      return [meta.releaseNotes.trim()];
    }
    if (typeof parsed.releaseNotes === "string" && parsed.releaseNotes.trim()) {
      return [parsed.releaseNotes.trim()];
    }
  } catch {
    // ignore parse issues
  }
  return [`Version ${version}`];
}

export function syncPluginYamlFiles(
  pluginId: PluginId,
  zipSha256: string,
  config: RepoConfig
): void {
  const paths = getPluginPaths(pluginId);
  const rawBase = `https://raw.githubusercontent.com/${config.githubRepo}/${config.branch}/public/repo/${pluginId}`;
  const repoHttp = `https://github.com/${config.githubRepo}`;
  const rawUpdateUrl = `${rawBase}/update.yaml`;

  let version = "v0.1.0";
  if (fs.existsSync(paths.pluginYamlPath)) {
    const pluginYamlRaw = fs.readFileSync(paths.pluginYamlPath, "utf8");
    const parsedPlugin = (yaml.load(pluginYamlRaw) || {}) as Record<
      string,
      Record<string, unknown>
    >;
    if (parsedPlugin.metadata) {
      version = String(parsedPlugin.metadata.version || version);
      parsedPlugin.metadata.issueTrackerUrl = `${repoHttp}/issues`;
      parsedPlugin.metadata.updateUrl = rawUpdateUrl;
    }
    fs.writeFileSync(
      paths.pluginYamlPath,
      yaml.dump(parsedPlugin, { lineWidth: -1, noRefs: true }),
      "utf8"
    );
  }

  const changelog = extractChangelog(paths.updateYamlPath, version);
  const cleanUpdateYaml = {
    version,
    downloadUrl: `${pluginId}/plugin.zip`,
    sha256Sum: zipSha256,
    changelog,
  };
  fs.writeFileSync(
    paths.updateYamlPath,
    yaml.dump(cleanUpdateYaml, { lineWidth: -1, noRefs: true }),
    "utf8"
  );
}

export function buildRepositoryManifest(options?: {
  config?: RepoConfig;
  serverBaseUrl?: string;
  relativePrefix?: string; // e.g. "" for public/repo/plugins.json, or "public/repo/" for root plugins.json
  mode?: "relative" | "absolute";
}): RepositoryManifest {
  const config = options?.config || readRepoConfig();
  const mode = options?.mode || (options?.serverBaseUrl ? "absolute" : "relative");
  const serverBase = String(options?.serverBaseUrl || "").replace(/\/+$/, "");
  const relativePrefix = options?.relativePrefix ?? "";
  const plugins = listPlugins();

  const entries: RepoPluginEntry[] = plugins.map((plugin) => {
    const paths = getPluginPaths(plugin.id);
    const zipStats = readFileStats(paths.zipOutPath);
    const bundleStats = readFileStats(paths.bundleOutPath);
    const changelog = extractChangelog(paths.updateYamlPath, plugin.version);

    const basePath =
      mode === "absolute" && serverBase
        ? `${serverBase}/repo/${plugin.id}`
        : `${relativePrefix}${plugin.id}`;

    const zipRef = `${basePath}/plugin.zip`;
    const bundleRef = `${basePath}/bundle.js`;
    const manifestRef = `${basePath}/plugin.yaml`;
    const updateRef = `${basePath}/update.yaml`;

    return {
      id: plugin.id,
      codeName: plugin.codeName,
      name: plugin.prettyName,
      prettyName: plugin.prettyName,
      version: plugin.version,
      versionCode: parseVersionCode(plugin.version),
      apiVersion: plugin.apiVersion,
      description: plugin.description,
      developer: plugin.developer,
      serviceUrl: plugin.serviceUrl,
      iconUrl: plugin.iconUrl,
      handleUrls: plugin.handleUrls,
      initialPageCounts: plugin.initialPageCounts,
      capabilities: PLUGIN_CAPABILITIES[plugin.id] || ["home", "search", "metadata"],
      changelog,
      sha256: zipStats.sha256,
      sha256Sum: zipStats.sha256,
      sizeBytes: zipStats.sizeBytes,
      bundleBytes: bundleStats.sizeBytes,
      downloadUrl: zipRef,
      zipUrl: zipRef,
      bundleUrl: bundleRef,
      manifestUrl: manifestRef,
      updateUrl: updateRef,
      files: {
        zip: zipRef,
        bundle: bundleRef,
        manifest: manifestRef,
        update: updateRef,
      },
    };
  });

  return {
    schemaVersion: 1,
    name: config.name,
    description: config.description,
    generatedAt: new Date().toISOString(),
    repository: {
      github: mode === "absolute" ? config.githubRepo : null,
      branch: config.branch,
      mode,
      baseUrl: mode === "absolute" && serverBase ? `${serverBase}/repo` : null,
    },
    endpoints: {
      manifest: "plugins.json",
      index: "index.json",
      pluginZipTemplate: `${mode === "relative" ? relativePrefix : ""}{id}/plugin.zip`,
      bundleTemplate: `${mode === "relative" ? relativePrefix : ""}{id}/bundle.js`,
      updateYamlTemplate: `${mode === "relative" ? relativePrefix : ""}{id}/update.yaml`,
    },
    pluginsCount: entries.length,
    plugins: entries,
  };
}

export function writeRepositoryIndexFiles(config?: RepoConfig): RepositoryManifest {
  const effectiveConfig = config || readRepoConfig();
  saveRepoConfig(effectiveConfig);
  const rootDir = process.cwd();

  // 1. Copy compiled plugin artifacts into public/repo/{id}/ (exact layout verified in Plugin-x)
  const publicRepoDir = path.join(rootDir, "public", "repo");
  fs.mkdirSync(publicRepoDir, { recursive: true });

  const plugins = listPlugins();
  for (const plugin of plugins) {
    const paths = getPluginPaths(plugin.id);
    const targetDir = path.join(publicRepoDir, plugin.id);
    fs.mkdirSync(targetDir, { recursive: true });
    if (fs.existsSync(paths.zipOutPath)) {
      fs.copyFileSync(paths.zipOutPath, path.join(targetDir, "plugin.zip"));
    }
    if (fs.existsSync(paths.bundleOutPath)) {
      fs.copyFileSync(paths.bundleOutPath, path.join(targetDir, "bundle.js"));
    }
    if (fs.existsSync(paths.pluginYamlPath)) {
      fs.copyFileSync(paths.pluginYamlPath, path.join(targetDir, "plugin.yaml"));
    }
    if (fs.existsSync(paths.updateYamlPath)) {
      fs.copyFileSync(paths.updateYamlPath, path.join(targetDir, "update.yaml"));
    }
  }

  // 2. Write public/repo/plugins.json & public/repo/index.json (relative {id}/plugin.zip paths, identical to Plugin-x)
  const repoManifest = buildRepositoryManifest({
    config: effectiveConfig,
    relativePrefix: "",
    mode: "relative",
  });
  const repoJsonContent = JSON.stringify(repoManifest, null, 2) + "\n";
  fs.writeFileSync(path.join(publicRepoDir, "plugins.json"), repoJsonContent, "utf8");
  fs.writeFileSync(path.join(publicRepoDir, "index.json"), repoJsonContent, "utf8");

  // 3. Also write root plugins.json / repo.json / index.json / plugins.yaml pointing to public/repo/{id}/...
  const rootManifest = buildRepositoryManifest({
    config: effectiveConfig,
    relativePrefix: "public/repo/",
    mode: "relative",
  });
  const rootJsonContent = JSON.stringify(rootManifest, null, 2) + "\n";
  fs.writeFileSync(path.join(rootDir, "plugins.json"), rootJsonContent, "utf8");
  fs.writeFileSync(path.join(rootDir, "repo.json"), rootJsonContent, "utf8");
  fs.writeFileSync(path.join(rootDir, "index.json"), rootJsonContent, "utf8");
  fs.writeFileSync(
    path.join(rootDir, "plugins.yaml"),
    yaml.dump(repoManifest, { lineWidth: -1, noRefs: true }),
    "utf8"
  );

  // 4. Generate README.md
  const rawBase = `https://raw.githubusercontent.com/${effectiveConfig.githubRepo}/${effectiveConfig.branch}`;
  const tableRows = repoManifest.plugins
    .map(
      (p) =>
        `| ${p.prettyName} | \`${p.codeName}\` | \`${p.version}\` | [plugin.zip](${rawBase}/public/repo/${p.id}/plugin.zip) · [update.yaml](${rawBase}/public/repo/${p.id}/update.yaml) | \`${p.sha256.slice(0, 12)}...\` |`
    )
    .join("\n");

  const readme = `# ${effectiveConfig.name}

${effectiveConfig.description}

## Conectar este repositorio en KinoYomi / Hedon Haven

> **Importante:** El repositorio de GitHub debe ser **Público** para que la app pueda descargar el índice y los \`.zip\` desde \`raw.githubusercontent.com\`.

- **Índice principal (formato Plugin-x / KinoYomi):** \`${rawBase}/public/repo/plugins.json\`
- **Índice alternativo:** \`${rawBase}/public/repo/index.json\` · \`${rawBase}/plugins.json\`

## Plugins incluidos

| Plugin | ID (\`codeName\`) | Versión | Descarga directa | SHA-256 |
| --- | --- | --- | --- | --- |
${tableRows}

## Compilar y actualizar el repositorio

\`\`\`bash
bun run build:plugin
\`\`\`

Al hacer push a GitHub, el workflow (\`.github/workflows/build-plugins.yml\`) recompila automáticamente todos los plugins con Bun y actualiza \`public/repo/\`, los índices y GitHub Releases.
`;
  fs.writeFileSync(path.join(rootDir, "README.md"), readme, "utf8");

  return repoManifest;
}
