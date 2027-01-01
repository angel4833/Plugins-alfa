import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as yaml from "js-yaml";
import { getPluginPaths, listPlugins, type PluginId } from "./pluginHost.js";

export interface RepoConfig {
  githubRepo: string; // e.g. "angel4833/kinoyomi-plugins"
  branch: string;     // e.g. "main"
  name: string;
  description: string;
  author: string;
}

export interface RepoPluginEntry {
  id: PluginId;
  codeName: string;
  name: string;
  prettyName: string;
  version: string;
  developer: string;
  description: string;
  iconUrl: string;
  serviceUrl: string;
  handleUrls: string[];
  path: string;
  downloadUrl: string;
  packageUrl: string;
  zipUrl: string;
  releaseZipUrl: string;
  bundleUrl: string;
  manifestUrl: string;
  pluginYamlUrl: string;
  updateUrl: string;
  sha256: string;
  sha256Sum: string;
  sizeBytes: number;
  releaseNotes: string;
}

export interface RepositoryManifest {
  schemaVersion: number;
  name: string;
  description: string;
  author: string;
  repository: string;
  githubRepo: string;
  branch: string;
  updatedAt: string;
  plugins: RepoPluginEntry[];
}

const DEFAULT_CONFIG: RepoConfig = {
  githubRepo: "angel4833/kinoyomi-plugins",
  branch: "main",
  name: "KinoYomi Plugins Repository",
  description:
    "Repositorio multi-plugin compatible con KinoYomi y Hedon Haven (Pelisplus, SoloLatino, PimpBunny, AnimeLatinoHD).",
  author: "angel4833",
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

function readZipDigestAndSize(zipPath: string): { sha256: string; sizeBytes: number } {
  if (!fs.existsSync(zipPath)) {
    return { sha256: "", sizeBytes: 0 };
  }
  const buf = fs.readFileSync(zipPath);
  return {
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    sizeBytes: buf.length,
  };
}

function extractReleaseNotes(updateYamlPath: string, version: string): string {
  if (!fs.existsSync(updateYamlPath)) return `Version ${version}`;
  try {
    const parsed = (yaml.load(fs.readFileSync(updateYamlPath, "utf8")) || {}) as Record<
      string,
      unknown
    >;
    const meta = (parsed.metadata || {}) as Record<string, unknown>;
    if (typeof meta.releaseNotes === "string" && meta.releaseNotes.trim()) {
      return meta.releaseNotes.trim();
    }
    if (typeof parsed.releaseNotes === "string" && parsed.releaseNotes.trim()) {
      return parsed.releaseNotes.trim();
    }
    if (Array.isArray(parsed.changelog) && parsed.changelog.length > 0) {
      return parsed.changelog.map((item) => String(item)).join("; ");
    }
  } catch {
    // ignore parse issues
  }
  return `Version ${version}`;
}

export function syncPluginYamlFiles(
  pluginId: PluginId,
  zipSha256: string,
  config: RepoConfig
): void {
  const paths = getPluginPaths(pluginId);
  const rawBase = `https://raw.githubusercontent.com/${config.githubRepo}/${config.branch}/plugins/${pluginId}`;
  const repoHttp = `https://github.com/${config.githubRepo}`;
  const releaseZipUrl = `${repoHttp}/releases/latest/download/${paths.zipFilename}`;
  const rawZipUrl = `${rawBase}/plugin.zip`;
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

  const releaseNotes = extractReleaseNotes(paths.updateYamlPath, version);
  const unifiedUpdateYaml = {
    apiVersion: 1.0,
    version,
    downloadUrl: rawZipUrl,
    packageUrl: rawZipUrl,
    releaseUrl: releaseZipUrl,
    sha256Sum: zipSha256,
    metadata: {
      version,
      releaseNotes,
      packageUrl: rawZipUrl,
      downloadUrl: rawZipUrl,
      releasePackageUrl: releaseZipUrl,
      sha256Sum: zipSha256,
    },
  };
  fs.writeFileSync(
    paths.updateYamlPath,
    yaml.dump(unifiedUpdateYaml, { lineWidth: -1, noRefs: true }),
    "utf8"
  );
}

export function buildRepositoryManifest(options?: {
  config?: RepoConfig;
  serverBaseUrl?: string;
}): RepositoryManifest {
  const config = options?.config || readRepoConfig();
  const serverBase = String(options?.serverBaseUrl || "").replace(/\/+$/, "");
  const rawRepoBase = `https://raw.githubusercontent.com/${config.githubRepo}/${config.branch}`;
  const githubHttp = `https://github.com/${config.githubRepo}`;
  const plugins = listPlugins();

  const entries: RepoPluginEntry[] = plugins.map((plugin) => {
    const paths = getPluginPaths(plugin.id);
    const { sha256, sizeBytes } = readZipDigestAndSize(paths.zipOutPath);
    const pluginRelBase = `plugins/${plugin.id}`;
    const baseUrl = serverBase ? `${serverBase}/${pluginRelBase}` : `${rawRepoBase}/${pluginRelBase}`;
    const releaseZipUrl = `${githubHttp}/releases/latest/download/${paths.zipFilename}`;
    const releaseNotes = extractReleaseNotes(paths.updateYamlPath, plugin.version);

    return {
      id: plugin.id,
      codeName: plugin.codeName,
      name: plugin.prettyName,
      prettyName: plugin.prettyName,
      version: plugin.version,
      developer: plugin.developer,
      description: plugin.description,
      iconUrl: plugin.iconUrl,
      serviceUrl: plugin.serviceUrl,
      handleUrls: plugin.handleUrls,
      path: pluginRelBase,
      downloadUrl: `${baseUrl}/plugin.zip`,
      packageUrl: `${baseUrl}/plugin.zip`,
      zipUrl: `${baseUrl}/plugin.zip`,
      releaseZipUrl,
      bundleUrl: `${baseUrl}/bundle.js`,
      manifestUrl: `${baseUrl}/plugin.yaml`,
      pluginYamlUrl: `${baseUrl}/plugin.yaml`,
      updateUrl: `${baseUrl}/update.yaml`,
      sha256,
      sha256Sum: sha256,
      sizeBytes,
      releaseNotes,
    };
  });

  return {
    schemaVersion: 1,
    name: config.name,
    description: config.description,
    author: config.author,
    repository: githubHttp,
    githubRepo: config.githubRepo,
    branch: config.branch,
    updatedAt: new Date().toISOString(),
    plugins: entries,
  };
}

export function writeRepositoryIndexFiles(config?: RepoConfig): RepositoryManifest {
  const effectiveConfig = config || readRepoConfig();
  saveRepoConfig(effectiveConfig);
  const manifest = buildRepositoryManifest({ config: effectiveConfig });
  const rootDir = process.cwd();

  const jsonContent = JSON.stringify(manifest, null, 2) + "\n";
  fs.writeFileSync(path.join(rootDir, "plugins.json"), jsonContent, "utf8");
  fs.writeFileSync(path.join(rootDir, "repo.json"), jsonContent, "utf8");
  fs.writeFileSync(path.join(rootDir, "index.json"), jsonContent, "utf8");

  const yamlContent = yaml.dump(manifest, { lineWidth: -1, noRefs: true });
  fs.writeFileSync(path.join(rootDir, "plugins.yaml"), yamlContent, "utf8");

  const rawRoot = `https://raw.githubusercontent.com/${effectiveConfig.githubRepo}/${effectiveConfig.branch}`;
  const tableRows = manifest.plugins
    .map(
      (p) =>
        `| ${p.prettyName} | \`${p.codeName}\` | \`${p.version}\` | [plugin.zip](${p.downloadUrl}) · [update.yaml](${p.updateUrl}) | \`${p.sha256.slice(0, 12)}...\` |`
    )
    .join("\n");

  const readme = `# ${effectiveConfig.name}

${effectiveConfig.description}

## Conectar este repositorio en tu app

Usa cualquiera de las siguientes URLs de índice en tu aplicación (KinoYomi / Hedon Haven):

- **Índice JSON (recomendado):** \`${rawRoot}/plugins.json\`
- **Alternativos:** \`${rawRoot}/repo.json\` · \`${rawRoot}/index.json\` · \`${rawRoot}/plugins.yaml\`

## Plugins incluidos

| Plugin | ID (\`codeName\`) | Versión | Descarga directa | SHA-256 |
| --- | --- | --- | --- | --- |
${tableRows}

## Compilar y actualizar el repositorio

\`\`\`bash
# Usa automáticamente GITHUB_REPO o repo.config.json
GITHUB_REPO=tu-usuario/tu-repo npm run build:plugin
\`\`\`

Al hacer push a GitHub, el workflow de GitHub Actions (\`.github/workflows/build-plugins.yml\`) recompila automáticamente todos los \`plugin.zip\`, actualiza los índices y publica los assets en GitHub Releases.
`;
  fs.writeFileSync(path.join(rootDir, "README.md"), readme, "utf8");

  return manifest;
}
