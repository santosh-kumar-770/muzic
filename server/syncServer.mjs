import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { applySyncMerge, hashToken, safeEqualHex } from './syncMerge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DATA_DIR = path.join(ROOT_DIR, 'sync-data');
const MUSIC_DIR = path.join(DATA_DIR, 'music');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');

const PORT = Number(process.env.MYMUZICS_PORT || 4747);
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB max per uploaded audio file
const MAX_JSON_BYTES = 8 * 1024 * 1024;
const AUDIO_EXTS = new Set(['.mp3', '.flac', '.wav', '.ogg', '.opus', '.m4a', '.aac', '.webm']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg; codecs=opus',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
};

fs.mkdirSync(MUSIC_DIR, { recursive: true });

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const addrs = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        addrs.push({ interface: name, address: net.address, url: `http://${net.address}:${PORT}` });
      }
    }
  }
  return addrs;
}

function isAllowedOrigin(origin) {
  if (!origin) return true; // non-browser / same-origin
  try {
    const u = new URL(origin);
    if (origin === 'capacitor://localhost' || origin === 'http://localhost' || origin === 'https://localhost') {
      return true;
    }
    const h = u.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return true;
    // RFC1918 private home LAN subnets only
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (h.endsWith('.local')) return true;
  } catch {
    return false;
  }
  return false;
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Sync-Token, X-Device-Id, X-Device-Name, X-Device-Platform, X-File-Name'
  );
}

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

function loadAuthStore() {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
      if (parsed && Array.isArray(parsed.tokenHashes) && parsed.pairingCode) {
        return parsed;
      }
    }
  } catch {
    // regenerate below
  }
  const initial = {
    pairingCode: String(crypto.randomInt(100000, 999999)),
    tokenHashes: [], // SHA-256 hex hashes of issued opaque session tokens
    failedPairAttempts: 0,
    lockoutUntil: 0,
  };
  atomicWriteJson(AUTH_FILE, initial);
  return initial;
}

let authStore = loadAuthStore();

function saveAuthStore() {
  atomicWriteJson(AUTH_FILE, authStore);
}

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      // Strip any legacy plaintext pairingCode from state file
      delete raw.pairingCode;
      return raw;
    }
  } catch {
    // fallback to clean initial state
  }
  return {
    schemaVersion: 2,
    revision: 1,
    updatedAt: Date.now(),
    deviceName: os.hostname() || 'Windows Laptop',
    extraMusicFolders: [],
    likedIds: [],
    deletedLikedIds: {},
    recentIds: [],
    playlists: [],
    deletedPlaylistIds: {},
    tracks: [],
    lyricsCache: {},
    eq: null,
    eqUpdatedAt: 0,
    handoff: null,
  };
}

let state = loadState();
let writeChain = Promise.resolve();

function persistStateQueued() {
  writeChain = writeChain
    .then(() => {
      atomicWriteJson(STATE_FILE, state);
    })
    .catch((err) => {
      console.error('Failed to persist state:', err);
    });
  return writeChain;
}

