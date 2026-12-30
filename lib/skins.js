'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, MINECRAFT_DIR } = require('./config');

const SKINS_DIR = path.join(DATA_DIR, 'skins');
const CACHE_DIR = path.join(DATA_DIR, 'skin-cache');
fs.mkdirSync(SKINS_DIR, { recursive: true });
fs.mkdirSync(CACHE_DIR, { recursive: true });

const DEFAULT_SKIN = 'https://mc-heads.net/skin/MHF_Steve';

function safeName(name) {
  return String(name || '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
}

function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function validSkin(buf) {
  const s = pngSize(buf);
  if (!s) return 'Файл має бути PNG';
  const { width: w, height: h } = s;
  if (w === 64 && (h === 64 || h === 128)) return null;
  if (w === h && w >= 128 && w <= 1024 && w % 64 === 0) return null;
  return `Підтримуються 64×64, 64×128 та HD (128–1024 px), а не ${w}×${h}`;
}

function listSkins() {
  return fs.readdirSync(SKINS_DIR)
    .filter(f => /\.png$/i.test(f))
    .map(f => ({
      file: f,
      name: f.replace(/\.png$/i, ''),
      size: fs.statSync(path.join(SKINS_DIR, f)).size,
      url: `/api/skin/file/${encodeURIComponent(f)}`
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

function getSkinPath(file) {
  const name = safeName(file);
  if (!name.endsWith('.png')) return null;
  const p = path.join(SKINS_DIR, name);
  return fs.existsSync(p) ? p : null;
}

function saveSkin(filename, base64) {
  const raw = String(base64 || '').replace(/^data:image\/png;base64,/, '');
  const buf = Buffer.from(raw, 'base64');
  const err = validSkin(buf);
  if (err) throw new Error(err);
  let name = safeName(filename || 'skin').replace(/\.png$/i, '') + '.png';
  let dest = path.join(SKINS_DIR, name);
  let i = 2;
  while (fs.existsSync(dest)) {
    name = safeName(filename || 'skin').replace(/\.png$/i, '') + `-${i++}.png`;
    dest = path.join(SKINS_DIR, name);
  }
  fs.writeFileSync(dest, buf);
  return { file: name, name: name.replace(/\.png$/i, ''), size: buf.length, url: `/api/skin/file/${encodeURIComponent(name)}` };
}

function deleteSkin(file) {
  const p = getSkinPath(file);
  if (!p) throw new Error('Скін не знайдено');
  fs.rmSync(p, { force: true });
}

function applySkinToGame(file, username) {
  const p = getSkinPath(file);
  const user = String(username || 'Player').slice(0, 16);
  // Write skin into .minecraft for offline launcher compatibility (skin.png + legacy usercache)
  try {
    if (p) fs.copyFileSync(p, path.join(MINECRAFT_DIR, 'skin.png'));
    const cacheFile = path.join(MINECRAFT_DIR, 'usercache.json');
    let arr = [];
    try { arr = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch {}
    const uuid = '00000000-0000-3000-8000-' + Buffer.from(user).toString('hex').padEnd(12, '0').slice(0, 12);
    arr = arr.filter(e => e.name !== user);
    arr.push({ name: user, uuid, expiresOn: '2030-01-01T00:00:00+00:00', source: p ? 'local' : 'mojang' });
    fs.writeFileSync(cacheFile, JSON.stringify(arr, null, 2), 'utf8');
  } catch {}
}

function cachePath(mode, nick) {
  return path.join(CACHE_DIR, `${mode}_${safeName(nick).toLowerCase()}.png`);
}

async function fetchBytes(url, timeout = 10000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': 'XmIne/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fetchPlayerSkin(nickname, mode = 'tlauncher') {
  const nick = String(nickname || '').trim();
  if (!/^[A-Za-z0-9_]{2,16}$/.test(nick)) throw new Error('Нікнейм має містити 2–16 латинських букв, цифр або _');
  const cp = cachePath(mode, nick);
  if (fs.existsSync(cp) && Date.now() - fs.statSync(cp).mtimeMs < 3600000) {
    return { found: true, nick, mode, url: `/api/skin-cache/${encodeURIComponent(path.basename(cp))}`, source: 'cache' };
  }
  let url = null, source = mode;
  if (mode === 'solo') {
    return { found: false, nick, mode, source: 'solo', note: 'Режим «Соло» не завантажує скіни інших гравців' };
  }
  if (mode === 'official') {
    const prof = await fetchJsonSafe(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(nick)}`);
    if (!prof || !prof.id) return { found: false, nick, mode, source: 'mojang', note: 'Офіційного акаунта Mojang із таким ніком не знайдено' };
    const full = await fetchJsonSafe(`https://sessionserver.mojang.com/session/minecraft/profile/${prof.id}`);
    const tex = full && (full.properties || []).find(p => p.name === 'textures');
    if (!tex) return { found: false, nick, mode, source: 'mojang', note: 'У профілю немає текстур' };
    const decoded = JSON.parse(Buffer.from(tex.value, 'base64').toString('utf8'));
    url = decoded && decoded.textures && decoded.textures.SKIN && decoded.textures.SKIN.url;
  }
  if (mode === 'tlauncher') {
    // Real TLauncher skin by nickname (tlauncher.ua public catalog), fallback to mc-heads registry
    const candidates = [
      `https://tlauncher.ua/catalog/nickname/download/tlauncher_${encodeURIComponent(nick)}.png`,
      `https://mc-heads.net/skin/${encodeURIComponent(nick)}`
    ];
    for (const candidate of candidates) {
      try {
        const buf = await fetchBytes(candidate, 10000);
        if (!validSkin(buf)) {
          fs.writeFileSync(cp, buf);
          return { found: true, nick, mode, url: `/api/skin-cache/${encodeURIComponent(path.basename(cp))}`, source: candidate.includes('tlauncher.ua') ? 'tlauncher.ua' : 'mc-heads' };
        }
      } catch {}
    }
    return { found: false, nick, mode, source, note: 'Скін TLauncher не знайдено' };
  }
  if (!url) return { found: false, nick, mode, source };
  try {
    const buf = await fetchBytes(url);
    if (!validSkin(buf)) {
      fs.writeFileSync(cp, buf);
      return { found: true, nick, mode, url: `/api/skin-cache/${encodeURIComponent(path.basename(cp))}`, source };
    }
    return { found: false, nick, mode, source, note: 'Скін не знайдено' };
  } catch (err) {
    return { found: false, nick, mode, source, note: err.message };
  }
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(9000), headers: { 'User-Agent': 'XmIne/1.0' } });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

async function publishSkin(publishUrl, skinFile) {
  if (!publishUrl) throw new Error('Вкажи URL API для публікації скіна');
  const p = getSkinPath(skinFile);
  if (!p) throw new Error('Спочатку завантаж скін');
  const buf = fs.readFileSync(p);
  const form = new FormData();
  form.append('file', new Blob([buf], { type: 'image/png' }), path.basename(p));
  const res = await fetch(publishUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(12000) });
  const text = (await res.text()).slice(0, 300);
  if (!res.ok) throw new Error(`Сервер відповів ${res.status}: ${text}`);
  return { ok: true, response: text };
}

async function resolveMySkin(cfg) {
  const mode = cfg.skinMode || 'tlauncher';
  const nick = mode === 'official' ? (cfg.officialNick || cfg.username || '')
    : mode === 'tlauncher' ? (cfg.tlauncherNick || cfg.username || '') : '';
  if (mode === 'solo') {
    return {
      url: cfg.activeSkin ? `/api/skin/file/${encodeURIComponent(cfg.activeSkin)}` : DEFAULT_SKIN,
      nick: '', source: 'solo', bound: !!cfg.activeSkin
    };
  }
  // Mode-specific uploaded skin always wins over public registry lookup
  const slot = cfg.modeSkins && cfg.modeSkins[mode];
  if (slot && getSkinPath(slot)) {
    return { url: `/api/skin/file/${encodeURIComponent(slot)}`, nick, source: `slot:${mode}`, bound: true };
  }
  try {
    const r = await fetchPlayerSkin(nick, mode);
    if (r.found && r.url) return { url: r.url, nick, source: mode, bound: true };
  } catch {}
  return {
    url: cfg.activeSkin ? `/api/skin/file/${encodeURIComponent(cfg.activeSkin)}` : DEFAULT_SKIN,
    nick, source: mode, bound: false
  };
}

async function applyModeSkin(cfg, mySkin) {
  let buf = null;
  if (mySkin && mySkin.url && mySkin.url.startsWith('/api/skin-cache/')) {
    const p = path.join(CACHE_DIR, path.basename(mySkin.url));
    if (fs.existsSync(p)) buf = fs.readFileSync(p);
  } else if (mySkin && mySkin.url && mySkin.url.startsWith('/api/skin/file/')) {
    const p = getSkinPath(decodeURIComponent(path.basename(mySkin.url)));
    if (p) buf = fs.readFileSync(p);
  } else if (cfg.activeSkin) {
    const p = getSkinPath(cfg.activeSkin);
    if (p) buf = fs.readFileSync(p);
  }
  if (!buf) return false;
  try {
    fs.writeFileSync(path.join(MINECRAFT_DIR, 'skin.png'), buf);
    applySkinToGame(cfg.activeSkin, cfg.username);
  } catch {}
  return true;
}

function syncQuickSkin(cfg, enabled = null, writeActive = false) {
  const instDir = path.join(MINECRAFT_DIR, 'instances', 'NeoForge 1.21.1');
  const clientFile = path.join(instDir, 'config', 'quickskin-client.json');
  const serverFile = path.join(instDir, 'config', 'quickskin-server.json');
  if (!fs.existsSync(clientFile)) return { available: false, reason: 'QuickSkin не знайдено в інстансі NeoForge 1.21.1' };
  let active = getSkinPath(cfg.modeSkins && cfg.modeSkins[cfg.skinMode]) || getSkinPath(cfg.activeSkin);
  if (!active && writeActive) {
    const mode = cfg.skinMode || 'tlauncher';
    const nick = (mode === 'official' ? cfg.officialNick : cfg.tlauncherNick) || '';
    if (nick) {
      const cached = cachePath(mode, nick);
      if (fs.existsSync(cached)) active = cached;
    }
  }
  if (active && writeActive) {
    const uploads = path.join(instDir, 'quickskin', 'uploads', 'skins');
    fs.mkdirSync(uploads, { recursive: true });
    fs.copyFileSync(active, path.join(uploads, 'xmine-active-skin.png'));
    const hash = 'sha256-' + crypto.createHash('sha256').update(fs.readFileSync(active)).digest('hex');
    const client = JSON.parse(fs.readFileSync(clientFile, 'utf8'));
    client.activeSkinHash = hash;
    client.playerOwnSkinHash = hash;
    client.playerOwnSkinAccount = `${cfg.uuid || '3c892ae0-c56a-4649-b634-77a6a535eb4e'}:${cfg.username || 'Player'}`;
    fs.writeFileSync(clientFile, JSON.stringify(client, null, 2), 'utf8');
  }
  let shared = null;
  if (fs.existsSync(serverFile)) {
    const server = JSON.parse(fs.readFileSync(serverFile, 'utf8'));
    if (enabled !== null) server.shareAccountSkinWithVanillaClients = !!enabled;
    shared = !!server.shareAccountSkinWithVanillaClients;
    fs.writeFileSync(serverFile, JSON.stringify(server, null, 2), 'utf8');
  }
  return { available: true, shared, skinCopied: !!active };
}

module.exports = {
  SKINS_DIR, CACHE_DIR, DEFAULT_SKIN,
  listSkins, getSkinPath, saveSkin, deleteSkin, applySkinToGame,
  fetchPlayerSkin, publishSkin, validSkin, resolveMySkin, syncQuickSkin, applyModeSkin
};
