import crypto from 'node:crypto';

export function stableJson(val) {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableJson).join(',')}]`;
  const keys = Object.keys(val).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(val[k])}`).join(',')}}`;
}

export function mergeTombstones(existing = {}, incoming = {}) {
  const out = { ...existing };
  for (const [id, tsRaw] of Object.entries(incoming || {})) {
    const ts = Number(tsRaw);
    if (!Number.isFinite(ts) || ts <= 0) continue;
    if (!out[id] || ts > out[id]) {
      out[id] = ts;
    }
  }
  return out;
}

export function mergePlaylists(serverList = [], clientList = [], deletedMap = {}) {
  const byId = new Map();
  for (const pl of serverList || []) {
    if (!pl?.id) continue;
    byId.set(pl.id, pl);
  }
  for (const pl of clientList || []) {
    if (!pl?.id || typeof pl.name !== 'string') continue;
    const deletedAt = deletedMap[pl.id] || 0;
    const incomingUpdated = Number(pl.updatedAt || 0);
    if (deletedAt > 0 && deletedAt >= incomingUpdated) continue;

    const existing = byId.get(pl.id);
    if (!existing) {
      byId.set(pl.id, {
        ...pl,
        trackIds: Array.isArray(pl.trackIds) ? Array.from(new Set(pl.trackIds)) : [],
      });
    } else if (incomingUpdated > Number(existing.updatedAt || 0)) {
      byId.set(pl.id, {
        ...existing,
        ...pl,
        trackIds: Array.isArray(pl.trackIds) ? Array.from(new Set(pl.trackIds)) : existing.trackIds,
      });
    }
  }
  return Array.from(byId.values())
    .filter((pl) => {
      const del = deletedMap[pl.id] || 0;
      return del === 0 || Number(pl.updatedAt || 0) > del;
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function mergeLikes(
  serverLiked = [],
  serverDeleted = {},
  clientLiked = [],
  clientDeleted = {},
  clientUpdatedAt = 0
) {
  const deletedLikedIds = mergeTombstones(serverDeleted, clientDeleted);
  const likedSet = new Set(serverLiked || []);

  // Remove any ID whose tombstone is active
  for (const id of Array.from(likedSet)) {
    if (deletedLikedIds[id]) likedSet.delete(id);
  }

  // Apply client likes only if not overridden by a newer tombstone
  for (const id of clientLiked || []) {
    if (typeof id !== 'string' || !id) continue;
    const delAt = deletedLikedIds[id] || 0;
    if (delAt === 0) {
      likedSet.add(id);
    } else if (clientUpdatedAt > delAt) {
      delete deletedLikedIds[id];
      likedSet.add(id);
    }
  }

  return {
    likedIds: Array.from(likedSet).sort(),
    deletedLikedIds,
  };
}

export function mergeRecents(serverRecents = [], clientRecents = [], max = 16) {
  const seen = new Set();
  const out = [];
  for (const id of [...(clientRecents || []), ...(serverRecents || [])]) {
    if (typeof id === 'string' && id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
    if (out.length >= max) break;
  }
  return out;
}

export function mergeTracks(serverTracks = [], clientTracks = []) {
  const byId = new Map();
  for (const t of serverTracks || []) {
    if (t?.id) byId.set(t.id, t);
  }
  for (const t of clientTracks || []) {
    if (!t?.id || t.origin === 'sample' || t.provider === 'sample' || t.source === 'studio') continue;
    // Never sync raw device-only audio blobs
    if (t.origin === 'local' || t.source === 'local') continue;
    const existing = byId.get(t.id);
    if (!existing) {
      byId.set(t.id, t);
    } else {
      const merged = { ...existing };
      if (!merged.embeddedLyrics && t.embeddedLyrics) merged.embeddedLyrics = t.embeddedLyrics;
      if (!merged.audioUrl && t.audioUrl) merged.audioUrl = t.audioUrl;
      if (!merged.duration && t.duration) merged.duration = t.duration;
      byId.set(t.id, merged);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}

export function mergeLyricsCache(serverCache = {}, clientCache = {}) {
  const out = { ...(serverCache || {}) };
  for (const [key, entry] of Object.entries(clientCache || {})) {
    if (!entry || typeof entry.rawText !== 'string') continue;
    const existing = out[key];
    if (!existing || Number(entry.updatedAt || 0) > Number(existing.updatedAt || 0)) {
      out[key] = entry;
    }
  }
  return out;
}

/**
 * Pure deterministic merge that reports `changed: false` when a repeated sync
 * produces identical state (prevents useless revision churn and SSE loops).
 */
export function applySyncMerge(currentState, incoming) {
  const deletedPlaylistIds = mergeTombstones(
    currentState.deletedPlaylistIds,
    incoming.deletedPlaylistIds
  );
  const playlists = mergePlaylists(
    currentState.playlists,
    incoming.playlists,
    deletedPlaylistIds
  );

  const { likedIds, deletedLikedIds } = mergeLikes(
    currentState.likedIds,
    currentState.deletedLikedIds,
    incoming.likedIds,
    incoming.deletedLikedIds,
    Number(incoming.updatedAt || 0)
  );

  const recentIds = Array.isArray(incoming.recentIds)
    ? mergeRecents(currentState.recentIds, incoming.recentIds)
    : currentState.recentIds || [];

  const tracks = Array.isArray(incoming.tracks)
    ? mergeTracks(currentState.tracks, incoming.tracks)
    : currentState.tracks || [];

  const lyricsCache = incoming.lyricsCache
    ? mergeLyricsCache(currentState.lyricsCache, incoming.lyricsCache)
    : currentState.lyricsCache || {};

  let eq = currentState.eq;
  let eqUpdatedAt = Number(currentState.eqUpdatedAt || 0);
  const incomingEqTs = Number(incoming.eqUpdatedAt || 0);
  if (incoming.eq && incomingEqTs > eqUpdatedAt) {
    eq = incoming.eq;
    eqUpdatedAt = incomingEqTs;
  }

  const prevComparable = {
    playlists: currentState.playlists || [],
    deletedPlaylistIds: currentState.deletedPlaylistIds || {},
    likedIds: currentState.likedIds || [],
    deletedLikedIds: currentState.deletedLikedIds || {},
    recentIds: currentState.recentIds || [],
    tracks: currentState.tracks || [],
    lyricsCache: currentState.lyricsCache || {},
    eq: currentState.eq || null,
  };

  const nextComparable = {
    playlists,
    deletedPlaylistIds,
    likedIds,
    deletedLikedIds,
    recentIds,
    tracks,
    lyricsCache,
    eq: eq || null,
  };

  const changed = stableJson(prevComparable) !== stableJson(nextComparable);

  return {
    changed,
    nextState: {
      ...currentState,
      playlists,
      deletedPlaylistIds,
      likedIds,
      deletedLikedIds,
      recentIds,
      tracks,
      lyricsCache,
      eq,
      eqUpdatedAt,
      revision: changed ? Number(currentState.revision || 1) + 1 : Number(currentState.revision || 1),
      updatedAt: changed ? Date.now() : Number(currentState.updatedAt || Date.now()),
    },
  };
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function safeEqualHex(a, b) {
  try {
    const ba = Buffer.from(String(a), 'hex');
    const bb = Buffer.from(String(b), 'hex');
    if (ba.length !== bb.length || ba.length === 0) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}
