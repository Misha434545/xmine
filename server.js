'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const config = require('./lib/config');
const { broadcast, addClient } = require('./lib/events');
const launcher = require('./lib/launch');
const { importInstanceZip } = require('./lib/installer');
const { getServerStatus } = require('./lib/serverStatus');
const { fetchJson } = require('./lib/download');
const { getManifest, installVanilla } = require('./lib/vanilla');
const skins = require('./lib/skins');
const { bus } = require('./lib/events');

bus.on('launched', () => {
  cfg.launches = (cfg.launches || 0) + 1;
  cfg = config.save(cfg);
  broadcast('config', cfg);
});

const HOST = '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

let cfg = config.load();

function sendJson(res, data, code = 200) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); }
  catch { return {}; }
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  const file = path.resolve(PUBLIC_DIR, '.' + rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep) && file !== path.join(PUBLIC_DIR, 'index.html')) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${HOST}`);
    const p = url.pathname;
    try {
      if (p === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        res.write(`event: snapshot\ndata: ${JSON.stringify(launcher.getState(cfg))}\n\n`);
        addClient(res);
        const keepalive = setInterval(() => { try { res.write(': ping\n\n'); } catch { clearInterval(keepalive); } }, 15000);
        req.on('close', () => clearInterval(keepalive));
        return;
      }
      if (p === '/api/state' && req.method === 'GET') return sendJson(res, launcher.getState(cfg));
      if (p === '/api/manifest' && req.method === 'GET') return sendJson(res, await getManifest());
      if (p === '/api/install-version' && req.method === 'POST') {
        const body = await readBody(req);
        const versionId = String(body.version || '').trim();
        if (!versionId) throw new Error('Оберіть версію Minecraft');
        sendJson(res, { ok: true, version: versionId });
        installVanilla(versionId, config.MINECRAFT_DIR, pr => broadcast('installProgress', { version: versionId, ...pr }))
          .then(() => {
            cfg.selectedInstance = 'version:' + versionId;
            cfg = config.save(cfg);
            broadcast('toast', { type: 'success', text: `Minecraft ${versionId} встановлено` });
            broadcast('snapshot', launcher.getState(cfg));
          })
          .catch(err => broadcast('toast', { type: 'error', text: err.message }));
        return;
      }
      if (p === '/api/servers' && req.method === 'GET') return sendJson(res, { servers: launcher.getKnownServers(cfg) });
      if (p === '/api/server/status' && req.method === 'GET') {
        const address = url.searchParams.get('address') || cfg.serverAddress;
        const force = url.searchParams.get('force') === '1';
        return sendJson(res, await getServerStatus(address, force));
      }
      if (p === '/api/config' && req.method === 'POST') {
        const body = await readBody(req);
        const allowed = Object.keys(config.DEFAULTS);
        for (const k of Object.keys(body)) if (allowed.includes(k)) cfg[k] = body[k];
        cfg = config.save(cfg);
        broadcast('config', cfg);
        return sendJson(res, { ok: true, config: cfg });
      }
      if (p === '/api/launch' && req.method === 'POST') {
        const body = await readBody(req);
        if (body.instance && body.instance !== cfg.selectedInstance) {
          cfg.selectedInstance = body.instance;
          cfg = config.save(cfg);
        }
        sendJson(res, { ok: true });
        launcher.launch(cfg).catch(err => broadcast('toast', { type: 'error', text: err.message }));
        return;
      }
      if (p === '/api/builds' && req.method === 'GET') return sendJson(res, { builds: require('./lib/builds').loadBuilds() });
      if (p === '/api/builds/create' && req.method === 'POST') {
        const body = await readBody(req);
        const B = require('./lib/builds');
        const existing = B.loadBuilds().find(b => b.name === String(body.name || '').trim());
        if (existing) throw new Error('Збірка з такою назвою вже існує');
        const build = B.createBuild(body);
        broadcast('toast', { type: 'success', text: `Збірку «${build.name}» створено` });
        broadcast('snapshot', launcher.getState(cfg));
        return sendJson(res, { ok: true, build });
      }
      if (p === '/api/builds/update' && req.method === 'POST') {
        const body = await readBody(req);
        const build = require('./lib/builds').updateBuild(body.id, body.patch || {});
        broadcast('snapshot', launcher.getState(cfg));
        return sendJson(res, { ok: true, build });
      }
      if (p === '/api/builds/delete' && req.method === 'POST') {
        const body = await readBody(req);
        const b = require('./lib/builds').deleteBuild(body.id);
        if (cfg.selectedInstance === 'build:' + b.id) {
          const rest = launcher.getInstances(cfg);
          cfg.selectedInstance = rest.length ? rest[0].id : '';
          cfg = config.save(cfg);
        }
        broadcast('snapshot', launcher.getState(cfg));
        return sendJson(res, { ok: true, name: b.name });
      }
      if (p === '/api/builds/install' && req.method === 'POST') {
        const body = await readBody(req);
        const B = require('./lib/builds');
        const build = B.loadBuilds().find(b => b.id === body.id);
        if (!build) throw new Error('Збірку не знайдено');
        sendJson(res, { ok: true });
        B.installBuild(build, cfg, pr => broadcast('buildProgress', { buildId: build.id, ...pr }))
          .then(() => {
            broadcast('toast', { type: 'success', text: `Збірку «${build.name}» встановлено` });
            broadcast('snapshot', launcher.getState(cfg));
          })
          .catch(err => broadcast('toast', { type: 'error', text: err.message }));
        return;
      }
      if (p === '/api/mods/search' && req.method === 'GET') {
        const cat = require('./lib/modCatalog');
        return sendJson(res, await cat.search(
          url.searchParams.get('q') || '',
          url.searchParams.get('mc') || '',
          url.searchParams.get('loader') || '',
          url.searchParams.get('source') || 'modrinth',
          cfg.curseforgeApiKey || '',
          Number(url.searchParams.get('limit')) || 24,
          Number(url.searchParams.get('offset')) || 0
        ));
      }
      if (p === '/api/mods/project' && req.method === 'GET') {
        const cat = require('./lib/modCatalog');
        return sendJson(res, await cat.project(
          url.searchParams.get('source') || 'modrinth',
          url.searchParams.get('id'),
          url.searchParams.get('mc') || '',
          url.searchParams.get('loader') || '',
          cfg.curseforgeApiKey || ''
        ));
      }
      if (p === '/api/mods/deps' && req.method === 'GET') {
        const cat = require('./lib/modCatalog');
        const source = url.searchParams.get('source') || 'modrinth';
        const versionId = url.searchParams.get('versionId');
        const mc = url.searchParams.get('mc') || '';
        const loader = url.searchParams.get('loader') || '';
        let ver;
        if (source === 'curseforge') {
          ver = await cat.cfFileById(versionId, cfg.curseforgeApiKey || '');
        } else {
          ver = await fetchJson(`https://api.modrinth.com/v2/version/${encodeURIComponent(versionId)}`);
        }
        const set = await cat.resolveSet(source, ver, mc, loader, cfg.curseforgeApiKey || '');
        return sendJson(res, { files: set.map(f => ({ name: f.name, fileName: f.fileName, required: f.required, size: f.size })) });
      }
      if (p === '/api/mods/add' && req.method === 'POST') {
        const body = await readBody(req);
        const B = require('./lib/builds');
        const cat = require('./lib/modCatalog');
        const build = B.loadBuilds().find(b => b.id === body.buildId);
        if (!build) throw new Error('Спочатку обери збірку');
        const source = body.source || 'modrinth';
        let ver;
        if (source === 'curseforge') {
          const cf = await cat.cfFileById(body.versionId, cfg.curseforgeApiKey || '');
          ver = { ...cf, files: cf.files };
        } else {
          ver = await fetchJson(`https://api.modrinth.com/v2/version/${encodeURIComponent(body.versionId)}`);
        }
        const file = (ver.files || []).find(f => f.primary) || (ver.files || [])[0];
        if (!file) throw new Error('Файл версії не знайдено');
        const files = await cat.resolveSet(source, ver, build.mcVersion, build.loader, cfg.curseforgeApiKey || '');
        const modsDir = path.join(build.gameDir, 'mods');
        await cat.downloadModSet(modsDir, files, pr => broadcast('modInstallProgress', { buildId: build.id, ...pr }));
        build.mods = (build.mods || []).filter(m => !(m.source === source && m.versionId === body.versionId));
        build.mods.push({ source, projectId: body.projectId, versionId: body.versionId, name: body.name || file.filename, fileName: file.filename, downloadUrl: file.url, dependencies: files.filter(f => f.required).map(f => ({ name: f.fileName, versionId: f.versionId })) });
        B.saveBuilds(B.loadBuilds().map(b => b.id === build.id ? build : b));
        broadcast('snapshot', launcher.getState(cfg));
        return sendJson(res, { ok: true, installed: files.length, dependencies: files.filter(f => f.required).length });
      }
      if (p === '/api/mods/remove' && req.method === 'POST') {
        const body = await readBody(req);
        const B = require('./lib/builds');
        const build = B.loadBuilds().find(b => b.id === body.buildId);
        if (!build) throw new Error('Збірку не знайдено');
        build.mods = (build.mods || []).filter(m => m.versionId !== body.versionId);
        B.saveBuilds(B.loadBuilds().map(b => b.id === build.id ? build : b));
        if (body.file) {
          const f = path.join(build.gameDir, 'mods', path.basename(body.file));
          fs.rmSync(f, { force: true });
        }
        broadcast('snapshot', launcher.getState(cfg));
        return sendJson(res, { ok: true });
      }
      if (p === '/api/stop' && req.method === 'POST') return sendJson(res, await launcher.stop());
      if (p === '/api/mods' && req.method === 'GET') {
        return sendJson(res, { mods: launcher.listMods(url.searchParams.get('instance') || cfg.selectedInstance, cfg) });
      }
      if (p === '/api/mods/toggle' && req.method === 'POST') {
        const body = await readBody(req);
        return sendJson(res, { ok: true, ...launcher.toggleMod(body.instance || cfg.selectedInstance, body.file, cfg) });
      }
      if (p === '/api/import' && req.method === 'POST') {
        const body = await readBody(req);
        const zipPath = body.zipPath;
        if (!zipPath || !fs.existsSync(zipPath)) throw new Error('Архів не знайдено');
        const name = path.basename(zipPath, '.zip');
        const instanceId = /neoforge/i.test(name) ? 'neoforge-1.21.1' : 'zip:' + name;
        const dest = instanceId === 'neoforge-1.21.1'
          ? path.join(config.MINECRAFT_DIR, 'instances', 'NeoForge 1.21.1')
          : path.join(config.MINECRAFT_DIR, 'instances', name);
        broadcast('state', launcher.getState(cfg));
        importInstanceZip(zipPath, dest, pr => broadcast('importProgress', { ...pr, instanceId })).then(() => {
          if (!cfg.customZips.includes(zipPath)) { cfg.customZips.push(zipPath); cfg = config.save(cfg); }
          broadcast('toast', { type: 'success', text: `Інстанс «${name}» імпортовано` });
          broadcast('snapshot', launcher.getState(cfg));
        }).catch(err => broadcast('toast', { type: 'error', text: err.message }));
        return sendJson(res, { ok: true, instanceId });
      }
      if (p.startsWith('/api/skin/file/') && req.method === 'GET') {
        const f = decodeURIComponent(p.slice('/api/skin/file/'.length));
        const file = skins.getSkinPath(f);
        if (!file) return sendJson(res, { error: 'Not found' }, 404);
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' });
        return fs.createReadStream(file).pipe(res);
      }
      if (p.startsWith('/api/skin-cache/') && req.method === 'GET') {
        const f = path.basename(decodeURIComponent(p.slice('/api/skin-cache/'.length)));
        const file = path.join(skins.CACHE_DIR, f);
        if (!fs.existsSync(file)) return sendJson(res, { error: 'Not found' }, 404);
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
        return fs.createReadStream(file).pipe(res);
      }
      if (p === '/api/profile' && req.method === 'GET') {
        return sendJson(res, {
          config: cfg,
          account: launcher.getState(cfg).account,
          skins: skins.listSkins(),
          activeSkinUrl: cfg.activeSkin ? `/api/skin/file/${encodeURIComponent(cfg.activeSkin)}` : skins.DEFAULT_SKIN,
          mySkin: await skins.resolveMySkin(cfg),
          modeSkinUrls: {
            tlauncher: cfg.modeSkins && cfg.modeSkins.tlauncher ? `/api/skin/file/${encodeURIComponent(cfg.modeSkins.tlauncher)}` : null,
            official: cfg.modeSkins && cfg.modeSkins.official ? `/api/skin/file/${encodeURIComponent(cfg.modeSkins.official)}` : null,
            solo: cfg.activeSkin ? `/api/skin/file/${encodeURIComponent(cfg.activeSkin)}` : null
          },
          quickSkin: skins.syncQuickSkin(cfg)
        });
      }
      if (p === '/api/skins/upload' && req.method === 'POST') {
        const body = await readBody(req);
        const entry = skins.saveSkin(body.filename, body.dataBase64);
        const slot = ['solo', 'tlauncher', 'official'].includes(body.slot) ? body.slot : 'solo';
        if (slot === 'solo') cfg.activeSkin = entry.file;
        else { cfg.modeSkins = cfg.modeSkins || {}; cfg.modeSkins[slot] = entry.file; }
        cfg = config.save(cfg);
        skins.applySkinToGame(entry.file, cfg.username);
        skins.syncQuickSkin(cfg, null, true);
        broadcast('config', cfg);
        return sendJson(res, { ok: true, skin: entry, skins: skins.listSkins() });
      }
      if (p === '/api/skins/assign' && req.method === 'POST') {
        const body = await readBody(req);
        const slot = body.slot;
        if (!['solo', 'tlauncher', 'official'].includes(slot)) throw new Error('Невідомий слот скіна');
        const file = body.file || '';
        if (file && !skins.getSkinPath(file)) throw new Error('Скін не знайдено');
        cfg.modeSkins = cfg.modeSkins || { tlauncher: '', official: '' };
        if (slot === 'solo') cfg.activeSkin = file;
        else cfg.modeSkins[slot] = file;
        cfg = config.save(cfg);
        const mySkin = await skins.resolveMySkin(cfg);
        await skins.applyModeSkin(cfg, mySkin);
        broadcast('config', cfg);
        return sendJson(res, { ok: true, config: cfg, mySkin });
      }
      if (p === '/api/skins/select' && req.method === 'POST') {
        const body = await readBody(req);
        if (body.file && !skins.getSkinPath(body.file)) throw new Error('Скін не знайдено');
        cfg.activeSkin = body.file || '';
        cfg = config.save(cfg);
        skins.applySkinToGame(cfg.activeSkin, cfg.username);
        skins.syncQuickSkin(cfg, null, true);
        broadcast('config', cfg);
        return sendJson(res, { ok: true, config: cfg });
      }
      if (p === '/api/skins/delete' && req.method === 'POST') {
        const body = await readBody(req);
        skins.deleteSkin(body.file);
        if (cfg.activeSkin === body.file) {
          cfg.activeSkin = '';
          cfg = config.save(cfg);
          skins.applySkinToGame('', cfg.username);
        }
        return sendJson(res, { ok: true, skins: skins.listSkins(), config: cfg });
      }
      if (p === '/api/skins/mode' && req.method === 'POST') {
        const body = await readBody(req);
        if (!['tlauncher', 'official', 'solo'].includes(body.mode)) throw new Error('Невідомий режим скінів');
        cfg.skinMode = body.mode;
        cfg = config.save(cfg);
        const mySkin = await skins.resolveMySkin(cfg);
        await skins.applyModeSkin(cfg, mySkin);
        broadcast('config', cfg);
        return sendJson(res, { ok: true, config: cfg, mySkin });
      }
      if (p === '/api/skins/identity' && req.method === 'POST') {
        const body = await readBody(req);
        if (typeof body.officialNick === 'string') cfg.officialNick = body.officialNick.trim();
        if (typeof body.tlauncherNick === 'string') cfg.tlauncherNick = body.tlauncherNick.trim();
        cfg = config.save(cfg);
        const mySkin = await skins.resolveMySkin(cfg);
        await skins.applyModeSkin(cfg, mySkin);
        broadcast('config', cfg);
        return sendJson(res, { ok: true, config: cfg, mySkin });
      }
      if (p === '/api/skins/quickskin' && req.method === 'POST') {
        const body = await readBody(req);
        const result = skins.syncQuickSkin(cfg, !!body.enabled, true);
        if (result.available) {
          cfg.quickSkinShare = !!body.enabled;
          cfg = config.save(cfg);
        }
        return sendJson(res, { ok: result.available, ...result });
      }
      if (p === '/api/skins/player' && req.method === 'GET') {
        const nick = url.searchParams.get('nick');
        const mode = url.searchParams.get('mode') || cfg.skinMode;
        return sendJson(res, await skins.fetchPlayerSkin(nick, mode));
      }
      if (p === '/api/skins/publish' && req.method === 'POST') {
        const body = await readBody(req);
        const target = body.url || cfg.skinPublishUrl;
        const result = await skins.publishSkin(target, cfg.activeSkin);
        return sendJson(res, result);
      }
      if (p === '/api/delete' && req.method === 'POST') {
        const body = await readBody(req);
        const info = launcher.deleteInstance(body.instance, cfg);
        if (cfg.selectedInstance === body.instance) {
          const rest = launcher.getInstances(cfg);
          cfg.selectedInstance = rest.length ? rest[0].id : '';
          cfg = config.save(cfg);
        }
        broadcast('toast', { type: 'success', text: `Видалено «${info.name}»` });
        broadcast('snapshot', launcher.getState(cfg));
        return sendJson(res, { ok: true, ...info });
      }
      if (p.startsWith('/api/')) return sendJson(res, { error: 'Not found' }, 404);
      return serveStatic(req, res, p);
    } catch (err) {
      sendJson(res, { error: err.message }, 500);
    }
  });
}

function startServer(port = Number(process.env.XMINE_PORT) || 28765) {
  return new Promise(resolve => {
    const server = createServer();
    server.listen(port, HOST, () => {
      const actual = server.address().port;
      console.log(`XmIne: http://${HOST}:${actual}`);
      resolve({ server, port: actual });
    });
  });
}

if (require.main === module) startServer();

module.exports = { startServer, createServer };
