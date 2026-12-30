'use strict';
const fs = require('fs');
const path = require('path');
const { fetchJson, downloadFile } = require('./download');
const { resolveVersionChain, prepareLibraries, prepareAssets } = require('./version');
const { ensureJava21 } = require('./java');

const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
let busy = false;

async function getManifest() {
  const data = await fetchJson(MANIFEST_URL);
  const list = (data.versions || []).map(v => ({
    id: v.id, type: v.type, time: v.time, url: v.url
  }));
  return {
    latest: data.latest,
    versions: list,
    releases: list.filter(v => v.type === 'release').slice(0, 60)
  };
}

async function installVanilla(versionId, minecraftDir, onProgress = () => {}) {
  if (busy) throw new Error('Інша версія вже встановлюється');
  busy = true;
  try {
    const manifest = await getManifest();
    const entry = manifest.versions.find(v => v.id === versionId);
    if (!entry) throw new Error(`Версію ${versionId} не знайдено в офіційному списку Mojang`);

    const versionDir = path.join(minecraftDir, 'versions', versionId);
    const jsonPath = path.join(versionDir, `${versionId}.json`);
    const jarPath = path.join(versionDir, `${versionId}.jar`);
    fs.mkdirSync(versionDir, { recursive: true });

    onProgress({ stage: `Завантаження опису ${versionId}`, progress: 5 });
    const meta = await fetchJson(entry.url);
    fs.writeFileSync(jsonPath, JSON.stringify(meta, null, 2), 'utf8');
    if (meta.assetIndex && !fs.existsSync(path.join(minecraftDir, 'assets', 'indexes', `${meta.assetIndex.id}.json`))) {
      await downloadFile(meta.assetIndex.url, path.join(minecraftDir, 'assets', 'indexes', `${meta.assetIndex.id}.json`), {
        sha1: meta.assetIndex.sha1
      });
    }

    if (meta.downloads && meta.downloads.client && meta.downloads.client.url) {
      onProgress({ stage: `Завантаження клієнта ${versionId}`, progress: 10 });
      await downloadFile(meta.downloads.client.url, jarPath, { sha1: meta.downloads.client.sha1 });
    }

    onProgress({ stage: 'Завантаження бібліотек', progress: 18 });
    const version = resolveVersionChain(versionId, minecraftDir);
    await prepareLibraries(version, minecraftDir, versionDir, p => {
      onProgress({ stage: 'Завантаження бібліотек', progress: 18 + Math.round(p.progress * 0.42), detail: p.detail });
    });
    onProgress({ stage: 'Завантаження асетів', progress: 62 });
    await prepareAssets(version, minecraftDir, p => {
      onProgress({ stage: 'Завантаження асетів', progress: 62 + Math.round(p.progress * 0.36), detail: p.detail });
    });

    const requiredJava = (version.javaVersion && version.javaVersion.majorVersion) || (/1\.(2\d|1[89])/.test(versionId) ? 21 : 17);
    if (requiredJava >= 21) await ensureJava21(p => onProgress({ stage: p.stage, progress: p.progress ?? 98, detail: p.detail }));
    onProgress({ stage: `Minecraft ${versionId} готовий`, progress: 100 });
    return { id: versionId, javaMajor: requiredJava };
  } finally {
    busy = false;
  }
}

module.exports = { getManifest, installVanilla };
