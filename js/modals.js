// MODALS & DIALOG CONTROLLER MODULE (OBSIDIAN MATTE + MONTHLY PREDICTIONS + UPCOMING RANK BADGE + STANDINGS HIGHLIGHT + MULTI-PiP + POSTER + LINEUP TOGGLE)

let globalModalZIndex = 50;

function getNextZIndex() {
  globalModalZIndex += 2;
  return globalModalZIndex;
}

function checkResetZIndex() {
  const detailHidden = document.getElementById('detail-modal')?.classList.contains('hidden');
  const teamHidden = document.getElementById('team-detail-modal')?.classList.contains('hidden');
  const leagueHidden = document.getElementById('league-modal')?.classList.contains('hidden');
  const settingsHidden = document.getElementById('settings-modal')?.classList.contains('hidden');
  if (detailHidden && teamHidden && leagueHidden && settingsHidden) {
    globalModalZIndex = 50;
  }
}

let globalAudioCtx = null;

function getAudioContext() {
  if (!globalAudioCtx) {
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (AudioCtxClass) globalAudioCtx = new AudioCtxClass();
  }
  if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
    globalAudioCtx.resume();
  }
  return globalAudioCtx;
}

// ==========================================
// 1. SISTEM PREDIKSI BULANAN (AUTO RESET TIAP 1 BULAN + RIWAYAT BULANAN)
// ==========================================
const MONTHLY_PREDICT_STORAGE_KEY = 'bgs_monthly_predictions_v2';
const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function getCurrentMonthKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthKeyLabel(monthKey) {
  const [y, m] = String(monthKey || '').split('-');
  const mIdx = parseInt(m, 10) - 1;
  if (mIdx >= 0 && mIdx < 12 && y) {
    return `${MONTH_NAMES_ID[mIdx]} ${y}`;
  }
  return monthKey || 'Bulan Ini';
}

function computeMonthStats(items = []) {
  let won = 0;
  let lost = 0;
  let pending = 0;
  items.forEach((p) => {
    if (p.status === 'won') won++;
    else if (p.status === 'lost') lost++;
    else pending++;
  });
  const settled = won + lost;
  const winRate = settled > 0 ? Math.round((won / settled) * 100) : 0;
  const points = won * 10;
  return {
    total: items.length,
    won,
    lost,
    pending,
    winRate,
    points
  };
}

function loadMonthlyPredictionStore() {
  const currentKey = getCurrentMonthKey();
  let store = null;

  try {
    store = JSON.parse(localStorage.getItem(MONTHLY_PREDICT_STORAGE_KEY) || 'null');
  } catch (e) {
    store = null;
  }

  if (!store || typeof store !== 'object') {
    store = {
      activeMonth: currentKey,
      months: {
        [currentKey]: { predictions: [], archived: false }
      }
    };
  }

  if (!store.months || typeof store.months !== 'object') {
    store.months = {};
  }

  // Cek pergantian bulan -> arsipkan bulan lama & reset aktif ke bulan baru
  if (store.activeMonth && store.activeMonth !== currentKey) {
    const prevKey = store.activeMonth;
    if (store.months[prevKey]) {
      store.months[prevKey].archived = true;
      store.months[prevKey].closedAt = new Date().toISOString();
    }
    store.activeMonth = currentKey;
    if (!store.months[currentKey]) {
      store.months[currentKey] = { predictions: [], archived: false };
    }
    saveMonthlyPredictionStore(store);
  }

  if (!store.months[currentKey]) {
    store.months[currentKey] = { predictions: [], archived: false };
    saveMonthlyPredictionStore(store);
  }

  return store;
}

function saveMonthlyPredictionStore(store) {
  try {
    localStorage.setItem(MONTHLY_PREDICT_STORAGE_KEY, JSON.stringify(store));
  } catch (e) {
    console.error('Gagal menyimpan riwayat prediksi bulanan:', e);
  }
}

function settlePredictionsAgainstEvents(eventsList) {
  if (!Array.isArray(eventsList) || eventsList.length === 0) return;
  const store = loadMonthlyPredictionStore();
  let changed = false;

  Object.keys(store.months).forEach((mKey) => {
    const list = store.months[mKey]?.predictions || [];
    list.forEach((pred) => {
      if (pred.status !== 'pending') return;
      const evt = eventsList.find(
        (e) => String(e.id) === String(pred.eventId) || String(e.competitions?.[0]?.id) === String(pred.eventId)
      );
      if (!evt) return;

      const state = evt.status?.type?.state;
      if (state === 'post') {
        const comp = evt.competitions?.[0];
        const home = comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
        const away = comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
        const hScore = Number(home?.score);
        const aScore = Number(away?.score);

        if (!isNaN(hScore) && !isNaN(aScore)) {
          let actualPick = 'X';
          if (hScore > aScore) actualPick = '1';
          else if (aScore > hScore) actualPick = '2';

          pred.actualResult = actualPick;
          pred.finalScore = `${hScore} - ${aScore}`;
          pred.status = pred.pick === actualPick ? 'won' : 'lost';
          changed = true;
        }
      }
    });
  });

  if (changed) {
    saveMonthlyPredictionStore(store);
  }
}

function submitMonthlyMatchPrediction(eventId, pickChoice) {
  const store = loadMonthlyPredictionStore();
  const currentKey = store.activeMonth;
  const bucket = store.months[currentKey];

  const evt = (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents))
    ? cachedEvents.find((e) => String(e.id) === String(eventId) || String(e.competitions?.[0]?.id) === String(eventId))
    : null;

  const snap = currentModalMatchSnapshot && String(currentModalMatchSnapshot.eventId) === String(eventId)
    ? currentModalMatchSnapshot
    : null;

  const state = evt?.status?.type?.state || snap?.state || 'pre';
  if (state === 'post') {
    showFloatingMatchToast('warning', 'Pertandingan Selesai', 'Tebakan hanya dapat dipasang sebelum laga berakhir.');
    return;
  }

  let homeName = snap?.homeName || 'Home';
  let awayName = snap?.awayName || 'Away';
  let leagueName = snap?.leagueName || 'Pertandingan';
  let leagueId = snap?.leagueId || currentOpenModal?.leagueId || 'all';
  let matchDate = evt?.date || new Date().toISOString();

  if (evt) {
    const comp = evt.competitions?.[0];
    const home = comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
    const away = comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
    homeName = home?.team?.shortDisplayName || home?.team?.displayName || homeName;
    awayName = away?.team?.shortDisplayName || away?.team?.displayName || awayName;
    leagueName = evt.leagueName || leagueName;
    leagueId = evt.leagueId || leagueId;
  }

  const existingIdx = bucket.predictions.findIndex((p) => String(p.eventId) === String(eventId));
  const record = {
    eventId: String(eventId),
    leagueId,
    leagueName,
    homeName,
    awayName,
    pick: pickChoice, // '1' | 'X' | '2'
    status: 'pending',
    finalScore: null,
    matchDate,
    createdAt: new Date().toISOString()
  };

  if (existingIdx !== -1) {
    if (bucket.predictions[existingIdx].pick === pickChoice) {
      bucket.predictions.splice(existingIdx, 1);
      saveMonthlyPredictionStore(store);
      refreshPredictionPanelInModal(eventId);
      showFloatingMatchToast('warning', 'Tebakan Dibatalkan', `${homeName} vs ${awayName} dihapus dari tebakan bulan ini.`);
      return;
    }
    bucket.predictions[existingIdx] = record;
  } else {
    bucket.predictions.unshift(record);
  }

  saveMonthlyPredictionStore(store);
  refreshPredictionPanelInModal(eventId);

  const pickLabel = pickChoice === '1' ? `${homeName} Menang` : pickChoice === '2' ? `${awayName} Menang` : 'Hasil Seri (X)';
  showFloatingMatchToast('warning', `Tebakan Tersimpan (${formatMonthKeyLabel(currentKey)})`, `${homeName} vs ${awayName} • Pilihan: ${pickLabel}`);
}

function refreshPredictionPanelInModal(eventId) {
  const wrapper = document.getElementById('bgs-match-prediction-panel-wrap');
  if (wrapper) {
    wrapper.outerHTML = buildMatchPredictionPanelHtml(eventId);
  }
}

function buildMatchPredictionPanelHtml(eventId) {
  if (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents)) {
    settlePredictionsAgainstEvents(cachedEvents);
  }

  const store = loadMonthlyPredictionStore();
  const currentKey = store.activeMonth;
  const activeList = store.months[currentKey]?.predictions || [];
  const stats = computeMonthStats(activeList);
  const existing = activeList.find((p) => String(p.eventId) === String(eventId));

  const getBtnStyle = (choice) => {
    const selected = existing?.pick === choice;
    if (selected) {
      if (existing.status === 'won') {
        return 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-md';
      }
      if (existing.status === 'lost') {
        return 'bg-rose-500/20 border-rose-400/70 text-rose-200';
      }
      return 'bg-sky-500/25 border-sky-400 text-white shadow-md';
    }
    return 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-slate-300';
  };

  let statusPill = '';
  if (existing) {
    if (existing.status === 'won') {
      statusPill = `<span class="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">BENAR (+10 Poin)</span>`;
    } else if (existing.status === 'lost') {
      statusPill = `<span class="text-[9px] font-black px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/40">MELESET (${existing.finalScore || 'FT'})</span>`;
    } else {
      statusPill = `<span class="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">Menunggu Hasil</span>`;
    }
  }

  return `
    <div id="bgs-match-prediction-panel-wrap" class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 mb-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="flex items-center gap-1.5">
            <i class="fa-solid fa-bullseye text-emerald-400 text-xs"></i>
            <span class="text-[11px] font-extrabold text-white">Tebakan Bulan Ini</span>
            <span class="text-[9px] font-bold text-slate-400 bg-white/[0.05] px-1.5 py-0.5 rounded">${formatMonthKeyLabel(currentKey)}</span>
          </div>
          <div class="text-[9.5px] text-slate-400 mt-0.5">
            Skor: <strong class="text-emerald-400">${stats.points} pts</strong> • Akurasi <strong class="text-slate-200">${stats.winRate}%</strong> (${stats.won}W-${stats.lost}L) • Reset tiap tgl 1
          </div>
        </div>
        <button onclick="openMonthlyPredictionHistoryModal()" class="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] font-bold text-slate-200 flex items-center gap-1 shrink-0 transition">
          <i class="fa-solid fa-clock-rotate-left text-emerald-400 text-[9px]"></i>
          <span>Riwayat Bulanan</span>
        </button>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <button onclick="submitMonthlyMatchPrediction('${eventId}', '1')" class="py-2 px-2 rounded-xl border text-center transition ${getBtnStyle('1')}">
          <div class="text-[10px] font-black">1</div>
          <div class="text-[9px] opacity-85 truncate">Tuan Rumah</div>
        </button>
        <button onclick="submitMonthlyMatchPrediction('${eventId}', 'X')" class="py-2 px-2 rounded-xl border text-center transition ${getBtnStyle('X')}">
          <div class="text-[10px] font-black">X</div>
          <div class="text-[9px] opacity-85">Seri</div>
        </button>
        <button onclick="submitMonthlyMatchPrediction('${eventId}', '2')" class="py-2 px-2 rounded-xl border text-center transition ${getBtnStyle('2')}">
          <div class="text-[10px] font-black">2</div>
          <div class="text-[9px] opacity-85 truncate">Tamu</div>
        </button>
      </div>

      ${statusPill ? `<div class="flex items-center justify-between pt-0.5"><span class="text-[9.5px] text-slate-400">Pilihanmu: <strong class="text-white">${existing.pick === '1' ? 'Tuan Rumah (1)' : existing.pick === '2' ? 'Tamu (2)' : 'Seri (X)'}</strong></span>${statusPill}</div>` : ''}
    </div>
  `;
}

function openMonthlyPredictionHistoryModal(selectedMonthKey = null) {
  if (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents)) {
    settlePredictionsAgainstEvents(cachedEvents);
  }

  const store = loadMonthlyPredictionStore();
  const monthKeys = Object.keys(store.months).sort((a, b) => b.localeCompare(a));
  const activeViewKey = selectedMonthKey && store.months[selectedMonthKey] ? selectedMonthKey : store.activeMonth;
  const bucket = store.months[activeViewKey] || { predictions: [], archived: false };
  const stats = computeMonthStats(bucket.predictions);

  document.getElementById('bgs-monthly-history-modal')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'bgs-monthly-history-modal';
  overlay.className = 'fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4';
  overlay.style.zIndex = getNextZIndex() + 12;

  const monthTabsHtml = monthKeys.map((k) => {
    const isSel = k === activeViewKey;
    const isCurr = k === store.activeMonth;
    return `
      <button onclick="openMonthlyPredictionHistoryModal('${k}')"
        class="px-3 py-1.5 rounded-xl text-[10px] font-extrabold whitespace-nowrap border transition ${
          isSel
            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
            : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-slate-200'
        }">
        ${formatMonthKeyLabel(k)} ${isCurr ? '(Aktif)' : ''}
      </button>
    `;
  }).join('');

  const listHtml = bucket.predictions.length === 0
    ? `<div class="text-center py-8 text-slate-400 text-xs">Belum ada catatan tebakan pada bulan ${formatMonthKeyLabel(activeViewKey)}.</div>`
    : bucket.predictions.map((p) => {
        const badge = p.status === 'won'
          ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">BENAR</span>`
          : p.status === 'lost'
          ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-500/20 text-rose-300 border border-rose-400/40">SALAH</span>`
          : `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/15 text-amber-300 border border-amber-400/30">PENDING</span>`;

        const pickText = p.pick === '1' ? `${p.homeName} (1)` : p.pick === '2' ? `${p.awayName} (2)` : 'Seri (X)';

        return `
          <div class="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07] flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-[9px] text-slate-400 font-bold truncate">${p.leagueName}</div>
              <div class="text-xs font-extrabold text-white truncate mt-0.5">${p.homeName} vs ${p.awayName}</div>
              <div class="text-[10px] text-slate-300 mt-0.5">
                Tebakan: <strong class="text-sky-300">${pickText}</strong>
                ${p.finalScore ? ` • Skor: <strong class="text-white">${p.finalScore}</strong>` : ''}
              </div>
            </div>
            <div class="shrink-0">${badge}</div>
          </div>
        `;
      }).join('');

  overlay.innerHTML = `
    <div class="bg-[#131822] border border-white/15 rounded-3xl max-w-md w-full p-4 space-y-3 shadow-2xl max-h-[82vh] flex flex-col">
      <div class="flex items-center justify-between pb-2 border-b border-white/[0.07]">
        <div>
          <h3 class="text-sm font-extrabold text-white flex items-center gap-2">
            <i class="fa-solid fa-calendar-check text-emerald-400"></i> Riwayat Prediksi Bulanan
          </h3>
          <p class="text-[10px] text-slate-400">Otomatis reset & diarsipkan setiap pergantian bulan</p>
        </div>
        <button onclick="document.getElementById('bgs-monthly-history-modal')?.remove()" class="w-7 h-7 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-slate-300 flex items-center justify-center text-xs">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <!-- Pilihan Bulan -->
      <div class="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        ${monthTabsHtml}
      </div>

      <!-- Ringkasan Statistik Bulan Terpilih -->
      <div class="grid grid-cols-4 gap-2 bg-[#0b0e14] p-2.5 rounded-2xl border border-white/[0.07] text-center">
        <div>
          <div class="text-xs font-black text-white">${stats.total}</div>
          <div class="text-[9px] text-slate-400">Total</div>
        </div>
        <div>
          <div class="text-xs font-black text-emerald-400">${stats.won}</div>
          <div class="text-[9px] text-slate-400">Benar</div>
        </div>
        <div>
          <div class="text-xs font-black text-rose-400">${stats.lost}</div>
          <div class="text-[9px] text-slate-400">Salah</div>
        </div>
        <div>
          <div class="text-xs font-black text-amber-300">${stats.winRate}%</div>
          <div class="text-[9px] text-slate-400">Win Rate</div>
        </div>
      </div>

      <!-- Daftar Riwayat -->
      <div class="space-y-2 overflow-y-auto flex-1 pr-0.5">
        ${listHtml}
      </div>
    </div>
  `;

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  document.body.appendChild(overlay);
}

// ==========================================
// 2. POSISI KLASEMEN KECIL DI DEKAT LOGO (PERTANDINGAN MENDATANG)
// ==========================================
const STANDINGS_RANK_CACHE_KEY = 'bgs_standings_rank_cache_v1';
const STANDINGS_RANK_TTL = 30 * 60 * 1000; // 30 menit
const leagueRankMemCache = new Map();
const leagueRankInFlight = new Map();

