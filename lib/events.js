'use strict';
const { EventEmitter } = require('events');

const bus = new EventEmitter();
bus.setMaxListeners(100);
const clients = new Set();

function broadcast(type, payload = {}) {
  const data = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try { res.write(data); } catch { clients.delete(res); }
  }
  bus.emit(type, payload);
}

function addClient(res) {
  clients.add(res);
  res.on('close', () => clients.delete(res));
}

module.exports = { bus, broadcast, addClient };
