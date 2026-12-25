// FOTMOB PLAYER PHOTO API HELPER (CENTRALIZED + LOCALSTORAGE CACHE + BATCH SQUAD)

(function () {
  const FOTMOB_API_BASE = 'https://fotmob-photo-api.vercel.app/api';
  const CACHE_KEY = 'bgs_fotmob_photo_cache_v1';
  const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
  const NULL_TTL_MS = 12 * 60 * 60 * 1000;      // 12 jam jika photoUrl null
  const MAX_BATCH_SIZE = 35;

  let memoryCache = loadCache();
  const inFlightRequests = new Map();

  function normalizeKey(name, team = '') {
    const n = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const t = String(team || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return `${t}::${n}`;
  }

  function loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(memoryCache));
    } catch (e) {
      // Jika localStorage penuh, buang entri terlama
      const entries = Object.entries(memoryCache).sort((a, b) => (a[1]?.ts || 0) - (b[1]?.ts || 0));
      const trimmed = entries.slice(Math.floor(entries.length / 2));
      memoryCache = Object.fromEntries(trimmed);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(memoryCache));
      } catch (_) {}
    }
  }

  function clearFotmobPhotoCache() {
    memoryCache = {};
    try {
      localStorage.removeItem(CACHE_KEY);
    } catch (_) {}
  }

  function getCachedPhoto(name, team = '') {
    if (!name) return undefined;
    const now = Date.now();
    const exactKey = normalizeKey(name, team);
    const nameOnlyKey = normalizeKey(name, '');

    const hit = memoryCache[exactKey] ?? memoryCache[nameOnlyKey];
    if (!hit) return undefined;

    const ttl = hit.url ? CACHE_TTL_MS : NULL_TTL_MS;
    if (now - (hit.ts || 0) > ttl) return undefined;

    return hit.url; // string URL atau null
  }

  function setCachedPhoto(name, team, url) {
    if (!name) return;
    const entry = { url: url || null, ts: Date.now() };
    memoryCache[normalizeKey(name, team)] = entry;
    if (url) {
      memoryCache[normalizeKey(name, '')] = entry;
    }
  }

  function applyFallbackAvatar(imgEl, playerName) {
    if (!imgEl) return;
    if (typeof window.handlePlayerImgError === 'function') {
      window.handlePlayerImgError(imgEl, playerName || 'Pemain');
      return;
    }
    const fallback = window.PLAIN_PERSON_HEADSHOT || '';
    if (fallback && imgEl.src !== fallback) {
      imgEl.src = fallback;
    }
  }

  /**
   * Ambil foto 1 pemain dari /api/photo (cek cache localStorage dulu)
   * @returns {Promise<string|null>}
   */
  async function fetchFotmobPhoto(name, team = '') {
    const cleanName = String(name || '').trim();
    const cleanTeam = String(team || '').trim();
    if (!cleanName) return null;

    const cached = getCachedPhoto(cleanName, cleanTeam);
    if (cached !== undefined) return cached;

    const reqKey = `single::${normalizeKey(cleanName, cleanTeam)}`;
    if (inFlightRequests.has(reqKey)) return inFlightRequests.get(reqKey);

    const promise = (async () => {
      try {
        const params = new URLSearchParams({ name: cleanName });
        if (cleanTeam) params.set('team', cleanTeam);

        const res = await fetch(`${FOTMOB_API_BASE}/photo?${params.toString()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        const url = data?.photoUrl || null;
        setCachedPhoto(cleanName, cleanTeam, url);
        saveCache();
        return url;
      } catch (err) {
        console.warn('FotMob /api/photo error:', cleanName, err?.message || err);
        return null;
      } finally {
        inFlightRequests.delete(reqKey);
      }
    })();

    inFlightRequests.set(reqKey, promise);
    return promise;
  }

  /**
   * Ambil foto banyak pemain sekaligus dari /api/squad (maks 35 nama/request)
   * @returns {Promise<Object>} map { "nama pemain lowercase": photoUrl|null }
   */
  async function fetchFotmobSquadPhotos(team, names = []) {
    const cleanTeam = String(team || '').trim();
    const resultMap = {};
    if (!Array.isArray(names) || names.length === 0) return resultMap;

    const uniqueNames = Array.from(
      new Set(names.map((n) => String(n || '').trim()).filter(Boolean))
    );

    const missingNames = [];
    uniqueNames.forEach((playerName) => {
      const cached = getCachedPhoto(playerName, cleanTeam);
      if (cached !== undefined) {
        resultMap[playerName.toLowerCase()] = cached;
      } else {
        missingNames.push(playerName);
      }
    });

    if (missingNames.length === 0) return resultMap;

    // Pecah per 35 nama sesuai batas endpoint /api/squad
    const chunks = [];
    for (let i = 0; i < missingNames.length; i += MAX_BATCH_SIZE) {
      chunks.push(missingNames.slice(i, i + MAX_BATCH_SIZE));
    }

    await Promise.all(
      chunks.map(async (chunk) => {
        const reqKey = `squad::${cleanTeam.toLowerCase()}::${chunk.join('|').toLowerCase()}`;
        if (inFlightRequests.has(reqKey)) {
          const shared = await inFlightRequests.get(reqKey);
          Object.assign(resultMap, shared);
          return;
        }

        const chunkPromise = (async () => {
          const chunkMap = {};
          try {
            const params = new URLSearchParams({
              team: cleanTeam,
              names: chunk.join(',')
            });
            const res = await fetch(`${FOTMOB_API_BASE}/squad?${params.toString()}`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const data = await res.json();
            const players = Array.isArray(data?.players) ? data.players : [];

            players.forEach((p) => {
              const qName = String(p?.query || p?.name || '').trim();
              const url = p?.photoUrl || null;
              if (qName) {
                setCachedPhoto(qName, cleanTeam, url);
                chunkMap[qName.toLowerCase()] = url;
              }
              if (p?.name && p.name.toLowerCase() !== qName.toLowerCase()) {
                setCachedPhoto(p.name, cleanTeam, url);
                chunkMap[p.name.toLowerCase()] = url;
              }
            });

            // Pastikan nama yang tidak ada di respons ikut di-cache null
            chunk.forEach((qName) => {
              const lower = qName.toLowerCase();
              if (!(lower in chunkMap)) {
                setCachedPhoto(qName, cleanTeam, null);
                chunkMap[lower] = null;
              }
            });

            saveCache();
          } catch (err) {
            console.warn('FotMob /api/squad error:', cleanTeam, err?.message || err);
          } finally {
            inFlightRequests.delete(reqKey);
          }
          return chunkMap;
        })();

        inFlightRequests.set(reqKey, chunkPromise);
        const resolved = await chunkPromise;
        Object.assign(resultMap, resolved);
      })
    );

    return resultMap;
  }

  /**
   * Pasang URL foto ke satu elemen <img> dengan lazy load + fallback onerror
   */
  function applyPhotoToImg(imgEl, url, playerName) {
    if (!imgEl) return;
    imgEl.loading = 'lazy';
    imgEl.referrerPolicy = 'no-referrer';

    if (!url) {
      applyFallbackAvatar(imgEl, playerName);
      return;
    }

    if (imgEl.dataset.fotmobLoadedUrl === url) return;
    imgEl.dataset.fotmobLoadedUrl = url;

    imgEl.onerror = () => {
      imgEl.onerror = null;
      applyFallbackAvatar(imgEl, playerName);
    };
    imgEl.src = url;
  }

  /**
   * Scan container dan muat semua <img data-fotmob-name="..." data-fotmob-team="...">
   * secara batch (1 request /api/squad per tim)
   */
  async function hydrateFotmobImages(rootEl = document) {
    if (!rootEl) return;
    const imgs = Array.from(rootEl.querySelectorAll('img[data-fotmob-name]'));
    if (imgs.length === 0) return;

    // Hormati Mode Hemat Data
    if (typeof dataSaverMode !== 'undefined' && dataSaverMode) {
      imgs.forEach((img) => {
        const fallback = window.PLAIN_PERSON_HEADSHOT || '';
        if (fallback) img.src = fallback;
      });
      return;
    }

    const byTeam = new Map();
    imgs.forEach((img) => {
      const name = (img.dataset.fotmobName || '').trim();
      const team = (img.dataset.fotmobTeam || '').trim();
      if (!name) return;

      // Isi langsung jika sudah ada di cache
      const cached = getCachedPhoto(name, team);
      if (cached !== undefined) {
        applyPhotoToImg(img, cached, name);
        return;
      }

      if (!byTeam.has(team)) byTeam.set(team, []);
      byTeam.get(team).push({ img, name });
    });

    await Promise.all(
      Array.from(byTeam.entries()).map(async ([team, items]) => {
        const names = items.map((x) => x.name);
        const photoMap = await fetchFotmobSquadPhotos(team, names);
        items.forEach(({ img, name }) => {
          const url = photoMap[name.toLowerCase()] ?? null;
          applyPhotoToImg(img, url, name);
        });
      })
    );
  }

  // Ekspor ke global window
  window.fetchFotmobPhoto = fetchFotmobPhoto;
  window.fetchFotmobSquadPhotos = fetchFotmobSquadPhotos;
  window.hydrateFotmobImages = hydrateFotmobImages;
  window.applyFotmobPhotoToImg = applyPhotoToImg;
  window.clearFotmobPhotoCache = clearFotmobPhotoCache;
})();
