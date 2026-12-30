'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const APP_DIR = path.resolve(__dirname, '..');
// Runtime data lives in %APPDATA% so OneDrive never syncs caches/config and writes never get blocked
const DATA_DIR = path.join(process.env.APPDATA || os.homedir(), 'XmIne');
const CACHE_DIR = path.join(DATA_DIR, 'cache');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const MINECRAFT_DIR = process.env.APPDATA
  ? path.join(process.env.APPDATA, '.minecraft')
  : path.join(os.homedir(), 'AppData', 'Roaming', '.minecraft');

function detectDefaultUsername() {
  try {
    const p = path.join(MINECRAFT_DIR, 'TlauncherProfiles.json');
    if (fs.existsSync(p)) {
      const accounts = Object.values(JSON.parse(fs.readFileSync(p, 'utf8')).accounts || {});
      if (accounts.length && accounts[0].username) return accounts[0].username;
    }
  } catch {}
  try {
    const p = path.join(MINECRAFT_DIR, 'usercache.json');
    if (fs.existsSync(p)) {
      const arr = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (arr.length && arr[0].name) return arr[0].name;
    }
  } catch {}
  return 'Player';
}

const DEFAULT_USER = detectDefaultUsername();

const DEFAULTS = {
  theme: 'neotribal',
  accent: '#0a0a0a',
  animations: true,
  ramMB: 8192,
  selectedInstance: 'neoforge-1.21.1',
  username: DEFAULT_USER,
  javaPath: 'auto',
  windowSize: '1280x720',
  fullscreen: false,
  closeOnLaunch: false,
  autoDownloadJava: true,
  neoforgeVersion: '21.1.269',
  customZips: [],
  serverAddress: 'play.hypixel.net:25565',
  serverName: 'Hypixel Network',
  activeSkin: '',
  modeSkins: { tlauncher: '', official: '' },
  skinMode: 'tlauncher',
  officialNick: '',
  tlauncherNick: DEFAULT_USER,
  quickSkinShare: false,
  skinPublishUrl: '',
  curseforgeApiKey: '',
  launches: 0,
  playMinutes: 0
};

function ensureDirs() {
  for (const d of [DATA_DIR, CACHE_DIR, path.join(MINECRAFT_DIR, 'instances')]) {
    fs.mkdirSync(d, { recursive: true });
  }
}

function load() {
  ensureDirs();
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

function save(cfg) {
  ensureDirs();
  const merged = { ...DEFAULTS, ...cfg };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

module.exports = {
  APP_DIR, DATA_DIR, CACHE_DIR, CONFIG_PATH, MINECRAFT_DIR, DEFAULTS,
  ensureDirs, load, save
};
