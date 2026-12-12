import { getReputation } from './ratingService';

const CACHE_TTL = 60000;
const MAX_ENTRIES = 100;
const MAX_CONCURRENT = 4;
const ID_PATTERN = /^[a-f0-9]{24}$/;

const cache = new Map();
const pending = new Map();
const queue = [];

let active = 0;

function pruneCache() {
  const now = Date.now();

  for (const [id, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(id);
    }
  }

  while (cache.size > MAX_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
}

function drainQueue() {
  while (
    active < MAX_CONCURRENT &&
    queue.length > 0
  ) {
    const task = queue.shift();

    active += 1;

    Promise.resolve()
      .then(task.run)
      .then(task.resolve, task.reject)
      .finally(() => {
        active -= 1;
        drainQueue();
      });
  }
}

function schedule(run) {
  return new Promise((resolve, reject) => {
    queue.push({ run, resolve, reject });
    drainQueue();
  });
}

export function loadSellerReputation(userId) {
  if (
    typeof userId !== 'string' ||
    !ID_PATTERN.test(userId)
  ) {
    return Promise.reject(
      new Error('Identificador no valido.')
    );
  }

  pruneCache();

  const existing = cache.get(userId);

  if (existing) {
    return Promise.resolve(existing.value);
  }

  if (pending.has(userId)) {
    return pending.get(userId);
  }

  const request = schedule(async () => {
    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      15000
    );

    try {
      const value = await getReputation(
        userId,
        controller.signal
      );

      cache.set(userId, {
        value,
        expiresAt: Date.now() + CACHE_TTL,
      });

      pruneCache();

      return value;
    } finally {
      clearTimeout(timeout);
    }
  }).finally(() => {
    pending.delete(userId);
  });

  pending.set(userId, request);

  return request;
}