function normalizeTeamKeyForRank(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|afc|fk|sk|cd|ud|rcd|ca|club|united|utd)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function loadRankCacheFromDisk(leagueId) {
  try {
    const raw = JSON.parse(localStorage.getItem(STANDINGS_RANK_CACHE_KEY) || '{}');
    const entry = raw[leagueId];
    if (entry && Date.now() - entry.ts < STANDINGS_RANK_TTL) {
      return entry.map;
    }
  } catch (e) {}
  return null;
}

function saveRankCacheToDisk(leagueId, rankMapObj) {
  try {
    const raw = JSON.parse(localStorage.getItem(STANDINGS_RANK_CACHE_KEY) || '{}');
    raw[leagueId] = { ts: Date.now(), map: rankMapObj };
    localStorage.setItem(STANDINGS_RANK_CACHE_KEY, JSON.stringify(raw));
  } catch (e) {}
}

async function getLeagueStandingsRankMap(leagueId) {
  const normLeague = normalizeLiga1LeagueId(leagueId);
  if (!normLeague || normLeague === 'all') return null;

  if (leagueRankMemCache.has(normLeague)) {
    return leagueRankMemCache.get(normLeague);
  }

  const diskMap = loadRankCacheFromDisk(normLeague);
  if (diskMap) {
    leagueRankMemCache.set(normLeague, diskMap);
    return diskMap;
  }

  if (leagueRankInFlight.has(normLeague)) {
    return leagueRankInFlight.get(normLeague);
  }

  const fetchTask = (async () => {
    try {
      const rankMap = {};
      const res = await fetch(`https://site.api.espn.com/apis/v2/sports/soccer/${normLeague}/standings`);
      if (res.ok) {
        const json = await res.json();
        const groups = json?.children || (json?.standings ? [json] : []);
        groups.forEach((grp) => {
          const entries = grp?.standings?.entries || [];
          entries.forEach((entry, idx) => {
            const rankStat = entry.stats?.find((s) => s.name === 'rank' || s.type === 'rank');
            const rankVal = Number(rankStat?.value || rankStat?.displayValue) || (idx + 1);
            const tId = String(entry.team?.id || '');
            const tName = normalizeTeamKeyForRank(entry.team?.displayName || entry.team?.name);
            const tShort = normalizeTeamKeyForRank(entry.team?.shortDisplayName);

            if (tId) rankMap[`id_${tId}`] = rankVal;
            if (tName) rankMap[`name_${tName}`] = rankVal;
            if (tShort) rankMap[`name_${tShort}`] = rankVal;
          });
        });
      }

      if (Object.keys(rankMap).length > 0) {
        leagueRankMemCache.set(normLeague, rankMap);
        saveRankCacheToDisk(normLeague, rankMap);
      }
      return rankMap;
    } catch (e) {
      return null;
    } finally {
      leagueRankInFlight.delete(normLeague);
    }
  })();

  leagueRankInFlight.set(normLeague, fetchTask);
  return fetchTask;
}

function lookupTeamRankInMap(rankMap, teamId, teamName) {
  if (!rankMap) return null;
  if (teamId && rankMap[`id_${teamId}`]) return rankMap[`id_${teamId}`];
  const nKey = normalizeTeamKeyForRank(teamName);
  if (nKey && rankMap[`name_${nKey}`]) return rankMap[`name_${nKey}`];
  return null;
}

let rankBadgeObserverTimer = null;

async function applyUpcomingMatchRankBadges() {
  if (typeof cachedEvents === 'undefined' || !Array.isArray(cachedEvents)) return;

  const upcomingEvents = cachedEvents.filter((e) => e?.status?.type?.state === 'pre');
  if (upcomingEvents.length === 0) return;

  // Ambil daftar liga unik dari laga mendatang (batasi max 8 liga per siklus agar tetap ringan)
  const uniqueLeagues = Array.from(
    new Set(upcomingEvents.map((e) => e.leagueId).filter((id) => id && id !== 'all'))
  ).slice(0, 8);

  const leagueMaps = {};
  await Promise.all(
    uniqueLeagues.map(async (lid) => {
      const m = await getLeagueStandingsRankMap(lid);
      if (m) leagueMaps[normalizeLiga1LeagueId(lid)] = m;
    })
  );

  // Tempelkan badge posisi klasemen ke kartu pertandingan mendatang di DOM
  upcomingEvents.forEach((evt) => {
    const lid = normalizeLiga1LeagueId(evt.leagueId);
    const rMap = leagueMaps[lid];
    if (!rMap) return;

    const comp = evt.competitions?.[0];
    const home = comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
    const away = comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
    if (!home || !away) return;

    const hRank = lookupTeamRankInMap(rMap, home.team?.id, home.team?.displayName || home.team?.shortDisplayName);
    const aRank = lookupTeamRankInMap(rMap, away.team?.id, away.team?.displayName || away.team?.shortDisplayName);
    if (!hRank && !aRank) return;

    // Cari kartu pertandingan yang memanggil openMatchDetail dengan eventId ini
    const cardEls = document.querySelectorAll(`[onclick*="'${evt.id}'"], [onclick*='"${evt.id}"']`);
    cardEls.forEach((card) => {
      if (card.closest('#detail-modal')) return;
      const imgs = card.querySelectorAll('img');
      // Biasanya ada 1 logo liga (kecil) + 2 logo tim (lebih besar), ambil 2 logo tim terakhir
      const teamImgs = imgs.length >= 3 ? [imgs[imgs.length - 2], imgs[imgs.length - 1]] : Array.from(imgs).slice(0, 2);
      if (teamImgs.length < 2) return;

      [
        { img: teamImgs[0], rank: hRank, side: 'home' },
        { img: teamImgs[1], rank: aRank, side: 'away' }
      ].forEach(({ img, rank, side }) => {
        if (!rank || !img || !img.parentElement) return;
        const parent = img.parentElement;
        if (getComputedStyle(parent).position === 'static') {
          parent.style.position = 'relative';
        }
        let badge = parent.querySelector(`.bgs-rank-pill-${side}`);
        if (!badge) {
          badge = document.createElement('span');
          badge.className = `bgs-rank-pill-${side} absolute -bottom-1 -right-1.5 px-1 py-[1px] rounded-md bg-[#0b0e14]/95 border border-emerald-400/45 text-emerald-300 text-[8.5px] font-black leading-none shadow tabular-nums z-10`;
          parent.appendChild(badge);
        }
        badge.textContent = `#${rank}`;
        badge.title = `Posisi Klasemen: #${rank}`;
      });
    });
  });
}

// Pantau perubahan daftar pertandingan agar badge klasemen otomatis terpasang
document.addEventListener('DOMContentLoaded', () => {
  const observer = new MutationObserver(() => {
    clearTimeout(rankBadgeObserverTimer);
    rankBadgeObserverTimer = setTimeout(() => {
      applyUpcomingMatchRankBadges();
    }, 350);
  });
  observer.observe(document.body, { childList: true, subtree: true });
});

// ==========================================
// 3. SOROTAN & BAYANGAN TIM DI KLASEMEN DETAIL PERTANDINGAN
// ==========================================
function highlightTeamsInModalStandings(container, homeTeamId, awayTeamId, homeName = '', awayName = '') {
  if (!container) return;

  const hId = String(homeTeamId || '');
  const aId = String(awayTeamId || '');
  const hNorm = normalizeTeamKeyForRank(homeName);
  const aNorm = normalizeTeamKeyForRank(awayName);

  const candidateRows = container.querySelectorAll('tr, [data-team-id], [onclick*="openTeamDetail"]');
  let firstHighlighted = null;

  candidateRows.forEach((el) => {
    const row = el.tagName === 'TR' ? el : (el.closest('tr') || el);
    if (!row || row.dataset.bgsHighlighted === '1') return;

    const attrId = String(row.getAttribute('data-team-id') || '');
    const htmlStr = row.innerHTML || '';
    const textNorm = normalizeTeamKeyForRank(row.textContent || '');

    const isHome =
      (hId && (attrId === hId || htmlStr.includes(`'${hId}'`) || htmlStr.includes(`"${hId}"`))) ||
      (hNorm.length >= 4 && textNorm.includes(hNorm));

    const isAway =
      (aId && (attrId === aId || htmlStr.includes(`'${aId}'`) || htmlStr.includes(`"${aId}"`))) ||
      (aNorm.length >= 4 && textNorm.includes(aNorm));

    if (!isHome && !isAway) return;

    row.dataset.bgsHighlighted = '1';
    if (!firstHighlighted) firstHighlighted = row;

    if (isHome) {
      row.style.background = 'linear-gradient(90deg, rgba(56, 189, 248, 0.18) 0%, rgba(16, 185, 129, 0.08) 65%, rgba(19, 24, 34, 0.4) 100%)';
      row.style.boxShadow = 'inset 3px 0 0 #38bdf8, 0 4px 18px rgba(56, 189, 248, 0.16)';
    } else {
      row.style.background = 'linear-gradient(90deg, rgba(16, 185, 129, 0.18) 0%, rgba(20, 184, 166, 0.08) 65%, rgba(19, 24, 34, 0.4) 100%)';
      row.style.boxShadow = 'inset 3px 0 0 #10b981, 0 4px 18px rgba(16, 185, 129, 0.16)';
    }
    row.style.borderRadius = '10px';
    row.style.position = 'relative';

    // Tambahkan tag kecil HOME / AWAY di sebelah nama klub jika belum ada
    const nameCell = row.querySelector('td:nth-child(2), .team-name, span');
    if (nameCell && !row.querySelector('.bgs-standing-side-tag')) {
      const tag = document.createElement('span');
      tag.className = `bgs-standing-side-tag ml-1.5 px-1.5 py-[1px] rounded text-[8px] font-black uppercase tracking-wider ${
        isHome
          ? 'bg-sky-500/25 text-sky-300 border border-sky-400/40'
          : 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
      }`;
      tag.textContent = isHome ? 'HOME' : 'AWAY';
      nameCell.appendChild(tag);
    }
  });

  if (firstHighlighted && typeof firstHighlighted.scrollIntoView === 'function') {
    setTimeout(() => {
      firstHighlighted.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 150);
  }
}

// ==========================================
// FLOATING ANIMATED EVENT TOAST (NOTIFIKASI MENGAMBANG)
// ==========================================
const FLOATING_TOAST_META = {
  goal: {
    title: 'GOOOAAAL!',
    icon: 'fa-solid fa-futbol fa-bounce',
    accent: 'border-emerald-400/50 bg-gradient-to-r from-emerald-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
  },
  kickoff1: {
    title: 'KICK OFF BABAK 1',
    icon: 'fa-solid fa-whistle fa-beat-fade',
    accent: 'border-sky-400/50 bg-gradient-to-r from-sky-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-sky-500/20 text-sky-300 border-sky-400/40'
  },
  kickoff2: {
    title: 'KICK OFF BABAK 2',
    icon: 'fa-solid fa-play fa-beat-fade',
    accent: 'border-sky-400/50 bg-gradient-to-r from-sky-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-sky-500/20 text-sky-300 border-sky-400/40'
  },
  halftime: {
    title: 'HALF TIME (HT)',
    icon: 'fa-solid fa-pause fa-fade',
    accent: 'border-amber-400/50 bg-gradient-to-r from-amber-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/40'
  },
  fulltime: {
    title: 'FULL TIME (FT)',
    icon: 'fa-solid fa-flag-checkered fa-bounce',
    accent: 'border-emerald-400/50 bg-gradient-to-r from-emerald-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
  },
  yellow: {
    title: 'KARTU KUNING',
    icon: 'fa-solid fa-square fa-shake text-amber-400',
    accent: 'border-amber-400/50 bg-gradient-to-r from-amber-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/40'
  },
  red: {
    title: 'KARTU MERAH!',
    icon: 'fa-solid fa-square fa-shake text-rose-500',
    accent: 'border-rose-500/60 bg-gradient-to-r from-rose-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-rose-500/20 text-rose-300 border-rose-400/40'
  },
  corner: {
    title: 'TENDANGAN SUDUT (CORNER)',
    icon: 'fa-solid fa-flag fa-beat',
    accent: 'border-indigo-400/50 bg-gradient-to-r from-indigo-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
  },
  lineup: {
    title: 'LINEUP RESMI RILIS',
    icon: 'fa-solid fa-users-line fa-fade',
    accent: 'border-teal-400/50 bg-gradient-to-r from-teal-950/95 via-[#131822]/95 to-[#131822]/95',
    badgeBg: 'bg-teal-500/20 text-teal-300 border-teal-400/40'
  },
  warning: {
    title: 'INFO',
    icon: 'fa-solid fa-circle-info',
    accent: 'border-amber-400/50 bg-[#131822]/95',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/40'
  }
};

function ensureFloatingToastContainer() {
  let container = document.getElementById('bgs-floating-toast-stack');
  if (!container) {
    container = document.createElement('div');
    container.id = 'bgs-floating-toast-stack';
    container.className = 'fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-sm space-y-2 pointer-events-none';
    document.body.appendChild(container);
  }
  return container;
}

function showFloatingMatchToast(type, subtitle, detailText = '', onClickPayload = null) {
  if (typeof soundSettings !== 'undefined') {
    if (!soundSettings.master && type !== 'warning') return;
    if (soundSettings.floatingToast === false && type !== 'warning') return;
    if (type !== 'warning' && soundSettings[type] === false) return;
  }

  const meta = FLOATING_TOAST_META[type] || FLOATING_TOAST_META.goal;
  const container = ensureFloatingToastContainer();

  while (container.children.length >= 2) {
    container.firstElementChild?.remove();
  }

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto rounded-2xl border ${meta.accent} backdrop-blur-md p-3 shadow-2xl flex items-center gap-3 transition-all duration-300 transform -translate-y-6 opacity-0 cursor-pointer`;

  toast.innerHTML = `
    <div class="w-10 h-10 rounded-xl border ${meta.badgeBg} flex items-center justify-center shrink-0 text-base">
      <i class="${meta.icon}"></i>
    </div>
    <div class="min-w-0 flex-1">
      <div class="flex items-center justify-between gap-1">
        <span class="text-[10px] font-black tracking-wider uppercase text-white">${meta.title}</span>
        <span class="text-[9px] text-slate-400 font-bold">FAVORIT</span>
      </div>
      <div class="text-xs font-extrabold text-slate-100 truncate mt-0.5">${subtitle}</div>
      ${detailText ? `<div class="text-[10px] text-slate-300 truncate mt-0.5">${detailText}</div>` : ''}
    </div>
    <button class="text-slate-400 hover:text-white p-1 shrink-0" aria-label="Tutup">
      <i class="fa-solid fa-xmark text-xs"></i>
    </button>
  `;

  toast.onclick = (e) => {
    if (e.target.closest('button')) {
      toast.remove();
      return;
    }
    if (onClickPayload && onClickPayload.eventId) {
      openMatchDetail(onClickPayload.leagueId, onClickPayload.eventId, onClickPayload.leagueName);
    }
    toast.remove();
  };

  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('-translate-y-6', 'opacity-0');
    toast.classList.add('translate-y-0', 'opacity-100');
  });

  setTimeout(() => {
    toast.classList.add('-translate-y-4', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

// ==========================================
// PEMANTAU EVENT LAGA / TIM FAVORIT (AUTO TOAST + SOUND)
// ==========================================
const favoriteLiveSnapshots = new Map();
const triggeredFavoriteEventKeys = new Set();

function isEventOrTeamFavorited(evt) {
  if (!evt) return false;
  const comp = evt.competitions?.[0];
  const homeId = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.id;
  const awayId = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.id;
  const matchFav = typeof isFavorite === 'function' ? isFavorite(evt.id) : false;
  const homeFav = typeof isTeamFavorite === 'function' ? isTeamFavorite(homeId) : false;
  const awayFav = typeof isTeamFavorite === 'function' ? isTeamFavorite(awayId) : false;
  return matchFav || homeFav || awayFav;
}

function buildDetailEventKey(eventId, d, idx) {
  const txt = String(d.type?.text || d.text || '').toLowerCase();
  const clock = String(d.clock?.displayValue || idx).replace(/'/g, '').trim();
  const pName = d.participants?.[0]?.athlete?.displayName || '';
  return `${eventId}_det_${txt}_${clock}_${pName}`;
}

function processFavoriteLiveNotification(evt) {
  if (!evt || !isEventOrTeamFavorited(evt)) return;

  const comp = evt.competitions?.[0];
  if (!comp) return;

  const home = comp.competitors?.find(c => c.homeAway === 'home');
  const away = comp.competitors?.find(c => c.homeAway === 'away');
  const homeName = home?.team?.shortDisplayName || home?.team?.displayName || 'Home';
  const awayName = away?.team?.shortDisplayName || away?.team?.displayName || 'Away';
  const hScore = Number(home?.score) || 0;
  const aScore = Number(away?.score) || 0;
  const state = evt.status?.type?.state || 'pre';
  const shortDetail = String(evt.status?.type?.shortDetail || '').toUpperCase();
  const matchTitle = `${homeName} ${hScore} - ${aScore} ${awayName}`;
  const clickPayload = {
    leagueId: evt.leagueId || 'all',
    eventId: evt.id,
    leagueName: evt.leagueName || 'Pertandingan'
  };

  const detailsList = evt.details || comp.details || [];
  const prev = favoriteLiveSnapshots.get(String(evt.id));

  if (!prev) {
    if (Array.isArray(detailsList)) {
      detailsList.forEach((d, idx) => {
        triggeredFavoriteEventKeys.add(buildDetailEventKey(evt.id, d, idx));
      });
    }
    favoriteLiveSnapshots.set(String(evt.id), {
      state,
      shortDetail,
      hScore,
      aScore
    });
    return;
  }

  if (prev.state === 'pre' && state === 'in') {
    const key = `${evt.id}_ko1`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('kickoff1');
      showFloatingMatchToast('kickoff1', `${homeName} vs ${awayName}`, 'Pertandingan telah dimulai!', clickPayload);
    }
  }

  if (prev.shortDetail !== 'HT' && shortDetail === 'HT') {
    const key = `${evt.id}_ht`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('halftime');
      showFloatingMatchToast('halftime', matchTitle, 'Babak pertama berakhir (HT)', clickPayload);
    }
  }

  if (prev.shortDetail === 'HT' && state === 'in' && shortDetail !== 'HT') {
    const key = `${evt.id}_ko2`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('kickoff2');
      showFloatingMatchToast('kickoff2', matchTitle, 'Babak kedua dimulai!', clickPayload);
    }
  }

  if (state === 'in' && (hScore > prev.hScore || aScore > prev.aScore)) {
    const scorerSide = hScore > prev.hScore ? homeName : awayName;
    const key = `${evt.id}_goal_${hScore}_${aScore}`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('goal');
      showFloatingMatchToast('goal', matchTitle, `Gol dicetak oleh ${scorerSide} (${shortDetail || 'LIVE'})`, clickPayload);
    }
  }

  if (prev.state === 'in' && state === 'post') {
    const key = `${evt.id}_ft`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('fulltime');
      showFloatingMatchToast('fulltime', matchTitle, 'Pertandingan selesai (FT)', clickPayload);
    }
  }

  if (state === 'in' && Array.isArray(detailsList)) {
    detailsList.forEach((d, idx) => {
      const evKey = buildDetailEventKey(evt.id, d, idx);
      if (triggeredFavoriteEventKeys.has(evKey)) return;
      triggeredFavoriteEventKeys.add(evKey);

      const txt = String(d.type?.text || d.text || '').toLowerCase();
      const rawClock = String(d.clock?.displayValue || idx).replace(/'/g, '').trim();
      const pName = d.participants?.[0]?.athlete?.displayName || '';

      if (txt.includes('red') || txt.includes('merah')) {
        playEventSound('red');
        showFloatingMatchToast('red', matchTitle, `Kartu Merah ${pName ? '(' + pName + ')' : ''} • ${rawClock}'`, clickPayload);
      } else if (txt.includes('yellow') || txt.includes('kuning')) {
        playEventSound('yellow');
        showFloatingMatchToast('yellow', matchTitle, `Kartu Kuning ${pName ? '(' + pName + ')' : ''} • ${rawClock}'`, clickPayload);
      } else if (txt.includes('corner') || txt.includes('sudut')) {
        playEventSound('corner');
        showFloatingMatchToast('corner', matchTitle, `Tendangan Sudut • ${rawClock}'`, clickPayload);
      }
    });
  }

  favoriteLiveSnapshots.set(String(evt.id), {
    state,
    shortDetail,
    hScore,
    aScore
  });
}

