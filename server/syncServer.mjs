import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DATA_DIR = path.join(ROOT_DIR, 'sync-data');
const MUSIC_DIR = path.join(DATA_DIR, 'music');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const PORT = Number(process.env.MYMUZICS_PORT || 4747);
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

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch {
    // fallback to clean initial state
  }
  return {
    revision: 1,
    updatedAt: Date.now(),
    deviceName: os.hostname() || 'Windows Laptop',
    pairingCode: String(crypto.randomInt(100000, 999999)),
    extraMusicFolders: [],
    likedIds: [],
    deletedLikedIds: {}, // id -> timestamp for clean cross-device unlike sync
    recentIds: [],
    playlists: [],
    deletedPlaylistIds: {}, // id -> timestamp
    tracks: [],
    eq: null,
    settings: null,
    handoff: null,
  };
}

let state = loadState();
if (!state.pairingCode) {
  state.pairingCode = String(crypto.randomInt(100000, 999999));
}

function saveState() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function parseFilename(filename) {
  const clean = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const parts = clean.split(/\s+-\s+/);
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim(),
      title: parts.slice(1).join(' - ').trim(),
    };
  }
  return { title: clean || 'Untitled', artist: 'Windows Library' };
}

function fileIdFor(fullPath) {
  return `hub-${crypto.createHash('sha1').update(fullPath).digest('hex').slice(0, 14)}`;
}

function scanMusicFolders() {
  const folders = [MUSIC_DIR];
  const userMusic = path.join(os.homedir(), 'Music');
  if (fs.existsSync(userMusic)) folders.push(userMusic);
  for (const extra of state.extraMusicFolders || []) {
    if (extra && fs.existsSync(extra) && !folders.includes(extra)) {
      folders.push(extra);
    }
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
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.')) walk(fullPath, depth + 1);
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
        const { title, artist } = parseFilename(entry.name);
        pathById.set(id, fullPath);
        found.push({
          id,
          title,
          artist,
          album: path.basename(dir) === 'music' ? 'Laptop Sync Folder' : path.basename(dir),
          duration: 0,
          format: ext.replace('.', '').toUpperCase(),
          fileSize: stat.size,
          addedAt: Math.round(stat.mtimeMs),
          filename: entry.name,
          source: 'stream',
          provider: 'hub',
        });
      }
    }
  }

  for (const folder of folders) {
    walk(folder, 0);
  }

  found.sort((a, b) => b.addedAt - a.addedAt);
  return { tracks: found, pathById, folders };
}

let mediaIndex = scanMusicFolders();

// SSE clients
const sseClients = new Map(); // id -> { res, deviceName, deviceId, platform, lastSeen }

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

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Device-Id, X-Device-Name, X-Device-Platform, X-File-Name, X-Pairing-Code');
}

