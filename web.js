const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const cfg = require('./config');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8'
};

function createWebBridge(handlers) {
  const server = http.createServer((req, res) => {
    const cleanUrl = req.url.split('?').at(0);
    const filePath = path.join(cfg.PUBLIC_DIR, cleanUrl === '/' ? 'index.html' : cleanUrl);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  const wss = new WebSocketServer({ server });

  wss.on('connection', (ws) => {
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      try {
        const msg = JSON.parse(data.toString());
        if (msg.event === 'playback_done' && handlers.onPlaybackDone) {
          handlers.onPlaybackDone();
        }
        if (msg.cmd === 'ptt' && handlers.onPttClick) {
          handlers.onPttClick();
        }
      } catch {}
    });
  });

  function broadcastJson(payload) {
    const msg = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === 1) client.send(msg);
    }
  }

  function broadcastAudio(float32Array, sampleRate) {
    const header = Buffer.alloc(4);
    header.writeUInt32LE(sampleRate, 0);
    const pcmBytes = Buffer.from(float32Array.buffer, float32Array.byteOffset, float32Array.byteLength);
    const packet = Buffer.concat([header, pcmBytes]);

    for (const client of wss.clients) {
      if (client.readyState === 1) client.send(packet, { binary: true });
    }
  }

  function listen(cb) {
    server.listen(cfg.HTTP_PORT, '127.0.0.1', cb);
  }

  return { listen, broadcastJson, broadcastAudio };
}

module.exports = { createWebBridge };
