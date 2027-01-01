import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getBundleInfo, getPluginPaths, type PluginId } from "../runtime/pluginHost.js";
import { buildZipBuffer } from "../runtime/zipBuilder.js";

function buildOne(pluginId: PluginId, resolverBase: string) {
  const paths = getPluginPaths(pluginId);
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

  if (fs.existsSync(paths.updateYamlPath)) {
    let updateYamlContent = fs.readFileSync(paths.updateYamlPath, "utf8");
    updateYamlContent = updateYamlContent.replace(/sha256Sum:\s*"[^"]*"/, `sha256Sum: "${sha256}"`);
    fs.writeFileSync(paths.updateYamlPath, updateYamlContent, "utf8");
    console.log(`[${pluginId}] Updated sha256Sum in update.yaml`);
  }
}

function buildAll() {
  const resolverBase = process.env.PELISPLUS_RESOLVER_BASE || process.env.APP_URL || "";
  buildOne("pelisplus", resolverBase);
  buildOne("sololatino", resolverBase);
  buildOne("pimpbunny", resolverBase);
  buildOne("animelatinohd", resolverBase);
}

buildAll();
