// ==========================================
// BGS PREDICTION SLIP & PARLAY MODULE (OBSIDIAN MATTE - NO ODDS + CLICK TO MATCH DETAIL)
// ==========================================

const PREDICTION_STORAGE_KEY = 'bgs_predictions_history_v1';
const PREDICTION_SLIP_KEY = 'bgs_predictions_slip_v1';

let predictionSlip = JSON.parse(localStorage.getItem(PREDICTION_SLIP_KEY) || '[]');
let predictionHistory = JSON.parse(localStorage.getItem(PREDICTION_STORAGE_KEY) || '[]');
let activeSlipMode = 'single'; // 'single' | 'parlay'
let activeHistoryFilter = 'all'; // 'all' | 'won' | 'lost' | 'pending'

function savePredictionState() {
  localStorage.setItem(PREDICTION_SLIP_KEY, JSON.stringify(predictionSlip));
  localStorage.setItem(PREDICTION_STORAGE_KEY, JSON.stringify(predictionHistory));
  updatePredictionFloatingBadge();
}

// ==========================================
// 1. LOGIKA TAMBAH / HAPUS PILIHAN KE SLIP
// ==========================================
function togglePredictionPick(eventId, market, pick, label) {
  const evt = (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents))
    ? cachedEvents.find(e => String(e.id) === String(eventId))
    : null;

  if (!evt) return;

  const state = evt.status?.type?.state;
  if (state && state !== 'pre') {
    if (typeof showFloatingMatchToast === 'function') {
      showFloatingMatchToast('warning', 'Pasaran Ditutup', 'Pertandingan sudah dimulai atau selesai.');
    }
    return;
  }

  const comp = evt.competitions?.[0];
  const home = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.shortDisplayName || 'Home';
  const away = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.shortDisplayName || 'Away';

  const existingIdx = predictionSlip.findIndex(
    item => String(item.eventId) === String(eventId) && item.market === market && item.pick === pick
  );

  if (existingIdx !== -1) {
    predictionSlip.splice(existingIdx, 1);
  } else {
    predictionSlip = predictionSlip.filter(item => {
      if (String(item.eventId) !== String(eventId)) return true;
      return activeSlipMode === 'single' ? item.market !== market : false;
    });

    predictionSlip.push({
      eventId: String(eventId),
      leagueId: evt.leagueId || 'all',
      matchName: `${home} vs ${away}`,
      homeName: home,
      awayName: away,
      leagueName: evt.leagueName || 'Football',
      kickoff: evt.date,
      market, // '1X2' | 'OU25' | 'BTTS'
      pick,   // 'HOME' | 'DRAW' | 'AWAY' | 'OVER' | 'UNDER' | 'YES' | 'NO'
      label
    });
  }

  savePredictionState();
  renderPredictionSlipContent();
  refreshMatchMarketButtons(eventId);
}

function setSlipMode(mode) {
  activeSlipMode = mode;
  if (mode === 'parlay') {
    const seenEvents = new Set();
    predictionSlip = predictionSlip.filter(item => {
      if (seenEvents.has(item.eventId)) return false;
      seenEvents.add(item.eventId);
      return true;
    });
    savePredictionState();
  }
  renderPredictionSlipContent();
}

function removeSlipItem(index) {
  const removed = predictionSlip.splice(index, 1)[0];
  savePredictionState();
  renderPredictionSlipContent();
  if (removed) refreshMatchMarketButtons(removed.eventId);
}

function clearPredictionSlip() {
  const ids = predictionSlip.map(i => i.eventId);
  predictionSlip = [];
  savePredictionState();
  renderPredictionSlipContent();
  ids.forEach(id => refreshMatchMarketButtons(id));
}

