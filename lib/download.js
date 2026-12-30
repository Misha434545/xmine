'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const LIBRARY_MIRRORS = [
  'https://libraries.minecraft.net/',
  'https://maven.neoforged.net/releases/',
  'https://maven.fabricmc.net/'
];

async function fetchJson(url, retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'XmIne/1.0' }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} для ${url}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await new Promise(r => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastErr;
}

async function downloadFile(url, dest, opts = {}) {
  const { onProgress, sha1, timeout = 90000, retries = 3 } = opts;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (fs.existsSync(dest)) {
    if (sha1) {
      const actual = hashFile(dest, 'sha1');
      if (actual.toLowerCase() === sha1.toLowerCase()) return dest;
    } else if (fs.statSync(dest).size > 0) {
      return dest;
    }
  }
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt++) {
    const part = dest + '.part';
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'XmIne/1.0' },
        signal: AbortSignal.timeout(timeout)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
      const total = Number(res.headers.get('content-length')) || 0;
      let received = 0;
      let lastProgress = -1;
      let lastTime = 0;
      const nodeStream = Readable.fromWeb(res.body);
      nodeStream.on('data', chunk => {
        received += chunk.length;
        if (onProgress) {
          const pct = total ? Math.min(100, received / total * 100) : 0;
          const now = Date.now();
          if (pct - lastProgress >= 1 || now - lastTime > 400) {
            lastProgress = pct;
            lastTime = now;
            onProgress(pct, received, total);
          }
        }
      });
      await pipeline(nodeStream, fs.createWriteStream(part));
      if (sha1) {
        const actual = hashFile(part, 'sha1');
        if (actual.toLowerCase() !== sha1.toLowerCase()) {
          fs.rmSync(part, { force: true });
          throw new Error(`Контрольна сума не збіглася: ${path.basename(dest)}`);
        }
      }
      fs.renameSync(part, dest);
      return dest;
    } catch (err) {
      lastErr = err;
      fs.rmSync(part, { force: true });
      await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function hashFile(file, algo = 'sha1') {
  const h = crypto.createHash(algo);
  h.update(fs.readFileSync(file));
  return h.digest('hex');
}

function mavenToPath(coords) {
  const [group, artifact, version, classifier] = coords.split(':');
  if (!group || !artifact || !version) return null;
  const file = `${artifact}-${version}${classifier ? '-' + classifier : ''}.jar`;
  return { rel: `${group.replace(/\./g, '/')}/${artifact}/${version}/${file}`, file };
}

async function downloadLibrary(lib, librariesDir, onProgress) {
  const artifact = lib.downloads && lib.downloads.artifact;
  const coords = mavenToPath(lib.name || (artifact && artifact.path && artifact.path.replace(/\.jar$/, '')));
  if (!coords) return null;
  const dest = path.join(librariesDir, coords.rel);
  if (fs.existsSync(dest)) {
    if (!artifact || !artifact.sha1 || hashFile(dest) === artifact.sha1) return dest;
  }
  const urls = [];
  if (artifact && artifact.url) urls.push(artifact.url);
  const baseRel = coords.rel.replace(/-[^-]+\.jar$/, '');
  // Build maven-style fallback from artifact path
  for (const mirror of LIBRARY_MIRRORS) {
    const candidate = artifact && artifact.path
      ? mirror + artifact.path
      : mirror + coords.rel;
    if (!urls.includes(candidate)) urls.push(candidate);
  }
  if (artifact && artifact.path) {
    for (const mirror of LIBRARY_MIRRORS) {
      const candidate = mirror + artifact.path;
      if (!urls.includes(candidate)) urls.push(candidate);
    }
  }
  void baseRel;
  let lastErr;
  for (const url of urls) {
    try {
      return await downloadFile(url, dest, { sha1: artifact && artifact.sha1, onProgress });
    } catch (err) { lastErr = err; }
  }
  // Non-critical optional libraries (e.g. OS-specific) can be skipped
  if (lib.downloads && lib.downloads.artifact && lib.downloads.artifact.url) throw lastErr;
  return null;
}

module.exports = { fetchJson, downloadFile, hashFile, mavenToPath, downloadLibrary, LIBRARY_MIRRORS };
