// ==========================================
// BGS API CACHE & REQUEST DEDUPLICATION
// ==========================================
(function () {
  const memoryCache = new Map();
  const inFlightRequests = new Map();
  const STORAGE_PREFIX = 'bgs_apicache_';

  function getCacheRule(url) {
    const u = String(url).toLowerCase();

    // Foto pemain Wikipedia / Wikimedia -> simpan 24 jam
    if (u.includes('wikipedia.org') || u.includes('wikimedia.org')) {
      return { cacheable: true, ttl: 24 * 60 * 60 * 1000, persist: true };
    }

    // Klasemen / Standings -> simpan 10 menit
    if (u.includes('standings') || u.includes('klasemen')) {
      return { cacheable: true, ttl: 10 * 60 * 1000, persist: true };
    }

    // Detail pertandingan / Summary -> simpan 12 detik
    if (u.includes('summary') || u.includes('detail')) {
      return { cacheable: true, ttl: 12 * 1000, persist: false };
    }

    // Scoreboard / Jadwal Liga -> simpan 15 detik
    if (
      u.includes('site.api.espn.com') ||
      u.includes('replit.app') ||
      u.includes('vercel.app') ||
      u.includes('/api/')
    ) {
      return { cacheable: true, ttl: 15 * 1000, persist: false };
    }

    return { cacheable: false, ttl: 0, persist: false };
  }

  function readPersisted(key) {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Date.now() > parsed.expiresAt) {
        localStorage.removeItem(STORAGE_PREFIX + key);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function writePersisted(key, bodyText, status, expiresAt) {
    try {
      // Batasi ukuran item localStorage max 120KB agar tidak penuh
      if (bodyText.length > 120000) return;
      localStorage.setItem(
        STORAGE_PREFIX + key,
        JSON.stringify({ bodyText, status, expiresAt })
      );
    } catch (e) {
      // Bersihkan cache lama jika storage penuh
      Object.keys(localStorage)
        .filter((k) => k.startsWith(STORAGE_PREFIX))
        .slice(0, 10)
        .forEach((k) => localStorage.removeItem(k));
    }
  }

  const nativeFetch = window.fetch.bind(window);

  window.fetch = async function (input, init) {
    const method = (init?.method || 'GET').toUpperCase();
    const url = typeof input === 'string' ? input : input?.url || '';

    if (method !== 'GET' || !url) {
      return nativeFetch(input, init);
    }

    const rule = getCacheRule(url);
    if (!rule.cacheable) {
      return nativeFetch(input, init);
    }

    const now = Date.now();

    // 1. Cek Memory Cache
    const memHit = memoryCache.get(url);
    if (memHit && now < memHit.expiresAt) {
      return new Response(memHit.bodyText, {
        status: memHit.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 2. Cek LocalStorage Cache (untuk data jangka panjang seperti foto/klasemen)
    if (rule.persist) {
      const diskHit = readPersisted(url);
      if (diskHit) {
        memoryCache.set(url, diskHit);
        return new Response(diskHit.bodyText, {
          status: diskHit.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // 3. Request Deduplication (gabungkan jika URL sama sedang di-fetch bersamaan)
    if (inFlightRequests.has(url)) {
      const shared = await inFlightRequests.get(url);
      return new Response(shared.bodyText, {
        status: shared.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const networkPromise = (async () => {
      try {
        const res = await nativeFetch(input, init);
        const bodyText = await res.text();
        if (res.ok && bodyText) {
          const entry = {
            bodyText,
            status: res.status,
            expiresAt: Date.now() + rule.ttl
          };
          memoryCache.set(url, entry);
          if (rule.persist) {
            writePersisted(url, bodyText, res.status, entry.expiresAt);
          }
        }
        return { bodyText, status: res.status };
      } finally {
        inFlightRequests.delete(url);
      }
    })();

    inFlightRequests.set(url, networkPromise);
    const result = await networkPromise;

    return new Response(result.bodyText, {
      status: result.status,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  window.clearBGSApiCache = function () {
    memoryCache.clear();
    Object.keys(localStorage)
      .filter((k) => k.startsWith(STORAGE_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  };
})();
