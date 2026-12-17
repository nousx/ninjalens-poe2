#!/usr/bin/env node
// NinjaLens for PoE 2 - Cross-platform Chromium & Firefox MV3 Zip Packager (zero npm deps)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const EXT_DIR = path.join(ROOT_DIR, "extension");
const DIST_DIR = path.join(ROOT_DIR, "dist");

const EXCLUDED_NAMES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

function shouldInclude(relPath, entryName) {
  if (EXCLUDED_NAMES.has(entryName)) return false;
  if (entryName.endsWith(".zip")) return false;
  if (relPath.startsWith(".git")) return false;
  return true;
}

function copyFilteredDir(srcDir, dstDir, baseRel = "") {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const rel = baseRel ? `${baseRel}/${entry.name}` : entry.name;
    if (!shouldInclude(rel, entry.name)) continue;
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyFilteredDir(srcPath, dstPath, rel);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function createZipFromDir(sourceDir, zipPath) {
  if (fs.existsSync(zipPath)) {
    fs.rmSync(zipPath, { force: true });
  }
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });

  if (process.platform === "win32") {
    // Use .NET ZipArchive via PowerShell so entry paths strictly use POSIX '/' separators
    // (compatible with both Chrome Web Store and Firefox AMO / web-ext).
    const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$src = (Resolve-Path -LiteralPath $env:NL_ZIP_SRC).Path
$dst = $env:NL_ZIP_DST
if (Test-Path -LiteralPath $dst) { Remove-Item -LiteralPath $dst -Force }
$archive = [System.IO.Compression.ZipFile]::Open($dst, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $files = Get-ChildItem -LiteralPath $src -Recurse -File | Sort-Object FullName
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($src.Length).TrimStart('\\', '/').Replace('\\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $archive,
      $f.FullName,
      $rel,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
} finally {
  $archive.Dispose()
}
`;
    execFileSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", psScript],
      {
        stdio: "inherit",
        env: { ...process.env, NL_ZIP_SRC: sourceDir, NL_ZIP_DST: zipPath },
      }
    );
  } else {
    execFileSync("zip", ["-r", "-q", zipPath, "."], {
      cwd: sourceDir,
      stdio: "inherit",
    });
  }
}

function verifyZipManifest(zipPath, expectedVersion, expectFirefox) {
  let manifestText = "";
  let entryCount = 0;

  if (process.platform === "win32") {
    const psVerify = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($env:NL_ZIP_DST)
try {
  $count = $zip.Entries.Count
  $entry = $zip.GetEntry('manifest.json')
  if ($null -eq $entry) { throw 'manifest.json missing at zip root' }
  $sr = New-Object System.IO.StreamReader($entry.Open())
  $text = $sr.ReadToEnd()
  $sr.Dispose()
  Write-Output "ENTRY_COUNT=$count"
  Write-Output "MANIFEST_BEGIN"
  Write-Output $text
} finally {
  $zip.Dispose()
}
`;
    const out = execFileSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", psVerify],
      {
        encoding: "utf8",
        env: { ...process.env, NL_ZIP_DST: zipPath },
      }
    );
    const countMatch = out.match(/ENTRY_COUNT=(\d+)/);
    entryCount = countMatch ? parseInt(countMatch[1], 10) : 0;
    const idx = out.indexOf("MANIFEST_BEGIN");
    if (idx === -1) throw new Error(`Failed reading manifest.json from ${zipPath}`);
    manifestText = out.slice(idx + "MANIFEST_BEGIN".length).trim();
  } else {
    const listOut = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" });
    const entries = listOut.split(/\r?\n/).filter(Boolean);
    entryCount = entries.length;
    if (!entries.includes("manifest.json")) {
      throw new Error(`manifest.json missing at zip root in ${zipPath}`);
    }
    manifestText = execFileSync("unzip", ["-p", zipPath, "manifest.json"], { encoding: "utf8" });
  }

  const parsed = JSON.parse(manifestText);
  if (parsed.version !== expectedVersion) {
    throw new Error(`Version mismatch in ${zipPath}: expected ${expectedVersion}, got ${parsed.version}`);
  }
  if (expectFirefox) {
    if (!parsed.browser_specific_settings?.gecko?.id) {
      throw new Error(`Missing Firefox gecko id in ${zipPath}`);
    }
    if (!Array.isArray(parsed.background?.scripts) || !parsed.background.scripts.includes("src/background.js")) {
      throw new Error(`Missing Firefox background.scripts in ${zipPath}`);
    }
  }
  return { entryCount, manifest: parsed };
}

function main() {
  const manifestPath = path.join(EXT_DIR, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Extension manifest not found at ${manifestPath}`);
  }

  const baseManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const version = baseManifest.version;
  if (!version) {
    throw new Error("manifest.json is missing a version field");
  }

  fs.mkdirSync(DIST_DIR, { recursive: true });
  const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ninjalens-poe2-build-"));

  try {
    // 1. Chromium MV3 package
    const chromiumStage = path.join(stageRoot, "chromium");
    copyFilteredDir(EXT_DIR, chromiumStage);
    const chromiumZip = path.join(DIST_DIR, `ninjalens-poe2-v${version}-chromium.zip`);
    createZipFromDir(chromiumStage, chromiumZip);
    const chromiumInfo = verifyZipManifest(chromiumZip, version, false);
    const chromiumKb = (fs.statSync(chromiumZip).size / 1024).toFixed(1);
    console.log(
      `[OK] Chromium: ${path.relative(ROOT_DIR, chromiumZip)} (${chromiumKb} KB, ${chromiumInfo.entryCount} files)`
    );

    // 2. Firefox MV3 package (AMO 2025/2026 compliant)
    const firefoxStage = path.join(stageRoot, "firefox");
    copyFilteredDir(EXT_DIR, firefoxStage);
    const firefoxManifest = {
      ...baseManifest,
      background: {
        scripts: ["src/background.js"],
      },
      browser_specific_settings: {
        gecko: {
          id: "ninjalens-poe2@xspectrum.dev",
          strict_min_version: "140.0",
          data_collection_permissions: {
            required: ["none"],
          },
        },
      },
    };
    fs.writeFileSync(
      path.join(firefoxStage, "manifest.json"),
      JSON.stringify(firefoxManifest, null, 2) + "\n",
      "utf8"
    );

    const firefoxZip = path.join(DIST_DIR, `ninjalens-poe2-v${version}-firefox.zip`);
    createZipFromDir(firefoxStage, firefoxZip);
    const firefoxInfo = verifyZipManifest(firefoxZip, version, true);
    const firefoxKb = (fs.statSync(firefoxZip).size / 1024).toFixed(1);
    console.log(
      `[OK] Firefox:  ${path.relative(ROOT_DIR, firefoxZip)} (${firefoxKb} KB, ${firefoxInfo.entryCount} files)`
    );
  } finally {
    fs.rmSync(stageRoot, { recursive: true, force: true });
  }
}

main();
