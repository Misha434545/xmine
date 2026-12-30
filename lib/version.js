'use strict';
const fs = require('fs');
const path = require('path');
const { fetchJson, downloadFile, downloadLibrary, mavenToPath } = require('./download');

function readVersionJson(versionId, minecraftDir) {
  const file = path.join(minecraftDir, 'versions', versionId, `${versionId}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function scanVersions(minecraftDir) {
  const dir = path.join(minecraftDir, 'versions');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => {
      const json = readVersionJson(d.name, minecraftDir);
      if (!json) return null;
      const jar = path.join(dir, d.name, `${d.name}.jar`);
      return {
        id: json.id || d.name,
        name: d.name,
        inheritsFrom: json.inheritsFrom || null,
        mainClass: json.mainClass || null,
        type: json.type || 'release',
        javaMajor: (json.javaVersion && json.javaVersion.majorVersion) || (/\b1\.20\.5|1\.21/.test(d.name) ? 21 : 17),
        assetIndex: json.assetIndex ? json.assetIndex.id : null,
        hasJar: fs.existsSync(jar),
        libraries: (json.libraries || []).length
      };
    })
    .filter(Boolean);
}

function libraryApplies(lib) {
  if (lib.rules && !evaluateRules(lib.rules, {})) return false;
  const name = lib.name || '';
  if (name.includes(':natives-')) {
    const arch = process.arch === 'ia32' ? 'x86' : process.arch === 'arm64' ? 'arm64' : 'x64';
    if (!name.includes(`natives-windows-${arch}`) && !(arch === 'x64' && name.endsWith(':natives-windows'))) return false;
  }
  return true;
}

function resolveVersionChain(versionId, minecraftDir) {
  const seen = new Set();
  const chain = [];
  let current = versionId;
  while (current && !seen.has(current)) {
    seen.add(current);
    const json = readVersionJson(current, minecraftDir);
    if (!json) throw new Error(`Не знайдено опис версії: ${current}`);
    chain.unshift(json);
    current = json.inheritsFrom;
  }
  const merged = {
    id: chain[chain.length - 1].id,
    mainClass: chain[chain.length - 1].mainClass,
    assetIndex: null,
    assets: null,
    javaVersion: null,
    libraries: [],
    arguments: { jvm: [], game: [] },
    minecraftArguments: null,
    chain: chain.map(v => v.id)
  };
  for (const v of chain) {
    if (v.assetIndex) merged.assetIndex = v.assetIndex;
    if (v.assets) merged.assets = v.assets;
    if (v.javaVersion) merged.javaVersion = v.javaVersion;
    if (v.mainClass) merged.mainClass = v.mainClass;
    if (v.minecraftArguments) merged.minecraftArguments = v.minecraftArguments;
    if (v.arguments && v.arguments.jvm) merged.arguments.jvm.push(...v.arguments.jvm);
    if (v.arguments && v.arguments.game) merged.arguments.game.push(...v.arguments.game);
    merged.libraries.push(...(v.libraries || []));
  }
  // Deduplicate libraries by group:artifact:version (last one wins = child overrides parent)
  const libMap = new Map();
  for (const lib of merged.libraries) {
    const key = (lib.name || '').split(':').slice(0, 4).join(':');
    if (!libraryApplies(lib)) continue;
    libMap.set(key, lib);
  }
  merged.libraries = Array.from(libMap.values());
  return merged;
}

function evaluateRules(rules, features = {}) {
  if (!rules || !rules.length) return true;
  let allowed = false;
  for (const rule of rules) {
    let match = true;
    if (rule.os) {
      const osName = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux';
      if (rule.os.name && rule.os.name !== osName) match = false;
      if (rule.os.arch && rule.os.arch !== (process.arch === 'ia32' ? 'x86' : 'x64')) match = false;
      if (rule.os.version && !new RegExp(rule.os.version).test(process.version)) match = false;
    }
    if (rule.features) {
      for (const [k, v] of Object.entries(rule.features)) {
        if (Boolean(features[k]) !== Boolean(v)) match = false;
      }
    }
    if (match) allowed = rule.action === 'allow';
  }
  return allowed;
}

function flattenArgs(arr, features = {}) {
  const out = [];
  for (const item of arr || []) {
    if (typeof item === 'string') { out.push(item); continue; }
    if (!item || !evaluateRules(item.rules, features)) continue;
    if (Array.isArray(item.values)) out.push(...item.values);
    else if (typeof item.value === 'string') out.push(item.value);
  }
  return out;
}

async function extractNatives(lib, nativesDir) {
  const classifiers = lib.downloads && lib.downloads.classifiers;
  if (!classifiers) return;
  const key = process.platform === 'win32'
    ? (process.arch === 'x64' ? 'natives-windows' : 'natives-windows-x86')
    : process.platform === 'darwin' ? 'natives-osx' : 'natives-linux';
  const entry = classifiers[key] || classifiers['natives-windows'];
  if (!entry || !entry.url) return;
  const dest = path.join(nativesDir, path.basename(entry.path || entry.url));
  await downloadFile(entry.url, dest, { sha1: entry.sha1 });
}

async function prepareLibraries(version, minecraftDir, gameDir, onProgress = () => {}) {
  const librariesDir = path.join(minecraftDir, 'libraries');
  const nativesDir = path.join(gameDir, 'natives');
  fs.mkdirSync(nativesDir, { recursive: true });
  const cp = [];
  // Clear old natives
  for (const f of fs.readdirSync(nativesDir)) {
    if (f.endsWith('.jar') || f.endsWith('.dll') || f.endsWith('.so') || f.endsWith('.dylib')) {
      try { fs.rmSync(path.join(nativesDir, f), { force: true }); } catch {}
    }
  }
  const libs = version.libraries.filter(libraryApplies);
  let done = 0;
  const total = libs.length || 1;
  for (const lib of libs) {
    try {
      const p = await downloadLibrary(lib, librariesDir);
      if (p) cp.push(p);
      await extractNatives(lib, nativesDir);
    } catch (err) {
      // Optional libraries without explicit downloads may be skipped
      if (lib.downloads && lib.downloads.artifact && lib.downloads.artifact.url) {
        throw new Error(`Не вдалося завантажити бібліотеку ${lib.name}: ${err.message}`);
      }
    }
    done++;
    onProgress({ progress: Math.round(done / total * 100), detail: `${done} / ${total}` });
  }
  return { classpath: cp, nativesDir, librariesDir };
}

async function prepareAssets(version, minecraftDir, onProgress = () => {}) {
  if (!version.assetIndex) return;
  const assetsDir = path.join(minecraftDir, 'assets');
  const indexDir = path.join(assetsDir, 'indexes');
  const objectsDir = path.join(assetsDir, 'objects');
  const indexFile = path.join(indexDir, `${version.assetIndex.id}.json`);
  fs.mkdirSync(indexDir, { recursive: true });
  fs.mkdirSync(objectsDir, { recursive: true });
  if (!fs.existsSync(indexFile)) {
    await downloadFile(version.assetIndex.url, indexFile, { sha1: version.assetIndex.sha1 });
  }
  const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
  const objects = Object.entries(index.objects || {});
  const pending = objects.filter(([, obj]) => !fs.existsSync(path.join(objectsDir, obj.hash.slice(0, 2), obj.hash)));
  // Large files are optional music tracks (14-21 MB each); fetch them in background so first launch stays fast
  const urgent = pending.filter(([, obj]) => (obj.size || 0) <= 4 * 1024 * 1024);
  const large = pending.filter(([, obj]) => (obj.size || 0) > 4 * 1024 * 1024);
  let done = objects.length - urgent.length;
  let cursor = 0;
  const total = objects.length || 1;
  onProgress({ progress: Math.round(done / total * 100), detail: `${done} / ${total}` });
  const failed = [];
  const workers = Array.from({ length: 4 }, async () => {
    while (cursor < urgent.length) {
      const [, obj] = urgent[cursor++];
      const objPath = path.join(objectsDir, obj.hash.slice(0, 2), obj.hash);
      try {
        await downloadFile(`https://resources.download.minecraft.net/${obj.hash.slice(0, 2)}/${obj.hash}`, objPath, {
          sha1: obj.hash, timeout: 20000, retries: 2
        });
      } catch { failed.push(obj.hash); }
      done++;
      if (done % 40 === 0 || done === total) {
        onProgress({ progress: Math.round(done / total * 100), detail: `${done} / ${total}` });
      }
    }
  });
  await Promise.all(workers);
  if (large.length) {
    (async () => {
      let i = 0;
      await Promise.all(Array.from({ length: 2 }, async () => {
        while (i < large.length) {
          const [, obj] = large[i++];
          const objPath = path.join(objectsDir, obj.hash.slice(0, 2), obj.hash);
          try {
            await downloadFile(`https://resources.download.minecraft.net/${obj.hash.slice(0, 2)}/${obj.hash}`, objPath, {
              sha1: obj.hash, timeout: 600000, retries: 2
            });
          } catch {}
        }
      }));
    })();
  }
  // Legacy virtual assets
  let gameAssets = assetsDir;
  if (version.assets === 'legacy') {
    const virtual = path.join(assetsDir, 'virtual', version.assetIndex.id);
    for (const [name, obj] of objects) {
      const src = path.join(objectsDir, obj.hash.slice(0, 2), obj.hash);
      const dst = path.join(virtual, name);
      if (!fs.existsSync(src) || fs.existsSync(dst)) continue;
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }
    gameAssets = virtual;
  }
  return { assetsDir, assetsIndexName: version.assetIndex.id, gameAssets, downloaded: urgent.length - failed.length, failed: failed.length, background: large.length };
}

