'use strict';
const fs = require('fs');
const path = require('path');
const { DATA_DIR, CACHE_DIR, MINECRAFT_DIR } = require('./config');
const { fetchJson, downloadFile } = require('./download');
const { runProcess, installNeoForge } = require('./installer');
const { ensureJava21, findJava } = require('./java');
const { installVanilla } = require('./vanilla');
const catalog = require('./modCatalog');

const BUILDS_FILE = path.join(DATA_DIR, 'builds.json');
const BUILDS_DIR = path.join(MINECRAFT_DIR, 'instances', 'builds');

function loadBuilds() {
  try { return JSON.parse(fs.readFileSync(BUILDS_FILE, 'utf8')).builds || []; }
  catch { return []; }
}
function saveBuilds(builds) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(BUILDS_FILE, JSON.stringify({ builds }, null, 2), 'utf8');
  return builds;
}
function slug(s) {
  return String(s || 'build').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'build';
}

function createBuild(data) {
  const name = String(data.name || '').trim() || 'Моя збірка';
  const mcVersion = String(data.mcVersion || '1.21.1').trim();
  const loader = ['forge', 'neoforge', 'fabric'].includes(data.loader) ? data.loader : 'neoforge';
  const id = 'b_' + Date.now().toString(36);
  const build = {
    id, name, mcVersion, loader,
    optifine: !!data.optifine,
    mods: [],
    versionId: null,
    loaderVersion: null,
    installed: false,
    createdAt: Date.now(),
    gameDir: path.join(BUILDS_DIR, `${slug(name)}_${id.slice(-4)}`)
  };
  const list = loadBuilds();
  list.unshift(build);
  saveBuilds(list);
  return build;
}

function updateBuild(id, patch) {
  const list = loadBuilds();
  const b = list.find(x => x.id === id);
  if (!b) throw new Error('Збірку не знайдено');
  for (const k of ['name', 'mcVersion', 'loader', 'optifine', 'mods', 'installed', 'versionId', 'loaderVersion']) {
    if (k in patch) b[k] = patch[k];
  }
  saveBuilds(list);
  return b;
}

function deleteBuild(id) {
  const list = loadBuilds();
  const b = list.find(x => x.id === id);
  if (!b) throw new Error('Збірку не знайдено');
  fs.rmSync(b.gameDir, { recursive: true, force: true });
  saveBuilds(list.filter(x => x.id !== id));
  return b;
}

const NF_BRANCH = {
  '1.21.11': '21.11', '1.21.10': '21.10', '1.21.9': '21.9', '1.21.8': '21.8',
  '1.21.7': '21.7', '1.21.6': '21.6', '1.21.5': '21.5', '1.21.4': '21.4',
  '1.21.3': '21.3', '1.21.2': '21.2', '1.21.1': '21.1',
  '1.20.6': '20.6', '1.20.5': '20.5', '1.20.4': '20.4', '1.20.2': '20.2', '1.20.1': '20.1'
};