// ==========================================
// 2. SIMPAN TIKET (SINGLE ATAU PARLAY)
// ==========================================
function submitPredictionSlip() {
  if (predictionSlip.length === 0) return;

  if (activeSlipMode === 'parlay' && predictionSlip.length < 2) {
    if (typeof showFloatingMatchToast === 'function') {
      showFloatingMatchToast('warning', 'Parlay Minimal 2 Laga', 'Pilih minimal 2 pertandingan berbeda untuk mode Parlay.');
    }
    return;
  }

  const nowIso = new Date().toISOString();

  if (activeSlipMode === 'single') {
    predictionSlip.forEach(item => {
      predictionHistory.unshift({
        ticketId: `SGL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'SINGLE',
        createdAt: nowIso,
        status: 'pending',
        legs: [{ ...item, legStatus: 'pending', finalScore: null }]
      });
    });
  } else {
    predictionHistory.unshift({
      ticketId: `PRL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'PARLAY',
      createdAt: nowIso,
      status: 'pending',
      legs: predictionSlip.map(item => ({ ...item, legStatus: 'pending', finalScore: null }))
    });
  }

  const ids = predictionSlip.map(i => i.eventId);
  predictionSlip = [];
  savePredictionState();
  ids.forEach(id => refreshMatchMarketButtons(id));
  renderPredictionSlipContent();
  openPredictionHistoryModal();
}

// ==========================================
// 3. AUTO-SETTLE HASIL TEBAKAN DARI SKOR FT
// ==========================================
function evaluateSingleLeg(leg, homeScore, awayScore) {
  const h = Number(homeScore);
  const a = Number(awayScore);
  if (Number.isNaN(h) || Number.isNaN(a)) return 'pending';

  if (leg.market === '1X2') {
    if (leg.pick === 'HOME') return h > a ? 'won' : 'lost';
    if (leg.pick === 'DRAW') return h === a ? 'won' : 'lost';
    if (leg.pick === 'AWAY') return a > h ? 'won' : 'lost';
  }

  if (leg.market === 'OU25') {
    const totalGoals = h + a;
    if (leg.pick === 'OVER') return totalGoals >= 3 ? 'won' : 'lost';
    if (leg.pick === 'UNDER') return totalGoals <= 2 ? 'won' : 'lost';
  }

  if (leg.market === 'BTTS') {
    const bothScored = h > 0 && a > 0;
    if (leg.pick === 'YES') return bothScored ? 'won' : 'lost';
    if (leg.pick === 'NO') return !bothScored ? 'won' : 'lost';
  }

  return 'pending';
}

function settleAllPredictionsFromEvents(eventsList) {
  if (!Array.isArray(eventsList) || eventsList.length === 0) return;
  let updated = false;

  const eventMap = new Map();
  eventsList.forEach(e => eventMap.set(String(e.id), e));

  predictionHistory.forEach(ticket => {
    if (ticket.status !== 'pending') return;

    let anyLost = false;
    let allWon = true;

    ticket.legs.forEach(leg => {
      if (leg.legStatus !== 'pending') {
        if (leg.legStatus === 'lost') anyLost = true;
        if (leg.legStatus !== 'won') allWon = false;
        return;
      }

      const evt = eventMap.get(String(leg.eventId));
      if (!evt || evt.status?.type?.state !== 'post') {
        allWon = false;
        return;
      }

      const comp = evt.competitions?.[0];
      const hScore = comp?.competitors?.find(c => c.homeAway === 'home')?.score;
      const aScore = comp?.competitors?.find(c => c.homeAway === 'away')?.score;

      const result = evaluateSingleLeg(leg, hScore, aScore);
      if (result !== 'pending') {
        leg.legStatus = result;
        leg.finalScore = `${hScore} - ${aScore}`;
        updated = true;
      }

      if (leg.legStatus === 'lost') anyLost = true;
      if (leg.legStatus !== 'won') allWon = false;
    });

    if (anyLost) {
      ticket.status = 'lost';
      updated = true;
    } else if (allWon && ticket.legs.length > 0) {
      ticket.status = 'won';
      updated = true;
    }
  });

  if (updated) {
    savePredictionState();
  }
}

// ==========================================
// 4. GENERATOR BLOK PASARAN DI MODAL PERTANDINGAN
// ==========================================
function buildMatchPredictionPanelHtml(eventId) {
  const evt = (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents))
    ? cachedEvents.find(e => String(e.id) === String(eventId))
    : null;

  if (!evt) return '';
  const state = evt.status?.type?.state;
  if (state !== 'pre') {
    return `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 text-center mb-3 flex items-center justify-between">
        <span class="text-[11px] font-bold text-slate-400">
          <i class="fa-solid fa-lock text-amber-400 mr-1"></i> Tebakan ditutup (laga berjalan/selesai)
        </span>
        <button onclick="openPredictionHistoryModal()" class="text-[10px] font-bold text-emerald-400 hover:underline">
          Riwayat (${predictionHistory.length})
        </button>
      </div>
    `;
  }

  const comp = evt.competitions?.[0];
  const homeName = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.shortDisplayName || 'Home';
  const awayName = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.shortDisplayName || 'Away';

  const isSelected = (market, pick) =>
    predictionSlip.some(i => String(i.eventId) === String(eventId) && i.market === market && i.pick === pick);

  const btnClass = (market, pick) => isSelected(market, pick)
    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-extrabold'
    : 'bg-[#0e121b] hover:bg-white/[0.06] border-white/[0.08] text-slate-200 font-semibold';

  return `
    <div id="match-predict-panel-${eventId}" class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 space-y-3 mb-3">
      <div class="flex items-center justify-between border-b border-white/[0.07] pb-2">
        <span class="text-xs font-extrabold text-white flex items-center gap-1.5">
          <i class="fa-solid fa-ticket text-emerald-400"></i> Tebak Pertandingan
        </span>
        <button onclick="openPredictionHistoryModal()" class="text-[10px] font-bold text-emerald-400 hover:underline">
          Riwayat Tebakan (${predictionHistory.length})
        </button>
      </div>

      <!-- 1X2 -->
      <div class="space-y-1.5">
        <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pemenang Pertandingan</div>
        <div class="grid grid-cols-3 gap-2 text-[11px]">
          <button onclick="togglePredictionPick('${eventId}', '1X2', 'HOME', '${homeName.replace(/'/g, "\\'")} Menang')"
            class="p-2.5 rounded-xl border transition flex flex-col items-center justify-center ${btnClass('1X2', 'HOME')}">
            <span class="truncate w-full text-center">${homeName}</span>
            <span class="text-[9px] text-slate-400 mt-0.5">Tuan Rumah</span>
          </button>
          <button onclick="togglePredictionPick('${eventId}', '1X2', 'DRAW', 'Seri')"
            class="p-2.5 rounded-xl border transition flex flex-col items-center justify-center ${btnClass('1X2', 'DRAW')}">
            <span>Seri</span>
            <span class="text-[9px] text-slate-400 mt-0.5">Imbang</span>
          </button>
          <button onclick="togglePredictionPick('${eventId}', '1X2', 'AWAY', '${awayName.replace(/'/g, "\\'")} Menang')"
            class="p-2.5 rounded-xl border transition flex flex-col items-center justify-center ${btnClass('1X2', 'AWAY')}">
            <span class="truncate w-full text-center">${awayName}</span>
            <span class="text-[9px] text-slate-400 mt-0.5">Tamu</span>
          </button>
        </div>
      </div>

      <!-- OVER / UNDER 2.5 -->
      <div class="space-y-1.5">
        <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Gol (Over / Under 2.5)</div>
        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <button onclick="togglePredictionPick('${eventId}', 'OU25', 'OVER', 'Over 2.5 Gol')"
            class="p-2.5 rounded-xl border transition text-center ${btnClass('OU25', 'OVER')}">
            Over 2.5 (≥ 3 Gol)
          </button>
          <button onclick="togglePredictionPick('${eventId}', 'OU25', 'UNDER', 'Under 2.5 Gol')"
            class="p-2.5 rounded-xl border transition text-center ${btnClass('OU25', 'UNDER')}">
            Under 2.5 (≤ 2 Gol)
          </button>
        </div>
      </div>

      <!-- BTTS -->
      <div class="space-y-1.5">
        <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Kedua Tim Cetak Gol (BTTS)</div>
        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <button onclick="togglePredictionPick('${eventId}', 'BTTS', 'YES', 'BTTS: Ya')"
            class="p-2.5 rounded-xl border transition text-center ${btnClass('BTTS', 'YES')}">
            Ya (Kedua Tim Gol)
          </button>
          <button onclick="togglePredictionPick('${eventId}', 'BTTS', 'NO', 'BTTS: Tidak')"
            class="p-2.5 rounded-xl border transition text-center ${btnClass('BTTS', 'NO')}">
            Tidak
          </button>
        </div>
      </div>
    </div>
  `;
}

function refreshMatchMarketButtons(eventId) {
  const panel = document.getElementById(`match-predict-panel-${eventId}`);
  if (panel) {
    panel.outerHTML = buildMatchPredictionPanelHtml(eventId);
  }
}

// ==========================================
// 5. UI INJECTION: FLOATING SLIP & MODALS
// ==========================================
function injectPredictionUI() {
  if (document.getElementById('bgs-prediction-root')) return;

  const root = document.createElement('div');
  root.id = 'bgs-prediction-root';
  root.innerHTML = `
    <!-- Floating Action Button Slip -->
    <button id="bgs-slip-fab" onclick="openPredictionSlipModal()"
      class="fixed bottom-20 right-4 z-40 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2.5 rounded-full shadow-2xl border border-emerald-400/40 flex items-center gap-2 text-xs font-extrabold transition transform active:scale-95">
      <i class="fa-solid fa-ticket"></i>
      <span>Tebakan</span>
      <span id="bgs-slip-count" class="bg-[#0b0e14] text-emerald-400 px-2 py-0.5 rounded-full text-[10px] font-black">0</span>
    </button>

    <!-- Modal Slip Tebakan (Single & Parlay) -->
    <div id="prediction-slip-modal" class="fixed inset-0 bg-black/80 backdrop-blur-sm hidden flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-[#0f131c] border border-white/10 w-full max-w-md rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div class="p-4 bg-[#131822] border-b border-white/[0.08] flex items-center justify-between">
          <div class="flex items-center gap-2">
            <i class="fa-solid fa-ticket text-emerald-400"></i>
            <h3 class="text-sm font-extrabold text-white">Daftar Tebakan</h3>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="openPredictionHistoryModal()" class="text-[11px] bg-white/[0.06] hover:bg-white/10 text-slate-200 px-2.5 py-1 rounded-lg font-bold">
              Riwayat
            </button>
            <button onclick="closePredictionSlipModal()" class="w-7 h-7 rounded-full bg-white/[0.06] text-slate-300 flex items-center justify-center">
              <i class="fa-solid fa-xmark text-xs"></i>
            </button>
          </div>
        </div>

        <!-- Mode Switcher -->
        <div class="p-3 bg-[#0b0e14] border-b border-white/[0.06] grid grid-cols-2 gap-2">
          <button id="btn-mode-single" onclick="setSlipMode('single')" class="py-1.5 rounded-xl text-xs font-extrabold transition">
            Single
          </button>
          <button id="btn-mode-parlay" onclick="setSlipMode('parlay')" class="py-1.5 rounded-xl text-xs font-extrabold transition">
            Parlay (Combo)
          </button>
        </div>

        <div id="prediction-slip-body" class="p-4 overflow-y-auto space-y-2.5 flex-1"></div>

        <div id="prediction-slip-footer" class="p-4 bg-[#131822] border-t border-white/[0.08]"></div>
      </div>
    </div>

    <!-- Modal Riwayat Tebakan -->
    <div id="prediction-history-modal" class="fixed inset-0 bg-black/80 backdrop-blur-sm hidden flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-[#0f131c] border border-white/10 w-full max-w-md rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div class="p-4 bg-[#131822] border-b border-white/[0.08] flex items-center justify-between">
          <div class="flex items-center gap-2">
            <i class="fa-solid fa-clock-rotate-left text-emerald-400"></i>
            <h3 class="text-sm font-extrabold text-white">Riwayat & Statistik Tebakan</h3>
          </div>
          <button onclick="closePredictionHistoryModal()" class="w-7 h-7 rounded-full bg-white/[0.06] text-slate-300 flex items-center justify-center">
            <i class="fa-solid fa-xmark text-xs"></i>
          </button>
        </div>

        <div id="prediction-stats-summary" class="p-3.5 bg-[#0b0e14] border-b border-white/[0.06]"></div>

        <div class="px-3.5 py-2 bg-[#131822] border-b border-white/[0.06] flex gap-1.5 overflow-x-auto text-[11px]">
          <button onclick="filterPredictionHistory('all')" id="hist-filter-all" class="px-3 py-1 rounded-lg font-bold">Semua</button>
          <button onclick="filterPredictionHistory('won')" id="hist-filter-won" class="px-3 py-1 rounded-lg font-bold">Benar</button>
          <button onclick="filterPredictionHistory('lost')" id="hist-filter-lost" class="px-3 py-1 rounded-lg font-bold">Salah</button>
          <button onclick="filterPredictionHistory('pending')" id="hist-filter-pending" class="px-3 py-1 rounded-lg font-bold">Menunggu</button>
        </div>

        <div id="prediction-history-list" class="p-4 overflow-y-auto space-y-3 flex-1"></div>
      </div>
    </div>
  `;
  document.body.appendChild(root);
  updatePredictionFloatingBadge();
}

function updatePredictionFloatingBadge() {
  const badge = document.getElementById('bgs-slip-count');
  if (badge) badge.innerText = predictionSlip.length;
}

function openPredictionSlipModal() {
  injectPredictionUI();
  renderPredictionSlipContent();
  const modal = document.getElementById('prediction-slip-modal');
  modal.style.zIndex = typeof getNextZIndex === 'function' ? getNextZIndex() : 70;
  modal.classList.remove('hidden');
}

function closePredictionSlipModal() {
  document.getElementById('prediction-slip-modal')?.classList.add('hidden');
}

function renderPredictionSlipContent() {
  const btnSingle = document.getElementById('btn-mode-single');
  const btnParlay = document.getElementById('btn-mode-parlay');
  const body = document.getElementById('prediction-slip-body');
  const footer = document.getElementById('prediction-slip-footer');
  if (!body || !footer) return;

  if (btnSingle && btnParlay) {
    btnSingle.className = activeSlipMode === 'single'
      ? 'py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 text-white'
      : 'py-1.5 rounded-xl text-xs font-bold bg-[#131822] text-slate-400';
    btnParlay.className = activeSlipMode === 'parlay'
      ? 'py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 text-white'
      : 'py-1.5 rounded-xl text-xs font-bold bg-[#131822] text-slate-400';
  }

  if (predictionSlip.length === 0) {
    body.innerHTML = `
      <div class="text-center py-10 text-slate-400 space-y-2">
        <i class="fa-solid fa-futbol text-2xl text-slate-500"></i>
        <p class="text-xs font-bold text-slate-300">Belum Ada Tebakan Dipilih</p>
        <p class="text-[11px]">Buka detail pertandingan yang belum dimulai, lalu pilih Pemenang, Over/Under, atau BTTS.</p>
      </div>
    `;
    footer.innerHTML = '';
    return;
  }

  body.innerHTML = predictionSlip.map((item, idx) => `
    <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 flex items-center justify-between gap-2">
      <div class="min-w-0">
        <div class="text-[10px] text-slate-400 truncate">${item.leagueName} • ${item.matchName}</div>
        <div class="text-xs font-extrabold text-emerald-400 mt-0.5">${item.label}</div>
      </div>
      <button onclick="removeSlipItem(${idx})" class="text-slate-400 hover:text-rose-400 p-1.5 shrink-0">
        <i class="fa-solid fa-trash text-xs"></i>
      </button>
    </div>
  `).join('');

  footer.innerHTML = `
    <div class="space-y-2.5">
      <div class="flex items-center justify-between text-xs">
        <span class="text-slate-400">${activeSlipMode === 'parlay' ? 'Mode Parlay (Semua wajib tembus)' : 'Mode Single (Dihitung per laga)'}</span>
        <span class="font-black text-emerald-400">${predictionSlip.length} Pilihan</span>
      </div>
      <div class="flex gap-2">
        <button onclick="clearPredictionSlip()" class="px-3 py-2.5 rounded-xl bg-white/[0.06] text-slate-300 text-xs font-bold">
          Hapus
        </button>
        <button onclick="submitPredictionSlip()" class="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold">
          Kunci Tebakan (${activeSlipMode.toUpperCase()})
        </button>
      </div>
    </div>
  `;
}

// ==========================================
// 6. MODAL RIWAYAT BENAR & SALAH (KLIK LAGA -> DETAIL MATCH)
// ==========================================
function openMatchFromPredictionHistory(leagueId, eventId, leagueName) {
  closePredictionHistoryModal();

  const cachedEvt = (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents))
    ? cachedEvents.find(e => String(e.id) === String(eventId))
    : null;

  const finalLeagueId = (leagueId && leagueId !== 'undefined' && leagueId !== 'null')
    ? leagueId
    : (cachedEvt?.leagueId || 'all');

  const finalLeagueName = (leagueName && leagueName !== 'undefined' && leagueName !== 'null')
    ? leagueName
    : (cachedEvt?.leagueName || 'Pertandingan');

  if (typeof openMatchDetail === 'function') {
    openMatchDetail(finalLeagueId, eventId, finalLeagueName);
  }
}