function buildCommand({ version, gameDir, minecraftDir, javaPath, ramMB, username, uuid, windowSize, fullscreen, classpath, nativesDir, librariesDir, assetsDir, assetsIndexName, gameAssets, launcherName = 'XmIne', launcherVersion = '1.0.0' }) {
  const [width, height] = (windowSize || '1280x720').split('x').map(Number);
  const vars = {
    auth_player_name: username || 'Player',
    version_name: version.id,
    game_directory: gameDir,
    assets_root: assetsDir,
    assets_index_name: assetsIndexName || (version.assetIndex ? version.assetIndex.id : ''),
    auth_uuid: uuid || '00000000000000000000000000000000',
    auth_access_token: 'null',
    clientid: 'null',
    xuid: 'null',
    auth_xuid: '',
    user_type: 'legacy',
    user_properties: '{}',
    version_type: version.type || 'release',
    launcher_name: launcherName,
    launcher_version: launcherVersion,
    natives_directory: nativesDir,
    library_directory: librariesDir,
    classpath: classpath.join(path.delimiter),
    classpath_separator: path.delimiter,
    resolution_width: String(width || 1280),
    resolution_height: String(height || 720),
    game_assets: gameAssets || assetsDir,
    country: 'UA',
    primary_classpath: classpath.join(path.delimiter)
  };
  const replace = str => String(str).replace(/\$\{(\w+)\}/g, (m, key) => key in vars ? String(vars[key]) : m);

  const jvmArgs = [];
  jvmArgs.push(`-Xmx${Math.round(ramMB)}M`, `-Xms${Math.min(1024, Math.round(ramMB / 4))}M`);
  jvmArgs.push('-XX:+UnlockExperimentalVMOptions', '-XX:+UseG1GC', '-XX:G1NewSizePercent=20',
    '-XX:G1ReservePercent=20', '-XX:MaxGCPauseMillis=50', '-XX:G1HeapRegionSize=32M',
    '-XX:+DisableExplicitGC', '-XX:+AlwaysPreTouch', '-XX:-OmitStackTraceInFastThrow');
  const rawJvm = flattenArgs(version.arguments && version.arguments.jvm);
  // Strip any -cp/--classpath pairs from version JSON; append a single unified classpath
  for (let i = 0; i < rawJvm.length; i++) {
    if (rawJvm[i] === '-cp' || rawJvm[i] === '-classpath') { i++; continue; }
    jvmArgs.push(rawJvm[i]);
  }
  jvmArgs.push('-cp', vars.classpath);

  const gameArgs = [];
  if (version.arguments && version.arguments.game && version.arguments.game.length) {
    gameArgs.push(...flattenArgs(version.arguments.game));
  } else if (version.minecraftArguments) {
    gameArgs.push(...version.minecraftArguments.split(/\s+/).filter(Boolean));
  }
  if (!gameArgs.includes('--fullscreen') && fullscreen) gameArgs.push('--fullscreen');
  else if (!fullscreen && !gameArgs.includes('--width')) {
    gameArgs.push('--width', String(width), '--height', String(height));
  }

  return [javaPath, ...jvmArgs.map(replace), version.mainClass, ...gameArgs.map(replace)];
}

module.exports = {
  readVersionJson, scanVersions, resolveVersionChain, evaluateRules,
  prepareLibraries, prepareAssets, buildCommand
};