// ==========================================
// MULTI-MATCH FLOATING WIDGET (IN-APP CARD + HD EXTERNAL PiP KELUAR WEB)
// ==========================================
const PINNED_FLOAT_MATCHES_KEY = 'bgs_pinned_float_matches_v2';
const MAX_PINNED_FLOAT_MATCHES = 3;

let currentModalMatchSnapshot = null;
let currentPosterMatchData = null;

let pinnedFloatMatches = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(PINNED_FLOAT_MATCHES_KEY) || 'null');
    if (Array.isArray(saved)) return saved.slice(0, MAX_PINNED_FLOAT_MATCHES);
    const legacy = JSON.parse(localStorage.getItem('bgs_pinned_float_match_v1') || 'null');
    if (legacy && legacy.eventId) {
      localStorage.removeItem('bgs_pinned_float_match_v1');
      return [legacy];
    }
  } catch (e) {}
  return [];
})();

let pipCanvas = null;
let pipVideo = null;
let pipLogoCache = {};

function initPiPElements() {
  if (!pipCanvas) {
    pipCanvas = document.createElement('canvas');
    pipCanvas.width = 640;
    pipCanvas.height = 640;
  }

  if (!pipVideo) {
    pipVideo = document.createElement('video');
    pipVideo.muted = true;
    pipVideo.playsInline = true;
    pipVideo.style.position = 'fixed';
    pipVideo.style.width = '1px';
    pipVideo.style.height = '1px';
    pipVideo.style.opacity = '0';
    pipVideo.style.pointerEvents = 'none';
    document.body.appendChild(pipVideo);
  }
}

function loadPiPLogoImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    if (pipLogoCache[url]) return resolve(pipLogoCache[url]);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      pipLogoCache[url] = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, radius);
  } else {
    ctx.rect(x, y, width, height);
  }
}

async function drawFloatingScoreToCanvas() {
  if (!pinnedFloatMatches.length) return;
  initPiPElements();

  const ctx = pipCanvas.getContext('2d');
  const w = pipCanvas.width;   // 640
  const h = pipCanvas.height;  // 640

  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#131822';
  drawRoundedRectPath(ctx, 20, 20, w - 40, h - 40, 44);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const logoPairs = await Promise.all(
    pinnedFloatMatches.map(async (m) => ({
      homeImg: await loadPiPLogoImage(m.homeLogo),
      awayImg: await loadPiPLogoImage(m.awayLogo)
    }))
  );

  // MODE A: 1 PERTANDINGAN
  if (pinnedFloatMatches.length === 1) {
    const m = pinnedFloatMatches[0];
    const { homeImg, awayImg } = logoPairs[0];
    const isLive = m.state === 'in';

    const cleanLeague = (m.leagueName || 'LIVE SCORE')
      .replace(/20\d{2}[\s/-]*\d{2}/g, '')
      .trim()
      .toUpperCase();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cleanLeague.substring(0, 24) || 'BGS SCOREHUB', w / 2, 82);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 108);
    ctx.lineTo(w - 60, 108);
    ctx.stroke();

    const drawSingleTeam = (img, name, centerX) => {
      const boxSize = 136;
      const boxY = 165;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      drawRoundedRectPath(ctx, centerX - boxSize / 2, boxY, boxSize, boxSize, 32);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const logoSize = 96;
      const logoPad = (boxSize - logoSize) / 2;

      if (img) {
        const ratio = Math.min(logoSize / (img.width || logoSize), logoSize / (img.height || logoSize));
        const drawW = (img.width || logoSize) * ratio;
        const drawH = (img.height || logoSize) * ratio;
        ctx.drawImage(
          img,
          centerX - drawW / 2,
          boxY + logoPad + (logoSize - drawH) / 2,
          drawW,
          drawH
        );
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '900 32px sans-serif';
        ctx.fillText((name || 'T').substring(0, 3).toUpperCase(), centerX, boxY + 80);
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((name || '').substring(0, 11), centerX, 348);
    };

    drawSingleTeam(homeImg, m.homeName, 145);
    drawSingleTeam(awayImg, m.awayName, w - 145);

    const scoreText = m.state === 'pre' ? 'VS' : `${m.homeScore} - ${m.awayScore}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(scoreText, w / 2, 260);

    const pillW = 190;
    const pillH = 54;
    const pillX = w / 2 - pillW / 2;
    const pillY = 420;

    ctx.fillStyle = isLive ? 'rgba(244, 63, 94, 0.22)' : 'rgba(255, 255, 255, 0.08)';
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 27);
    ctx.fill();

    ctx.strokeStyle = isLive ? 'rgba(244, 63, 94, 0.45)' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isLive ? '#fb7185' : '#cbd5e1';
    ctx.font = '800 26px sans-serif';
    ctx.fillText(m.minuteLabel || 'LIVE', w / 2, pillY + 36);
    return;
  }

  // MODE B: 2 ATAU 3 PERTANDINGAN (Daftar Baris Horizontal Rapi)
  ctx.fillStyle = '#10b981';
  ctx.font = '900 21px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`BGS LIVE • ${pinnedFloatMatches.length} LAGA`, 46, 74);

  const count = pinnedFloatMatches.length;
  const startY = 104;
  const availH = h - startY - 36;
  const gap = 16;
  const rowH = (availH - gap * (count - 1)) / count;

  pinnedFloatMatches.forEach((m, idx) => {
    const { homeImg, awayImg } = logoPairs[idx];
    const rowY = startY + idx * (rowH + gap);
    const centerY = rowY + rowH / 2;
    const isLive = m.state === 'in';

    ctx.fillStyle = '#1a2130';
    drawRoundedRectPath(ctx, 36, rowY, w - 72, rowH, 26);
    ctx.fill();

    ctx.strokeStyle = isLive ? 'rgba(244, 63, 94, 0.35)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const drawRowLogo = (img, xCenter) => {
      const size = count === 2 ? 64 : 52;
      if (img) {
        const ratio = Math.min(size / (img.width || size), size / (img.height || size));
        const dw = (img.width || size) * ratio;
        const dh = (img.height || size) * ratio;
        ctx.drawImage(img, xCenter - dw / 2, centerY - dh / 2, dw, dh);
      } else {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(xCenter, centerY, size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawRowLogo(homeImg, 84);
    ctx.fillStyle = '#f8fafc';
    ctx.font = count === 2 ? '800 24px sans-serif' : '800 21px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText((m.homeName || '').substring(0, 8), 124, centerY + 8);

    const scoreText = m.state === 'pre' ? 'VS' : `${m.homeScore}-${m.awayScore}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = count === 2 ? '900 38px sans-serif' : '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(scoreText, 305, centerY + 11);

    ctx.fillStyle = '#f8fafc';
    ctx.font = count === 2 ? '800 24px sans-serif' : '800 21px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText((m.awayName || '').substring(0, 8), 452, centerY + 8);
    drawRowLogo(awayImg, 492);

    const badgeW = 68;
    const badgeH = 38;
    const badgeX = w - 46 - badgeW;
    const badgeY = centerY - badgeH / 2;

    ctx.fillStyle = isLive ? 'rgba(244, 63, 94, 0.25)' : 'rgba(255, 255, 255, 0.08)';
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 14);
    ctx.fill();

    ctx.fillStyle = isLive ? '#fb7185' : '#cbd5e1';
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((m.minuteLabel || 'LIVE').substring(0, 6), badgeX + badgeW / 2, centerY + 6);
  });
}

async function startExternalFloatingPiP() {
  if (!pinnedFloatMatches.length) return;

  if (!('pictureInPictureEnabled' in document)) {
    showFloatingMatchToast('warning', 'Tidak Didukung', 'Browser ini tidak mendukung Picture-in-Picture luar layar.');
    return;
  }

  try {
    await drawFloatingScoreToCanvas();

    if (!pipVideo.srcObject) {
      pipVideo.srcObject = pipCanvas.captureStream(5);
    }

    await pipVideo.play();
    if (document.pictureInPictureElement !== pipVideo) {
      await pipVideo.requestPictureInPicture();
    }
  } catch (err) {
    console.error('PiP Error:', err);
    showFloatingMatchToast('warning', 'Gagal Mengapungkan', 'Aktifkan izin Picture-in-Picture di pengaturan browser HP.');
  }
}

function isMatchPinnedFloat(eventId) {
  if (!eventId) return false;
  return pinnedFloatMatches.some(m => String(m.eventId) === String(eventId));
}

function savePinnedFloatMatches() {
  localStorage.setItem(PINNED_FLOAT_MATCHES_KEY, JSON.stringify(pinnedFloatMatches));
}

function pinFloatingMatch(leagueId, eventId, leagueName) {
  const targetId = String(eventId || currentOpenModal?.eventId || currentModalMatchSnapshot?.eventId || '');
  if (!targetId) return;

  const existingIdx = pinnedFloatMatches.findIndex(m => String(m.eventId) === targetId);
  if (existingIdx !== -1) {
    unpinFloatingMatch(targetId);
    showFloatingMatchToast('warning', 'Sematkan Dilepas', 'Pertandingan dihapus dari kartu mengambang.');
    return;
  }

  const evt = (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents))
    ? cachedEvents.find(e =>
        String(e.id) === targetId ||
        String(e.competitions?.[0]?.id) === targetId
      )
    : null;

  let item = null;

  if (evt) {
    const comp = evt.competitions?.[0];
    const home = comp?.competitors?.find(c => c.homeAway === 'home') || comp?.competitors?.[0];
    const away = comp?.competitors?.find(c => c.homeAway === 'away') || comp?.competitors?.[1];

    item = {
      leagueId: evt.leagueId || leagueId || 'all',
      eventId: targetId,
      leagueName: evt.leagueName || leagueName || 'Pertandingan',
      homeName: home?.team?.shortDisplayName || home?.team?.displayName || 'Home',
      awayName: away?.team?.shortDisplayName || away?.team?.displayName || 'Away',
      homeLogo: typeof getTeamLogo === 'function' ? getTeamLogo(home?.team) : (home?.team?.logo || ''),
      awayLogo: typeof getTeamLogo === 'function' ? getTeamLogo(away?.team) : (away?.team?.logo || ''),
      homeScore: home?.score ?? '-',
      awayScore: away?.score ?? '-',
      state: evt.status?.type?.state || 'pre',
      minuteLabel: formatFloatingMatchMinute(evt)
    };
  } else if (currentModalMatchSnapshot && String(currentModalMatchSnapshot.eventId) === targetId) {
    item = { ...currentModalMatchSnapshot };
  }

  if (!item) return;

  if (pinnedFloatMatches.length >= MAX_PINNED_FLOAT_MATCHES) {
    pinnedFloatMatches.shift();
  }
  pinnedFloatMatches.push(item);

  savePinnedFloatMatches();
  renderFloatingMatchWidget();
  updatePinButtonStateInModal(targetId);

  if (document.pictureInPictureElement) {
    drawFloatingScoreToCanvas();
  }
  showFloatingMatchToast(
    'warning',
    `Laga Disematkan (${pinnedFloatMatches.length}/${MAX_PINNED_FLOAT_MATCHES})`,
    'Tekan ikon PiP pada kartu mini untuk mengapungkan di luar layar.'
  );
}

function unpinFloatingMatch(eventId = null) {
  if (eventId) {
    pinnedFloatMatches = pinnedFloatMatches.filter(m => String(m.eventId) !== String(eventId));
  } else {
    pinnedFloatMatches = [];
  }

  savePinnedFloatMatches();
  renderFloatingMatchWidget();
  if (eventId) updatePinButtonStateInModal(eventId);

  if (pinnedFloatMatches.length === 0) {
    document.getElementById('bgs-floating-match-widget')?.remove();
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
  } else if (document.pictureInPictureElement) {
    drawFloatingScoreToCanvas();
  }
}

function updatePinButtonStateInModal(eventId) {
  const btn = document.getElementById('btn-pin-floating-match');
  if (!btn) return;
  const pinned = isMatchPinnedFloat(eventId);
  btn.innerHTML = pinned
    ? `<i class="fa-solid fa-thumbtack text-[9px] text-amber-400"></i><span>Tersemat (${pinnedFloatMatches.length}/${MAX_PINNED_FLOAT_MATCHES})</span>`
    : `<i class="fa-solid fa-thumbtack text-[9px] text-emerald-400"></i><span>Apungkan Skor</span>`;
}