function latestXmlVersion(xml, prefix) {
  const vers = [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map(m => m[1]).filter(v => v.startsWith(prefix));
  return vers.length ? vers[vers.length - 1] : null;
}

async function resolveLoaderVersion(loader, mcVersion) {
  if (loader === 'fabric') {
    const res = await fetch(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}`, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`Fabric не підтримує Minecraft ${mcVersion}`);
    const arr = await res.json();
    if (!arr.length) throw new Error(`Fabric не підтримує Minecraft ${mcVersion}`);
    return arr[0].loader.version;
  }
  if (loader === 'neoforge') {
    const branch = NF_BRANCH[mcVersion];
    if (!branch) throw new Error(`NeoForge не підтримує Minecraft ${mcVersion} (підтримуються 1.20.1–1.21.11)`);
    const res = await fetch('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml', { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error('Не вдалося отримати список версій NeoForge');
    const ver = latestXmlVersion(await res.text(), branch + '.');
    if (!ver) throw new Error(`Не знайдено NeoForge для ${mcVersion}`);
    return ver;
  }
  if (loader === 'forge') {
    const res = await fetch('https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml', { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error('Не вдалося отримати список версій Forge');
    const ver = latestXmlVersion(await res.text(), mcVersion + '-');
    if (!ver) throw new Error(`Не знайдено Forge для Minecraft ${mcVersion}`);
    return ver;
  }
  throw new Error('Невідомий завантажувач');
}

async function installLoader(loader, mcVersion, javaPath, onProgress = () => {}) {
  const version = await resolveLoaderVersion(loader, mcVersion);
  if (loader === 'neoforge') {
    const id = await installNeoForge(MINECRAFT_DIR, version, onProgress, javaPath);
    return { versionId: id, loaderVersion: version };
  }
  if (loader === 'forge') {
    onProgress({ stage: `Завантаження Forge ${version}`, progress: 30 });
    const url = `https://maven.minecraftforge.net/net/minecraftforge/forge/${version}/forge-${version}-installer.jar`;
    const jar = path.join(CACHE_DIR, `forge-${version}-installer.jar`);
    await downloadFile(url, jar, { timeout: 300000 });
    onProgress({ stage: `Встановлення Forge ${version}`, progress: 55 });
    await runProcess(javaPath, ['-jar', jar, '--installClient', MINECRAFT_DIR], { cwd: CACHE_DIR });
    const id = `forge-${version}`;
    if (!fs.existsSync(path.join(MINECRAFT_DIR, 'versions', id, `${id}.json`))) {
      throw new Error('Forge не створив опис версії');
    }
    return { versionId: id, loaderVersion: version };
  }
  if (loader === 'fabric') {
    onProgress({ stage: `Завантаження Fabric ${version}`, progress: 30 });
    const inst = await fetchJson('https://meta.fabricmc.net/v2/versions/installer');
    const installer = inst.find(x => x.stable) || inst[0];
    const jar = path.join(CACHE_DIR, `fabric-installer-${installer.version}.jar`);
    await downloadFile(installer.url, jar, { timeout: 180000 });
    onProgress({ stage: `Встановлення Fabric ${version}`, progress: 55 });
    await runProcess(javaPath, ['-jar', jar, 'client', '-dir', MINECRAFT_DIR, '-mcversion', mcVersion, '-loader', version, '-noprofile'], { cwd: CACHE_DIR });
    const id = `fabric-loader-${version}-${mcVersion}`;
    if (!fs.existsSync(path.join(MINECRAFT_DIR, 'versions', id, `${id}.json`))) {
      throw new Error('Fabric не створив опис версії');
    }
    return { versionId: id, loaderVersion: version };
  }
}

async function installOptifine(mcVersion, gameDir, loader, onProgress = () => {}) {
  onProgress({ stage: `Пошук OptiFine для ${mcVersion}`, progress: 12 });
  const res = await fetch('https://optifine.net/downloads', { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('Не вдалося отримати список OptiFine');
  const html = await res.text();
  const re = new RegExp(`adloadx\\?f=(OptiFine_${mcVersion.replace(/\./g, '\\.')}_HD_U_[A-Za-z0-9_]+\\.jar)(?:&amp;|&)(x=[a-f0-9]+)`, 'i');
  const m = html.match(re);
  if (!m) throw new Error(`OptiFine для Minecraft ${mcVersion} не знайдено`);
  const page = await (await fetch(`https://optifine.net/adloadx?f=${m[1]}&${m[2]}`, { signal: AbortSignal.timeout(15000) })).text();
  const dl = page.match(/downloadx\?f=([^'"&]+)&amp;?(x=[a-f0-9]+)/i) || page.match(/downloadx\?f=([^'"&]+)&(x=[a-f0-9]+)/i);
  if (!dl) throw new Error('Не вдалося отримати пряме посилання на OptiFine');
  onProgress({ stage: `Завантаження OptiFine ${mcVersion}`, progress: 40 });
  const dest = path.join(gameDir, 'mods', dl[1]);
  await downloadFile(`https://optifine.net/downloadx?f=${dl[1]}&${dl[2]}`, dest, { timeout: 300000 });
  if (loader === 'fabric') {
    // Fabric requires OptiFabric bridge
    onProgress({ stage: 'Встановлення OptiFabric', progress: 70 });
    const vers = await catalog.getModrinthVersions('optifabric', mcVersion, 'fabric');
    if (vers.length) {
      const files = await catalog.resolveModrinthSet(await fetchJson(`${'https://api.modrinth.com/v2'}/version/${vers[0].id}`), mcVersion, 'fabric');
      await catalog.downloadModSet(path.join(gameDir, 'mods'), files);
    }
  }
  return dl[1];
}

async function installBuild(build, cfg, onProgress = () => {}) {
  const mc = build.mcVersion;
  const major = mc === '1.21.1' || mc.startsWith('1.21') ? 21 : (/1\.(20\.[5-9]|2\d)/.test(mc) ? 21 : 17);
  onProgress({ stage: 'Підготовка Java', progress: 5 });
  const javaPath = major >= 21 ? await ensureJava21(onProgress) : (findJava(major, cfg.javaPath) || await ensureJava21(onProgress));

  onProgress({ stage: `Встановлення Minecraft ${mc}`, progress: 10 });
  await installVanilla(mc, MINECRAFT_DIR, p => onProgress({ stage: `Minecraft ${mc}`, progress: 10 + Math.round(p.progress * 0.2), detail: p.detail }));

  onProgress({ stage: `Встановлення ${build.loader}`, progress: 32 });
  const loaded = await installLoader(build.loader, mc, javaPath, p => onProgress({
    stage: p.stage, progress: 32 + Math.round((p.progress || 0) * 0.35), detail: p.detail || ''
  }));

  for (const sub of ['mods', 'config', 'saves', 'resourcepacks', 'shaderpacks']) {
    fs.mkdirSync(path.join(build.gameDir, sub), { recursive: true });
  }

  if (build.optifine) {
    try { await installOptifine(mc, build.gameDir, build.loader, onProgress); }
    catch (err) { onProgress({ stage: `OptiFine: ${err.message}`, progress: 67 }); }
  }

  if (build.mods && build.mods.length) {
    onProgress({ stage: 'Завантаження модів та залежностей', progress: 70 });
    const all = [];
    for (const m of build.mods) {
      try {
        const ver = m.source === 'curseforge'
          ? { id: m.versionId, project_id: m.projectId, name: m.name, files: [{ filename: m.fileName, url: m.downloadUrl, primary: true }], dependencies: m.dependencies || [] }
          : await fetchJson(`https://api.modrinth.com/v2/version/${encodeURIComponent(m.versionId)}`);
        const set = await catalog.resolveSet(m.source || 'modrinth', ver, mc, build.loader, cfg.curseforgeApiKey || '');
        all.push(...set);
      } catch (err) { onProgress({ stage: `Мод ${m.name}: ${err.message}`, progress: 75 }); }
    }
    await catalog.downloadModSet(path.join(build.gameDir, 'mods'), all, p => onProgress({
      stage: 'Завантаження модів та залежностей', progress: 70 + Math.round(p.progress * 0.28), detail: p.detail
    }));
  }

  updateBuild(build.id, { installed: true, versionId: loaded.versionId, loaderVersion: loaded.loaderVersion });
  onProgress({ stage: `Збірка «${build.name}» готова`, progress: 100 });
  return { ...build, ...loaded, installed: true };
}

module.exports = {
  BUILDS_DIR, loadBuilds, saveBuilds, createBuild, updateBuild, deleteBuild,
  resolveLoaderVersion, installLoader, installOptifine, installBuild
};
