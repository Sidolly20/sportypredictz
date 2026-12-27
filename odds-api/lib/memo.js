// lib/memo.js - tiny in-memory cache for read-only database responses.
// Each key is kept for ttlMs. Errors are not cached, so a short outage never sticks.
const store = new Map();

function memo(key, ttlMs, load) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return Promise.resolve(hit.v);
  return Promise.resolve(load()).then((v) => {
    if (v !== undefined && v !== null) {
      store.set(key, { at: Date.now(), v });
      if (store.size > 500) store.delete(store.keys().next().value);
    }
    return v;
  });
}

module.exports = memo;