function extractToken(req, reqUrl) {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const headerToken = req.headers['x-sync-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  // Needed for EventSource / HTMLAudioElement where custom headers cannot be set
  const queryToken = reqUrl.searchParams.get('token');
  if (queryToken && queryToken.trim()) {
    return queryToken.trim();
  }
  return '';
}

function isAuthenticated(req, reqUrl) {
  const token = extractToken(req, reqUrl);
  if (!token || token.length < 16) return false;
  const candidateHash = hashToken(token);
  return authStore.tokenHashes.some((stored) => safeEqualHex(stored, candidateHash));
}

function requireAuth(req, res, reqUrl) {
  if (!isAuthenticated(req, reqUrl)) {
    sendJson(req, res, 401, {
      error: 'Pairing required. Enter the 6-digit pairing code shown in the Windows Sync Hub terminal.',
      authRequired: true,
    });
    return false;
  }
  return true;
}

function sendJson(req, res, status, data) {
  setCors(req, res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = MAX_JSON_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

// --- Lightweight real metadata reader for Windows-hosted audio files ---
function readSynchsafe(buf, off) {
  return (
    ((buf[off] & 0x7f) << 21) |
    ((buf[off + 1] & 0x7f) << 14) |
    ((buf[off + 2] & 0x7f) << 7) |
    (buf[off + 3] & 0x7f)
  );
}

function decodeId3Text(frameBuf) {
  if (!frameBuf || frameBuf.length < 2) return '';
  const enc = frameBuf[0];
  const payload = frameBuf.subarray(1);
  if (enc === 3) return payload.toString('utf8').replace(/\0+$/g, '').trim();
  if (enc === 1 || enc === 2) {
    try {
      return new TextDecoder(enc === 1 ? 'utf-16' : 'utf-16be').decode(payload).replace(/\0+$/g, '').trim();
    } catch {
      return '';
    }
  }
  return payload.toString('latin1').replace(/\0+$/g, '').trim();
}

function readAudioHeaderMeta(filePath, fileSize) {
  const meta = {};
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const readLen = Math.min(fileSize, 256 * 1024);
    const buf = Buffer.alloc(readLen);
    fs.readSync(fd, buf, 0, readLen, 0);

    // ID3v2 (MP3)
    if (readLen >= 10 && buf.toString('ascii', 0, 3) === 'ID3') {
      const maj = buf[3];
      if (maj === 3 || maj === 4) {
        const tagSize = Math.min(readSynchsafe(buf, 6), readLen - 10);
        let off = 10;
        while (off + 10 <= 10 + tagSize) {
          const id = buf.toString('ascii', off, off + 4);
          if (!/^[A-Z0-9]{4}$/.test(id)) break;
          const size = maj === 4 ? readSynchsafe(buf, off + 4) : buf.readUInt32BE(off + 4);
          if (size <= 0 || off + 10 + size > readLen) break;
          const payload = buf.subarray(off + 10, off + 10 + size);
          if (id === 'TIT2') meta.title = decodeId3Text(payload) || meta.title;
          else if (id === 'TPE1') meta.artist = decodeId3Text(payload) || meta.artist;
          else if (id === 'TALB') meta.album = decodeId3Text(payload) || meta.album;
          else if (id === 'TLEN') {
            const ms = Number(decodeId3Text(payload));
            if (Number.isFinite(ms) && ms > 0) meta.duration = Math.round(ms / 1000);
          }
          off += 10 + size;
        }
      }
    }

    // FLAC STREAMINFO + Vorbis comments
    if (readLen >= 42 && buf.toString('ascii', 0, 4) === 'fLaC') {
      let off = 4;
      let isLast = false;
      while (!isLast && off + 4 <= readLen) {
        const header = buf[off];
        isLast = (header & 0x80) !== 0;
        const type = header & 0x7f;
        const len = (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3];
        off += 4;
        if (off + len > readLen) break;
        if (type === 0 && len >= 18) {
          const sr = (buf[off + 10] << 12) | (buf[off + 11] << 4) | (buf[off + 12] >> 4);
          const totalHigh = buf[off + 13] & 0x0f;
          const totalLow = buf.readUInt32BE(off + 14);
          const totalSamples = totalHigh * 0x100000000 + totalLow;
          if (sr > 0 && totalSamples > 0) meta.duration = Math.round(totalSamples / sr);
        } else if (type === 4 && len >= 8) {
          let p = off;
          const vendorLen = buf.readUInt32LE(p);
          p += 4 + vendorLen;
          if (p + 4 <= off + len) {
            const count = buf.readUInt32LE(p);
            p += 4;
            for (let i = 0; i < count && p + 4 <= off + len; i += 1) {
              const cLen = buf.readUInt32LE(p);
              p += 4;
              if (p + cLen > off + len) break;
              const entry = buf.toString('utf8', p, p + cLen);
              p += cLen;
              const eq = entry.indexOf('=');
              if (eq <= 0) continue;
              const k = entry.slice(0, eq).toUpperCase();
              const v = entry.slice(eq + 1).trim();
              if (k === 'TITLE') meta.title = v;
              else if (k === 'ARTIST') meta.artist = v;
              else if (k === 'ALBUM') meta.album = v;
            }
          }
        }
        off += len;
      }
    }

    // WAV PCM duration from header
    if (readLen >= 44 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
      const byteRate = buf.readUInt32LE(28);
      if (byteRate > 0) meta.duration = Math.max(1, Math.round((fileSize - 44) / byteRate));
    }
  } catch {
    // ignore unreadable header
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
  return meta;
}

function parseFilename(filename) {
  const clean = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const parts = clean.split(/\s+-\s+/);
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
  }
  return { title: clean || 'Untitled', artist: 'Windows Library' };
}

function fileIdFor(fullPath) {
  return `hub-${crypto.createHash('sha1').update(fullPath).digest('hex').slice(0, 14)}`;
}

function isAllowedMusicFolder(folderPath) {
  try {
    const real = fs.realpathSync(folderPath);
    const stat = fs.statSync(real);
    if (!stat.isDirectory()) return null;

    const allowedRoots = [fs.realpathSync(MUSIC_DIR), fs.realpathSync(os.homedir())];
    const ok = allowedRoots.some((root) => {
      const normRoot = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
      return real === root || real.startsWith(normRoot);
    });
    return ok ? real : null;
  } catch {
    return null;
  }
}

function scanMusicFolders() {
  const folders = [MUSIC_DIR];
  const userMusic = path.join(os.homedir(), 'Music');
  if (fs.existsSync(userMusic)) folders.push(userMusic);
  for (const extra of state.extraMusicFolders || []) {
    const valid = isAllowedMusicFolder(extra);
    if (valid && !folders.includes(valid)) folders.push(valid);
  }

  const found = [];
  const pathById = new Map();
  const seenPaths = new Set();

  function walk(dir, depth = 0) {
    if (depth > 3) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!AUDIO_EXTS.has(ext) || seenPaths.has(fullPath)) continue;
        seenPaths.add(fullPath);
        let stat;
        try {
          stat = fs.statSync(fullPath);
        } catch {
          continue;
        }
        const id = fileIdFor(fullPath);
        const fallback = parseFilename(entry.name);
        const headerMeta = readAudioHeaderMeta(fullPath, stat.size);
        pathById.set(id, fullPath);
        found.push({
          id,
          title: headerMeta.title || fallback.title,
          artist: headerMeta.artist || fallback.artist,
          album: headerMeta.album || (path.basename(dir) === 'music' ? 'Laptop Sync Folder' : path.basename(dir)),
          duration: headerMeta.duration || 0,
          format: ext.replace('.', '').toUpperCase(),
          fileSize: stat.size,
          addedAt: Math.round(stat.mtimeMs),
          filename: entry.name,
          origin: 'hub',
          provider: 'hub',
        });
      }
    }
  }

  for (const folder of folders) walk(folder, 0);
  found.sort((a, b) => b.addedAt - a.addedAt);
  return { tracks: found, pathById, folders };
}

