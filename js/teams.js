// ==========================================
// TEAMS & CLUB DETAILS MODULE (FOTMOB OBSIDIAN STYLE + FOTMOB BATCH PHOTOS)
// ==========================================

// Check if Team is Favorited
function isTeamFavorite(teamId) {
  if (!teamId) return false;
  return favoriteTeams.some(id => String(id) === String(teamId));
}

// Toggle Team Favorite State
function toggleTeamFavorite(teamId, e) {
  if (e) e.stopPropagation();
  const idStr = String(teamId);
  if (isTeamFavorite(idStr)) {
    favoriteTeams = favoriteTeams.filter(id => String(id) !== idStr);
  } else {
    favoriteTeams.push(idStr);
  }
  localStorage.setItem('bgs_favorite_teams', JSON.stringify(favoriteTeams));
  loadData(true);
}

// Helper: Ambil logo tim aman
function getSafeClubLogo(leagueId, teamId, teamName = '') {
  if (typeof dataSaverMode !== 'undefined' && dataSaverMode) return PLAIN_SHIELD_LOGO;
  if (
    typeof isLiga1LeagueId === 'function' &&
    isLiga1LeagueId(leagueId) &&
    typeof getLiga1ClubLogo === 'function'
  ) {
    const l1Logo = getLiga1ClubLogo(teamName);
    if (l1Logo) return l1Logo;
  }
  return teamId
    ? `https://a.espncdn.com/i/teamlogos/soccer/500/${teamId}.png`
    : PLAIN_SHIELD_LOGO;
}

// Helper: Ambil status event (kompatibel dengan endpoint scoreboard & schedule ESPN)
function getEventState(e) {
  return e?.status?.type?.state || e?.competitions?.[0]?.status?.type?.state || '';
}

// Helper: Ambil skor aman (bisa berupa angka, string, atau objek { value, displayValue })
function parseCompetitorScore(comp) {
  const s = comp?.score;
  if (s === undefined || s === null) return 0;
  if (typeof s === 'object') {
    if (s.value !== undefined && s.value !== null) return Number(s.value) || 0;
    if (s.displayValue !== undefined && s.displayValue !== null) return Number(s.displayValue) || 0;
    return 0;
  }
  return Number(s) || 0;
}