function openPredictionHistoryModal() {
  injectPredictionUI();
  closePredictionSlipModal();
  if (typeof cachedEvents !== 'undefined') {
    settleAllPredictionsFromEvents(cachedEvents);
  }
  renderPredictionHistoryContent();
  const modal = document.getElementById('prediction-history-modal');
  modal.style.zIndex = typeof getNextZIndex === 'function' ? getNextZIndex() : 75;
  modal.classList.remove('hidden');
}

function closePredictionHistoryModal() {
  document.getElementById('prediction-history-modal')?.classList.add('hidden');
}

function filterPredictionHistory(filter) {
  activeHistoryFilter = filter;
  renderPredictionHistoryContent();
}

function renderPredictionHistoryContent() {
  const summaryEl = document.getElementById('prediction-stats-summary');
  const listEl = document.getElementById('prediction-history-list');
  if (!summaryEl || !listEl) return;

  const wonCount = predictionHistory.filter(t => t.status === 'won').length;
  const lostCount = predictionHistory.filter(t => t.status === 'lost').length;
  const pendingCount = predictionHistory.filter(t => t.status === 'pending').length;
  const settledTotal = wonCount + lostCount;
  const winRate = settledTotal > 0 ? Math.round((wonCount / settledTotal) * 100) : 0;

  summaryEl.innerHTML = `
    <div class="grid grid-cols-4 gap-2 text-center">
      <div class="bg-[#131822] p-2 rounded-xl border border-white/[0.06]">
        <div class="text-sm font-black text-emerald-400">${wonCount}</div>
        <div class="text-[9px] text-slate-400 uppercase font-bold">Benar</div>
      </div>
      <div class="bg-[#131822] p-2 rounded-xl border border-white/[0.06]">
        <div class="text-sm font-black text-rose-400">${lostCount}</div>
        <div class="text-[9px] text-slate-400 uppercase font-bold">Salah</div>
      </div>
      <div class="bg-[#131822] p-2 rounded-xl border border-white/[0.06]">
        <div class="text-sm font-black text-amber-400">${pendingCount}</div>
        <div class="text-[9px] text-slate-400 uppercase font-bold">Menunggu</div>
      </div>
      <div class="bg-[#131822] p-2 rounded-xl border border-white/[0.06]">
        <div class="text-sm font-black text-sky-400">${winRate}%</div>
        <div class="text-[9px] text-slate-400 uppercase font-bold">Akurasi</div>
      </div>
    </div>
  `;

  ['all', 'won', 'lost', 'pending'].forEach(f => {
    const btn = document.getElementById(`hist-filter-${f}`);
    if (btn) {
      btn.className = activeHistoryFilter === f
        ? 'px-3 py-1 rounded-lg font-extrabold bg-emerald-600 text-white'
        : 'px-3 py-1 rounded-lg font-bold bg-white/[0.05] text-slate-400';
    }
  });

  const filtered = activeHistoryFilter === 'all'
    ? predictionHistory
    : predictionHistory.filter(t => t.status === activeHistoryFilter);

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="text-center py-10 text-slate-400 text-xs">
        Belum ada riwayat tebakan pada kategori ini.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(ticket => {
    const badgeHtml = ticket.status === 'won'
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">BENAR</span>'
      : ticket.status === 'lost'
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-400 border border-rose-500/30">SALAH</span>'
      : '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-400 border border-amber-500/30">MENUNGGU FT</span>';

    const legsHtml = ticket.legs.map(leg => {
      const icon = leg.legStatus === 'won'
        ? '<i class="fa-solid fa-circle-check text-emerald-400"></i>'
        : leg.legStatus === 'lost'
        ? '<i class="fa-solid fa-circle-xmark text-rose-400"></i>'
        : '<i class="fa-regular fa-clock text-amber-400"></i>';

      const safeLeagueId = String(leg.leagueId || 'all').replace(/'/g, "\\'");
      const safeEventId = String(leg.eventId || '').replace(/'/g, "\\'");
      const safeLeagueName = String(leg.leagueName || 'Pertandingan').replace(/'/g, "\\'");

      return `
        <div onclick="openMatchFromPredictionHistory('${safeLeagueId}', '${safeEventId}', '${safeLeagueName}')"
          class="flex items-center justify-between text-[11px] py-2 px-2 -mx-2 rounded-xl border-t border-white/[0.05] first:border-t-0 hover:bg-white/[0.05] active:bg-white/[0.08] cursor-pointer transition group">
          <div class="min-w-0 pr-2">
            <div class="text-slate-200 group-hover:text-emerald-300 font-semibold truncate flex items-center gap-1.5 transition">
              <span class="truncate">${leg.matchName}</span>
              ${leg.finalScore ? `<span class="text-emerald-400 font-bold shrink-0">(${leg.finalScore})</span>` : ''}
            </div>
            <div class="text-[10px] text-slate-400">${leg.label}</div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${icon}
            <i class="fa-solid fa-chevron-right text-[9px] text-slate-500 group-hover:text-slate-300"></i>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-black px-2 py-0.5 rounded bg-white/[0.07] text-slate-200">${ticket.type}</span>
            <span class="text-[10px] text-slate-400 font-bold">${ticket.legs.length} Pilihan</span>
          </div>
          ${badgeHtml}
        </div>
        <div class="pt-1">${legsHtml}</div>
      </div>
    `;
  }).join('');
}

document.addEventListener('DOMContentLoaded', injectPredictionUI);