let mediaIndex = scanMusicFolders();
const sseClients = new Map();

function broadcastEvent(eventName, payload) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const [id, client] of sseClients.entries()) {
    try {
      client.res.write(data);
    } catch {
      sseClients.delete(id);
    }
  }
}

function getConnectedDevices() {
  const seen = new Map();
  for (const client of sseClients.values()) {
    seen.set(client.deviceId || client.deviceName, {
      deviceId: client.deviceId,
      deviceName: client.deviceName,
      platform: client.platform,
      connectedAt: client.connectedAt,
    });
  }
  return Array.from(seen.values());
}

function uniqueUploadPath(rawName) {
  const baseName = path.basename(String(rawName || 'upload.mp3')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  const extRaw = path.extname(baseName).toLowerCase();
  const ext = AUDIO_EXTS.has(extRaw) ? extRaw : '.mp3';
  const stem = (path.basename(baseName, extRaw) || 'upload').slice(0, 120);

  let target = path.join(MUSIC_DIR, `${stem}${ext}`);
  let counter = 1;
  while (fs.existsSync(target)) {
    target = path.join(MUSIC_DIR, `${stem}-${counter}${ext}`);
    counter += 1;
  }
  return target;
}

function streamAudioFile(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    sendJson(req, res, 404, { error: 'Audio file missing on host' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const total = stat.size;
  const range = req.headers.range;

  setCors(req, res);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match && match[1] ? Number(match[1]) : 0;
    const end = match && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': end - start + 1,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': total });
    fs.createReadStream(filePath).pipe(res);
  }
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('My Muzics Sync Hub is running. Build the UI with pnpm run build.');
    return;
  }
  const decoded = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  const resolved = path.resolve(DIST_DIR, `.${decoded}`);
  const rootPrefix = `${path.resolve(DIST_DIR)}${path.sep}`;
  if (resolved !== path.resolve(DIST_DIR) && !resolved.startsWith(rootPrefix)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let target = resolved;
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    target = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setCors(req, res);
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  try {
    // 1. Minimal unauthenticated health check (no pairing codes, no user data, no folder paths)
    if (pathname === '/api/ping' && req.method === 'GET') {
      const authed = isAuthenticated(req, reqUrl);
      const base = {
        ok: true,
        app: 'my-muzics-sync-hub',
        version: '2.0.0-alpha',
        authRequired: true,
        authenticated: authed,
      };
      if (authed) {
        sendJson(req, res, 200, {
          ...base,
          deviceName: state.deviceName,
          revision: state.revision,
          mediaCount: mediaIndex.tracks.length,
          playlistCount: state.playlists.length,
          likedCount: state.likedIds.length,
          connectedDevices: getConnectedDevices(),
          musicFolders: mediaIndex.folders,
          syncFolder: MUSIC_DIR,
        });
      } else {
        sendJson(req, res, 200, base);
      }
      return;
    }

    // 2. Pairing code -> opaque bearer token exchange (with simple brute-force backoff)
    if (pathname === '/api/pair' && req.method === 'POST') {
      if (Date.now() < (authStore.lockoutUntil || 0)) {
        const waitSec = Math.ceil((authStore.lockoutUntil - Date.now()) / 1000);
        sendJson(req, res, 429, { error: `Too many wrong attempts. Wait ${waitSec}s.` });
        return;
      }
      const body = await readJsonBody(req, 4096);
      const submitted = String(body.pairingCode || '').trim();
      const expected = String(authStore.pairingCode || '');
      const match =
        submitted.length === expected.length &&
        expected.length > 0 &&
        crypto.timingSafeEqual(Buffer.from(submitted), Buffer.from(expected));

      if (!match) {
        authStore.failedPairAttempts = (authStore.failedPairAttempts || 0) + 1;
        if (authStore.failedPairAttempts >= 5) {
          authStore.lockoutUntil = Date.now() + 60_000;
          authStore.failedPairAttempts = 0;
        }
        saveAuthStore();
        sendJson(req, res, 401, { error: 'Invalid 6-digit pairing code.' });
        return;
      }

      authStore.failedPairAttempts = 0;
      authStore.lockoutUntil = 0;
      const token = crypto.randomBytes(24).toString('hex');
      authStore.tokenHashes.push(hashToken(token));
      // Keep last 12 paired devices max
      if (authStore.tokenHashes.length > 12) {
        authStore.tokenHashes = authStore.tokenHashes.slice(-12);
      }
      saveAuthStore();
      sendJson(req, res, 200, { ok: true, token, deviceName: state.deviceName });
      return;
    }

    // Everything below requires a valid paired token
    if (pathname.startsWith('/api/')) {
      if (!requireAuth(req, res, reqUrl)) return;
    }

    // 3. Authenticated SSE events
    if (pathname === '/api/events' && req.method === 'GET') {
      setCors(req, res);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });

      const clientId = crypto.randomUUID();
      const deviceId = reqUrl.searchParams.get('deviceId') || clientId;
      const deviceName = String(reqUrl.searchParams.get('deviceName') || 'Device').slice(0, 64);
      const platform = String(reqUrl.searchParams.get('platform') || 'web').slice(0, 24);

      sseClients.set(clientId, {
        res,
        deviceId,
        deviceName,
        platform,
        connectedAt: Date.now(),
      });

      res.write(
        `event: welcome\ndata: ${JSON.stringify({
          revision: state.revision,
          connectedDevices: getConnectedDevices(),
        })}\n\n`
      );
      broadcastEvent('devices', { connectedDevices: getConnectedDevices() });

      const keepAlive = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(keepAlive);
          sseClients.delete(clientId);
        }
      }, 20000);

      req.on('close', () => {
        clearInterval(keepAlive);
        sseClients.delete(clientId);
        broadcastEvent('devices', { connectedDevices: getConnectedDevices() });
      });
      return;
    }

    // 4. Get full sync state
    if (pathname === '/api/state' && req.method === 'GET') {
      sendJson(req, res, 200, {
        ...state,
        hubTracks: mediaIndex.tracks,
        connectedDevices: getConnectedDevices(),
      });
      return;
    }

    // 5. Two-way merge with atomic persistence and no-op revision deduplication
    if (pathname === '/api/state/sync' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const fromDeviceId = String(body.deviceId || 'unknown').slice(0, 64);
      const fromDeviceName = String(body.deviceName || 'Device').slice(0, 64);

      const { changed, nextState } = applySyncMerge(state, body);
      if (changed) {
        state = nextState;
        await persistStateQueued();
        broadcastEvent('state-updated', {
          revision: state.revision,
          fromDeviceId,
          fromDeviceName,
          updatedAt: state.updatedAt,
        });
      }

      sendJson(req, res, 200, {
        ...state,
        changed,
        hubTracks: mediaIndex.tracks,
        connectedDevices: getConnectedDevices(),
      });
      return;
    }

    // 6. Playback handoff
    if (pathname === '/api/handoff' && req.method === 'POST') {
      const body = await readJsonBody(req, 64 * 1024);
      const handoff = {
        id: crypto.randomUUID(),
        trackId: String(body.trackId || ''),
        track: body.track || null,
        position: Math.max(0, Number(body.position || 0)),
        isPlaying: Boolean(body.isPlaying),
        fromDeviceId: String(body.fromDeviceId || 'unknown').slice(0, 64),
        fromDeviceName: String(body.fromDeviceName || 'Other device').slice(0, 64),
        createdAt: Date.now(),
      };
      state.handoff = handoff;
      await persistStateQueued();
      broadcastEvent('handoff', handoff);
      sendJson(req, res, 200, { ok: true, handoff });
      return;
    }

    // 7. Media index & rescan
    if (pathname === '/api/media' && req.method === 'GET') {
      if (reqUrl.searchParams.get('rescan') === '1') {
        mediaIndex = scanMusicFolders();
        broadcastEvent('media-updated', { count: mediaIndex.tracks.length });
      }
      sendJson(req, res, 200, {
        tracks: mediaIndex.tracks,
        folders: mediaIndex.folders,
        syncFolder: MUSIC_DIR,
      });
      return;
    }

    // 8. Authenticated upload with size cap & collision-safe naming
    if (pathname === '/api/media/upload' && req.method === 'POST') {
      const contentLen = Number(req.headers['content-length'] || 0);
      if (contentLen > MAX_UPLOAD_BYTES) {
        sendJson(req, res, 413, { error: 'File exceeds 50 MB upload limit.' });
        return;
      }

      const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'upload.mp3'));
      const ext = path.extname(rawName).toLowerCase();
      if (!AUDIO_EXTS.has(ext)) {
        sendJson(req, res, 400, { error: `Unsupported audio format (${ext || 'unknown'}).` });
        return;
      }

      const targetPath = uniqueUploadPath(rawName);
      const tempPath = `${targetPath}.part.${process.pid}`;
      let received = 0;

      try {
        await new Promise((resolve, reject) => {
          const ws = fs.createWriteStream(tempPath);
          req.on('data', (chunk) => {
            received += chunk.length;
            if (received > MAX_UPLOAD_BYTES) {
              ws.destroy();
              req.destroy();
              reject(new Error('File exceeds 50 MB upload limit.'));
            }
          });
          req.pipe(ws);
          ws.on('finish', resolve);
          ws.on('error', reject);
          req.on('error', reject);
        });
        fs.renameSync(tempPath, targetPath);
      } catch (err) {
        try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
        sendJson(req, res, 413, { error: err instanceof Error ? err.message : 'Upload failed' });
        return;
      }

      mediaIndex = scanMusicFolders();
      const id = fileIdFor(targetPath);
      const track = mediaIndex.tracks.find((t) => t.id === id) || null;
      broadcastEvent('media-updated', { count: mediaIndex.tracks.length, uploaded: track });
      sendJson(req, res, 201, { ok: true, track, filename: path.basename(targetPath) });
      return;
    }

    // 9. Stream audio file with Range support
    if (pathname.startsWith('/api/media/') && req.method === 'GET') {
      const id = decodeURIComponent(pathname.replace('/api/media/', ''));
      let filePath = mediaIndex.pathById.get(id);
      if (!filePath) {
        mediaIndex = scanMusicFolders();
        filePath = mediaIndex.pathById.get(id);
      }
      if (!filePath) {
        sendJson(req, res, 404, { error: 'Track not found on sync hub' });
        return;
      }
      streamAudioFile(req, res, filePath);
      return;
    }

    // 10. Validated folder registration (restricted to user home dir or sync-data/music)
    if (pathname === '/api/folders' && req.method === 'POST') {
      const body = await readJsonBody(req, 4096);
      const folder = String(body.path || '').trim();
      const validated = folder ? isAllowedMusicFolder(folder) : null;
      if (!validated) {
        sendJson(req, res, 400, {
          error: 'Folder must exist and reside inside your Windows user home folder or sync-data/music.',
        });
        return;
      }
      if (!state.extraMusicFolders.includes(validated)) {
        state.extraMusicFolders.push(validated);
        await persistStateQueued();
      }
      mediaIndex = scanMusicFolders();
      broadcastEvent('media-updated', { count: mediaIndex.tracks.length });
      sendJson(req, res, 200, { ok: true, folders: mediaIndex.folders, count: mediaIndex.tracks.length });
      return;
    }

    serveStatic(req, res, pathname);
  } catch (err) {
    sendJson(req, res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  const lans = getLanAddresses();
  console.log('');
  console.log('====================================================');
  console.log('  My Muzics — Experimental LAN Wi-Fi Sync Hub (v2)');
  console.log('====================================================');
  console.log(`  Local PC:     http://localhost:${PORT}`);
  if (lans.length > 0) {
    for (const lan of lans) {
      console.log(`  Phone WiFi:   ${lan.url}  (${lan.interface})`);
    }
  } else {
    console.log('  Phone WiFi:   Connect to Wi-Fi to see LAN IP');
  }
  console.log(`  Pairing Code: ${authStore.pairingCode}   (enter once in Sync -> Pair)`);
  console.log(`  Sync Music:   ${MUSIC_DIR}`);
  console.log(`  Indexed:      ${mediaIndex.tracks.length} audio files`);
  console.log('  Note:         Uses plain HTTP on home LAN (no TLS).');
  console.log('====================================================');
  console.log('');
});
