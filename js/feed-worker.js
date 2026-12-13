// ==========================================
// BGS FEED WORKER (OFF-MAIN-THREAD FILTER & SORT)
// ==========================================

if (typeof window === 'undefined') {
  // === BERJALAN DI DALAM WEB WORKER ===
  self.onmessage = function (e) {
    const { requestId, events, filterTab, selectedLeague, searchQuery, favoriteMatchIds, favoriteTeamIds } = e.data || {};
    if (!Array.isArray(events)) {
      self.postMessage({ requestId, filtered: [] });
      return;
    }

    const q = String(searchQuery || '').trim().toLowerCase();
    const favMatches = new Set((favoriteMatchIds || []).map(String));
    const favTeams = new Set((favoriteTeamIds || []).map(String));

    const filtered = events.filter((evt) => {
      const comp = evt.competitions?.[0];
      if (!comp) return false;

      const state = evt.status?.type?.state || 'pre';
      const leagueId = String(evt.leagueId || '');
      const home = comp.competitors?.find((c) => c.homeAway === 'home') || comp.competitors?.[0];
      const away = comp.competitors?.find((c) => c.homeAway === 'away') || comp.competitors?.[1];

      // Filter Liga
      if (selectedLeague && selectedLeague !== 'all' && leagueId !== String(selectedLeague)) {
        return false;
      }

      // Filter Tab Status
      if (filterTab === 'live' && state !== 'in') return false;
      if (filterTab === 'upcoming' && state !== 'pre') return false;
      if (filterTab === 'finished' && state !== 'post') return false;
      if (filterTab === 'favorites') {
        const isFav =
          favMatches.has(String(evt.id)) ||
          favTeams.has(String(home?.team?.id)) ||
          favTeams.has(String(away?.team?.id));
        if (!isFav) return false;
      }

      // Filter Pencarian Teks
      if (q) {
        const homeName = (home?.team?.displayName || '').toLowerCase();
        const awayName = (away?.team?.displayName || '').toLowerCase();
        const leagueName = (evt.leagueName || '').toLowerCase();
        if (!homeName.includes(q) && !awayName.includes(q) && !leagueName.includes(q)) {
          return false;
        }
      }

      return true;
    });

    // Urutkan: LIVE di atas, lalu waktu kick-off
    const statePriority = { in: 0, pre: 1, post: 2 };
    filtered.sort((a, b) => {
      const sa = statePriority[a.status?.type?.state] ?? 1;
      const sb = statePriority[b.status?.type?.state] ?? 1;
      if (sa !== sb) return sa - sb;
      return new Date(a.date || 0) - new Date(b.date || 0);
    });

    self.postMessage({ requestId, filtered });
  };
} else {
  // === HELPER PEMANGGIL DARI HALAMAN UTAMA ===
  let feedWorkerInstance = null;
  let workerReqSeq = 0;
  const pendingCallbacks = new Map();

  try {
    feedWorkerInstance = new Worker('./js/feed-worker.js');
    feedWorkerInstance.onmessage = (e) => {
      const { requestId, filtered } = e.data || {};
      const resolve = pendingCallbacks.get(requestId);
      if (resolve) {
        pendingCallbacks.delete(requestId);
        resolve(filtered);
      }
    };
  } catch (err) {
    feedWorkerInstance = null;
  }

  window.filterEventsInWorker = function (payload) {
    return new Promise((resolve) => {
      if (!feedWorkerInstance) {
        resolve(payload.events || []);
        return;
      }
      const requestId = ++workerReqSeq;
      pendingCallbacks.set(requestId, resolve);
      feedWorkerInstance.postMessage({ requestId, ...payload });
    });
  };
}
