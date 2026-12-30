'use strict';
const fs = require('fs');
const path = require('path');
const { fetchJson, downloadFile } = require('./download');

const MODRINTH = 'https://api.modrinth.com/v2';
const CURSEFORGE = 'https://api.curseforge.com/v1';
const CF_LOADER = { forge: 1, fabric: 4, neoforge: 6 };

async function mrGet(endpoint) {
  return fetchJson(MODRINTH + endpoint);
}

async function cfGet(endpoint, apiKey) {
  if (!apiKey) throw new Error('Для CurseForge потрібен безкоштовний API-ключ (console.curseforge.com) — додай його в Налаштуваннях');
  const res = await fetch(CURSEFORGE + endpoint, {
    headers: { 'x-api-key': apiKey, 'User-Agent': 'XmIne/1.0' },
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`CurseForge HTTP ${res.status}`);
  return res.json();
}

/* =================== MODRINTH =================== */
async function searchModrinth(query, mcVersion, loader, limit = 30, offset = 0) {
  const filters = [];
  if (mcVersion) filters.push(`game_versions="${mcVersion}"`);
  if (loader) filters.push(`categories="${loader}"`);
  const params = new URLSearchParams({
    query: query || '',
    limit: String(limit),
    offset: String(offset),
    index: query ? 'relevance' : 'downloads'
  });
  const qs = params.toString() + (filters.length ? '&filters=' + encodeURIComponent(filters.join(' AND ')) : '');
  const data = await mrGet(`/search?${qs}`);
  return {
    source: 'modrinth',
    total: data.total_hits || 0,
    hits: (data.hits || []).map(h => ({
      id: h.project_id,
      slug: h.slug,
      title: h.title,
      summary: h.description,
      icon: h.icon_url,
      downloads: h.downloads,
      categories: h.categories || [],
      versions: h.game_versions || [],
      loaders: h.supported_loaders || [],
      source: 'modrinth'
    }))
  };
}

async function getModrinthProject(id) {
  const p = await mrGet(`/project/${encodeURIComponent(id)}`);
  return {
    source: 'modrinth', id: p.id, title: p.title, summary: p.description, body: p.body || '',
    icon: p.icon_url, gallery: (p.gallery || []).map(g => ({ url: g.url, title: g.title || '', description: g.description || '' })),
    downloads: p.downloads, categories: p.categories || [], versions: p.game_versions || [],
    loaders: p.supported_loaders || [], clientSide: p.client_side, serverSide: p.server_side,
    url: `https://modrinth.com/mod/${p.slug || p.id}`
  };
}

async function getModrinthVersions(projectId, mcVersion, loader) {
  const filters = [];
  if (loader) filters.push(JSON.stringify([loader]));
  if (mcVersion) filters.push(JSON.stringify([mcVersion]));
  let data = await mrGet(`/project/${encodeURIComponent(projectId)}/version${filters.length ? '?' + filters.map((f, i) => (i === 0 ? 'loaders=' : 'game_versions=') + encodeURIComponent(f)).join('&') : ''}`);
  if (!data.length && mcVersion) {
    // Fallback: versions for any MC version of this loader
    data = await mrGet(`/project/${encodeURIComponent(projectId)}/version?loaders=${encodeURIComponent(JSON.stringify([loader]))}`);
  }
  return data.map(v => ({
    id: v.id,
    name: v.name || v.version_number,
    versionNumber: v.version_number,
    gameVersions: v.game_versions || [],
    loaders: v.loaders || [],
    date: v.date_published,
    primaryFile: (v.files || []).find(f => f.primary) || (v.files || [])[0],
    dependencies: v.dependencies || []
  })).filter(v => v.primaryFile);
}

async function mrVersionById(versionId) {
  return mrGet(`/version/${encodeURIComponent(versionId)}`);
}

async function resolveModrinthSet(version, mcVersion, loader, onLog = () => {}) {
  const result = [];
  const visited = new Set();
  async function walk(v, required, depth) {
    if (!v || depth > 4) return;
    const key = v.id || v.version_number;
    if (visited.has(key)) return;
    visited.add(key);
    const file = (v.files || []).find(f => f.primary) || (v.files || [])[0];
    if (file) {
      result.push({
        projectId: v.project_id,
        versionId: v.id,
        name: v.name || v.version_number,
        fileName: file.filename,
        url: file.url,
        required,
        size: file.size
      });
      onLog(`  ${required ? '[залежність]' : '[мод]'} ${file.filename}`);
    }
    for (const dep of v.dependencies || []) {
      if (dep.dependency_type !== 'required') continue;
      let depVer = null;
      if (dep.version_id) {
        try { depVer = await mrVersionById(dep.version_id); } catch {}
      }
      if (!depVer && dep.project_id) {
        try {
          const list = await getModrinthVersions(dep.project_id, mcVersion, loader);
          depVer = list.length ? await mrVersionById(list[0].id) : null;
        } catch {}
      }
      if (depVer) await walk(depVer, true, depth + 1);
      else onLog(`  [!] не вдалося знайти обов'язкову залежність ${dep.project_id || dep.version_id}`);
    }
  }
  await walk(version, false, 0);
  return result;
}

/* =================== CURSEFORGE =================== */
async function searchCurseForge(query, mcVersion, loader, apiKey, limit = 25) {
  const params = new URLSearchParams({ gameId: '432', pageSize: String(limit), sortField: '2', sortOrder: 'desc' });
  if (query) params.set('search', query);
  if (mcVersion) params.set('gameVersion', mcVersion);
  if (loader && CF_LOADER[loader]) params.set('modLoaderType', String(CF_LOADER[loader]));
  const d = await cfGet(`/mods/search?${params}`, apiKey);
  return {
    source: 'curseforge', total: d.pagination ? d.pagination.totalCount : 0,
    hits: (d.data || []).map(m => ({
      id: String(m.id), title: m.name, summary: m.summary, icon: m.logo && m.logo.url,
      downloads: m.downloadCount, categories: (m.categories || []).map(c => c.name),
      versions: m.gameVersions || [], loaders: [], source: 'curseforge'
    }))
  };
}

async function getCurseForgeProject(id, apiKey) {
  const d = await cfGet(`/mods/${encodeURIComponent(id)}`, apiKey);
  const m = d.data || {};
  return {
    source: 'curseforge', id: String(m.id), title: m.name, summary: m.summary,
    body: m.description || '', icon: m.logo && m.logo.url,
    gallery: (m.screenshots || []).map(s => ({ url: s.url, title: s.title || '', description: s.description || '' })),
    downloads: m.downloadCount, categories: (m.categories || []).map(c => c.name),
    versions: m.gameVersions || [], url: m.links && m.links.websiteUrl
  };
}

async function getCurseForgeVersions(id, mcVersion, loader, apiKey) {
  const params = new URLSearchParams({ pageSize: '25' });
  if (mcVersion) params.set('gameVersion', mcVersion);
  if (loader && CF_LOADER[loader]) params.set('modLoaderType', String(CF_LOADER[loader]));
  const d = await cfGet(`/mods/${encodeURIComponent(id)}/files?${params}`, apiKey);
  return (d.data || []).map(f => ({
    id: String(f.id), name: f.displayName || f.fileName, versionNumber: f.fileName,
    gameVersions: f.gameVersions || [], loaders: f.modLoaders || [],
    primaryFile: f.downloadUrl ? { filename: f.fileName, url: f.downloadUrl, size: f.fileLength } : null,
    dependencies: (f.dependencies || []).filter(x => x.type === 0).map(x => ({ project_id: String(x.modId), dependency_type: 'required' }))
  })).filter(v => v.primaryFile);
}

async function cfFileById(fileId, key) {
  const d = await cfGet(`/files/${encodeURIComponent(fileId)}`, key);
  const f = d.data || {};
  return {
    id: String(f.id), project_id: String(f.modId), name: f.displayName || f.fileName,
    files: f.downloadUrl ? [{ filename: f.fileName, url: f.downloadUrl, primary: true, size: f.fileLength }] : [],
    dependencies: (f.dependencies || []).filter(x => x.type === 0).map(x => ({ project_id: String(x.modId), dependency_type: 'required' }))
  };
}

async function resolveCurseForgeSet(file, mcVersion, loader, apiKey, onLog = () => {}) {
  const result = [];
  const visited = new Set();
  async function walk(f, required, depth) {
    if (!f || depth > 4) return;
    if (visited.has(f.id)) return;
    visited.add(f.id);
    const fileObj = (f.files || []).find(x => x.primary) || (f.files || [])[0];
    if (fileObj && fileObj.url) {
      result.push({ projectId: f.project_id, versionId: f.id, name: f.name, fileName: fileObj.filename, url: fileObj.url, required, size: fileObj.size });
      onLog(`  ${required ? '[залежність]' : '[мод]'} ${fileObj.filename}`);
    }
    for (const dep of f.dependencies || []) {
      if (!dep.project_id) continue;
      try {
        const list = await getCurseForgeVersions(dep.project_id, mcVersion, loader, apiKey);
        if (list.length) await walk(await cfFileById(list[0].id, apiKey), true, depth + 1);
      } catch (err) { onLog(`  [!] залежність ${dep.project_id}: ${err.message}`); }
    }
  }
  await walk(file, false, 0);
  return result;
}

/* ================ UNIFIED API ================ */
async function search(query, mcVersion, loader, source = 'modrinth', apiKey = '', limit = 30, offset = 0) {
  if (source === 'curseforge') return searchCurseForge(query, mcVersion, loader, apiKey, limit);
  return searchModrinth(query, mcVersion, loader, limit, offset);
}

async function project(source, id, mcVersion, loader, apiKey = '') {
  if (source === 'curseforge') {
    const info = await getCurseForgeProject(id, apiKey);
    info.versionsList = await getCurseForgeVersions(id, mcVersion, loader, apiKey);
    return info;
  }
  const info = await getModrinthProject(id);
  info.versionsList = await getModrinthVersions(id, mcVersion, loader);
  return info;
}

async function resolveSet(source, version, mcVersion, loader, apiKey = '', onLog = () => {}) {
  if (source === 'curseforge') return resolveCurseForgeSet(version, mcVersion, loader, apiKey, onLog);
  return resolveModrinthSet(version, mcVersion, loader, onLog);
}

async function downloadModSet(modsDir, files, onProgress = () => {}) {
  fs.mkdirSync(modsDir, { recursive: true });
  let done = 0;
  for (const f of files) {
    const dest = path.join(modsDir, path.basename(f.fileName));
    await downloadFile(f.url, dest, { sha1: null, timeout: 180000 });
    done++;
    onProgress({ progress: Math.round(done / (files.length || 1) * 100), detail: `${done} / ${files.length}` });
  }
  return files.length;
}

module.exports = {
  search, project, resolveSet, downloadModSet,
  searchModrinth, getModrinthProject, getModrinthVersions,
  searchCurseForge, getCurseForgeProject, getCurseForgeVersions, cfFileById,
  CF_LOADER
};
