'use strict';
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { downloadFile } = require('./download');
const { MINECRAFT_DIR, CACHE_DIR } = require('./config');

const JAVA21_DIR = path.join(MINECRAFT_DIR, 'runtime', 'java-runtime-21');
const ADOPTIUM_URL = 'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse';

function javaMajor(javaExe) {
  // javaw.exe is a GUI-subsystem binary and never prints -version; probe java.exe instead.
  // Java writes -version to stderr with exit code 0, so combine both streams.
  const probe = javaExe.replace(/javaw\.exe$/i, 'java.exe');
  const res = spawnSync(probe, ['-version'], { encoding: 'utf8', timeout: 8000, windowsHide: true });
  const text = (res.stdout || '') + '\n' + (res.stderr || '');
  const m = text.match(/version\s+"(\d+)(?:\.(\d+))?/);
  return m ? Number(m[1]) : 0;
}

function candidateJavas() {
  const list = [];
  const push = p => { if (p && fs.existsSync(p) && !list.includes(p)) list.push(p); };

  // Local runtime folders first (managed by launcher / TLauncher)
  const rtRoot = path.join(MINECRAFT_DIR, 'runtime');
  if (fs.existsSync(rtRoot)) {
    for (const d of fs.readdirSync(rtRoot)) {
      push(path.join(rtRoot, d, 'windows', d, 'bin', 'javaw.exe'));
      push(path.join(rtRoot, d, 'bin', 'javaw.exe'));
    }
  }
  push(path.join(JAVA21_DIR, 'bin', 'javaw.exe'));

  const roots = [
    'C:\\Program Files\\Java',
    'C:\\Program Files\\Eclipse Adoptium',
    'C:\\Program Files\\Microsoft',
    'C:\\Program Files\\BellSoft',
    'C:\\Program Files\\Amazon Corretto',
    'C:\\Program Files (x86)\\Java',
    'F:\\Java',
    'G:\\Java'
  ];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const d of fs.readdirSync(root)) {
      if (!/jdk|jre|java|temurin|zulu/i.test(d)) continue;
      push(path.join(root, d, 'bin', 'javaw.exe'));
    }
  }
  push('C:\\Program Files\\Common Files\\Oracle\\Java\\javapath\\javaw.exe');
  return list;
}

function findJava(requiredMajor = 21, customPath = 'auto') {
  if (customPath && customPath !== 'auto') {
    let p = customPath;
    try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'bin', 'javaw.exe'); } catch {}
    if (fs.existsSync(p)) return p;
  }
  const candidates = candidateJavas();
  let best = null;
  let bestMajor = 0;
  for (const p of candidates) {
    const major = javaMajor(p);
    if (major >= requiredMajor) {
      if (!best || major < bestMajor) { best = p; bestMajor = major; }
    }
  }
  return best;
}

function extractZip(zip, dest) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(dest, { recursive: true });
    const child = spawn('tar.exe', ['-xf', zip, '-C', dest], { windowsHide: true });
    let err = '';
    child.stderr.on('data', d => { err += d.toString(); });
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`Розпакування Java не вдалося: ${err || code}`)));
  });
}

let java21Promise = null;

async function doEnsureJava21(onProgress) {
  const found = findJava(21);
  if (found) return found;
  const javaw = path.join(JAVA21_DIR, 'bin', 'javaw.exe');
  if (fs.existsSync(javaw)) return javaw;

  onProgress({ stage: 'Завантаження Java 21 (Microsoft / Temurin)', progress: 0 });
  const zip = path.join(CACHE_DIR, 'openjdk-21-windows-x64.zip');
  const tmp = path.join(CACHE_DIR, 'jdk21-extract');
  fs.rmSync(tmp, { recursive: true, force: true });
  await downloadFile(ADOPTIUM_URL, zip, {
    timeout: 600000,
    onProgress: (pct, got, total) => onProgress({
      stage: 'Завантаження Java 21',
      progress: Math.round(pct),
      detail: total ? `${(got / 1048576).toFixed(0)} / ${(total / 1048576).toFixed(0)} МБ` : ''
    })
  });
  onProgress({ stage: 'Розпакування Java 21', progress: 97 });
  await extractZip(zip, tmp);
  const entries = fs.readdirSync(tmp);
  const jdkDir = entries.find(e => /^jdk-21/i.test(e)) || entries[0];
  const src = path.join(tmp, jdkDir);
  fs.mkdirSync(path.dirname(JAVA21_DIR), { recursive: true });
  fs.rmSync(JAVA21_DIR, { recursive: true, force: true });
  fs.renameSync(src, JAVA21_DIR);
  fs.rmSync(tmp, { recursive: true, force: true });
  onProgress({ stage: 'Java 21 готова', progress: 100 });
  return javaw;
}

async function ensureJava21(onProgress = () => {}) {
  if (java21Promise) return java21Promise;
  java21Promise = doEnsureJava21(onProgress).finally(() => { java21Promise = null; });
  return java21Promise;
}

module.exports = { javaMajor, findJava, ensureJava21, candidateJavas, JAVA21_DIR };
