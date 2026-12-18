// ==========================================
// TEAMS & CLUB DETAILS MODULE (MODERN OBSIDIAN MATTE THEME)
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

// Open Team Detail Modal
async function openTeamDetail(leagueId, teamId, teamName, event) {
  if (event) event.stopPropagation();
  currentOpenTeam = { leagueId, teamId, teamName };

  // Tutup modal detail pertandingan jika sedang terbuka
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

  switchTeamModalTab('player');

  const isFavTeam = isTeamFavorite(teamId);
  const banner = document.getElementById('team-modal-banner');
  const leagueObj = LEAGUES.find(l => l.id === leagueId);
  const leagueLabel = leagueObj?.name || 'Klub Sepak Bola';
  const leagueFlag = leagueObj?.flag || '';

  const officialLiga1Logo =
    typeof isLiga1LeagueId === 'function' &&
    isLiga1LeagueId(leagueId) &&
    typeof getLiga1ClubLogo === 'function'
      ? getLiga1ClubLogo(teamName)
      : '';

  const teamLogo = dataSaverMode
    ? PLAIN_SHIELD_LOGO
    : officialLiga1Logo ||
      `https://a.espncdn.com/i/teamlogos/soccer/500/${teamId}.png`;

  const safeTeamName = String(teamName || '').replace(/'/g, "\\'");

  banner.innerHTML = `
    <div class="flex items-center gap-3 min-w-0 flex-1">
      <div class="w-13 h-13 sm:w-14 sm:h-14 bg-[#1a2130] rounded-2xl p-2 border border-white/[0.08] flex items-center justify-center shrink-0">
        <img src="${teamLogo}" loading="lazy" class="w-full h-full object-contain" onerror="this.src='${PLAIN_SHIELD_LOGO}'" alt="${teamName}">
      </div>
      <div class="min-w-0">
        <h2 class="text-sm sm:text-base font-black text-white leading-tight flex items-center gap-1.5 truncate">
          <span class="truncate">${teamName}</span>
          ${isFavTeam ? '<i class="fa-solid fa-star text-amber-400 text-[10px] shrink-0"></i>' : ''}
        </h2>
        <p class="text-[11px] text-slate-400 font-semibold mt-0.5 truncate flex items-center gap-1">
          ${leagueFlag ? `<span>${leagueFlag}</span>` : ''}
          <span class="truncate">${leagueLabel}</span>
        </p>
      </div>
    </div>
    <div class="flex items-center gap-2 shrink-0">
      <button onclick="toggleTeamFavorite('${teamId}', event); openTeamDetail('${leagueId}', '${teamId}', '${safeTeamName}');"
        class="w-9 h-9 bg-[#1a2130] border ${isFavTeam ? 'border-amber-400/50 bg-amber-500/10' : 'border-white/[0.08] hover:border-amber-400/50'} rounded-xl flex items-center justify-center transition"
        title="Jadikan Tim Favorit">
        <i class="${isFavTeam ? 'fa-solid fa-star text-amber-400' : 'fa-regular fa-star text-slate-400'} text-sm"></i>
      </button>
    </div>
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
        btn.className = "flex-1 py-2 text-xs font-extrabold text-emerald-400 border-b-2 border-emerald-500 transition";
        content.classList.remove('hidden');
      } else {
        btn.className = "flex-1 py-2 text-xs font-bold text-slate-400 hover:text-slate-200 border-b-2 border-transparent transition";
        content.classList.add('hidden');
      }
    }
  });
}

// Load Team Matches Summary in Team Modal (Multi-Source Scoreboard Fetch)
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
    const past2Weeks = new Date(now.getTime() - (14 * 24 * 60 * 60 * 1000));
    const next3Weeks = new Date(now.getTime() + (21 * 24 * 60 * 60 * 1000));
    const dateRangeStr = `${getFormattedDate(past2Weeks)}-${getFormattedDate(next3Weeks)}`;

    let targetLeague = (leagueId && leagueId !== 'all') ? leagueId : 'esp.1';

    const leagueList = Array.from(new Set([
      targetLeague,
      'esp.1', 'eng.1', 'ita.1', 'ger.1', 'fra.1', 'idn.1',
      'uefa.champions', 'uefa.europa', 'esp.copa_del_rey', 'eng.fa'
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
            leagueId: lId,
            leagueLogo: evt.leagueLogo || lInfo.logo || '',
            leagueFlag: evt.leagueFlag || lInfo.flag || ''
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
          leagueId: targetLeague,
          leagueLogo: evt.leagueLogo || lInfo.logo || '',
          leagueFlag: evt.leagueFlag || lInfo.flag || ''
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
        const state = e.status?.type?.state;
        return (state === 'pre' || state === 'in') && d >= new Date(now.getTime() - 12 * 3600 * 1000);
      })
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    const finished = allEvents
      .filter(e => e.status?.type?.state === 'post')
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5);

    container.innerHTML = '';

    if (upcoming.length > 0) {
      const upSec = document.createElement('div');
      upSec.className = 'space-y-2';
      upSec.innerHTML = `
        <div class="flex items-center justify-between px-0.5">
          <h4 class="text-[11px] font-extrabold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
            <i class="fa-regular fa-calendar-days text-sky-400"></i> Pertandingan Mendatang
          </h4>
          <span class="text-[10px] text-slate-400 font-semibold">${upcoming.length} laga</span>
        </div>
        <div id="team-upcoming-grid" class="space-y-2"></div>
      `;
      container.appendChild(upSec);
      renderMatchesCards('team-upcoming-grid', upcoming, true);
    } else {
      container.innerHTML += `
        <div class="p-4 bg-[#131822] rounded-2xl text-xs text-slate-400 border border-white/[0.07] text-center">
          Tidak ada jadwal pertandingan mendatang.
        </div>
      `;
    }

    if (finished.length > 0) {
      const finSec = document.createElement('div');
      finSec.className = 'space-y-2 pt-2';
      finSec.innerHTML = `
        <h4 class="text-[11px] font-extrabold text-slate-200 uppercase tracking-wider flex items-center gap-1.5 px-0.5">
          <i class="fa-solid fa-circle-check text-emerald-400"></i> 5 Pertandingan Terakhir
        </h4>
        <div id="team-finished-grid" class="space-y-2"></div>
      `;
      container.appendChild(finSec);
      renderMatchesCards('team-finished-grid', finished, true);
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
      flag: getCountryFlag(rawCoach.citizenship || rawCoach.nationality)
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

  const country = p.citizenship || p.birthPlace?.country || 'England';
  const isInjured = (p.injuries && p.injuries.length > 0) || false;
  const pName = p.fullName || p.displayName || 'Pemain';

  return {
    id: p.id || Math.floor(Math.random() * 90000),
    name: pName,
    jersey: p.jersey ? String(p.jersey) : '-',
    category,
    country,
    isInjured
  };
}

// Generate Fallback Squad Data if API Fails
function generateFallbackSquadData() {
  return [
    { id: 101, name: 'Senne Lammens', jersey: '1', category: 'Goalkeeper', country: 'Belgium', isInjured: false },
    { id: 102, name: 'Karl Darlow', jersey: '12', category: 'Goalkeeper', country: 'Wales', isInjured: false },
    { id: 201, name: 'Leny Yoro', jersey: '15', category: 'Defender', country: 'France', isInjured: false },
    { id: 202, name: 'Lisandro Martínez', jersey: '6', category: 'Defender', country: 'Argentina', isInjured: false },
    { id: 301, name: 'Kobbie Mainoo', jersey: '37', category: 'Midfielder', country: 'England', isInjured: false },
    { id: 302, name: 'Bruno Fernandes', jersey: '8', category: 'Midfielder', country: 'Portugal', isInjured: false },
    { id: 401, name: 'Matheus Cunha', jersey: '10', category: 'Forward', country: 'Brazil', isInjured: false }
  ];
}

// Render Squad UI Grouped by Position Categories (Modern FotMob Style)
function renderExactScreenshotSquadUI(coach, players, container) {
  container.innerHTML = '';

  const coachName = coach ? coach.displayName : '-';
  const coachNation = coach && coach.nationality ? `${coach.flag || ''} ${coach.nationality}` : '-';

  const coachCard = document.createElement('div');
  coachCard.className = 'bg-[#131822] border border-white/[0.07] rounded-2xl p-3 flex items-center gap-3 mb-3';
  coachCard.innerHTML = `
    <div class="w-10 h-10 rounded-full bg-[#1a2130] shrink-0 border border-white/[0.08] flex items-center justify-center text-slate-300">
      <i class="fa-solid fa-user-tie text-sm"></i>
    </div>
    <div class="min-w-0 flex-1">
      <div class="text-xs font-extrabold text-white truncate">${coachName}</div>
      <div class="text-[10.5px] text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
        <span class="px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300 text-[9px] font-bold uppercase tracking-wide">Pelatih</span>
        <span class="truncate">${coachNation}</span>
      </div>
    </div>
  `;
  container.appendChild(coachCard);

  const posCategories = [
    { name: 'Goalkeeper', label: 'Kiper', color: 'text-amber-400', dot: 'bg-amber-400' },
    { name: 'Defender', label: 'Bek', color: 'text-sky-400', dot: 'bg-sky-400' },
    { name: 'Midfielder', label: 'Gelandang', color: 'text-emerald-400', dot: 'bg-emerald-400' },
    { name: 'Forward', label: 'Penyerang', color: 'text-rose-400', dot: 'bg-rose-400' }
  ];

  posCategories.forEach(cat => {
    const catPlayers = players.filter(p => p.category === cat.name);
    if (catPlayers.length === 0) return;

    const posBlock = document.createElement('div');
    posBlock.className = 'bg-[#131822] border border-white/[0.07] rounded-2xl overflow-hidden mb-3';

    const rowsHtml = catPlayers.map(p => {
      const safeName = String(p.name || '').replace(/'/g, "\\'");
      return `
        <div class="flex items-center justify-between gap-2 py-2.5 px-3 hover:bg-white/[0.03] transition">
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            <div class="w-10 h-10 rounded-full bg-[#1a2130] border border-white/[0.08] overflow-hidden shrink-0 flex items-center justify-center">
              <img src="${PLAIN_PERSON_HEADSHOT}" loading="lazy"
                class="w-full h-full object-cover object-top scale-110"
                onload="loadMultiTierPlayerPhoto(this, '${p.id}', '${safeName}')"
                onerror="handlePlayerImgError(this, '${safeName}')"
                alt="${p.name}">
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold text-slate-100 flex items-center gap-1.5 truncate">
                <span class="truncate">${p.name}</span>
                ${p.isInjured ? '<span class="px-1 py-0.2 rounded bg-rose-500/20 text-rose-400 text-[8.5px] font-black shrink-0" title="Cedera"><i class="fa-solid fa-plus"></i></span>' : ''}
              </div>
              <div class="text-[10.5px] text-slate-400 truncate mt-0.5 flex items-center gap-1">
                <span>${getCountryFlag(p.country)}</span>
                <span class="truncate">${p.country}</span>
              </div>
            </div>
          </div>
          <span class="min-w-[28px] text-center px-1.5 py-0.5 rounded-lg bg-[#0e121b] border border-white/[0.07] text-[10.5px] font-extrabold ${cat.color} tabular-nums shrink-0">${p.jersey}</span>
        </div>
      `;
    }).join('');

    posBlock.innerHTML = `
      <div class="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.07] bg-white/[0.02]">
        <div class="flex items-center gap-2">
          <span class="w-2 h-2 rounded-full ${cat.dot}"></span>
          <h3 class="text-xs font-extrabold text-white tracking-wide">${cat.label}</h3>
        </div>
        <span class="text-[10px] text-slate-400 font-semibold">${catPlayers.length} pemain</span>
      </div>
      <div class="divide-y divide-white/[0.05]">${rowsHtml}</div>
    `;
    container.appendChild(posBlock);
  });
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
