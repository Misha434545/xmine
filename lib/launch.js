'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { MINECRAFT_DIR } = require('./config');
const { broadcast } = require('./events');
const { ensureJava21, findJava } = require('./java');
const { installNeoForge, importInstanceZip, runProcess } = require('./installer');
const { scanVersions, resolveVersionChain, prepareLibraries, prepareAssets, buildCommand, readVersionJson } = require('./version');
const { parseServersDat } = require('./serverStatus');
const builds = require('./builds');

const state = {
  status: 'idle', // idle | preparing | running | error
  stage: '',
  progress: 0,
  instanceId: null,
  pid: null,
  lastError: null,
  startedAt: null
};
let child = null;
let busy = false;

function emitState() {
  broadcast('state', { ...state });
}

function update(partial) {
  Object.assign(state, partial);
  emitState();
}

function progressHandler() {
  return p => {
    update({ stage: p.stage || state.stage, progress: p.progress ?? state.progress });
    if (p.detail) broadcast('progressDetail', { detail: p.detail });
  };
}

function log(level, text) {
  broadcast('log', { level, text: String(text).replace(/\r$/, ''), time: Date.now() });
}

function detectZip() {
  const candidates = [
    path.join(os.homedir(), 'OneDrive', 'Рабочий стол', 'NeoForge 1.21.1.zip'),
    path.join(os.homedir(), 'OneDrive', 'Робочий стіл', 'NeoForge 1.21.1.zip'),
    path.join(os.homedir(), 'Desktop', 'NeoForge 1.21.1.zip'),
    'C:\\Users\\user\\OneDrive\\Рабочий стол\\NeoForge 1.21.1.zip'
  ];
  return candidates.find(p => fs.existsSync(p)) || null;
}

function countMods(dir) {
  if (!fs.existsSync(dir)) return { enabled: 0, disabled: 0, total: 0 };
  const files = fs.readdirSync(dir).filter(f => /\.jar(\.disabled)?$/i.test(f));
  const disabled = files.filter(f => f.endsWith('.disabled')).length;
  return { enabled: files.length - disabled, disabled, total: files.length };
}

