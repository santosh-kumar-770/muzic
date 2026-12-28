import type { Track } from '../types';

export interface QueueState {
  items: Track[];
  index: number;
}

export function setQueue(items: Track[], startTrackId?: string): QueueState {
  if (items.length === 0) return { items: [], index: -1 };
  if (!startTrackId) return { items: [...items], index: 0 };
  const idx = items.findIndex((t) => t.id === startTrackId);
  return { items: [...items], index: idx >= 0 ? idx : 0 };
}

export function addToQueue(state: QueueState, track: Track): QueueState {
  if (state.items.length === 0) {
    return { items: [track], index: 0 };
  }
  return { items: [...state.items, track], index: state.index };
}

export function moveQueueItem(state: QueueState, from: number, to: number): QueueState {
  if (
    from < 0 ||
    to < 0 ||
    from >= state.items.length ||
    to >= state.items.length ||
    from === to
  ) {
    return state;
  }

  const next = [...state.items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);

  let nextIndex = state.index;
  if (state.index === from) {
    nextIndex = to;
  } else if (from < state.index && to >= state.index) {
    nextIndex = state.index - 1;
  } else if (from > state.index && to <= state.index) {
    nextIndex = state.index + 1;
  }

  return { items: next, index: nextIndex };
}

export function removeQueueItemAt(state: QueueState, removeIdx: number): QueueState {
  if (removeIdx < 0 || removeIdx >= state.items.length) return state;
  const next = state.items.filter((_, i) => i !== removeIdx);
  if (next.length === 0) return { items: [], index: -1 };

  let nextIndex = state.index;
  if (removeIdx < state.index) {
    nextIndex = state.index - 1;
  } else if (removeIdx === state.index) {
    nextIndex = Math.min(state.index, next.length - 1);
  }
  return { items: next, index: nextIndex };
}

export function removeTrackIdFromQueue(
  state: QueueState,
  trackId: string
): { state: QueueState; removedCurrent: boolean } {
  const currentId = state.index >= 0 ? state.items[state.index]?.id : undefined;
  const removedCurrent = currentId === trackId;
  const nextItems = state.items.filter((t) => t.id !== trackId);

  if (nextItems.length === 0) {
    return { state: { items: [], index: -1 }, removedCurrent };
  }

  if (removedCurrent) {
    const clampedIdx = Math.min(Math.max(0, state.index), nextItems.length - 1);
    return { state: { items: nextItems, index: clampedIdx }, removedCurrent: true };
  }

  const newIdx = currentId ? nextItems.findIndex((t) => t.id === currentId) : -1;
  return {
    state: { items: nextItems, index: newIdx >= 0 ? newIdx : 0 },
    removedCurrent: false,
  };
}

export function shuffleQueueKeepingCurrent(items: Track[], currentTrackId?: string): QueueState {
  if (items.length === 0) return { items: [], index: -1 };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (currentTrackId) {
    const idx = copy.findIndex((t) => t.id === currentTrackId);
    if (idx > 0) {
      const [current] = copy.splice(idx, 1);
      copy.unshift(current);
    }
  }
  return { items: copy, index: 0 };
}