// Open Team Detail Modal
async function openTeamDetail(leagueId, teamId, teamName, event) {
  if (event) event.stopPropagation();
  currentOpenTeam = { leagueId, teamId, teamName };

  if (typeof closeModal === 'function') {
    closeModal();
  }

  const modal = document.getElementById('team-detail-modal');
  const titleEl = document.getElementById('team-modal-title');
  if (titleEl) titleEl.innerText = teamName;
  if (typeof getNextZIndex === 'function') {
    modal.style.zIndex = getNextZIndex();
  }
  modal.classList.remove('hidden');

  switchTeamModalTab('summary');

  const isFavTeam = isTeamFavorite(teamId);
  const banner = document.getElementById('team-modal-banner');
  const leagueObj = LEAGUES.find(l => l.id === leagueId);
  const leagueLabel = leagueObj?.country || leagueObj?.name || 'Klub Sepak Bola';
  const teamLogo = getSafeClubLogo(leagueId, teamId, teamName);
  const safeTeamName = String(teamName || '').replace(/'/g, "\\'");

  banner.className = 'flex items-center justify-between gap-3 py-1';
  banner.innerHTML = `
    <div class="flex items-center gap-3 min-w-0 flex-1">
      <div class="w-14 h-14 bg-[#1a2130] rounded-2xl p-2 border border-white/[0.08] flex items-center justify-center shrink-0 overflow-hidden">
        <img src="${teamLogo}" loading="lazy" class="w-10 h-10 object-contain" onerror="this.src='${PLAIN_SHIELD_LOGO}'" alt="${teamName}">
      </div>
      <div class="min-w-0">
        <h2 class="text-base font-black text-white leading-tight truncate">${teamName}</h2>
        <p class="text-xs text-slate-400 font-medium mt-0.5 truncate">${leagueLabel}</p>
      </div>
    </div>
    <button onclick="toggleTeamFavorite('${teamId}', event); openTeamDetail('${leagueId}', '${teamId}', '${safeTeamName}');"
      class="px-4 py-1.5 rounded-full border text-xs font-bold transition shrink-0 flex items-center gap-1.5 ${
        isFavTeam
          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
          : 'bg-transparent border-white/30 text-white hover:bg-white/10'
      }">
      <i class="${isFavTeam ? 'fa-solid fa-check' : 'fa-regular fa-star'} text-[11px]"></i>
      <span>${isFavTeam ? 'Diikuti' : 'Ikuti'}</span>
    </button>
  `;

  await Promise.all([
    loadTeamMatchesSummary(leagueId, teamId),
    loadStyledSquadRosterUI(leagueId, teamId),
    loadTeamStandingsHighlight(leagueId, teamId)
  ]);
}

// Close Team Detail Modal
function closeTeamModal() {
  currentOpenTeam = null;
  document.getElementById('team-detail-modal').classList.add('hidden');
  if (typeof checkResetZIndex === 'function') checkResetZIndex();
}

// Switch Team Modal Tabs (Summary / Player / Standings)
function switchTeamModalTab(tabName) {
  const tabs = ['summary', 'player', 'standings'];
  tabs.forEach(t => {
    const btn = document.getElementById(`ttab-${t}`);
    const content = document.getElementById(`tcontent-${t}`);

    if (btn && content) {
      if (t === tabName) {
        btn.className = "flex-1 py-2 text-xs font-extrabold text-white border-b-2 border-emerald-500 transition";
        content.classList.remove('hidden');
      } else {
        btn.className = "flex-1 py-2 text-xs font-bold text-slate-400 hover:text-slate-200 border-b-2 border-transparent transition";
        content.classList.add('hidden');
      }
    }
  });
}

// Load Team Matches Summary (Next Match + Last 5 Strip + Full Fixtures ala FotMob)
async function loadTeamMatchesSummary(leagueId, teamId) {
  const container = document.getElementById('tcontent-summary');
  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-8 text-slate-400 gap-2 bg-[#131822] border border-white/[0.07] rounded-2xl">
      <i class="fa-solid fa-circle-notch fa-spin text-lg text-emerald-400"></i>
      <p class="text-xs">Memuat pertandingan klub...</p>
    </div>
  `;

  try {
    const now = new Date();
    const past3Weeks = new Date(now.getTime() - (21 * 24 * 60 * 60 * 1000));
    const next4Weeks = new Date(now.getTime() + (28 * 24 * 60 * 60 * 1000));
    const dateRangeStr = `${getFormattedDate(past3Weeks)}-${getFormattedDate(next4Weeks)}`;

    let targetLeague = (leagueId && leagueId !== 'all') ? leagueId : 'esp.1';

    const leagueList = Array.from(new Set([
      targetLeague,
      'esp.1', 'eng.1', 'ita.1', 'ger.1', 'fra.1', 'idn.1',
      'uefa.champions', 'uefa.europa'
    ]));

    const allEventsMap = new Map();

    if (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents)) {
      cachedEvents.forEach(evt => {
        const comp = evt.competitions?.[0];
        const hId = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.id;
        const aId = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.id;
        if (String(hId) === String(teamId) || String(aId) === String(teamId)) {
          allEventsMap.set(evt.id, evt);
        }
      });
    }

    const scoreboardPromises = leagueList.slice(0, 6).map(lId =>
      fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lId}/scoreboard?dates=${dateRangeStr}`)
        .then(res => res.json())
        .then(data => (data.events || []).map(evt => {
          const lInfo = LEAGUES.find(l => l.id === lId) || {};
          return {
            ...evt,
            leagueName: evt.leagueName || lInfo.name || 'Kompetisi',
            leagueId: lId
          };
        }))
        .catch(() => [])
    );

    const schedulePromise = fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${targetLeague}/teams/${teamId}/schedule`)
      .then(res => res.json())
      .then(data => (data.events || []).map(evt => {
        const lInfo = LEAGUES.find(l => l.id === targetLeague) || {};
        return {
          ...evt,
          leagueName: evt.leagueName || lInfo.name || 'Kompetisi',
          leagueId: targetLeague
        };
      }))
      .catch(() => []);

    const results = await Promise.all([...scoreboardPromises, schedulePromise]);

    results.flat().forEach(evt => {
      const comp = evt.competitions?.[0];
      const hId = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.id;
      const aId = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.id;
      if (String(hId) === String(teamId) || String(aId) === String(teamId)) {
        allEventsMap.set(evt.id, evt);
      }
    });

    const allEvents = Array.from(allEventsMap.values());

    const upcoming = allEvents
      .filter(e => {
        const d = new Date(e.date);
        const state = getEventState(e);
        return (state === 'pre' || state === 'in') && d >= new Date(now.getTime() - 12 * 3600 * 1000);
      })
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    const finished = allEvents
      .filter(e => getEventState(e) === 'post')
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5);

    container.innerHTML = '';

    // 1. Kartu Pertandingan Berikutnya
    if (upcoming.length > 0) {
      const nextEvt = upcoming[0];
      const comp = nextEvt.competitions?.[0];
      const home = comp?.competitors?.find(c => c.homeAway === 'home') || comp?.competitors?.[0];
      const away = comp?.competitors?.find(c => c.homeAway === 'away') || comp?.competitors?.[1];
      const hName = home?.team?.shortDisplayName || home?.team?.displayName || 'Home';
      const aName = away?.team?.shortDisplayName || away?.team?.displayName || 'Away';
      const hLogo = getTeamLogo(home?.team);
      const aLogo = getTeamLogo(away?.team);
      const dObj = new Date(nextEvt.date);
      const state = getEventState(nextEvt);
      const shortDetail = nextEvt.status?.type?.shortDetail || comp?.status?.type?.shortDetail || 'LIVE';
      const timeStr = state === 'in'
        ? shortDetail
        : dObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
      const dayStr = dObj.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
      const safeLeague = String(nextEvt.leagueName || 'Kompetisi').replace(/'/g, "\\'");

      const nextCard = document.createElement('div');
      nextCard.className = 'bg-[#131822] border border-white/[0.07] rounded-2xl p-4 mb-3 cursor-pointer hover:bg-[#1a2130] transition';
      nextCard.onclick = () => openMatchDetail(nextEvt.leagueId || leagueId, nextEvt.id, safeLeague);
      nextCard.innerHTML = `
        <h4 class="text-xs font-extrabold text-white mb-2">Pertandingan berikutnya</h4>
        <div class="flex items-center justify-between mb-3">
          <span class="text-[11px] text-slate-400 font-medium">${dayStr}</span>
          <span class="text-[9.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/[0.07] text-slate-300 border border-white/[0.08]">${nextEvt.leagueName || 'LIGA'}</span>
        </div>
        <div class="flex items-center justify-center gap-3 py-1">
          <div class="flex items-center gap-2 flex-1 justify-end min-w-0">
            <span class="text-xs font-bold text-slate-100 truncate">${hName}</span>
            <img src="${hLogo}" class="w-7 h-7 object-contain shrink-0" alt="">
          </div>
          <span class="text-sm font-black ${state === 'in' ? 'text-rose-400' : 'text-white'} tabular-nums shrink-0 px-1">${timeStr}</span>
          <div class="flex items-center gap-2 flex-1 justify-start min-w-0">
            <img src="${aLogo}" class="w-7 h-7 object-contain shrink-0" alt="">
            <span class="text-xs font-bold text-slate-100 truncate">${aName}</span>
          </div>
        </div>
      `;
      container.appendChild(nextCard);
    }

    // 2. Strip 5 Pertandingan Terakhir (FotMob Pill Style)
    if (finished.length > 0) {
      const formStrip = finished.slice(0, 5).map(evt => {
        const comp = evt.competitions?.[0];
        const home = comp?.competitors?.find(c => c.homeAway === 'home') || comp?.competitors?.[0];
        const away = comp?.competitors?.find(c => c.homeAway === 'away') || comp?.competitors?.[1];
        const isHome = String(home?.team?.id) === String(teamId);
        const hScore = parseCompetitorScore(home);
        const aScore = parseCompetitorScore(away);
        const myScore = isHome ? hScore : aScore;
        const oppScore = isHome ? aScore : hScore;
        const oppTeam = isHome ? away?.team : home?.team;
        const oppLogo = getTeamLogo(oppTeam);

        let pillClass = 'bg-slate-600/80 text-white';
        if (myScore > oppScore) pillClass = 'bg-emerald-600 text-white';
        else if (myScore < oppScore) pillClass = 'bg-rose-600 text-white';

        const safeLeague = String(evt.leagueName || 'Kompetisi').replace(/'/g, "\\'");
        return `
          <div onclick="openMatchDetail('${evt.leagueId || leagueId}', '${evt.id}', '${safeLeague}')" class="flex flex-col items-center gap-2 cursor-pointer flex-1">
            <span class="px-2.5 py-1 rounded-full text-[11px] font-black tabular-nums ${pillClass}">${hScore} - ${aScore}</span>
            <img src="${oppLogo}" class="w-7 h-7 object-contain" alt="">
          </div>
        `;
      }).join('');

      const formCard = document.createElement('div');
      formCard.className = 'bg-[#131822] border border-white/[0.07] rounded-2xl p-4 mb-3';
      formCard.innerHTML = `
        <h4 class="text-xs font-extrabold text-white mb-3.5">5 pertandingan terakhir</h4>
        <div class="flex items-center justify-between gap-2">${formStrip}</div>
      `;
      container.appendChild(formCard);
    }

    // 3. Daftar Pertandingan Mendatang (tanpa menduplikasi pertandingan berikutnya)
    const restUpcoming = upcoming.slice(1, 6);
    if (restUpcoming.length > 0) {
      const rows = restUpcoming.map(evt => {
        const comp = evt.competitions?.[0];
        const home = comp?.competitors?.find(c => c.homeAway === 'home') || comp?.competitors?.[0];
        const away = comp?.competitors?.find(c => c.homeAway === 'away') || comp?.competitors?.[1];
        const hName = home?.team?.shortDisplayName || home?.team?.displayName || 'Home';
        const aName = away?.team?.shortDisplayName || away?.team?.displayName || 'Away';
        const dObj = new Date(evt.date);
        const dayStr = dObj.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
        const timeStr = dObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
        const safeLeague = String(evt.leagueName || 'Kompetisi').replace(/'/g, "\\'");
        return `
          <div onclick="openMatchDetail('${evt.leagueId || leagueId}', '${evt.id}', '${safeLeague}')" class="py-3 px-3 hover:bg-white/[0.03] transition cursor-pointer">
            <div class="text-[10.5px] text-slate-400 font-medium mb-2">${dayStr}</div>
            <div class="flex items-center justify-center gap-2.5">
              <div class="flex items-center gap-2 flex-1 justify-end min-w-0">
                <span class="text-xs font-bold text-slate-100 truncate">${hName}</span>
                <img src="${getTeamLogo(home?.team)}" class="w-6 h-6 object-contain shrink-0" alt="">
              </div>
              <span class="text-xs font-extrabold text-slate-300 tabular-nums shrink-0 px-1">${timeStr}</span>
              <div class="flex items-center gap-2 flex-1 justify-start min-w-0">
                <img src="${getTeamLogo(away?.team)}" class="w-6 h-6 object-contain shrink-0" alt="">
                <span class="text-xs font-bold text-slate-100 truncate">${aName}</span>
              </div>
            </div>
          </div>
        `;
      }).join('');

      const listCard = document.createElement('div');
      listCard.className = 'bg-[#131822] border border-white/[0.07] rounded-2xl overflow-hidden';
      listCard.innerHTML = `
        <div class="px-3.5 py-2.5 border-b border-white/[0.07]">
          <h4 class="text-xs font-extrabold text-white">Jadwal mendatang</h4>
        </div>
        <div class="divide-y divide-white/[0.05]">${rows}</div>
      `;
      container.appendChild(listCard);
    } else if (upcoming.length === 0 && finished.length === 0) {
      container.innerHTML = `
        <div class="p-4 bg-[#131822] rounded-2xl text-xs text-slate-400 border border-white/[0.07] text-center">
          Tidak ada data pertandingan untuk klub ini.
        </div>
      `;
    }
  } catch (err) {
    container.innerHTML = `
      <div class="p-4 bg-[#131822] rounded-2xl text-xs text-slate-400 border border-white/[0.07] text-center">
        Gagal memuat pertandingan klub.
      </div>
    `;
  }
}

// Load Squad Roster UI
async function loadStyledSquadRosterUI(leagueId, teamId) {
  const container = document.getElementById('tcontent-player');
  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-8 text-slate-400 gap-2 bg-[#131822] border border-white/[0.07] rounded-2xl">
      <i class="fa-solid fa-circle-notch fa-spin text-lg text-emerald-400"></i>
      <p class="text-xs">Memuat skuad pemain...</p>
    </div>
  `;

  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueId}/teams/${teamId}/roster`);
    const data = await res.json();

    const rawCoach = data.coach?.[0];
    const coach = rawCoach ? {
      displayName: rawCoach.displayName || rawCoach.fullName || '-',
      nationality: rawCoach.citizenship || rawCoach.nationality || '',
      flag: getCountryFlag(rawCoach.citizenship || rawCoach.nationality),
      age: rawCoach.age || ''
    } : null;

    let rawAthletes = data.athletes || [];
    let players = [];

    if (rawAthletes.length > 0) {
      rawAthletes.forEach(p => {
        if (p.items) {
          p.items.forEach(item => players.push(formatPlayerData(item, p.position)));
        } else {
          players.push(formatPlayerData(p, p.position?.name));
        }
      });
    } else {
      players = generateFallbackSquadData();
    }

    renderExactScreenshotSquadUI(coach, players, container);
  } catch (err) {
    renderExactScreenshotSquadUI(null, generateFallbackSquadData(), container);
  }
}

// Format Individual Player Data Object
function formatPlayerData(p, posGroupStr = '') {
  const posStr = (p.position?.name || p.position?.abbreviation || posGroupStr || '').toLowerCase();
  let category = 'Midfielder';

  if (posStr.includes('goal') || posStr.includes('keeper') || posStr === 'gk') {
    category = 'Goalkeeper';
  } else if (posStr.includes('defen') || posStr.includes('back') || posStr === 'df' || posStr === 'cb') {
    category = 'Defender';
  } else if (posStr.includes('mid') || posStr === 'mf' || posStr === 'cm') {
    category = 'Midfielder';
  } else if (posStr.includes('forw') || posStr.includes('striker') || posStr.includes('wing') || posStr === 'fw') {
    category = 'Forward';
  }

  const country = p.citizenship || p.birthPlace?.country || '';
  const isInjured = (p.injuries && p.injuries.length > 0) || false;
  const pName = p.fullName || p.displayName || 'Pemain';

  return {
    id: p.id || Math.floor(Math.random() * 90000),
    name: pName,
    jersey: p.jersey ? String(p.jersey) : '',
    category,
    country,
    age: p.age ? String(p.age) : '-',
    isInjured
  };
}

// Generate Fallback Squad Data if API Fails
function generateFallbackSquadData() {
  return [
    { id: 101, name: 'Senne Lammens', jersey: '1', category: 'Goalkeeper', country: 'Belgium', age: '24', isInjured: false },
    { id: 201, name: 'Leny Yoro', jersey: '15', category: 'Defender', country: 'France', age: '21', isInjured: false },
    { id: 301, name: 'Bruno Fernandes', jersey: '8', category: 'Midfielder', country: 'Portugal', age: '32', isInjured: false },
    { id: 401, name: 'Matheus Cunha', jersey: '10', category: 'Forward', country: 'Brazil', age: '27', isInjured: false }
  ];
}

// Render Squad UI Grouped by Position Categories (FotMob Style)
function renderExactScreenshotSquadUI(coach, players, container) {
  container.innerHTML = '';

  // Tampilkan kartu Pelatih hanya jika data tersedia
  if (coach && coach.displayName && coach.displayName !== '-') {
    const coachNation = coach.nationality ? `${coach.flag || ''} ${coach.nationality}` : '-';
    const coachAge = coach.age ? coach.age : '-';

    const coachCard = document.createElement('div');
    coachCard.className = 'bg-[#131822] border border-white/[0.07] rounded-2xl overflow-hidden mb-3';
    coachCard.innerHTML = `
      <div class="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.06]">
        <span class="text-xs font-extrabold text-white">Pelatih</span>
        <span class="text-[11px] font-semibold text-slate-400">Usia</span>
      </div>
      <div class="flex items-center justify-between gap-2 px-3.5 py-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-full bg-[#1a2130] shrink-0 border border-white/[0.08] flex items-center justify-center text-slate-300">
            <i class="fa-solid fa-user-tie text-sm"></i>
          </div>
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${coach.displayName}</div>
            <div class="text-[11px] text-slate-400 truncate mt-0.5">${coachNation}</div>
          </div>
        </div>
        <span class="text-xs font-bold text-slate-300 tabular-nums shrink-0">${coachAge}</span>
      </div>
    `;
    container.appendChild(coachCard);
  }

  const posCategories = [
    { name: 'Goalkeeper', label: 'Kiper' },
    { name: 'Defender', label: 'Pemain Bertahan' },
    { name: 'Midfielder', label: 'Gelandang' },
    { name: 'Forward', label: 'Penyerang' }
  ];

  const safeTeamName = String(currentOpenTeam?.teamName || '').replace(/'/g, "\\'");
  const safeTeamAttr = String(currentOpenTeam?.teamName || '').replace(/"/g, '&quot;');

  posCategories.forEach(cat => {
    const catPlayers = players.filter(p => p.category === cat.name);
    if (catPlayers.length === 0) return;

    const posBlock = document.createElement('div');
    posBlock.className = 'bg-[#131822] border border-white/[0.07] rounded-2xl overflow-hidden mb-3';

    const rowsHtml = catPlayers.map(p => {
      const safeName = String(p.name || '').replace(/'/g, "\\'");
      const safeNameAttr = String(p.name || '').replace(/"/g, '&quot;');
      const safeCountry = String(p.country || '').replace(/'/g, "\\'");
      return `
        <div onclick="openPlayerDetail({ id: '${p.id}', name: '${safeName}', jersey: '${p.jersey}', position: '${cat.label}', country: '${safeCountry}', age: '${p.age}', teamName: '${safeTeamName}' }, event)"
          class="flex items-center justify-between gap-2 py-2.5 px-3.5 hover:bg-white/[0.04] transition cursor-pointer">
          <div class="flex items-center gap-3 min-w-0 flex-1">
            <div class="relative shrink-0">
              <div class="w-10 h-10 rounded-full bg-[#1a2130] border border-white/[0.08] overflow-hidden flex items-center justify-center">
                <img src="${PLAIN_PERSON_HEADSHOT}" referrerpolicy="no-referrer" loading="lazy"
                  data-fotmob-name="${safeNameAttr}" data-fotmob-team="${safeTeamAttr}"
                  class="w-full h-full object-cover object-top scale-110"
                  onerror="handlePlayerImgError(this, '${safeName}')"
                  alt="${safeNameAttr}">
              </div>
              ${p.isInjured ? '<span class="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white text-rose-600 text-[9px] font-black flex items-center justify-center border border-[#131822]" title="Cedera"><i class="fa-solid fa-plus"></i></span>' : ''}
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold text-slate-100 truncate">
                ${p.jersey ? `<span class="text-slate-400 mr-1">${p.jersey}</span>` : ''}${p.name}
              </div>
              <div class="text-[11px] text-slate-400 truncate mt-0.5 flex items-center gap-1">
                <span>${p.country ? getCountryFlag(p.country) : ''}</span>
                <span class="truncate">${p.country || '-'}</span>
              </div>
            </div>
          </div>
          <span class="text-xs font-bold text-slate-300 tabular-nums shrink-0">${p.age}</span>
        </div>
      `;
    }).join('');

    posBlock.innerHTML = `
      <div class="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.06]">
        <h3 class="text-xs font-extrabold text-white">${cat.label}</h3>
        <span class="text-[11px] font-semibold text-slate-400">Usia</span>
      </div>
      <div class="divide-y divide-white/[0.05]">${rowsHtml}</div>
    `;
    container.appendChild(posBlock);
  });

  // Batch load foto pemain seluruh skuad via /api/squad (1 request per tim)
  if (typeof window.hydrateFotmobImages === 'function') {
    window.hydrateFotmobImages(container);
  }
}

// Load Standings View Highlighted for Team
async function loadTeamStandingsHighlight(leagueId, teamId) {
  const container = document.getElementById('tcontent-standings');
  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-8 text-slate-400 gap-2 bg-[#131822] border border-white/[0.07] rounded-2xl">
      <i class="fa-solid fa-circle-notch fa-spin text-lg text-emerald-400"></i>
      <p class="text-xs">Memuat posisi klasemen...</p>
    </div>
  `;

  try {
    const targetLeague = LEAGUES.find(l => l.id === leagueId) || LEAGUES[0];
    container.innerHTML = '';
    await renderLeagueStandingsTable(targetLeague, container, teamId);
  } catch (err) {
    container.innerHTML = `
      <div class="p-4 bg-[#131822] rounded-2xl text-xs text-slate-400 border border-white/[0.07] text-center">
        Klasemen tidak tersedia.
      </div>
    `;
  }
}