function formatFloatingMatchMinute(evt) {
  const state = evt?.status?.type?.state;
  if (state === 'in') {
    return evt.status?.type?.shortDetail || 'LIVE';
  }
  if (state === 'post') {
    return 'FT';
  }
  try {
    const d = new Date(evt.date);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return 'PRE';
  }
}

function syncFloatingMatchWidgetFromEvents(eventsList) {
  if (Array.isArray(eventsList)) {
    settlePredictionsAgainstEvents(eventsList);
    applyUpcomingMatchRankBadges();
  }

  if (!pinnedFloatMatches.length || !Array.isArray(eventsList)) return;
  let updated = false;

  pinnedFloatMatches.forEach(m => {
    const found = eventsList.find(e =>
      String(e.id) === String(m.eventId) ||
      String(e.competitions?.[0]?.id) === String(m.eventId)
    );
    if (!found) return;

    const comp = found.competitions?.[0];
    const home = comp?.competitors?.find(c => c.homeAway === 'home') || comp?.competitors?.[0];
    const away = comp?.competitors?.find(c => c.homeAway === 'away') || comp?.competitors?.[1];

    m.homeScore = home?.score ?? m.homeScore;
    m.awayScore = away?.score ?? m.awayScore;
    m.state = found.status?.type?.state || m.state;
    m.minuteLabel = formatFloatingMatchMinute(found);
    updated = true;
  });

  if (updated) {
    savePinnedFloatMatches();
    renderFloatingMatchWidget();
    if (document.pictureInPictureElement) {
      drawFloatingScoreToCanvas();
    }
  }
}

function renderFloatingMatchWidget() {
  let widget = document.getElementById('bgs-floating-match-widget');
  if (!pinnedFloatMatches.length) {
    if (widget) widget.remove();
    return;
  }

  if (!widget) {
    widget = document.createElement('div');
    widget.id = 'bgs-floating-match-widget';
    widget.className = 'fixed bottom-36 left-3 z-[95] bg-[#131822]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-2 shadow-2xl select-none touch-none cursor-grab active:cursor-grabbing max-w-[260px]';
    document.body.appendChild(widget);
    makeElementDraggable(widget);
  }

  const rowsHtml = pinnedFloatMatches.map(m => {
    const isLive = m.state === 'in';
    const scoreDisplay = m.state === 'pre' ? 'VS' : `${m.homeScore}-${m.awayScore}`;
    const safeLeague = (m.leagueName || '').replace(/'/g, "\\'");

    return `
      <div class="flex items-center justify-between gap-1.5 py-1 px-1.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] transition">
        <div onclick="openMatchDetail('${m.leagueId}', '${m.eventId}', '${safeLeague}')" class="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer">
          <img src="${m.homeLogo}" class="w-4 h-4 object-contain shrink-0" alt="">
          <span class="text-[10px] font-bold text-slate-200 truncate w-11">${m.homeName}</span>
          <span class="text-[10.5px] font-black text-white tabular-nums px-1">${scoreDisplay}</span>
          <span class="text-[10px] font-bold text-slate-200 truncate w-11 text-right">${m.awayName}</span>
          <img src="${m.awayLogo}" class="w-4 h-4 object-contain shrink-0" alt="">
          <span class="text-[8px] font-extrabold px-1.5 py-0.5 rounded-full tabular-nums shrink-0 ${
            isLive
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              : 'bg-white/[0.07] text-slate-400'
          }">${m.minuteLabel}</span>
        </div>
        <button onclick="unpinFloatingMatch('${m.eventId}')" class="w-4 h-4 rounded-full hover:bg-rose-500/30 text-slate-500 hover:text-rose-300 flex items-center justify-center text-[9px] shrink-0" title="Hapus Laga">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    `;
  }).join('');

  widget.innerHTML = `
    <div class="flex items-center justify-between px-1.5 pb-1.5 mb-1 border-b border-white/[0.07]">
      <span class="text-[9px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
        <i class="fa-solid fa-thumbtack text-[8px]"></i> Pantau (${pinnedFloatMatches.length}/${MAX_PINNED_FLOAT_MATCHES})
      </span>
      <div class="flex items-center gap-1">
        <button onclick="startExternalFloatingPiP()" class="px-1.5 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[9px] font-bold flex items-center gap-1" title="Apungkan di Luar Layar">
          <i class="fa-solid fa-up-right-from-square text-[8px]"></i> PiP
        </button>
        <button onclick="unpinFloatingMatch()" class="w-4 h-4 rounded-md bg-white/[0.06] hover:bg-rose-500/30 text-slate-400 hover:text-rose-300 flex items-center justify-center text-[9px]" title="Tutup Semua">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    </div>
    <div class="space-y-1">
      ${rowsHtml}
    </div>
  `;
}

function makeElementDraggable(el) {
  let startX = 0, startY = 0, initialLeft = 0, initialTop = 0, isDragging = false;

  const onStart = (clientX, clientY) => {
    const rect = el.getBoundingClientRect();
    startX = clientX;
    startY = clientY;
    initialLeft = rect.left;
    initialTop = rect.top;
    el.style.bottom = 'auto';
    el.style.right = 'auto';
    el.style.left = `${initialLeft}px`;
    el.style.top = `${initialTop}px`;
    isDragging = true;
  };

  const onMove = (clientX, clientY) => {
    if (!isDragging) return;
    const dx = clientX - startX;
    const dy = clientY - startY;
    const maxLeft = window.innerWidth - el.offsetWidth - 8;
    const maxTop = window.innerHeight - el.offsetHeight - 8;
    const newLeft = Math.min(Math.max(8, initialLeft + dx), Math.max(8, maxLeft));
    const newTop = Math.min(Math.max(8, initialTop + dy), Math.max(8, maxTop));
    el.style.left = `${newLeft}px`;
    el.style.top = `${newTop}px`;
  };

  const onEnd = () => {
    isDragging = false;
  };

  el.addEventListener('touchstart', (e) => {
    if (e.target.closest('button')) return;
    const t = e.touches[0];
    onStart(t.clientX, t.clientY);
  }, { passive: true });

  el.addEventListener('touchmove', (e) => {
    if (!isDragging) return;
    const t = e.touches[0];
    onMove(t.clientX, t.clientY);
  }, { passive: true });

  el.addEventListener('touchend', onEnd);

  el.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    onStart(e.clientX, e.clientY);
    const mouseMoveHandler = (ev) => onMove(ev.clientX, ev.clientY);
    const mouseUpHandler = () => {
      onEnd();
      window.removeEventListener('mousemove', mouseMoveHandler);
      window.removeEventListener('mouseup', mouseUpHandler);
    };
    window.addEventListener('mousemove', mouseMoveHandler);
    window.addEventListener('mouseup', mouseUpHandler);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  if (pinnedFloatMatches.length) renderFloatingMatchWidget();
  loadMonthlyPredictionStore();
});

// ==========================================
// GENERATOR POSTER SKOR GAMBAR (PNG HD + SHARE)
// ==========================================
let latestPosterBlob = null;
let latestPosterFilename = 'bgs-scorehub-match.png';

async function shareMatchPosterImage() {
  if (!currentPosterMatchData) {
    showFloatingMatchToast('warning', 'Data Belum Siap', 'Tunggu detail pertandingan selesai dimuat.');
    return;
  }

  const btn = document.getElementById('btn-share-poster-match');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin text-[9px] text-sky-400"></i><span>Membuat...</span>`;
  }

  try {
    const info = currentPosterMatchData;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#090d16');
    bgGrad.addColorStop(0.5, '#0f1624');
    bgGrad.addColorStop(1, '#080b12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const glowGrad = ctx.createRadialGradient(w / 2, 260, 40, w / 2, 260, 520);
    glowGrad.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
    glowGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, w, 800);

    ctx.fillStyle = '#131822';
    drawRoundedRectPath(ctx, 48, 48, w - 96, h - 96, 48);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    drawRoundedRectPath(ctx, w / 2 - 155, 96, 310, 46, 23);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BGS SCOREHUB', w / 2, 127);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 32px sans-serif';
    ctx.fillText((info.leagueName || 'PERTANDINGAN').toUpperCase().substring(0, 34), w / 2, 198);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 23px sans-serif';
    ctx.fillText(info.formattedTime || '', w / 2, 238);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(100, 274);
    ctx.lineTo(w - 100, 274);
    ctx.stroke();

    const [homeImg, awayImg] = await Promise.all([
      loadPiPLogoImage(info.homeLogo),
      loadPiPLogoImage(info.awayLogo)
    ]);

    const drawPosterTeam = (img, teamName, centerX) => {
      const boxSize = 210;
      const boxY = 330;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      drawRoundedRectPath(ctx, centerX - boxSize / 2, boxY, boxSize, boxSize, 44);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 3;
      ctx.stroke();

      const logoSize = 148;
      const pad = (boxSize - logoSize) / 2;

      if (img) {
        const ratio = Math.min(logoSize / (img.width || logoSize), logoSize / (img.height || logoSize));
        const dw = (img.width || logoSize) * ratio;
        const dh = (img.height || logoSize) * ratio;
        ctx.drawImage(img, centerX - dw / 2, boxY + pad + (logoSize - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '900 46px sans-serif';
        ctx.fillText((teamName || 'TIM').substring(0, 3).toUpperCase(), centerX, boxY + 122);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 32px sans-serif';
      ctx.textAlign = 'center';
      const words = String(teamName || '').split(' ');
      if (words.length >= 2 && teamName.length > 13) {
        const mid = Math.ceil(words.length / 2);
        ctx.fillText(words.slice(0, mid).join(' ').substring(0, 16), centerX, 592);
        ctx.fillText(words.slice(mid).join(' ').substring(0, 16), centerX, 632);
      } else {
        ctx.fillText(String(teamName || '').substring(0, 16), centerX, 602);
      }
    };

    drawPosterTeam(homeImg, info.homeName, 255);
    drawPosterTeam(awayImg, info.awayName, w - 255);

    const scoreText = info.state === 'pre' ? 'VS' : `${info.homeScore} - ${info.awayScore}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 104px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(scoreText, w / 2, 465);

    const isLive = info.state === 'in';
    const statusLabel = isLive ? `LIVE • ${info.statusDetail}` : (info.statusDetail || 'FT');
    const pillW = 240;
    const pillH = 56;
    const pillX = w / 2 - pillW / 2;
    const pillY = 515;

    ctx.fillStyle = isLive ? 'rgba(244, 63, 94, 0.22)' : 'rgba(255, 255, 255, 0.08)';
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 28);
    ctx.fill();

    ctx.strokeStyle = isLive ? 'rgba(244, 63, 94, 0.45)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isLive ? '#fb7185' : '#e2e8f0';
    ctx.font = '800 24px sans-serif';
    ctx.fillText(statusLabel.substring(0, 16), w / 2, pillY + 37);

    let currentY = 685;
    const maxGoals = Math.min(5, Math.max(info.homeGoals.length, info.awayGoals.length));
    if (maxGoals > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.beginPath();
      ctx.moveTo(100, currentY);
      ctx.lineTo(w - 100, currentY);
      ctx.stroke();

      currentY += 42;
      for (let i = 0; i < maxGoals; i++) {
        const hg = info.homeGoals[i];
        const ag = info.awayGoals[i];

        ctx.font = '700 23px sans-serif';
        if (hg) {
          ctx.fillStyle = '#cbd5e1';
          ctx.textAlign = 'right';
          ctx.fillText(`⚽ ${hg.scorer.substring(0, 18)} ${hg.clock}`, w / 2 - 28, currentY);
        }
        if (ag) {
          ctx.fillStyle = '#cbd5e1';
          ctx.textAlign = 'left';
          ctx.fillText(`⚽ ${ag.clock} ${ag.scorer.substring(0, 18)}`, w / 2 + 28, currentY);
        }
        currentY += 38;
      }
      currentY += 14;
    }

    if (info.state !== 'pre' && info.statsSummary) {
      const boxY = Math.max(currentY + 10, 860);
      const boxH = 260;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      drawRoundedRectPath(ctx, 92, boxY, w - 184, boxH, 32);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const drawPosterStatBar = (label, hVal, aVal, isPct, yPos) => {
        const hn = parseFloat(hVal) || 0;
        const an = parseFloat(aVal) || 0;
        const tot = hn + an === 0 ? 1 : hn + an;
        const hp = hn + an === 0 ? 0.5 : hn / tot;

        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 24px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${hVal}${isPct ? '%' : ''}`, 130, yPos);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 21px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, yPos);

        ctx.fillStyle = '#34d399';
        ctx.font = '800 24px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${aVal}${isPct ? '%' : ''}`, w - 130, yPos);

        const barX = 130;
        const barW = w - 260;
        const barY = yPos + 14;
        const barH = 10;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        drawRoundedRectPath(ctx, barX, barY, barW, barH, 5);
        ctx.fill();

        ctx.fillStyle = '#e2e8f0';
        drawRoundedRectPath(ctx, barX, barY, Math.max(8, barW * hp - 3), barH, 5);
        ctx.fill();

        ctx.fillStyle = '#10b981';
        drawRoundedRectPath(ctx, barX + barW * hp + 3, barY, Math.max(8, barW * (1 - hp) - 3), barH, 5);
        ctx.fill();
      };

      drawPosterStatBar('BALL POSSESSION', info.statsSummary.homePoss, info.statsSummary.awayPoss, true, boxY + 58);
      drawPosterStatBar('SHOTS ON TARGET', info.statsSummary.homeSot, info.statsSummary.awaySot, false, boxY + 136);
      drawPosterStatBar('CORNER KICKS', info.statsSummary.homeCor, info.statsSummary.awayCor, false, boxY + 214);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '700 21px sans-serif';
    ctx.textAlign = 'center';
    if (info.stadium && info.stadium !== 'Belum ditentukan') {
      ctx.fillText(`📍 ${info.stadium.substring(0, 44)}`, w / 2, h - 135);
    }
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 22px sans-serif';
    ctx.fillText('BGS ScoreHub • Live Football Score & Stats', w / 2, h - 94);

    const dataUrl = canvas.toDataURL('image/png');
    canvas.toBlob((blob) => {
      latestPosterBlob = blob;
      const cleanHome = String(info.homeName || 'Home').replace(/[^a-z0-9]/gi, '_');
      const cleanAway = String(info.awayName || 'Away').replace(/[^a-z0-9]/gi, '_');
      latestPosterFilename = `BGS_${cleanHome}_vs_${cleanAway}.png`;
      openPosterPreviewModal(dataUrl, info);
    }, 'image/png');

  } catch (err) {
    console.error('Poster Render Error:', err);
    showFloatingMatchToast('warning', 'Gagal Membuat Poster', 'Terjadi kendala saat merender gambar skor.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function openPosterPreviewModal(dataUrl, info) {
  document.getElementById('bgs-poster-preview-modal')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'bgs-poster-preview-modal';
  overlay.className = 'fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4';
  overlay.style.zIndex = getNextZIndex() + 10;

  overlay.innerHTML = `
    <div class="bg-[#131822] border border-white/15 rounded-3xl max-w-sm w-full p-4 space-y-3 shadow-2xl">
      <div class="flex items-center justify-between">
        <span class="text-xs font-extrabold text-white flex items-center gap-2">
          <i class="fa-solid fa-image text-emerald-400"></i> Poster Skor Siap
        </span>
        <button onclick="document.getElementById('bgs-poster-preview-modal')?.remove()" class="w-7 h-7 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-slate-300 flex items-center justify-center text-xs">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="rounded-2xl overflow-hidden border border-white/10 bg-[#0b0e14] max-h-[60vh] flex items-center justify-center">
        <img src="${dataUrl}" class="w-full h-auto max-h-[60vh] object-contain" alt="Poster Skor">
      </div>

      <div class="grid grid-cols-2 gap-2 pt-1">
        <a href="${dataUrl}" download="${latestPosterFilename}" class="py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition">
          <i class="fa-solid fa-download text-sky-400"></i> Simpan PNG
        </a>
        <button onclick="triggerNativeSharePoster()" class="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition shadow-lg">
          <i class="fa-solid fa-share-nodes"></i> Bagikan
        </button>
      </div>
    </div>
  `;

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  document.body.appendChild(overlay);
}

async function triggerNativeSharePoster() {
  if (!latestPosterBlob) return;
  const info = currentPosterMatchData;
  const title = info ? `${info.homeName} vs ${info.awayName} - BGS ScoreHub` : 'BGS ScoreHub';
  const text = info
    ? `${info.homeName} ${info.state === 'pre' ? 'vs' : `${info.homeScore} - ${info.awayScore}`} ${info.awayName} (${info.leagueName})`
    : 'Update skor terbaru di BGS ScoreHub';

  try {
    const file = new File([latestPosterBlob], latestPosterFilename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title,
        text
      });
      return;
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
    console.warn('Native file share fallback:', err);
  }

  const url = URL.createObjectURL(latestPosterBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = latestPosterFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  showFloatingMatchToast('warning', 'Gambar Tersimpan', 'Poster PNG diunduh ke galeri, siap dibagikan ke WhatsApp/Sosmed.');
}

// ==========================================
// LINEUP VIEW MODE SWITCHER (LAPANGAN vs TEKS)
// ==========================================
const LINEUP_VIEW_MODE_KEY = 'bgs_lineup_view_mode_v1';
let currentLineupViewMode = localStorage.getItem(LINEUP_VIEW_MODE_KEY) || 'pitch';

function switchLineupViewMode(mode) {
  currentLineupViewMode = mode === 'text' ? 'text' : 'pitch';
  localStorage.setItem(LINEUP_VIEW_MODE_KEY, currentLineupViewMode);

  const pitchEl = document.getElementById('lineup-view-pitch');
  const textEl = document.getElementById('lineup-view-text');
  const btnPitch = document.getElementById('btn-lineup-mode-pitch');
  const btnText = document.getElementById('btn-lineup-mode-text');

  if (pitchEl && textEl) {
    if (currentLineupViewMode === 'text') {
      pitchEl.classList.add('hidden');
      textEl.classList.remove('hidden');
    } else {
      textEl.classList.add('hidden');
      pitchEl.classList.remove('hidden');
    }
  }

  if (btnPitch && btnText) {
    const activeCls = 'flex-1 py-1.5 px-3 rounded-lg text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 flex items-center justify-center gap-1.5 transition';
    const inactiveCls = 'flex-1 py-1.5 px-3 rounded-lg text-[11px] font-bold text-slate-400 hover:text-slate-200 border border-transparent flex items-center justify-center gap-1.5 transition';
    btnPitch.className = currentLineupViewMode === 'pitch' ? activeCls : inactiveCls;
    btnText.className = currentLineupViewMode === 'text' ? activeCls : inactiveCls;
  }
}

// ==========================================
// SETTINGS MODAL CONTROLLER
// ==========================================
function openSettingsModal() {
  document.getElementById('snd-master').checked = soundSettings.master;
  document.getElementById('snd-goal').checked = soundSettings.goal;
  document.getElementById('snd-lineup').checked = soundSettings.lineup ?? true;
  document.getElementById('snd-kickoff1').checked = soundSettings.kickoff1;
  document.getElementById('snd-halftime').checked = soundSettings.halftime;
  document.getElementById('snd-kickoff2').checked = soundSettings.kickoff2;
  document.getElementById('snd-fulltime').checked = soundSettings.fulltime;
  document.getElementById('snd-corner').checked = soundSettings.corner;
  document.getElementById('snd-yellow').checked = soundSettings.yellow;
  document.getElementById('snd-red').checked = soundSettings.red;

  const modal = document.getElementById('settings-modal');
  if (modal && !document.getElementById('snd-floating-toast-row')) {
    const masterCheckbox = document.getElementById('snd-master');
    const targetParent = masterCheckbox?.closest('.space-y-2, .space-y-3, .divide-y') || masterCheckbox?.parentElement?.parentElement;
    if (targetParent) {
      const row = document.createElement('div');
      row.id = 'snd-floating-toast-row';
      row.className = 'flex items-center justify-between py-2 border-t border-white/[0.07]';
      row.innerHTML = `
        <div>
          <div class="text-xs font-bold text-slate-200">Notifikasi Mengambang Favorit</div>
          <div class="text-[10px] text-slate-400">Animasi pop-up gol, kickoff, HT/FT, kartu & corner</div>
        </div>
        <input type="checkbox" id="snd-floating-toast" class="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
          onchange="updateSoundSetting('floatingToast', this.checked)">
      `;
      targetParent.appendChild(row);
    }
  }

  const floatToastCheckbox = document.getElementById('snd-floating-toast');
  if (floatToastCheckbox) {
    floatToastCheckbox.checked = soundSettings.floatingToast ?? true;
  }

  updateNotifPermissionUI();
  modal.style.zIndex = getNextZIndex();
  modal.classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
  checkResetZIndex();
}

function updateSoundSetting(key, val) {
  soundSettings[key] = val;
  localStorage.setItem('bgs_sound_settings', JSON.stringify(soundSettings));
}

function updateNotifPermissionUI() {
  const statusLabel = document.getElementById('notif-permission-status');
  const btn = document.getElementById('btn-request-notif');

  if (!('Notification' in window)) {
    statusLabel.innerText = 'Browser tidak mendukung push notification.';
    btn.classList.add('hidden');
    return;
  }

  if (Notification.permission === 'granted') {
    statusLabel.innerText = 'Izin Notifikasi Aktif';
    btn.innerText = 'Aktif';
    btn.className = 'px-2.5 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-[10px] font-bold cursor-default';
    btn.disabled = true;
  } else if (Notification.permission === 'denied') {
    statusLabel.innerText = 'Izin ditolak di pengaturan browser/HP';
    btn.innerText = 'Ditolak';
    btn.className = 'px-2.5 py-1 bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg text-[10px] font-bold cursor-default';
    btn.disabled = true;
  } else {
    statusLabel.innerText = 'Izin belum diberikan';
    btn.innerText = 'Aktifkan';
    btn.className = 'px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold transition';
    btn.disabled = false;
  }
}

function requestNotificationPermission() {
  if ('Notification' in window) {
    Notification.requestPermission().then(() => {
      updateNotifPermissionUI();
    });
  }
}

function sendPushNotification(title, body) {
  if (!soundSettings.master) return;
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body: body,
        icon: 'https://a.espncdn.com/i/leaguelogos/soccer/500/4.png'
      });
    } catch (e) {
      console.error("Gagal mengirim push notification:", e);
    }
  }
}

