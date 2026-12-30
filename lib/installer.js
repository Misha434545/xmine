'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { fetchJson, downloadFile } = require('./download');
const { CACHE_DIR } = require('./config');
const { findJava } = require('./java');

const NEOFORGE_METADATA = 'https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml';

async function latestNeoForge1211() {
  const res = await fetch(NEOFORGE_METADATA, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('Не вдалося отримати список версій NeoForge');
  const xml = await res.text();
  const versions = [...xml.matchAll(/<version>(21\.1\.\d+)<\/version>/g)].map(m => m[1]);
  return versions.length ? versions[versions.length - 1] : null;
}

function runProcess(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true, ...opts });
    let out = '';
    const onData = d => {
      const s = d.toString();
      out += s;
      if (opts.onLine) for (const line of s.split(/\r?\n/)) if (line.trim()) opts.onLine(line.trim());
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(out) : reject(new Error(`${path.basename(cmd)} завершився з кодом ${code}\n${out.slice(-1200)}`)));
  });
}

async function installNeoForge(minecraftDir, preferredVersion, onProgress = () => {}, javaOverride = null) {
  let nfVersion = preferredVersion;
  if (!nfVersion || nfVersion === 'latest') {
    nfVersion = await latestNeoForge1211();
  }
  if (!nfVersion) throw new Error('Не знайдено версію NeoForge 1.21.1');
  const versionId = `neoforge-${nfVersion}`;
  const jsonPath = path.join(minecraftDir, 'versions', versionId, `${versionId}.json`);
  if (fs.existsSync(jsonPath)) {
    onProgress({ stage: `NeoForge ${nfVersion} вже встановлено`, progress: 100 });
    return versionId;
  }
  const installerUrl = `https://maven.neoforged.net/releases/net/neoforged/neoforge/${nfVersion}/neoforge-${nfVersion}-installer.jar`;
  const installerJar = path.join(CACHE_DIR, `neoforge-${nfVersion}-installer.jar`);
  await downloadFile(installerUrl, installerJar, {
    timeout: 300000,
    onProgress: (pct, got, total) => onProgress({
      stage: `Завантаження інсталера NeoForge ${nfVersion}`,
      progress: Math.round(pct * 0.35),
      detail: total ? `${(got / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} МБ` : ''
    })
  });
  const java = javaOverride || findJava(21) || findJava(17) || findJava(11);
  if (!java) throw new Error('Не знайдено Java для запуску інсталера NeoForge');
  onProgress({ stage: `Встановлення NeoForge ${nfVersion} та vanilla 1.21.1`, progress: 40 });
  await runProcess(java, ['-jar', installerJar, '--installClient', minecraftDir], {
    cwd: CACHE_DIR,
    onLine: line => onProgress({ stage: `Встановлення NeoForge ${nfVersion}`, progress: 55, detail: line.slice(-140) })
  });
  if (!fs.existsSync(jsonPath)) {
    throw new Error('Інсталер завершився, але опис версії NeoForge не знайдено');
  }
  onProgress({ stage: `NeoForge ${nfVersion} встановлено`, progress: 100 });
  return versionId;
}

async function importInstanceZip(zipPath, destDir, onProgress = () => {}) {
  if (!fs.existsSync(zipPath)) throw new Error(`Архів не знайдено: ${zipPath}`);
  fs.mkdirSync(destDir, { recursive: true });
  onProgress({ stage: 'Підрахунок файлів архіву', progress: 2 });
  const list = await runProcess('tar.exe', ['-tf', zipPath], { cwd: CACHE_DIR });
  const total = list.split(/\r?\n/).filter(Boolean).length || 1;
  let processed = 0;
  onProgress({ stage: 'Розпакування інстансу', progress: 5, detail: `0 / ${total}` });
  await runProcess('tar.exe', ['-xf', zipPath, '-C', destDir, '--strip-components', '1', '-v'], {
    cwd: CACHE_DIR,
    onLine: () => {
      processed++;
      const pct = 5 + Math.round(processed / total * 94);
      if (processed % 10 === 0 || processed === total) {
        onProgress({ stage: 'Розпакування інстансу', progress: Math.min(99, pct), detail: `${processed} / ${total}` });
      }
    }
  });
  onProgress({ stage: 'Інстанс готовий', progress: 100 });
  return destDir;
}

module.exports = { installNeoForge, importInstanceZip, latestNeoForge1211, runProcess };
