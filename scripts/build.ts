import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getBundleInfo, getPluginPaths, type PluginId } from "../runtime/pluginHost.js";
import {
  readRepoConfig,
  syncPluginYamlFiles,
  writeRepositoryIndexFiles,
  type RepoConfig,
} from "../runtime/repoManifest.js";
import { buildZipBuffer } from "../runtime/zipBuilder.js";

function parseCliArgs(): Partial<RepoConfig> {
  const out: Partial<RepoConfig> = {};
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--repo=")) {
      out.githubRepo = arg.slice("--repo=".length).trim();
    } else if (arg.startsWith("--branch=")) {
      out.branch = arg.slice("--branch=".length).trim();
    }
  }
  return out;
}

export function buildOnePlugin(pluginId: PluginId, resolverBase: string, config: RepoConfig): string {
  const paths = getPluginPaths(pluginId);

  // First sync plugin.yaml metadata URLs before packing into plugin.zip
  syncPluginYamlFiles(pluginId, "", config);

  const info = getBundleInfo(resolverBase, pluginId);
  fs.writeFileSync(paths.bundleOutPath, info.bundleCode, "utf8");
  console.log(`[${pluginId}] Wrote bundle.js (${Buffer.byteLength(info.bundleCode, "utf8")} bytes)`);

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
  fs.writeFileSync(paths.zipOutPath, zipBuffer);

  const sha256 = crypto.createHash("sha256").update(zipBuffer).digest("hex");
  console.log(`[${pluginId}] Wrote ${path.basename(paths.zipOutPath)} (${zipBuffer.length} bytes)`);
  console.log(`[${pluginId}] SHA256: ${sha256}`);

  // Update update.yaml with final plugin.zip sha256Sum and repo URLs
  syncPluginYamlFiles(pluginId, sha256, config);
  console.log(`[${pluginId}] Synced plugin.yaml & update.yaml for ${config.githubRepo}@${config.branch}`);
  return sha256;
}

export function buildAllPlugins(overrides?: Partial<RepoConfig>) {
  const config = readRepoConfig(overrides);
  const resolverBase = process.env.PELISPLUS_RESOLVER_BASE || process.env.APP_URL || "";

  buildOnePlugin("pelisplus", resolverBase, config);
  buildOnePlugin("sololatino", resolverBase, config);
  buildOnePlugin("pimpbunny", resolverBase, config);
  buildOnePlugin("animelatinohd", resolverBase, config);

  const manifest = writeRepositoryIndexFiles(config);
  console.log(
    `[repo] Generated plugins.json, repo.json, index.json, plugins.yaml, and README.md (${manifest.plugins.length} plugins for ${config.githubRepo}@${config.branch})`
  );
  return manifest;
}

// Execute immediately when run directly via tsx scripts/build.ts
const invokedDirectly =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]).endsWith(path.join("scripts", "build.ts"));

if (invokedDirectly) {
  buildAllPlugins(parseCliArgs());
}