function playWhistlePattern(pattern) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    let startTime = ctx.currentTime;

    pattern.forEach((dur) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine'; osc2.type = 'sine';
      osc1.frequency.setValueAtTime(2600, startTime);
      osc2.frequency.setValueAtTime(2625, startTime);

      gain.gain.setValueAtTime(0.01, startTime);
      gain.gain.linearRampToValueAtTime(0.25, startTime + 0.03);
      gain.gain.setValueAtTime(0.25, startTime + dur - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

      osc1.connect(gain); osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(startTime); osc2.start(startTime);
      osc1.stop(startTime + dur); osc2.stop(startTime + dur);

      startTime += dur + 0.15;
    });
  } catch(e) { console.error(e); }
}

function playEventSound(type) {
  if (!soundSettings.master || !soundSettings[type]) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (type === 'goal') {
      const bufferSize = ctx.sampleRate * 3.0; 
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, ctx.currentTime);
      filter.Q.setValueAtTime(1.2, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.4, ctx.currentTime + 0.4);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 3.0);

      noise.connect(filter); filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start(); noise.stop(ctx.currentTime + 3.0);

    } else if (type === 'kickoff1' || type === 'kickoff2') {
      playWhistlePattern([0.4]);
    } else if (type === 'halftime') {
      playWhistlePattern([0.3, 0.8]);
    } else if (type === 'fulltime') {
      playWhistlePattern([0.3, 0.3, 1.0]);
    } else if (type === 'corner') {
      playWhistlePattern([0.25]);
    } else if (type === 'yellow') {
      playWhistlePattern([0.2]);
    } else if (type === 'red') {
      playWhistlePattern([0.2, 0.4]);
    }
  } catch (e) {
    console.error("Audio error:", e);
  }
}

function openLeagueModal() {
  renderLeagueModalGrid();
  const modal = document.getElementById('league-modal');
  modal.style.zIndex = getNextZIndex();
  modal.classList.remove('hidden');
}

function closeLeagueModal() {
  document.getElementById('league-modal').classList.add('hidden');
  checkResetZIndex();
}

function renderLeagueModalGrid() {
  const grid = document.getElementById('league-selector-grid');
  grid.innerHTML = `
    <button onclick="selectLeagueFromModal('all')" class="w-full p-2.5 bg-[#131822] hover:bg-[#1a2130] border ${selectedLeague === 'all' ? 'border-emerald-500/60 bg-emerald-950/30' : 'border-white/[0.07]'} rounded-xl flex items-center gap-2.5 transition text-left mb-2">
      <i class="fa-solid fa-globe text-emerald-400 text-base"></i>
      <div>
        <div class="text-xs font-bold text-white">Semua Liga</div>
        <div class="text-[9px] text-slate-400">Tampilkan seluruh pertandingan global</div>
      </div>
    </button>
    ${renderCategorizedLeagueGrid('selectLeagueFromModal')}
  `;
}

function selectLeagueFromModal(leagueId) {
  closeLeagueModal();
  changeLeague(leagueId);
}