function sendJson(res, status, data) {
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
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

function mergePlaylists(serverList = [], clientList = [], deletedMap = {}) {
  const byId = new Map();
  for (const pl of serverList) {
    if (!pl?.id) continue;
    byId.set(pl.id, pl);
  }
  for (const pl of clientList) {
    if (!pl?.id) continue;
    const deletedAt = deletedMap[pl.id] || 0;
    const incomingUpdated = pl.updatedAt || 0;
    if (deletedAt > incomingUpdated) continue;

    const existing = byId.get(pl.id);
    if (!existing) {
      byId.set(pl.id, pl);
    } else if ((pl.updatedAt || 0) >= (existing.updatedAt || 0)) {
      byId.set(pl.id, {
        ...existing,
        ...pl,
        trackIds: Array.isArray(pl.trackIds) ? pl.trackIds : existing.trackIds,
      });
    }
  }
  return Array.from(byId.values()).filter((pl) => {
    const del = deletedMap[pl.id] || 0;
    return del < (pl.updatedAt || 0) || del === 0;
  });
}

function mergeTracks(serverTracks = [], clientTracks = []) {
  const byId = new Map();
  for (const t of serverTracks) {
    if (t?.id) byId.set(t.id, t);
  }
  for (const t of clientTracks) {
    if (!t?.id) continue;
    // Do not persist raw device-only blob URLs from another device
    if (t.source === 'studio' || t.provider === 'built-in') continue;
    if (!byId.has(t.id)) {
      byId.set(t.id, t);
    } else {
      const existing = byId.get(t.id);
      if ((t.lrcText && !existing.lrcText) || (t.audioUrl && !existing.audioUrl)) {
        byId.set(t.id, { ...existing, ...t });
      }
    }
  }
  return Array.from(byId.values());
}

function sanitizeFilename(name) {
  const base = path.basename(name || 'track.mp3').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  const ext = path.extname(base).toLowerCase();
  if (!AUDIO_EXTS.has(ext)) return `${base}.mp3`;
  return base;
}

function streamAudioFile(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    sendJson(res, 404, { error: 'Audio file missing on host' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const total = stat.size;
  const range = req.headers.range;

  setCors(res);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match && match[1] ? Number(match[1]) : 0;
    const end = match && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (start >= total || start > end) {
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
    res.end('My Muzics Sync Hub is running. Build the UI with `pnpm run build` to serve the web app here.');
    return;
  }
  const safePath = pathname === '/' ? '/index.html' : pathname;
  let filePath = path.join(DIST_DIR, path.normalize(safePath));
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  try {
    // 1. Ping / Discovery
    if (pathname === '/api/ping' && req.method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        app: 'my-muzics-sync-hub',
        version: '1.0.0',
        deviceName: state.deviceName,
        revision: state.revision,
        lanUrls: getLanAddresses(),
        mediaCount: mediaIndex.tracks.length,
        playlistCount: state.playlists.length,
        likedCount: state.likedIds.length,
        connectedDevices: getConnectedDevices(),
        musicFolders: mediaIndex.folders,
        syncFolder: MUSIC_DIR,
      });
      return;
    }

    // 2. Live SSE Events for Instant Two-Device Sync & Handoff
    if (pathname === '/api/events' && req.method === 'GET') {
      setCors(res);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });

      const clientId = crypto.randomUUID();
      const deviceId = reqUrl.searchParams.get('deviceId') || clientId;
      const deviceName = reqUrl.searchParams.get('deviceName') || 'Unknown device';
      const platform = reqUrl.searchParams.get('platform') || 'web';

      sseClients.set(clientId, {
        res,
        deviceId,
        deviceName,
        platform,
        connectedAt: Date.now(),
      });

      res.write(`event: welcome\ndata: ${JSON.stringify({ revision: state.revision, connectedDevices: getConnectedDevices() })}\n\n`);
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

    // 3. Get full sync state
    if (pathname === '/api/state' && req.method === 'GET') {
      sendJson(res, 200, {
        ...state,
        hubTracks: mediaIndex.tracks,
        connectedDevices: getConnectedDevices(),
      });
      return;
    }

    // 4. Smart two-way state sync merge
    if (pathname === '/api/state/sync' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const fromDeviceId = body.deviceId || req.headers['x-device-id'] || 'unknown';
      const fromDeviceName = body.deviceName || req.headers['x-device-name'] || 'Device';

      // Merge deleted playlist tombstones
      const nextDeletedPlaylists = { ...(state.deletedPlaylistIds || {}), ...(body.deletedPlaylistIds || {}) };
      state.deletedPlaylistIds = nextDeletedPlaylists;
      state.playlists = mergePlaylists(state.playlists, body.playlists || [], nextDeletedPlaylists);

      // Merge likes (support explicit additions/removals when provided, else union)
      if (Array.isArray(body.likedIds)) {
        const nextLiked = new Set(state.likedIds || []);
        const nextDeletedLikes = { ...(state.deletedLikedIds || {}) };
        if (body.deletedLikedIds && typeof body.deletedLikedIds === 'object') {
          for (const [id, ts] of Object.entries(body.deletedLikedIds)) {
            if (Number(ts) > (nextDeletedLikes[id] || 0)) {
              nextDeletedLikes[id] = Number(ts);
              nextLiked.delete(id);
            }
          }
        }
        for (const id of body.likedIds) {
          if (!nextDeletedLikes[id]) nextLiked.add(id);
          else if ((body.updatedAt || Date.now()) > nextDeletedLikes[id]) {
            delete nextDeletedLikes[id];
            nextLiked.add(id);
          }
        }
        state.deletedLikedIds = nextDeletedLikes;
        state.likedIds = Array.from(nextLiked);
      }

      // Merge recent history (client newest first, keep unique max 12)
      if (Array.isArray(body.recentIds)) {
        const seen = new Set();
        const mergedRecent = [];
        for (const id of [...body.recentIds, ...(state.recentIds || [])]) {
          if (id && !seen.has(id)) {
            seen.add(id);
            mergedRecent.push(id);
          }
          if (mergedRecent.length >= 12) break;
        }
        state.recentIds = mergedRecent;
      }

      // Merge metadata tracks
      if (Array.isArray(body.tracks)) {
        state.tracks = mergeTracks(state.tracks, body.tracks);
      }

      // EQ: newest timestamp wins if provided
      if (body.eq && (!state.eq || (body.eqUpdatedAt || body.updatedAt || 0) >= (state.eqUpdatedAt || 0))) {
        state.eq = body.eq;
        state.eqUpdatedAt = body.eqUpdatedAt || body.updatedAt || Date.now();
      }

      state.revision += 1;
      state.updatedAt = Date.now();
      saveState();

      const payload = {
        ...state,
        hubTracks: mediaIndex.tracks,
        syncedBy: { deviceId: fromDeviceId, deviceName: fromDeviceName },
      };

      broadcastEvent('state-updated', {
        revision: state.revision,
        fromDeviceId,
        fromDeviceName,
        updatedAt: state.updatedAt,
      });

      sendJson(res, 200, payload);
      return;
    }

    // 5. Playback handoff between Windows & Android
    if (pathname === '/api/handoff' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const handoff = {
        id: crypto.randomUUID(),
        trackId: body.trackId,
        track: body.track || null,
        position: Number(body.position || 0),
        isPlaying: Boolean(body.isPlaying),
        fromDeviceId: body.fromDeviceId || 'unknown',
        fromDeviceName: body.fromDeviceName || 'Other device',
        createdAt: Date.now(),
      };
      state.handoff = handoff;
      saveState();
      broadcastEvent('handoff', handoff);
      sendJson(res, 200, { ok: true, handoff });
      return;
    }

    // 6. Media listing + rescan
    if (pathname === '/api/media' && req.method === 'GET') {
      if (reqUrl.searchParams.get('rescan') === '1') {
        mediaIndex = scanMusicFolders();
        broadcastEvent('media-updated', { count: mediaIndex.tracks.length });
      }
      sendJson(res, 200, {
        tracks: mediaIndex.tracks,
        folders: mediaIndex.folders,
        syncFolder: MUSIC_DIR,
      });
      return;
    }

    // 7. Upload audio file from Android Phone -> Windows Laptop sync folder
    if (pathname === '/api/media/upload' && req.method === 'POST') {
      const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'upload.mp3'));
      const filename = sanitizeFilename(rawName);
      const targetPath = path.join(MUSIC_DIR, filename);

      const writeStream = fs.createWriteStream(targetPath);
      await new Promise((resolve, reject) => {
        req.pipe(writeStream);
        writeStream.on('finish', resolve);
        writeStream.on('error', reject);
        req.on('error', reject);
      });

      mediaIndex = scanMusicFolders();
      const id = fileIdFor(targetPath);
      const track = mediaIndex.tracks.find((t) => t.id === id) || null;
      broadcastEvent('media-updated', { count: mediaIndex.tracks.length, uploaded: track });
      sendJson(res, 201, { ok: true, track, path: targetPath });
      return;
    }

    // 8. Stream audio file to phone/laptop with byte-range seeking
    if (pathname.startsWith('/api/media/') && req.method === 'GET') {
      const id = decodeURIComponent(pathname.replace('/api/media/', ''));
      const filePath = mediaIndex.pathById.get(id);
      if (!filePath) {
        mediaIndex = scanMusicFolders();
      }
      const resolved = mediaIndex.pathById.get(id);
      if (!resolved) {
        sendJson(res, 404, { error: 'Track not found on sync hub' });
        return;
      }
      streamAudioFile(req, res, resolved);
      return;
    }

    // 9. Add custom Windows music folder
    if (pathname === '/api/folders' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const folder = String(body.path || '').trim();
      if (!folder || !fs.existsSync(folder)) {
        sendJson(res, 400, { error: 'Folder path does not exist on this PC' });
        return;
      }
      if (!state.extraMusicFolders.includes(folder)) {
        state.extraMusicFolders.push(folder);
        saveState();
      }
      mediaIndex = scanMusicFolders();
      broadcastEvent('media-updated', { count: mediaIndex.tracks.length });
      sendJson(res, 200, { ok: true, folders: mediaIndex.folders, count: mediaIndex.tracks.length });
      return;
    }

    // Fall back to serving built app
    serveStatic(req, res, pathname);
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  const lans = getLanAddresses();
  console.log('');
  console.log('====================================================');
  console.log('  My Muzics — Windows LAN Wi-Fi Sync Hub');
  console.log('====================================================');
  console.log(`  Local PC:   http://localhost:${PORT}`);
  if (lans.length > 0) {
    for (const lan of lans) {
      console.log(`  Phone WiFi: ${lan.url}  (${lan.interface})`);
    }
  } else {
    console.log('  Phone WiFi: Connect to Wi-Fi to see LAN IP');
  }
  console.log(`  Sync Music: ${MUSIC_DIR}`);
  console.log(`  Indexed:    ${mediaIndex.tracks.length} audio files`);
  console.log('====================================================');
  console.log('');
});