function listMods(instanceId, cfg) {
  const inst = getInstances(cfg).find(i => i.id === instanceId);
  if (!inst) return [];
  const dir = path.join(inst.gameDir, 'mods');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => /\.jar(\.disabled)?$/i.test(f))
    .map(file => {
      const enabled = !file.endsWith('.disabled');
      const raw = file.replace(/\.disabled$/i, '').replace(/\.jar$/i, '');
      const name = raw
        .replace(/[-_ ]?(neoforge|fabric|forge|mc)?[-_ ]?1\.\d+(?:\.\d+)*/gi, '')
        .replace(/[-_ ]?(v?\d+\.\d+(?:\.\d+)*(?:[\+\-][\w.]+)?)$/i, '')
        .replace(/[-_]+/g, ' ')
        .replace(/[\s._-]+\d[\d.\s_-]*$/g, '')
        .replace(/[._\s-]+$/g, '')
        .trim();
      return {
        file,
        name: name || raw,
        raw,
        enabled,
        size: fs.statSync(path.join(dir, file)).size
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

function toggleMod(instanceId, file, cfg) {
  const inst = getInstances(cfg).find(i => i.id === instanceId);
  if (!inst) throw new Error('Інстанс не знайдено');
  const dir = path.join(inst.gameDir, 'mods');
  const current = path.join(dir, file);
  if (!fs.existsSync(current)) throw new Error('Файл мода не знайдено');
  const next = file.endsWith('.disabled')
    ? path.join(dir, file.replace(/\.disabled$/i, ''))
    : path.join(dir, file + '.disabled');
  fs.renameSync(current, next);
  return { enabled: !file.endsWith('.disabled') };
}

function getInstances(cfg) {
  const zip = detectZip();
  const nfGameDir = path.join(MINECRAFT_DIR, 'instances', 'NeoForge 1.21.1');
  const nfVersion = `neoforge-${cfg.neoforgeVersion || '21.1.269'}`;
  const nfInstalled = fs.existsSync(path.join(MINECRAFT_DIR, 'versions', nfVersion, `${nfVersion}.json`));
  const nfImported = fs.existsSync(path.join(nfGameDir, 'mods'));
  const instances = [{
    id: 'neoforge-1.21.1',
    name: 'NeoForge 1.21.1',
    subtitle: 'Create · Aeronautics · Sodium · Iris',
    versionId: nfVersion,
    gameDir: nfGameDir,
    loader: 'NeoForge',
    mcVersion: '1.21.1',
    javaMajor: 21,
    zipPath: zip,
    imported: nfImported,
    versionInstalled: nfInstalled,
    ready: nfImported && nfInstalled,
    accent: '#f59e0b',
    badge: 'Основна версія',
    mods: countMods(path.join(nfGameDir, 'mods'))
  }];

  const knownDirs = new Set([nfGameDir]);
  for (const v of scanVersions(MINECRAFT_DIR)) {
    // Hide the internal NeoForge loader version; vanilla versions remain playable
    if (/^neoforge-/i.test(v.name)) continue;
    const gameDir = path.join(MINECRAFT_DIR, 'versions', v.name);
    if (knownDirs.has(gameDir)) continue;
    knownDirs.add(gameDir);
    const loader = /fabric/i.test(v.mainClass || '') ? 'Fabric'
      : /neoforge|fml|modlauncher/i.test(v.mainClass || '') ? 'NeoForge'
      : /forge/i.test(v.mainClass || '') ? 'Forge' : 'Vanilla';
    instances.push({
      id: 'version:' + v.id,
      name: v.name || v.id,
      subtitle: `${loader} · ${v.javaMajor >= 21 ? 'Java 21' : 'Java 17'}`,
      versionId: v.id,
      gameDir,
      loader,
      mcVersion: v.assetIndex === '5' ? '1.19.2' : ((v.name.match(/1\.(1[7-9]|2\d)(?:\.\d+)?/) || ['1.19.2'])[0]),
      javaMajor: v.javaMajor >= 21 ? 21 : 17,
      zipPath: null,
      imported: true,
      versionInstalled: true,
      ready: true,
      accent: loader === 'Fabric' ? '#a3e635' : '#7c5cff',
      badge: 'Встановлено',
      mods: countMods(path.join(gameDir, 'mods'))
    });
  }
  for (const b of builds.loadBuilds()) {
    const vid = b.versionId || `${b.loader}-${b.loaderVersion || ''}${b.loader === 'fabric' ? '-' + b.mcVersion : ''}`;
    const versionReady = fs.existsSync(path.join(MINECRAFT_DIR, 'versions', vid, `${vid}.json`));
    instances.push({
      id: 'build:' + b.id,
      name: b.name,
      subtitle: `${capitalize(b.loader)} ${b.mcVersion}${b.optifine ? ' · OptiFine' : ''}${b.mods && b.mods.length ? ` · ${b.mods.length} модів` : ''}`,
      versionId: vid,
      gameDir: b.gameDir,
      loader: capitalize(b.loader),
      mcVersion: b.mcVersion,
      javaMajor: /1\.(20\.[5-9]|2\d)/.test(b.mcVersion) ? 21 : 17,
      zipPath: null,
      imported: true,
      versionInstalled: versionReady,
      ready: !!b.installed && versionReady,
      accent: b.loader === 'fabric' ? '#a3e635' : b.loader === 'forge' ? '#f97316' : '#f59e0b',
      badge: 'Моя збірка',
      kind: 'build',
      build: b,
      mods: countMods(path.join(b.gameDir, 'mods'))
    });
  }
  return instances;
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

function accountFromProfiles(cfg) {
  try {
    const p = path.join(MINECRAFT_DIR, 'TlauncherProfiles.json');
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      const acc = Object.values(data.accounts || {}).find(a => a.username === cfg.username)
        || Object.values(data.accounts || {})[0];
      if (acc) return { username: acc.username || cfg.username, uuid: acc.uuid || deterministicUuid(acc.username) };
    }
  } catch {}
  return { username: cfg.username || 'Mansmana', uuid: deterministicUuid(cfg.username || 'Mansmana') };
}

function deterministicUuid(name) {
  const hash = crypto.createHash('md5').update('NovaLauncher:' + name).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-3${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function launch(cfg) {
  if (busy) throw new Error('Лаунчер уже виконує операцію');
  busy = true;
  try {
    update({ status: 'preparing', stage: 'Підготовка', progress: 2, lastError: null, instanceId: cfg.selectedInstance });
    const inst = getInstances(cfg).find(i => i.id === cfg.selectedInstance);
    if (!inst) throw new Error('Вибрану версію не знайдено');

    if (inst.kind === 'build' && !inst.ready) {
      await builds.installBuild(inst.build, cfg, progressHandler());
      update({ stage: 'Перевірка готовності збірки', progress: 58 });
    }

    if (!inst.imported) {
      if (inst.zipPath) {
        await importInstanceZip(inst.zipPath, inst.gameDir, progressHandler());
      } else {
        // Portable/friend machine without our ZIP: create a clean NeoForge instance
        for (const sub of ['mods', 'config', 'saves', 'resourcepacks', 'shaderpacks']) {
          fs.mkdirSync(path.join(inst.gameDir, sub), { recursive: true });
        }
        log('system', `Створено порожній інстанс у ${inst.gameDir}`);
      }
    }
    // Java first: on a fresh PC the NeoForge installer itself needs a JRE
    const requiredJava = inst.javaMajor || 21;
    update({ stage: 'Перевірка Java', progress: 12 });
    let javaPath = requiredJava >= 21
      ? (cfg.javaPath && cfg.javaPath !== 'auto' ? cfg.javaPath : await ensureJava21(progressHandler()))
      : findJava(requiredJava, cfg.javaPath);
    if (!javaPath || !fs.existsSync(javaPath)) {
      javaPath = await ensureJava21(progressHandler());
    }

    if (!inst.versionInstalled) {
      await installNeoForge(MINECRAFT_DIR, cfg.neoforgeVersion || '21.1.269', progressHandler(), javaPath);
    }

    update({ stage: 'Перевірка бібліотек', progress: 65 });
    const version = resolveVersionChain(inst.versionId, MINECRAFT_DIR);
    const { classpath, nativesDir, librariesDir } = await prepareLibraries(version, MINECRAFT_DIR, inst.gameDir, p => {
      update({ stage: 'Завантаження бібліотек', progress: 65 + Math.round(p.progress * 0.15), progressDetail: p.detail });
      if (p.detail) broadcast('progressDetail', { detail: p.detail });
    });
    update({ stage: 'Перевірка асетів', progress: 82 });
    const { assetsDir, assetsIndexName, gameAssets, failed } = await prepareAssets(version, MINECRAFT_DIR, p => {
      update({ stage: 'Завантаження асетів', progress: 82 + Math.round(p.progress * 0.12), progressDetail: p.detail });
      if (p.detail) broadcast('progressDetail', { detail: p.detail });
    });
    if (failed) log('warn', `Не вдалося завантажити ${failed} асетів — деякі ресурси можуть бракувати`);

    const account = accountFromProfiles(cfg);
    const args = buildCommand({
      version, gameDir: inst.gameDir, minecraftDir: MINECRAFT_DIR, javaPath,
      ramMB: cfg.ramMB, username: account.username, uuid: account.uuid,
      windowSize: cfg.windowSize, fullscreen: cfg.fullscreen,
      classpath, nativesDir, librariesDir, assetsDir, assetsIndexName, gameAssets
    });

    log('system', `Запуск: ${inst.name} (${inst.loader}, ${account.username}, ${cfg.ramMB} МБ RAM)`);
    log('system', `Java: ${javaPath}`);
    child = spawn(args[0], args.slice(1), { cwd: inst.gameDir, windowsHide: false });
    update({ status: 'running', stage: 'Гра запущена', progress: 100, pid: child.pid, startedAt: Date.now() });
    broadcast('launched', { instance: inst.name });

    let buf = '';
    const ingest = (chunk, stream) => {
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const lower = line.toLowerCase();
        const level = /\[error\]|\berror\b|exception|fatal|crash/.test(lower) && !/\[warn\]/.test(lower) ? 'error'
          : /\[warn\]|\bwarn\b/.test(lower) ? 'warn'
          : /\[info\]|\[system\]/.test(lower) ? 'info'
          : stream === 'stderr' ? 'warn' : 'info';
        log(level, line);
      }
    };
    child.stdout.on('data', d => ingest(d, 'stdout'));
    child.stderr.on('data', d => ingest(d, 'stderr'));
    child.on('error', err => {
      log('error', `Помилка запуску процесу: ${err.message}`);
      update({ status: 'error', stage: 'Помилка запуску', lastError: err.message, pid: null });
    });
    child.on('close', (code, signal) => {
      const wasRunning = state.status === 'running';
      log('system', `Процес гри завершено (код ${code ?? signal})`);
      child = null;
      if (wasRunning) update({ status: 'idle', stage: 'Готово', pid: null, startedAt: null });
    });
    return { ok: true, pid: child.pid };
  } catch (err) {
    log('error', err.message);
    update({ status: 'error', stage: 'Помилка', lastError: err.message });
    throw err;
  } finally {
    busy = false;
  }
}

async function stop() {
  if (!child || !child.pid) return { ok: true };
  const pid = child.pid;
  try {
    await runProcess('taskkill', ['/PID', String(pid), '/T', '/F']);
  } catch {}
  return { ok: true };
}

function getKnownServers(cfg) {
  const files = [
    path.join(selectedGameDir(cfg), 'servers.dat'),
    path.join(MINECRAFT_DIR, 'servers.dat'),
    path.join(MINECRAFT_DIR, 'instances', 'NeoForge 1.21.1', 'servers.dat')
  ];
  const seen = new Set();
  const out = [];
  for (const f of files) {
    for (const s of parseServersDat(f)) {
      if (!seen.has(s.ip)) { seen.add(s.ip); out.push(s); }
    }
  }
  return out;
}

function selectedGameDir(cfg) {
  const inst = getInstances(cfg).find(i => i.id === cfg.selectedInstance);
  return inst ? inst.gameDir : MINECRAFT_DIR;
}

function getState(cfg) {
  return {
    launcher: { name: 'XmIne', version: '1.0.0' },
    status: { ...state },
    config: cfg,
    instances: getInstances(cfg),
    versions: scanVersions(MINECRAFT_DIR),
    account: accountFromProfiles(cfg),
    detectedZip: detectZip(),
    servers: getKnownServers(cfg),
    builds: builds.loadBuilds(),
    minecraftDir: MINECRAFT_DIR,
    javaCandidates: findJava(21) ? 'Java 21 знайдено' : 'Java 21 буде завантажено автоматично'
  };
}

function deleteInstance(instanceId, cfg) {
  if (instanceId && instanceId.startsWith('build:')) {
    const b = builds.deleteBuild(instanceId.slice(6));
    return { name: b.name, path: b.gameDir };
  }
  if (state.status === 'running' || state.status === 'preparing') {
    throw new Error('Спочатку зупини гру, перш ніж видаляти версію');
  }
  const inst = getInstances(cfg).find(i => i.id === instanceId);
  if (!inst) throw new Error('Інстанс не знайдено');
  if (inst.id === 'neoforge-1.21.1' && inst.gameDir === MINECRAFT_DIR) {
    throw new Error('Не можна видалити системну папку Minecraft');
  }
  fs.rmSync(inst.gameDir, { recursive: true, force: true });
  return { name: inst.name, path: inst.gameDir };
}

module.exports = { state, getState, getInstances, listMods, toggleMod, launch, stop, countMods, getKnownServers, deleteInstance };