// BUKA DETAIL PERTANDINGAN
async function openMatchDetail(leagueId, eventId, leagueName, isSilent = false) {
  currentOpenModal = { leagueId, eventId: String(eventId), leagueName };
  const modal = document.getElementById('detail-modal');
  const loading = document.getElementById('modal-loading');
  const container = document.getElementById('modal-data-container');
  const flag = typeof getLeagueFlag === 'function' ? getLeagueFlag(leagueId) : '⚽';
  
  if (!isSilent && typeof closeTeamModal === 'function') {
    closeTeamModal();
  }

  modal.style.zIndex = getNextZIndex();
  document.getElementById('modal-league-name').innerText = `${flag ? flag + ' ' : ''}${leagueName}`;

  modal.classList.remove('hidden');

  if (!isSilent) {
    loading.classList.remove('hidden');
    container.classList.add('hidden');
    switchModalTab('summary');
  }

  try {
    const cachedEvt = (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents)) 
      ? cachedEvents.find(e => String(e.id) === String(eventId)) 
      : null;

    const candidateLeagues = Array.from(new Set([
      leagueId,
      cachedEvt?.leagueId,
      cachedEvt?.league?.slug,
      cachedEvt?.season?.slug,
      'esp.1', 'eng.1', 'ita.1', 'ger.1', 'fra.1', 'usa.1', 'idn.1', 'fifa.friendly', 'club.friendly'
    ].filter(l => l && l !== 'all')));

    let data = null;

    if (isLiga1LeagueId(leagueId) || isLiga1LeagueId(cachedEvt?.leagueId)) {
      data = await fetchLiga1MatchDetailSummary(cachedEvt, leagueName, eventId);
    } else if (isLiga2LeagueId(leagueId) || isLiga2LeagueId(cachedEvt?.leagueId)) {
      data = await fetchLiga2MatchDetailSummary(cachedEvt, leagueName);
    }

    for (const slug of data ? [] : candidateLeagues) {
      try {
        const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/summary?event=${eventId}`);
        if (res.ok) {
          const json = await res.json();
          if (json && json.header && json.header.competitions) {
            data = json;
            break;
          }
        }
      } catch (e) {}
    }

    if (!data || !data.header || !data.header.competitions) {
      data = buildLiga1SummaryFromCachedEvent(
        cachedEvt,
        leagueId,
        leagueName
      );
    }

    if (!data || !data.header || !data.header.competitions) {
      throw new Error("Detail pertandingan tidak ditemukan.");
    }

    const realLeagueSlug = data.header?.league?.slug || 
                           data.leagues?.[0]?.slug || 
                           data.header?.competitions?.[0]?.league?.slug || 
                           cachedEvt?.leagueId || 
                           leagueId;

    const standingsLeagueId = normalizeLiga1LeagueId(realLeagueSlug);

    const realLeagueName = data.header?.league?.name || 
                           data.leagues?.[0]?.name || 
                           data.header?.competitions?.[0]?.league?.name || 
                           leagueName;

    document.getElementById('modal-league-name').innerText = `${realLeagueName}`;

    const header = data.header?.competitions?.[0];
    const home = header?.competitors?.find(c => c.homeAway === 'home');
    const away = header?.competitors?.find(c => c.homeAway === 'away');

    // Render Data Utama Laga
    renderModalCompleteData(data, realLeagueSlug);

    // Render Data Odds
    if (typeof renderOddsTabContent === 'function') {
      renderOddsTabContent(data, eventId);
    }

    if (!isSilent) {
      if (isLiga1LeagueId(realLeagueSlug) || isLiga2LeagueId(realLeagueSlug)) {
        fetchModalStandings(
          standingsLeagueId,
          home?.team?.id,
          away?.team?.id,
          home?.team?.displayName,
          away?.team?.displayName
        );
        document.getElementById('mcontent-h2h').innerHTML = `<p class="text-center text-slate-400 text-xs py-6">Data H2H Liga Indonesia belum disediakan oleh API iLeague.</p>`;
      } else if (realLeagueSlug && home?.team?.id && away?.team?.id) {
        fetchModalStandings(
          standingsLeagueId,
          home.team.id,
          away.team.id,
          home.team.displayName,
          away.team.displayName
        );
        fetchFormAndH2H(realLeagueSlug, home.team.id, away.team.id, home.team.displayName, away.team.displayName, data.headToHead || data.h2h || []);
      } else {
        document.getElementById('mcontent-standings').innerHTML = `<p class="text-center text-slate-400 text-xs py-6">Klasemen tidak tersedia.</p>`;
        document.getElementById('mcontent-h2h').innerHTML = `<p class="text-center text-slate-400 text-xs py-6">Data riwayat tidak tersedia.</p>`;
      }
    }

    loading.classList.add('hidden');
    container.classList.remove('hidden');
  } catch (err) {
    console.error("Detail Fetch Error:", err);
    if (!isSilent) {
      document.getElementById('modal-data-container').innerHTML = `
        <div class="text-center py-12 text-slate-400 space-y-2">
          <i class="fa-solid fa-circle-exclamation text-2xl text-amber-400"></i>
          <p class="text-xs">Rincian pertandingan belum tersedia di ${
            isLiga1LeagueId(leagueId)
              ? 'API Liga 1'
              : isLiga2LeagueId(leagueId)
              ? 'API Liga 2'
              : 'server ESPN'
          }.</p>
        </div>
      `;
      loading.classList.add('hidden');
      container.classList.remove('hidden');
    }
  }
}

function buildLiga1SummaryFromCachedEvent(
  cachedEvent,
  fallbackLeagueId,
  fallbackLeagueName
) {
  if (
    !cachedEvent ||
    !Array.isArray(cachedEvent.competitions) ||
    !cachedEvent.competitions[0]
  ) {
    return null;
  }

  const competition = cachedEvent.competitions[0];
  const leagueId = normalizeLiga1LeagueId(
    cachedEvent.leagueId || fallbackLeagueId
  );

  const leagueName =
    cachedEvent.leagueName ||
    fallbackLeagueName ||
    'BRI Liga 1 Indonesia';

  return {
    header: {
      id: cachedEvent.id,
      date:
        cachedEvent.date ||
        competition.date ||
        new Date().toISOString(),

      league: {
        slug: leagueId,
        name: leagueName
      },

      competitions: [
        {
          ...competition,
          id: competition.id || cachedEvent.id,
          date:
            competition.date ||
            cachedEvent.date ||
            new Date().toISOString(),
          status:
            competition.status ||
            cachedEvent.status
        }
      ]
    },

    leagues: [
      {
        slug: leagueId,
        name: leagueName
      }
    ],

    details: [],
    headToHead: [],
    gameInfo: {}
  };
}

function normalizeLiga1LeagueId(leagueId) {
  const normalizedId = String(leagueId || '').toLowerCase();

  if (
    normalizedId === 'idn.1' ||
    normalizedId === 'indonesia.1' ||
    normalizedId === 'liga1'
  ) {
    return 'idn.1';
  }

  if (isLiga2LeagueId(normalizedId)) return 'idn.2';

  return leagueId;
}

async function fetchModalStandings(leagueId, homeTeamId, awayTeamId, homeTeamName = '', awayTeamName = '') {
  const container = document.getElementById('mcontent-standings');

  if (!container) return;

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-8 text-slate-400 gap-2">
      <i class="fa-solid fa-circle-notch fa-spin text-xl text-emerald-400"></i>
      <p class="text-xs font-semibold">Memuat klasemen liga...</p>
    </div>
  `;

  try {
    const normalizedLeagueId = normalizeLiga1LeagueId(leagueId);

    const targetLeague = normalizedLeagueId === 'idn.1'
      ? {
          id: 'idn.1',
          name: 'BRI Liga 1 Indonesia',
          country: 'Indonesia',
          flag: '🇮🇩'
        }
      : isLiga2LeagueId(normalizedLeagueId)
      ? {
          id: 'idn.2',
          name: 'Pegadaian Championship 2026-27',
          country: 'Indonesia',
          flag: '🇮🇩'
        }
      : (
          LEAGUES.find(l => l.id === normalizedLeagueId) || {
            id: normalizedLeagueId,
            name: 'Klasemen'
          }
        );

    container.innerHTML = '';
    await renderLeagueStandingsTable(
      targetLeague,
      container,
      [homeTeamId, awayTeamId]
    );

    // Berikan efek sorotan & bayangan elegan pada kedua tim yang bertanding
    highlightTeamsInModalStandings(container, homeTeamId, awayTeamId, homeTeamName, awayTeamName);
  } catch (err) {
    console.error('Gagal memuat klasemen pada detail pertandingan:', err);

    container.innerHTML = `
      <div class="text-center py-8 text-slate-400">
        <i class="fa-solid fa-triangle-exclamation text-xl text-amber-400 mb-2"></i>
        <p class="text-xs font-semibold">
          Klasemen Liga belum bisa dimuat.
        </p>
        <p class="text-[10px] mt-1">
          Silakan coba buka kembali detail pertandingan.
        </p>
      </div>
    `;
  }
}

function parseClockMinute(clockStr) {
  if (!clockStr) return 0;
  const str = String(clockStr).replace(/['\s]/g, '');
  if (str.includes('+')) {
    const parts = str.split('+');
    return (parseInt(parts[0]) || 0) + (parseInt(parts[1]) || 0);
  }
  return parseInt(str) || 0;
}

// RENDER KOMPLIT ISI DETAIL PERTANDINGAN
function renderModalCompleteData(data, leagueId) {
  const header = data.header?.competitions?.[0];
  if (!header) return;

  const home = header.competitors?.find(c => c.homeAway === 'home') || header.competitors?.[0];
  const away = header.competitors?.find(c => c.homeAway === 'away') || header.competitors?.[1];
  
  if (!home || !away || !home.team || !away.team) return;

  const homeLogo = getTeamLogo(home.team);
  const awayLogo = getTeamLogo(away.team);

  const state = header.status?.type?.state;
  const statusDetail = header.status?.type?.shortDetail || (state === 'post' ? 'FT' : 'PRE');
  const formattedTime = formatLocalDate(header.date);

  const resolvedEventId = String(currentOpenModal?.eventId || data.header?.id || header.id || '');
  const rawLeagueName = data.header?.league?.name || leagueId || 'Pertandingan';

  currentModalMatchSnapshot = {
    leagueId: leagueId || currentOpenModal?.leagueId || 'all',
    eventId: resolvedEventId,
    leagueName: rawLeagueName,
    homeName: home.team.shortDisplayName || home.team.displayName || 'Home',
    awayName: away.team.shortDisplayName || away.team.displayName || 'Away',
    homeLogo,
    awayLogo,
    homeScore: home.score ?? '-',
    awayScore: away.score ?? '-',
    state: state || 'pre',
    minuteLabel: formatFloatingMatchMinute({ date: header.date, status: header.status })
  };

  // Evaluasi otomatis tebakan bulanan jika pertandingan sudah selesai (post)
  if (state === 'post') {
    settlePredictionsAgainstEvents([
      {
        id: resolvedEventId,
        status: header.status,
        competitions: [header]
      }
    ]);
  }

  const gameInfo = data.gameInfo || {};
  const venue = gameInfo.venue || {};
  const liga2Detail = data.liga2Detail || {};
  const liga2Match = liga2Detail.match || {};
  const stadium = liga2Detail.location ||
    (venue.fullName ? `${venue.fullName}${venue.address?.city ? ', ' + venue.address.city : ''}` : 'Belum ditentukan');
  const attendance = liga2Detail.attendance || 'Belum dirilis';
  const kickoffLabel = liga2Detail.kickoffLabel || '';
  const timezoneLabel = liga2Match.timezone || '';

  const officials = gameInfo.officials || [];
  const refereeObj = officials.find(o => (o.position?.name || '').toLowerCase().includes('referee')) || officials[0];
  const referee = refereeObj?.displayName || 'Belum dirilis';

  const weatherObj = gameInfo.weather || {};
  let weather = 'Tidak ada data';
  if (weatherObj.displayValue) {
    weather = weatherObj.displayValue;
  } else if (weatherObj.temperature !== undefined) {
    weather = `${weatherObj.temperature}°C`;
    if (weatherObj.condition) weather += `, ${weatherObj.condition}`;
  }

  const matchInfoBadgeHtml = `
    <div class="mt-4 pt-4 border-t border-white/[0.07] grid grid-cols-3 gap-2.5">
      <div class="bg-white/[0.03] p-3 rounded-2xl border border-white/[0.07] text-center flex flex-col items-center justify-center">
        <div class="w-8 h-8 rounded-xl bg-white/[0.05] text-slate-300 flex items-center justify-center mb-1.5">
          <i class="fa-solid fa-location-dot text-xs"></i>
        </div>
        <span class="font-extrabold text-slate-200 text-[11px] block truncate w-full" title="${stadium}">${stadium}</span>
        <span class="text-[8px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">Stadion</span>
      </div>

      <div class="bg-white/[0.03] p-3 rounded-2xl border border-white/[0.07] text-center flex flex-col items-center justify-center">
        <div class="w-8 h-8 rounded-xl bg-white/[0.05] text-slate-300 flex items-center justify-center mb-1.5">
          <i class="fa-solid fa-user-ninja text-xs"></i>
        </div>
        <span class="font-extrabold text-slate-200 text-[11px] block truncate w-full" title="${liga2Detail.attendance || referee}">${liga2Detail.attendance ? attendance : referee}</span>
        <span class="text-[8px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">${liga2Detail.attendance ? 'Penonton' : 'Wasit'}</span>
      </div>

      <div class="bg-white/[0.03] p-3 rounded-2xl border border-white/[0.07] text-center flex flex-col items-center justify-center">
        <div class="w-8 h-8 rounded-xl bg-white/[0.05] text-slate-300 flex items-center justify-center mb-1.5">
          <i class="fa-solid fa-cloud-sun text-xs"></i>
        </div>
        <span class="font-extrabold text-slate-200 text-[11px] block truncate w-full" title="${weather}">${weather}</span>
        <span class="text-[8px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">Cuaca</span>
      </div>
    </div>
  `;

  const liga2InfoHtml = data.liga2Detail ? `
    <div class="mt-3 grid grid-cols-2 gap-2 text-[10px]">
      <div class="bg-white/[0.03] border border-white/[0.07] rounded-xl p-2.5">
        <div class="text-slate-400 uppercase tracking-wider font-bold">Kick-off</div>
        <div class="text-white font-bold mt-1">${kickoffLabel || 'Belum dirilis'}</div>
      </div>
      <div class="bg-white/[0.03] border border-white/[0.07] rounded-xl p-2.5">
        <div class="text-slate-400 uppercase tracking-wider font-bold">Zona waktu</div>
        <div class="text-white font-bold mt-1">${timezoneLabel || 'Asia/Jakarta'}</div>
      </div>
    </div>
  ` : '';

  const rawEvents = data.details || data.keyEvents || header.details || [];
  const homeGoals = [];
  const awayGoals = [];

  const playerEventsMap = {};
  const registerPlayerEvent = (athleteId, type) => {
    if (!athleteId) return;
    const key = String(athleteId);
    if (!playerEventsMap[key]) {
      playerEventsMap[key] = { goals: 0, penGoals: 0, penMiss: 0, assists: 0, yellows: 0, reds: 0 };
    }
    playerEventsMap[key][type] = (playerEventsMap[key][type] || 0) + 1;
  };

  if (rawEvents && rawEvents.length > 0) {
    rawEvents.forEach(item => {
      const typeText = (item.type?.text || item.text || '').toLowerCase();
      const rawText = (item.text || '').toLowerCase();
      const p1 = item.participants?.[0]?.athlete?.id;
      const p2 = item.participants?.[1]?.athlete?.id;

      const isDisallowed = typeText.includes('disallowed') || typeText.includes('cancelled') || rawText.includes('disallowed') || rawText.includes('cancelled');

      if (typeText.includes('missed penalty') || typeText.includes('penalty miss') || (typeText.includes('penalty') && typeText.includes('miss'))) {
        registerPlayerEvent(p1, 'penMiss');
      } else if ((typeText.includes('goal') || typeText.includes('gol')) && !isDisallowed) {
        const clock = String(item.clock?.displayValue || item.time || '0').replace(/'/g, '').trim();
        const scorer = item.participants?.[0]?.athlete?.displayName || item.text || 'Goal';
        const isHome = item.team?.id ? String(item.team.id) === String(home.team.id) : true;
        const isOG = typeText.includes('own goal') || typeText.includes('og');
        const isPen = typeText.includes('penalty') || typeText.includes('penalti');
        
        const goalObj = { scorer: `${scorer}${isOG ? '(OG)' : ''}`, clock: `${clock}'` };

        if (isHome) homeGoals.push(goalObj);
        else awayGoals.push(goalObj);

        if (isPen) registerPlayerEvent(p1, 'penGoals');
        else registerPlayerEvent(p1, 'goals');

        if (p2) registerPlayerEvent(p2, 'assists');
      } else if (typeText.includes('card') || typeText.includes('kartu')) {
        const isRed = typeText.includes('red') || typeText.includes('merah');
        if (isRed) registerPlayerEvent(p1, 'reds');
        else registerPlayerEvent(p1, 'yellows');
      }
    });
  }

  let goalsHtml = '';
  const maxLen = Math.max(homeGoals.length, awayGoals.length);
  if (maxLen > 0) {
    let rows = '';
    for (let i = 0; i < maxLen; i++) {
      const hG = homeGoals[i];
      const aG = awayGoals[i];
      rows += `
        <div class="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
          <div class="text-right flex items-center justify-end gap-1.5 truncate">
            ${hG ? `<span class="truncate font-bold">${hG.scorer} ${hG.clock}</span> <i class="fa-solid fa-futbol text-[10px] text-emerald-400 shrink-0 anim-goal-ball"></i>` : ''}
          </div>
          <div class="text-left flex items-center justify-start gap-1.5 truncate">
            ${aG ? `<i class="fa-solid fa-futbol text-[10px] text-emerald-400 shrink-0 anim-goal-ball"></i> <span class="truncate font-bold">${aG.clock} ${aG.scorer}</span>` : ''}
          </div>
        </div>
      `;
    }
    goalsHtml = `<div class="mt-4 pt-3.5 border-t border-white/[0.08] space-y-1.5">${rows}</div>`;
  }

  const liveOrStatusText = state === 'pre' 
    ? formattedTime 
    : (state === 'in' ? `<span class="text-rose-400 font-bold">${header.status?.type?.shortDetail || 'LIVE'}</span>` : statusDetail);

  const safeLeagueName = rawLeagueName.replace(/'/g, "\\'");
  const isPinnedNow = isMatchPinnedFloat(resolvedEventId);

  // Cek posisi klasemen jika pertandingan mendatang (PRE)
  const cachedRankMap = leagueRankMemCache.get(normalizeLiga1LeagueId(leagueId)) || loadRankCacheFromDisk(normalizeLiga1LeagueId(leagueId));
  const homeRankVal = state === 'pre' ? lookupTeamRankInMap(cachedRankMap, home.team.id, home.team.displayName) : null;
  const awayRankVal = state === 'pre' ? lookupTeamRankInMap(cachedRankMap, away.team.id, away.team.displayName) : null;

  document.getElementById('modal-score-header').innerHTML = `
    <div class="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#1a2234] to-[#111622] p-5 shadow-xl text-white border border-white/10">
      <div class="flex justify-end gap-1.5 mb-2">
        <button id="btn-share-poster-match" onclick="shareMatchPosterImage()"
          class="px-2.5 py-1 rounded-full bg-white/[0.07] hover:bg-sky-500/20 border border-white/10 hover:border-sky-400/40 text-[10px] font-bold text-slate-200 hover:text-sky-300 flex items-center gap-1.5 transition">
          <i class="fa-solid fa-image text-[9px] text-sky-400"></i>
          <span>Poster</span>
        </button>
        <button id="btn-pin-floating-match" onclick="pinFloatingMatch('${leagueId}', '${resolvedEventId}', '${safeLeagueName}')"
          class="px-2.5 py-1 rounded-full bg-white/[0.07] hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/40 text-[10px] font-bold text-slate-200 hover:text-emerald-300 flex items-center gap-1.5 transition">
          <i class="fa-solid fa-thumbtack text-[9px] ${isPinnedNow ? 'text-amber-400' : 'text-emerald-400'}"></i>
          <span>${isPinnedNow ? `Tersemat (${pinnedFloatMatches.length}/${MAX_PINNED_FLOAT_MATCHES})` : 'Apungkan Skor'}</span>
        </button>
      </div>

      <div class="flex items-center justify-between relative z-10">
        <div onclick="openTeamDetail('${leagueId}', '${home.team.id}', '${home.team.displayName.replace(/'/g, "\\'")}')" class="flex flex-col items-center gap-2 w-[38%] text-center cursor-pointer group">
          <div class="relative w-16 h-16 sm:w-20 sm:h-20 p-2 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center group-hover:scale-105 transition">
            <img src="${homeLogo}" loading="lazy" class="w-full h-full object-contain" alt="">
            ${homeRankVal ? `<span class="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded-lg bg-[#0b0e14] border border-emerald-400/50 text-emerald-300 text-[9px] font-black shadow tabular-nums">#${homeRankVal}</span>` : ''}
          </div>
          <span class="font-extrabold text-xs sm:text-sm text-white leading-tight transition flex items-center justify-center gap-1">
            <span class="truncate">${home.team.displayName}</span>
            ${isTeamFavorite(home.team.id) ? '<i class="fa-solid fa-star text-amber-400 text-[9px]"></i>' : ''}
          </span>
        </div>

        <div class="text-center w-[24%] flex flex-col items-center justify-center">
          <div class="text-2xl sm:text-3xl font-black tracking-widest text-white tabular-nums flex items-center justify-center gap-2">
            <span>${state === 'pre' ? 'VS' : (home.score || '0')}</span>
            ${state !== 'pre' ? '<span class="text-slate-500 text-lg">-</span><span>' + (away.score || '0') + '</span>' : ''}
          </div>
          <div class="text-[10px] text-slate-300 font-bold mt-2 bg-white/[0.07] px-3 py-0.5 rounded-full border border-white/10 inline-flex items-center gap-1 tabular-nums">
            ${liveOrStatusText}
          </div>
        </div>

        <div onclick="openTeamDetail('${leagueId}', '${away.team.id}', '${away.team.displayName.replace(/'/g, "\\'")}')" class="flex flex-col items-center gap-2 w-[38%] text-center cursor-pointer group">
          <div class="relative w-16 h-16 sm:w-20 sm:h-20 p-2 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center group-hover:scale-105 transition">
            <img src="${awayLogo}" loading="lazy" class="w-full h-full object-contain" alt="">
            ${awayRankVal ? `<span class="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded-lg bg-[#0b0e14] border border-emerald-400/50 text-emerald-300 text-[9px] font-black shadow tabular-nums">#${awayRankVal}</span>` : ''}
          </div>
          <span class="font-extrabold text-xs sm:text-sm text-white leading-tight transition flex items-center justify-center gap-1">
            <span class="truncate">${away.team.displayName}</span>
            ${isTeamFavorite(away.team.id) ? '<i class="fa-solid fa-star text-amber-400 text-[9px]"></i>' : ''}
          </span>
        </div>
      </div>

      ${goalsHtml}
    </div>
  `;

  // STATISTIK MATCH (MODERN MONOCHROME ELEGANT)
  const boxscoreTeams = data.boxscore?.teams || [];
  const homeBox = boxscoreTeams.find(t => String(t.team?.id) === String(home.team?.id));
  const awayBox = boxscoreTeams.find(t => String(t.team?.id) === String(away.team?.id));
  const officialStats =
    data.liga1Detail?.statistics ||
    data.liga2Detail?.statistics ||
    [];

  const getStatVal = (teamBox, keys, side = 'home') => {
    if (teamBox?.statistics) {
      for (let key of keys) {
        const st = teamBox.statistics.find(s => s.name?.toLowerCase() === key.toLowerCase() || s.label?.toLowerCase() === key.toLowerCase());
        if (st) {
          const val = parseFloat(st.displayValue);
          return isNaN(val) ? st.displayValue : val;
        }
      }
    }

    const officialKeyMap = {
      possessionPct: ['penguasaan', 'possession'],
      possession: ['penguasaan', 'possession'],
      shotsOnTarget: ['tembakan ke gawang', 'shots on target'],
      shotsOffTarget: ['total tembakan', 'shots off target'],
      wonCorners: ['tendangan sudut', 'corner'],
      cornerKicks: ['tendangan sudut', 'corner'],
      corners: ['tendangan sudut', 'corner'],
      foulsCommitted: ['pelanggaran', 'foul'],
      fouls: ['pelanggaran', 'foul'],
      yellowCards: ['kartu kuning', 'yellow'],
      yellowcards: ['kartu kuning', 'yellow'],
      redCards: ['kartu merah', 'red'],
      redcards: ['kartu merah', 'red']
    };
    const aliases = keys.flatMap(key => officialKeyMap[key] || [String(key).toLowerCase()]);
    const official = officialStats.find(stat => {
      const metric = String(stat.metric || stat.name || '').toLowerCase();
      return aliases.some(alias => metric.includes(alias));
    });
    if (official) {
      const value = official[side];
      return value === undefined || value === null ? 0 : value;
    }

    return 0;
  };

  const homePoss = getStatVal(homeBox, ['possessionPct', 'possession'], 'home') || 50;
  const awayPoss = getStatVal(awayBox, ['possessionPct', 'possession'], 'away') || 50;
  const homeSot = getStatVal(homeBox, ['shotsOnTarget', 'shotsontarget'], 'home') || 0;
  const awaySot = getStatVal(awayBox, ['shotsOnTarget', 'shotsontarget'], 'away') || 0;
  const homeCor = getStatVal(homeBox, ['wonCorners', 'cornerKicks', 'corners'], 'home') || 0;
  const awayCor = getStatVal(awayBox, ['wonCorners', 'cornerKicks', 'corners'], 'away') || 0;

  currentPosterMatchData = {
    leagueName: rawLeagueName,
    formattedTime,
    state: state || 'pre',
    statusDetail,
    homeName: home.team.displayName,
    awayName: away.team.displayName,
    homeLogo,
    awayLogo,
    homeScore: home.score ?? '0',
    awayScore: away.score ?? '0',
    homeGoals,
    awayGoals,
    stadium,
    statsSummary: state === 'pre' ? null : {
      homePoss,
      awayPoss,
      homeSot,
      awaySot,
      homeCor,
      awayCor
    }
  };

  let statsBlockHtml = '';
  if (state === 'pre') {
    statsBlockHtml = `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-6 text-center">
        <i class="fa-solid fa-chart-line text-3xl text-slate-500 mb-2 block"></i>
        <h4 class="text-xs font-bold text-slate-300 uppercase tracking-wider">Statistik Belum Tersedia</h4>
        <p class="text-[10px] text-slate-400 mt-1">Statistik live akan muncul secara otomatis ketika pertandingan telah dimulai.</p>
      </div>
    `;
  } else {
    const renderStatRow = (label, homeVal, awayVal, isPercentage = false) => {
      const hValNum = parseFloat(homeVal) || 0;
      const aValNum = parseFloat(awayVal) || 0;
      const bothZero = hValNum === 0 && aValNum === 0;
      const total = bothZero ? 1 : (hValNum + aValNum);
      const hPct = bothZero ? 50 : Math.min(100, Math.max(0, Math.round((hValNum / total) * 100)));
      const aPct = 100 - hPct;

      const homeLeads = hValNum > aValNum;
      const awayLeads = aValNum > hValNum;

      const homePillClass = homeLeads
        ? 'bg-white/[0.12] text-white border border-white/25'
        : 'bg-white/[0.04] text-slate-400 border border-white/[0.07]';

      const awayPillClass = awayLeads
        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35'
        : 'bg-white/[0.04] text-slate-400 border border-white/[0.07]';

      const homeBarClass = bothZero
        ? 'bg-white/[0.08]'
        : (homeLeads ? 'bg-slate-200' : 'bg-slate-600/75');

      const awayBarClass = bothZero
        ? 'bg-white/[0.08]'
        : (awayLeads ? 'bg-emerald-400' : 'bg-emerald-500/35');

      return `
        <div class="space-y-1.5 py-1.5">
          <div class="flex items-center justify-between text-xs tabular-nums">
            <span class="min-w-[44px] text-center px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold transition-colors ${homePillClass}">${homeVal}${isPercentage ? '%' : ''}</span>
            <span class="text-slate-300 text-[11px] font-semibold tracking-wide">${label}</span>
            <span class="min-w-[44px] text-center px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold transition-colors ${awayPillClass}">${awayVal}${isPercentage ? '%' : ''}</span>
          </div>
          <div class="w-full bg-[#0e121b] h-1.5 rounded-full overflow-hidden flex gap-[2px] p-[1px] border border-white/[0.05]">
            <div class="${homeBarClass} h-full rounded-l-full transition-all duration-700 ease-out" style="width: ${hPct}%"></div>
            <div class="${awayBarClass} h-full rounded-r-full transition-all duration-700 ease-out" style="width: ${aPct}%"></div>
          </div>
        </div>
      `;
    };

    statsBlockHtml = `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between pb-2.5 border-b border-white/[0.07]">
          <div class="flex items-center gap-1.5 min-w-0 max-w-[34%]">
            <span class="w-2 h-2 rounded-full bg-slate-200 shrink-0"></span>
            <span class="text-[10px] font-bold text-slate-300 truncate">${home.team.shortDisplayName || home.team.displayName}</span>
          </div>
          <h3 class="text-[11px] font-extrabold text-slate-200 uppercase tracking-widest">Statistik</h3>
          <div class="flex items-center justify-end gap-1.5 min-w-0 max-w-[34%]">
            <span class="text-[10px] font-bold text-slate-300 truncate">${away.team.shortDisplayName || away.team.displayName}</span>
            <span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
          </div>
        </div>
        <div class="space-y-2.5 pt-0.5 divide-y divide-white/[0.04]">
          ${renderStatRow('Possession', homePoss, awayPoss, true)}
          ${renderStatRow('Shots on Target', homeSot, awaySot)}
          ${renderStatRow('Shots off Target', getStatVal(homeBox, ['shotsOffTarget'], 'home') || 0, getStatVal(awayBox, ['shotsOffTarget'], 'away') || 0)}
          ${renderStatRow('Corners', homeCor, awayCor)}
          ${renderStatRow('Fouls', getStatVal(homeBox, ['foulsCommitted', 'fouls'], 'home') || 0, getStatVal(awayBox, ['foulsCommitted', 'fouls'], 'away') || 0)}
          ${renderStatRow('Yellow Cards', getStatVal(homeBox, ['yellowCards', 'yellowcards'], 'home') || 0, getStatVal(awayBox, ['yellowCards', 'yellowcards'], 'away') || 0)}
          ${renderStatRow('Red Cards', getStatVal(homeBox, ['redCards', 'redcards'], 'home') || 0, getStatVal(awayBox, ['redCards', 'redcards'], 'away') || 0)}
        </div>
      </div>
    `;
  }
  document.getElementById('mcontent-stats').innerHTML = statsBlockHtml;

  // TIMELINE EVENTS SUMMARY
  let eventsTimelineHtml = '';
  if (rawEvents && rawEvents.length > 0) {
    const validEvents = rawEvents.filter(item => {
      const typeText = (item.type?.text || item.text || '').toLowerCase();
      const rawText = (item.text || '').toLowerCase();

      if (typeText.includes('delay') || rawText.includes('delay') ||
          typeText.includes('begins') || rawText.includes('begins') ||
          typeText.includes('end ') || rawText.includes('end ') ||
          typeText.includes('half') || rawText.includes('half')) {
        return false;
      }

      const isGoal = typeText.includes('goal') || typeText.includes('gol') || rawText.includes('goal');
      const isCard = typeText.includes('card') || typeText.includes('kartu') || rawText.includes('card');
      const isSub = typeText.includes('sub') || typeText.includes('substitution') || rawText.includes('substitution');
      const isPenMiss = typeText.includes('penalty') || typeText.includes('penalti') || rawText.includes('penalty');
      const isVar = typeText.includes('var') || typeText.includes('disallowed') || rawText.includes('var') || rawText.includes('disallowed');

      return isGoal || isCard || isSub || isPenMiss || isVar;
    });

    const sortedEvents = validEvents.sort((a, b) => {
      const timeA = parseClockMinute(a.clock?.displayValue || a.time);
      const timeB = parseClockMinute(b.clock?.displayValue || b.time);
      return timeB - timeA;
    });

    let timelineItems = sortedEvents.map((item, idx) => {
      const clock = item.clock?.displayValue || item.time || '0\'';
      const isHomeEvent = item.team?.id ? String(item.team.id) === String(home.team.id) : true;
      const typeText = (item.type?.text || item.text || '').toLowerCase();
      const rawText = (item.text || '').toLowerCase();
      const animDelay = `style="animation-delay: ${Math.min(idx * 45, 450)}ms"`;

      const getPlayerName = (pIdx = 0) => {
        if (item.participants && item.participants[pIdx] && item.participants[pIdx].athlete) {
          return item.participants[pIdx].athlete.displayName || item.participants[pIdx].athlete.fullName || 'Pemain';
        }
        let raw = item.text || '';
        if (raw.includes('(')) raw = raw.split('(')[0];
        return raw.trim() || 'Pemain';
      };

      const isDisallowed = typeText.includes('disallowed') || typeText.includes('cancelled') || rawText.includes('disallowed') || rawText.includes('cancelled');
      const isPenMiss = typeText.includes('missed penalty') || typeText.includes('penalty miss') || (typeText.includes('penalty') && typeText.includes('miss'));

      if (isPenMiss || isDisallowed || typeText.includes('var')) {
        const player = getPlayerName(0);
        const label = isPenMiss ? 'Penalti Gagal' : 'Gol Dianulir (VAR)';
        const capsuleContent = `
          <div class="px-3 py-1.5 text-xs font-bold text-slate-200 flex items-center gap-2">
            <i class="fa-solid ${isPenMiss ? 'fa-circle-xmark text-rose-400' : 'fa-tv text-amber-400'} text-xs anim-var-icon"></i>
            <div>
              <div class="leading-tight">${player}</div>
              <div class="text-[9.5px] text-slate-400 font-medium">${label}</div>
            </div>
          </div>
        `;

        return `
          <div ${animDelay} class="timeline-row-enter flex items-center gap-3 my-2.5 ${isHomeEvent ? 'justify-start' : 'justify-end'}">
            ${isHomeEvent ? `
              <div class="timeline-capsule-home max-w-[78%]">${capsuleContent}</div>
              <span class="text-xs font-bold text-slate-400 font-mono tabular-nums">${clock}</span>
            ` : `
              <span class="text-xs font-bold text-slate-400 font-mono tabular-nums">${clock}</span>
              <div class="timeline-capsule-away max-w-[78%]">${capsuleContent}</div>
            `}
          </div>
        `;
      }

      if (typeText.includes('goal') || typeText.includes('gol')) {
        const scorer = getPlayerName(0);
        const capsuleContent = `
          <div class="px-3.5 py-1.5 text-xs font-extrabold flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
            <i class="fa-solid fa-futbol text-xs text-emerald-400 anim-goal-ball"></i>
            <span>GOAL! ${scorer}</span>
          </div>
        `;

        return `
          <div ${animDelay} class="timeline-row-enter flex items-center gap-3 my-2.5 ${isHomeEvent ? 'justify-start' : 'justify-end'}">
            ${isHomeEvent ? `
              ${capsuleContent}
              <span class="text-xs font-bold text-slate-400 font-mono tabular-nums">${clock}</span>
            ` : `
              <span class="text-xs font-bold text-slate-400 font-mono tabular-nums">${clock}</span>${capsuleContent}
            `}
          </div>
        `;
      }

      if (typeText.includes('sub') || typeText.includes('substitution')) {
        const pIn = getPlayerName(0);
        const pOut = getPlayerName(1);

        const capsuleContent = `
          <div class="px-3 py-1.5 text-xs">
            <div class="flex items-center gap-1.5 text-emerald-400 font-bold">
              <i class="fa-solid fa-arrow-right text-[10px] anim-sub-in"></i>
              <span>${pIn}</span>
            </div>
            <div class="flex items-center gap-1.5 text-slate-400 font-semibold mt-0.5">
              <i class="fa-solid fa-arrow-left text-[10px] text-rose-400/80 anim-sub-out"></i>
              <span>${pOut}</span>
            </div>
          </div>
        `;

        return `
          <div ${animDelay} class="timeline-row-enter flex items-center gap-3 my-2.5 ${isHomeEvent ? 'justify-start' : 'justify-end'}">
            ${isHomeEvent ? `
              <div class="timeline-capsule-home max-w-[78%]">${capsuleContent}</div>
              <span class="text-xs font-bold text-slate-400 font-mono tabular-nums">${clock}</span>
            ` : `
              <span class="text-xs font-bold text-slate-400 font-mono tabular-nums">${clock}</span>
              <div class="timeline-capsule-away max-w-[78%]">${capsuleContent}</div>
            `}
          </div>
        `;
      }

      if (typeText.includes('card') || typeText.includes('kartu')) {
        const isRed = typeText.includes('red') || typeText.includes('merah');
        const player = getPlayerName(0);

        const cardBox = `<div class="w-2.5 h-3.5 ${isRed ? 'bg-red-500' : 'bg-amber-400'} rounded-[2px] shrink-0 anim-card-icon"></div>`;
        const capsuleContent = `
          <div class="px-3 py-1.5 text-xs font-bold text-slate-100 flex items-center gap-2">
            ${isHomeEvent ? cardBox : ''}
            <span>${player}</span>
            ${!isHomeEvent ? cardBox : ''}
          </div>
        `;

        return `
          <div ${animDelay} class="timeline-row-enter flex items-center gap-3 my-2.5 ${isHomeEvent ? 'justify-start' : 'justify-end'}">
            ${isHomeEvent ? `
              <div class="timeline-capsule-home">${capsuleContent}</div>
              <span class="text-xs font-bold text-slate-400 font-mono tabular-nums">${clock}</span>
            ` : `
              <span class="text-xs font-bold text-slate-400 font-mono tabular-nums">${clock}</span>
              <div class="timeline-capsule-away">${capsuleContent}</div>
            `}
          </div>
        `;
      }

      return '';
    }).join('');

    eventsTimelineHtml = `
      <div class="bg-[#131822] p-4 rounded-2xl border border-white/[0.07] space-y-1">
        ${timelineItems}
        ${liga2InfoHtml}
        ${matchInfoBadgeHtml}
      </div>
    `;
  } else {
    eventsTimelineHtml = `
      <div class="bg-[#131822] p-4 rounded-2xl border border-white/[0.07] space-y-3">
        <div class="py-8 text-center text-slate-400 text-xs font-medium space-y-1">
          <p class="text-slate-200 font-bold">Belum ada catatan kejadian penting.</p>
        </div>
        ${liga2InfoHtml}
        ${matchInfoBadgeHtml}
      </div>
    `;
  }

  const predictPanelHtml = buildMatchPredictionPanelHtml(resolvedEventId);
  document.getElementById('mcontent-summary').innerHTML = predictPanelHtml + eventsTimelineHtml;

  // ROSTERS / LINEUP (PILIHAN LAPANGAN VISUAL ATAU DAFTAR TEKS)
  const rosters = data.rosters || [];
  let lineupHtml = '';

  if (rosters && rosters.length >= 2) {
    const homeRoster = rosters.find(r => String(r.team?.id) === String(home.team?.id)) || rosters[0];
    const awayRoster = rosters.find(r => String(r.team?.id) === String(away.team?.id)) || rosters[1];

    const parsePositionRows = (rosterList) => {
      const starters = rosterList.filter(p => p.starter);
      const gk = [], def = [], mid = [], fwd = [];

      starters.forEach(p => {
        const pos = (p.position?.abbreviation || p.position?.name || '').toUpperCase();
        if (pos.includes('GK') || pos.includes('G')) gk.push(p);
        else if (pos.includes('CB') || pos.includes('LB') || pos.includes('RB') || pos.includes('WB') || pos.includes('DF') || pos.includes('D')) def.push(p);
        else if (pos.includes('CM') || pos.includes('DM') || pos.includes('AM') || pos.includes('LM') || pos.includes('RM') || pos.includes('MF') || pos.includes('M')) mid.push(p);
        else fwd.push(p);
      });
      if (gk.length === 0 && starters.length > 0) gk.push(starters[0]);

      return { starters, gk, def, mid, fwd, subs: rosterList.filter(p => !p.starter) };
    };

    const homeData = parsePositionRows(homeRoster.roster || []);
    const awayData = parsePositionRows(awayRoster.roster || []);

    const homeStartersCount = homeData.gk.length + homeData.def.length + homeData.mid.length + homeData.fwd.length;
    const awayStartersCount = awayData.gk.length + awayData.def.length + awayData.mid.length + awayData.fwd.length;

    if (homeStartersCount > 0 && awayStartersCount > 0) {
      const getPlayerBadgeHtml = (athleteId) => {
        if (!athleteId) return '';
        const ev = playerEventsMap[String(athleteId)];
        if (!ev) return '';

        let badges = '';
        if (ev.goals) badges += `<span title="Gol" class="bg-emerald-600 text-white text-[8px] font-black px-1 rounded-full flex items-center gap-0.5"><i class="fa-solid fa-futbol text-[7px] anim-goal-ball"></i>${ev.goals > 1 ? ev.goals : ''}</span>`;
        if (ev.penGoals) badges += `<span title="Gol Penalti" class="bg-emerald-600 text-amber-300 text-[8px] font-black px-1 rounded-full flex items-center gap-0.5"><i class="fa-solid fa-circle-dot text-[7px]"></i>${ev.penGoals > 1 ? ev.penGoals : ''}</span>`;
        if (ev.penMiss) badges += `<span title="Penalti Gagal" class="bg-red-600 text-white text-[8px] font-black px-1 rounded-full flex items-center gap-0.5"><i class="fa-solid fa-circle-xmark text-[7px]"></i></span>`;
        if (ev.assists) badges += `<span title="Assist" class="bg-blue-600 text-white text-[8px] font-black px-1 rounded-full flex items-center gap-0.5"><i class="fa-solid fa-shoe-prints text-[7px]"></i>${ev.assists > 1 ? ev.assists : ''}</span>`;
        if (ev.yellows) badges += `<div title="Kartu Kuning" class="w-2.5 h-3.5 bg-amber-400 rounded-sm anim-card-icon"></div>`;
        if (ev.reds) badges += `<div title="Kartu Merah" class="w-2.5 h-3.5 bg-red-500 rounded-sm anim-card-icon"></div>`;

        return badges ? `<div class="absolute -bottom-1 -left-1 flex items-center gap-0.5 z-20">${badges}</div>` : '';
      };

      const getInlineTextBadgeHtml = (athleteId) => {
        if (!athleteId) return '';
        const ev = playerEventsMap[String(athleteId)];
        if (!ev) return '';

        let badges = '';
        if (ev.goals) badges += `<span class="text-emerald-400 text-[9px] font-black inline-flex items-center gap-0.5"><i class="fa-solid fa-futbol"></i>${ev.goals > 1 ? ev.goals : ''}</span>`;
        if (ev.penGoals) badges += `<span class="text-amber-300 text-[9px] font-black inline-flex items-center gap-0.5"><i class="fa-solid fa-circle-dot"></i>${ev.penGoals > 1 ? ev.penGoals : ''}</span>`;
        if (ev.penMiss) badges += `<span class="text-rose-400 text-[9px] font-black"><i class="fa-solid fa-circle-xmark"></i></span>`;
        if (ev.assists) badges += `<span class="text-sky-400 text-[9px] font-black inline-flex items-center gap-0.5"><i class="fa-solid fa-shoe-prints"></i>${ev.assists > 1 ? ev.assists : ''}</span>`;
        if (ev.yellows) badges += `<span class="w-2 h-2.5 bg-amber-400 rounded-[2px] inline-block"></span>`;
        if (ev.reds) badges += `<span class="w-2 h-2.5 bg-red-500 rounded-[2px] inline-block"></span>`;

        return badges ? `<span class="inline-flex items-center gap-1 shrink-0">${badges}</span>` : '';
      };

      const renderPlayerRow = (players, borderColor = 'border-emerald-400') => {
        if (!players || players.length === 0) return '';
        return `
          <div class="flex items-center justify-around w-full px-0.5 z-10 my-1 gap-0.5">
            ${players.map(p => {
              const pId = p.athlete?.id || '';
              const pFullName = p.athlete?.fullName || p.athlete?.displayName || p.athlete?.shortName || 'Pemain';
              const pMultiLine = formatMultiLineName(pFullName);
              const jersey = p.jersey || '?';
              const badgeHtml = getPlayerBadgeHtml(pId);

              return `
                <div class="flex flex-col items-center group relative cursor-pointer flex-1 min-w-0 max-w-[70px] sm:max-w-[85px]">
                  <div class="relative shrink-0">
                    <div class="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 ${borderColor} bg-[#0e121b] overflow-hidden flex items-center justify-center">
                      <img src="${PLAIN_PERSON_HEADSHOT}" referrerpolicy="no-referrer" loading="lazy" class="w-full h-full object-cover" onload="loadMultiTierPlayerPhoto(this, '${pId}', '${pFullName.replace(/'/g, "\\'")}')" onerror="handlePlayerImgError(this, '${pFullName.replace(/'/g, "\\'")}')">
                    </div>
                    <span class="absolute -top-1 -right-1 bg-[#0b0e14] text-white font-black text-[8px] sm:text-[9px] px-1 py-0.2 rounded-full z-10">#${jersey}</span>${badgeHtml}
                  </div>
                  <span class="text-[8.5px] sm:text-[9.5px] font-bold text-white bg-[#0b0e14]/90 px-1.5 py-0.5 rounded w-full text-center mt-1 border border-white/10 leading-tight break-words" title="${pFullName}">${pMultiLine}</span>
                </div>
              `;
            }).join('')}
          </div>
        `;
      };

      const renderSubstitutesImage2Style = (homeSubs, awaySubs) => {
        const maxSubs = Math.max(homeSubs.length, awaySubs.length);
        let subRowsHtml = '';

        const renderSubItem = (p) => {
          if (!p) return `<div class="flex-1"></div>`;
          const pId = p.athlete?.id || '';
          const pFullName = p.athlete?.fullName || p.athlete?.displayName || 'Pemain';
          const pMultiLine = formatMultiLineName(pFullName);
          const jersey = p.jersey || '?';
          const badgeHtml = getPlayerBadgeHtml(pId);

          return `
            <div class="flex items-center gap-2 py-1.5 px-0.5 min-w-0 flex-1">
              <div class="relative shrink-0">
                <div class="w-8 h-8 rounded-full bg-[#0e121b] overflow-hidden border border-white/10 flex items-center justify-center">
                  <img src="${PLAIN_PERSON_HEADSHOT}" referrerpolicy="no-referrer" loading="lazy" class="w-full h-full object-cover" onload="loadMultiTierPlayerPhoto(this, '${pId}', '${pFullName.replace(/'/g, "\\'")}')" onerror="handlePlayerImgError(this, '${pFullName.replace(/'/g, "\\'")}')">
                </div>
                ${badgeHtml}
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-start gap-1 leading-tight">
                  <span class="text-sky-400 font-black text-xs shrink-0">#${jersey}</span>
                  <span class="text-xs font-bold text-slate-200 leading-snug break-words">${pMultiLine}</span>
                </div>
              </div>
            </div>
          `;
        };

        for (let i = 0; i < maxSubs; i++) {
          const hP = homeSubs[i];
          const aP = awaySubs[i];
          subRowsHtml += `
            <div class="flex items-center border-b border-white/[0.05] last:border-b-0">
              <div class="w-1/2 pr-1.5 border-r border-white/[0.07]">${renderSubItem(hP)}</div>
              <div class="w-1/2 pl-1.5">${renderSubItem(aP)}</div>
            </div>
          `;
        }

        return `
          <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2 mt-3">
            <div class="text-sm font-extrabold text-white pb-2 border-b border-white/[0.07] flex items-center justify-between">
              <span>Substitutes</span>
              <span class="text-[10px] text-slate-400 font-normal">Cadangan</span>
            </div>
            <div class="space-y-0.5">
              ${subRowsHtml}
            </div>
          </div>
        `;
      };

      const renderTextLineupSection = (title, subtitle, homeList, awayList) => {
        const maxRows = Math.max(homeList.length, awayList.length);
        let rows = '';

        const renderTextPlayerCell = (p, accentColor) => {
          if (!p) return `<div class="py-1.5"></div>`;
          const pId = p.athlete?.id || '';
          const pName = p.athlete?.fullName || p.athlete?.displayName || p.athlete?.shortName || 'Pemain';
          const jersey = p.jersey || '-';
          const posAbbr = (p.position?.abbreviation || '').toUpperCase();
          const inlineBadges = getInlineTextBadgeHtml(pId);

          return `
            <div class="flex items-center justify-between gap-1.5 py-1.5 px-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-[10px] font-black ${accentColor} tabular-nums w-5 shrink-0">${jersey}</span>
                <span class="text-[11px] font-bold text-slate-200 truncate" title="${pName}">${pName}</span>
                ${inlineBadges}
              </div>
              ${posAbbr ? `<span class="text-[8.5px] font-extrabold text-slate-400 bg-white/[0.05] px-1.5 py-0.5 rounded shrink-0">${posAbbr}</span>` : ''}
            </div>
          `;
        };

        for (let i = 0; i < maxRows; i++) {
          rows += `
            <div class="grid grid-cols-2 border-b border-white/[0.05] last:border-b-0">
              <div class="pr-1.5 border-r border-white/[0.07]">${renderTextPlayerCell(homeList[i], 'text-sky-400')}</div>
              <div class="pl-1.5">${renderTextPlayerCell(awayList[i], 'text-emerald-400')}</div>
            </div>
          `;
        }

        return `
          <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between pb-1.5 border-b border-white/[0.07]">
              <span class="text-xs font-extrabold text-white">${title}</span>
              <span class="text-[10px] text-slate-400">${subtitle}</span>
            </div>
            <div>${rows}</div>
          </div>
        `;
      };

      const isTextMode = currentLineupViewMode === 'text';
      const activeToggleCls = 'flex-1 py-1.5 px-3 rounded-lg text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 flex items-center justify-center gap-1.5 transition';
      const inactiveToggleCls = 'flex-1 py-1.5 px-3 rounded-lg text-[11px] font-bold text-slate-400 hover:text-slate-200 border border-transparent flex items-center justify-center gap-1.5 transition';

      lineupHtml = `
        <div class="space-y-3">
          <div class="bg-[#131822] border border-white/[0.07] p-1 rounded-xl flex items-center gap-1">
            <button id="btn-lineup-mode-pitch" onclick="switchLineupViewMode('pitch')" class="${!isTextMode ? activeToggleCls : inactiveToggleCls}">
              <i class="fa-solid fa-futbol text-[10px]"></i>
              <span>Lapangan</span>
            </button>
            <button id="btn-lineup-mode-text" onclick="switchLineupViewMode('text')" class="${isTextMode ? activeToggleCls : inactiveToggleCls}">
              <i class="fa-solid fa-list-ul text-[10px]"></i>
              <span>Daftar Teks</span>
            </button>
          </div>

          <div class="bg-[#131822] border border-white/[0.07] px-3 py-2.5 rounded-2xl flex items-center justify-between text-[10px]">
            <div class="flex items-center gap-1.5 text-sky-400 font-bold min-w-0">
              <img src="${homeLogo}" loading="lazy" class="w-4 h-4 object-contain shrink-0">
              <span class="truncate">${home.team.displayName} (${homeRoster.formation || 'XI'})</span>
            </div>
            <div class="flex items-center gap-1.5 text-emerald-400 font-bold min-w-0 justify-end">
              <span class="truncate">(${awayRoster.formation || 'XI'}) ${away.team.displayName}</span>
              <img src="${awayLogo}" loading="lazy" class="w-4 h-4 object-contain shrink-0">
            </div>
          </div>

          <div id="lineup-view-pitch" class="${isTextMode ? 'hidden' : ''} bg-[#131822] border border-white/[0.07] p-2.5 rounded-2xl">
            <div class="soccer-full-pitch rounded-2xl p-1 py-3 flex flex-col justify-between relative">
              <div class="pitch-watermark">BGS SCORE</div>
              <div class="pitch-watermark-sub pitch-watermark-top">BGS SCORE</div>
              <div class="pitch-watermark-sub pitch-watermark-bottom">BGS SCORE</div>
              <div class="pitch-center-line-full"></div>
              <div class="pitch-center-circle"></div>
              <div class="pitch-center-dot"></div>
              <div class="pitch-penalty-box-top"></div>
              <div class="pitch-penalty-box-bottom"></div>

              <div class="space-y-1 z-10">
                ${renderPlayerRow(homeData.gk, 'border-sky-500 shadow-md')}
                ${renderPlayerRow(homeData.def, 'border-sky-400 shadow-md')}
                ${renderPlayerRow(homeData.mid, 'border-sky-400 shadow-md')}
                ${renderPlayerRow(homeData.fwd, 'border-sky-400 shadow-md')}
              </div>

              <div class="space-y-1 z-10">
                ${renderPlayerRow(awayData.fwd, 'border-emerald-400 shadow-md')}
                ${renderPlayerRow(awayData.mid, 'border-emerald-400 shadow-md')}
                ${renderPlayerRow(awayData.def, 'border-emerald-400 shadow-md')}
                ${renderPlayerRow(awayData.gk, 'border-emerald-500 shadow-md')}
              </div>
            </div>

            ${renderSubstitutesImage2Style(homeData.subs, awayData.subs)}
          </div>

          <div id="lineup-view-text" class="${!isTextMode ? 'hidden' : ''} space-y-3">
            ${renderTextLineupSection('Starting XI', 'Pemain Inti', homeData.starters, awayData.starters)}
            ${renderTextLineupSection('Substitutes', 'Pemain Cadangan', homeData.subs, awayData.subs)}
          </div>
        </div>
      `;
    } else {
      lineupHtml = `<div class="text-center py-12 text-slate-400 bg-[#131822] rounded-2xl border border-white/[0.07] space-y-2"><i class="fa-solid fa-user-slash text-3xl mb-1 text-slate-500 block"></i><p class="text-xs font-bold text-slate-200">Susunan Pemain Belum Tersedia</p><p class="text-[10px] text-slate-400">Lineup resmi belum dirilis oleh official pertandingan.</p></div>`;
    }
  } else {
    lineupHtml = `<div class="text-center py-12 text-slate-400 bg-[#131822] rounded-2xl border border-white/[0.07] space-y-2"><i class="fa-solid fa-user-slash text-3xl mb-1 text-slate-500 block"></i><p class="text-xs font-bold text-slate-200">Susunan Pemain Belum Tersedia</p><p class="text-[10px] text-slate-400">Lineup resmi belum dirilis oleh official pertandingan.</p></div>`;
  }
  document.getElementById('mcontent-lineup').innerHTML = lineupHtml;
}

// SWITCH TAB DETAIL PERTANDINGAN
function switchModalTab(tabName) {
  const tabs = ['summary', 'stats', 'lineup', 'odds', 'standings', 'h2h'];

  tabs.forEach(t => {
    const btn = document.getElementById(`mtab-${t}`);
    const content = document.getElementById(`mcontent-${t}`);

    if (btn && content) {
      if (t === tabName) {
        btn.className = "flex-1 py-1.5 px-3 text-[11px] tab-pill-active rounded-xl transition-all duration-200 whitespace-nowrap text-center font-bold";
        content.classList.remove('hidden');
      } else {
        btn.className = "flex-1 py-1.5 px-3 text-[11px] tab-pill-inactive rounded-xl transition-all duration-200 whitespace-nowrap text-center font-medium";
        content.classList.add('hidden');
      }
    }
  });
}

function closeModal() {
  currentOpenModal = null;
  currentModalMatchSnapshot = null;
  currentPosterMatchData = null;
  document.getElementById('detail-modal').classList.add('hidden');
  checkResetZIndex();
}
