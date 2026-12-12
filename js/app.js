// ==========================================
// MAIN APPLICATION CONTROLLER (OBSIDIAN MINIMALIST UI)
// ==========================================

let currentMainTab = 'all';
let autoRefreshTimer = null;

// ==========================================
// 1. HEADER SEARCH DRAWER & FILTER
// ==========================================
function toggleHeaderSearch() {
  const drawer = document.getElementById('header-search-drawer');
  const input = document.getElementById('match-search-input');
  const btn = document.getElementById('btn-toggle-search');
  if (!drawer) return;

  const isHidden = drawer.classList.contains('hidden');
  drawer.classList.toggle('hidden');

  if (btn) {
    btn.classList.toggle('text-emerald-400', isHidden);
    btn.classList.toggle('border-emerald-500/40', isHidden);
  }

  if (isHidden && input) {
    setTimeout(() => input.focus(), 50);
  }
}

function clearHeaderSearch() {
  const input = document.getElementById('match-search-input');
  const btn = document.getElementById('btn-toggle-search');
  if (input) {
    input.value = '';
    filterMatchesBySearch('');
  }
  document.getElementById('header-search-drawer')?.classList.add('hidden');
  if (btn) {
    btn.classList.remove('text-emerald-400', 'border-emerald-500/40');
  }
}

function filterMatchesBySearch(keyword) {
  const query = String(keyword || '').trim().toLowerCase();
  if (!Array.isArray(cachedEvents)) return;

  if (!query) {
    if (currentMainTab === 'all') {
      renderMatchesCards('matches-container', cachedEvents, selectedLeague === 'all');
    }
    return;
  }

  const filtered = cachedEvents.filter(evt => {
    const comp = evt.competitions?.[0];
    const home = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.displayName || '';
    const away = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.displayName || '';
    const league = evt.leagueName || '';
    return (
      home.toLowerCase().includes(query) ||
      away.toLowerCase().includes(query) ||
      league.toLowerCase().includes(query)
    );
  });

  if (currentMainTab === 'all') {
    renderMatchesCards('matches-container', filtered, true);
  }
}

// ==========================================
// 2. DATE STRIP MINIMALIST (H-3 s/d H+4)
// ==========================================
function renderDateStrip() {
  const container = document.getElementById('date-strip-container');
  if (!container) return;

  const today = new Date();
  const todayStr = getFormattedDate(today);
  if (!selectedDateFilter) selectedDateFilter = todayStr;

  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  let html = '';

  for (let offset = -3; offset <= 4; offset++) {
    const d = new Date(today.getTime() + offset * 24 * 60 * 60 * 1000);
    const dateStr = getFormattedDate(d);
    const isSelected = selectedDateFilter === dateStr;
    const isToday = offset === 0;

    const labelDay = isToday ? 'Hari Ini' : dayNames[d.getDay()];
    const labelNum = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

    html += `
      <button onclick="selectDateFilter('${dateStr}')"
        class="px-3 py-1.5 rounded-xl text-center shrink-0 transition flex flex-col items-center min-w-[58px] border ${
          isSelected
            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300 font-extrabold'
            : 'bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.05] text-slate-400 font-medium'
        }">
        <span class="text-[9.5px] uppercase tracking-wider leading-none">${labelDay}</span>
        <span class="text-[11px] mt-1 tabular-nums leading-none ${isSelected ? 'text-white' : 'text-slate-300'}">${labelNum}</span>
      </button>
    `;
  }

  container.innerHTML = html;
}

function selectDateFilter(dateStr) {
  selectedDateFilter = dateStr;
  renderDateStrip();
  refreshActiveView(true);
}

// ==========================================
// 3. FILTER LIGA & LABEL HEADER
// ==========================================
function changeLeague(leagueId) {
  selectedLeague = leagueId;
  const labelEl = document.getElementById('header-active-league');
  if (labelEl) {
    if (leagueId === 'all') {
      labelEl.innerText = 'Semua Liga';
    } else {
      const found = typeof LEAGUES !== 'undefined' ? LEAGUES.find(l => l.id === leagueId) : null;
      labelEl.innerText = found ? found.name : leagueId;
    }
  }
  if (currentMainTab !== 'all') {
    switchMainTab('all');
  } else {
    refreshActiveView(true);
  }
}

// ==========================================
// 4. NAVIGASI TAB UTAMA (JADWAL, LIVE, FAVORIT, KLASEMEN)
// ==========================================
function switchMainTab(tab) {
  currentMainTab = tab;

  const views = ['all', 'live', 'fav', 'standings'];
  views.forEach(v => {
    const sec = document.getElementById(`view-${v}`);
    const navBtn = document.getElementById(`nav-${v}`);
    if (sec) sec.classList.toggle('hidden', v !== tab);
    if (navBtn) {
      if (v === tab) {
        navBtn.className = 'flex flex-col items-center justify-center gap-1 text-emerald-400 transition';
      } else {
        navBtn.className = 'flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-slate-200 transition';
      }
    }
  });

  const dateWrapper = document.getElementById('date-strip-wrapper');
  if (dateWrapper) {
    dateWrapper.classList.toggle('hidden', tab !== 'all');
  }

  refreshActiveView(true);
}

async function refreshActiveView(showLoader = false) {
  const loader = document.getElementById('main-loading');
  if (showLoader && loader) loader.classList.remove('hidden');

  try {
    if (currentMainTab === 'all') {
      await fetchAllMatches();
    } else if (currentMainTab === 'live') {
      await fetchLiveMatchesStructured();
    } else if (currentMainTab === 'fav') {
      await fetchFavoritedMatchesStructured();
    } else if (currentMainTab === 'standings') {
      initStandingsDropdown();
      const select = document.getElementById('standings-league-select');
      if (select && select.value) {
        await loadStandingsView(select.value);
      }
    }

    // Jika modal detail laga sedang terbuka, perbarui secara silent
    if (typeof currentOpenModal !== 'undefined' && currentOpenModal) {
      openMatchDetail(currentOpenModal.leagueId, currentOpenModal.eventId, currentOpenModal.leagueName, true);
    }
  } finally {
    if (loader) loader.classList.add('hidden');
  }
}

function initStandingsDropdown() {
  const select = document.getElementById('standings-league-select');
  if (!select || select.options.length > 0 || typeof LEAGUES === 'undefined') return;

  LEAGUES.forEach(l => {
    const opt = document.createElement('option');
    opt.value = l.id;
    opt.textContent = `${l.flag || '⚽'} ${l.name}`;
    select.appendChild(opt);
  });
}

async function loadStandingsView(leagueId) {
  const container = document.getElementById('standings-container');
  if (!container) return;

  const targetLeague = (typeof LEAGUES !== 'undefined' ? LEAGUES.find(l => l.id === leagueId) : null) || {
    id: leagueId,
    name: 'Klasemen'
  };

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-10 text-slate-400 gap-2">
      <i class="fa-solid fa-circle-notch fa-spin text-xl text-emerald-400"></i>
      <span class="text-xs">Memuat klasemen...</span>
    </div>
  `;

  if (typeof renderLeagueStandingsTable === 'function') {
    container.innerHTML = '';
    await renderLeagueStandingsTable(targetLeague, container, []);
  }
}

// ==========================================
// 5. INITIALIZATION & AUTO-POLLING (30 DETIK)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  renderDateStrip();
  refreshActiveView(true);

  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => {
    refreshActiveView(false);
  }, 30000);
});
