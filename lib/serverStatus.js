'use strict';
const net = require('net');
const dns = require('dns').promises;
const fs = require('fs');
const zlib = require('zlib');

function writeVarInt(value) {
  const out = [];
  let v = value >>> 0;
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v) byte |= 0x80;
    out.push(byte);
  } while (v);
  return Buffer.from(out);
}

function readVarInt(buf, offset) {
  let result = 0, shift = 0, size = 0;
  while (true) {
    if (offset + size >= buf.length || size > 5) throw new Error('Некоректна VarInt');
    const byte = buf[offset + size++];
    result |= (byte & 0x7f) << shift;
    if (!(byte & 0x80)) break;
    shift += 7;
  }
  return { value: result, size };
}

function mcString(str) {
  const b = Buffer.from(str, 'utf8');
  return Buffer.concat([writeVarInt(b.length), b]);
}

async function resolveAddress(address) {
  const raw = String(address || '').trim();
  if (raw.includes(':')) {
    const parts = raw.split(':');
    return { host: parts[0], port: Number(parts[1]) || 25565 };
  }
  try {
    const srv = await dns.resolveSrv('_minecraft._tcp.' + raw);
    if (srv && srv.length) return { host: srv[0].name, port: srv[0].port };
  } catch {}
  return { host: raw, port: 25565 };
}

function slpPing(host, port, timeout = 3500) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const sock = net.connect({ host, port });
    let done = false;
    const timer = setTimeout(() => finish(new Error('Таймаут підключення')), timeout);
    const finish = (err, val) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sock.destroy();
      err ? reject(err) : resolve(val);
    };
    sock.on('timeout', () => finish(new Error('Таймаут підключення')));
    sock.on('error', err => finish(err));
    sock.on('connect', () => {
      const handshake = Buffer.concat([
        writeVarInt(0x00),
        writeVarInt(767),
        mcString(host),
        Buffer.from([(port >> 8) & 0xff, port & 0xff]),
        writeVarInt(1)
      ]);
      const request = Buffer.from([0x01, 0x00]);
      sock.write(Buffer.concat([writeVarInt(handshake.length), handshake, writeVarInt(request.length), request]));
    });
    let buf = Buffer.alloc(0);
    sock.on('data', chunk => {
      buf = Buffer.concat([buf, chunk]);
      try {
        const len = readVarInt(buf, 0);
        if (buf.length < len.size + len.value) return;
        const packet = buf.subarray(len.size, len.size + len.value);
        const id = readVarInt(packet, 0);
        if (id.value !== 0) return finish(new Error('Неочікувана відповідь сервера'));
        const strLen = readVarInt(packet, id.size);
        const json = packet.subarray(strLen.size + strLen.value).toString('utf8');
        finish(null, { data: JSON.parse(json), latency: Date.now() - started });
      } catch (err) { finish(err); }
    });
  });
}

function cleanMotd(motd) {
  if (!motd) return '';
  let text = typeof motd === 'string' ? motd
    : [motd.extra || [], motd.text || ''].flat().map(x => typeof x === 'string' ? x : (x.text || '')).join('');
  return text.replace(/§./g, '').replace(/[\r\n]+/g, ' ').trim();
}

const cache = new Map();
const inflight = new Map();

async function getServerStatus(address, force = false) {
  const key = String(address || '').trim();
  if (!key) return { online: false, error: 'Не вказано адресу сервера', address: key };
  const cached = cache.get(key);
  if (!force && cached && Date.now() - cached.at < 25000) return cached.value;
  if (inflight.has(key)) return inflight.get(key);
  const task = queryStatus(key).then(result => {
    cache.set(key, result);
    inflight.delete(key);
    return result;
  });
  inflight.set(key, task);
  return task;
}

async function queryStatus(key) {
  let result;
  try {
    const { host, port } = await resolveAddress(key);
    const { data, latency } = await slpPing(host, port);
    const players = data && data.players ? data.players : {};
    result = {
      address: key,
      online: true,
      players: { online: Number(players.online) || 0, max: Number(players.max) || 0 },
      version: cleanMotd(data && data.version && data.version.name),
      motd: cleanMotd(data && data.description),
      latency,
      at: Date.now()
    };
  } catch (err) {
    // Fallback to public status API when direct TCP ping is blocked
    try {
      const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const d = await res.json();
        result = {
          address: key,
          online: !!d.online,
          players: { online: Number(d.players && d.players.online) || 0, max: Number(d.players && d.players.max) || 0 },
          version: d.version || '',
          motd: Array.isArray(d.motd && d.motd.clean) ? d.motd.clean.join(' ') : '',
          latency: null,
          viaApi: true,
          at: Date.now()
        };
      }
    } catch {}
    if (!result) result = { address: key, online: false, players: { online: 0, max: 0 }, error: err.message, at: Date.now() };
  }
  return result;
}

/* Minimal NBT reader for servers.dat (gzip-compressed NBT) */
function readNbt(buf) {
  let pos = 0;
  const u8 = () => buf[pos++];
  const i8 = () => (buf[pos++] << 24) >> 24;
  const i16 = () => { const v = buf.readInt16BE(pos); pos += 2; return v; };
  const i32 = () => { const v = buf.readInt32BE(pos); pos += 4; return v; };
  const str = () => { const n = i16(); const v = buf.subarray(pos, pos + n).toString('utf8'); pos += n; return v; };
  function payload(type) {
    switch (type) {
      case 1: return i8();
      case 2: return i16();
      case 3: return i32();
      case 4: { const v = buf.readFloatBE(pos); pos += 4; return v; }
      case 5: { const v = buf.readDoubleBE(pos); pos += 8; return v; }
      case 6: { const n = i32(); const v = Buffer.from(buf.subarray(pos, pos + n)); pos += n; return v; }
      case 7: { const n = i32(); const v = buf.subarray(pos, pos + n).toString('utf8'); pos += n; return v; }
      case 8: return str();
      case 9: {
        const itemType = u8(); const n = i32();
        const arr = [];
        for (let i = 0; i < n; i++) arr.push(itemType === 10 ? readCompound() : payload(itemType));
        return arr;
      }
      case 10: return readCompound();
      case 11: { const n = i32(); const arr = []; for (let i = 0; i < n; i++) arr.push(i32()); return arr; }
      case 12: { const n = i32(); const arr = []; for (let i = 0; i < n; i++) arr.push(i8()); return arr; }
      default: throw new Error('Невідомий NBT тег ' + type);
    }
  }
  function readCompound() {
    const obj = {};
    while (true) {
      const type = u8();
      if (type === 0) break;
      const name = str();
      obj[name] = payload(type);
    }
    return obj;
  }
  return readCompound();
}

function parseServersDat(file) {
  try {
    if (!fs.existsSync(file)) return [];
    let raw = fs.readFileSync(file);
    if (raw[0] === 0x1f && raw[1] === 0x8b) raw = zlib.gunzipSync(raw);
    const root = readNbt(raw);
    const list = root.servers || [];
    return list.filter(s => s && s.ip).map(s => ({ name: s.name || s.ip, ip: s.ip }));
  } catch {
    return [];
  }
}

module.exports = { getServerStatus, parseServersDat, resolveAddress, slpPing };
