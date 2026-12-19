// ==========================================
// PLAYER DETAIL MODULE (OBSIDIAN STYLE - FIXED)
// ==========================================

const FAVORITE_PLAYERS_KEY = 'bgs_favorite_players';

function getFavoritePlayers() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITE_PLAYERS_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (e) {
    return [];
  }
}

function isPlayerFavorite(playerId) {
  if (!playerId) return false;
  return getFavoritePlayers().some(p => String(p.id) === String(playerId));
}

function togglePlayerFavorite(playerId, playerName, clubName = '') {
  if (!playerId) return;
  const list = getFavoritePlayers();
  const idx = list.findIndex(p => String(p.id) === String(playerId));
  let nowFav = false;

  if (idx !== -1) {
    list.splice(idx, 1);
  } else {
    list.push({ id: String(playerId), name: playerName || 'Pemain', club: clubName || '' });
    nowFav = true;
  }

  localStorage.setItem(FAVORITE_PLAYERS_KEY, JSON.stringify(list));

  const btn = document.getElementById('btn-fav-player-modal');
  if (btn) {
    btn.className = `w-9 h-9 rounded-full border flex items-center justify-center transition shrink-0 ${
      nowFav
        ? 'bg-amber-500/20 border-amber-400/40 text-amber-400'
        : 'bg-white/[0.06] border-white/[0.08] text-slate-300 hover:text-amber-400'
    }`;
    btn.innerHTML = `<i class="${nowFav ? 'fa-solid' : 'fa-regular'} fa-star text-xs"></i>`;
    btn.title = nowFav ? 'Hapus dari Favorit' : 'Simpan ke Favorit';
  }
}

function formatHeightToCm(athlete) {
  const rawDisplay = String(athlete?.displayHeight || '').trim();
  const rawNum = Number(athlete?.height);

  if (rawDisplay.toLowerCase().includes('cm')) return rawDisplay;

  const ftInMatch = rawDisplay.match(/(\d+)\s*'\s*(\d+)?/);
  if (ftInMatch) {
    const feet = parseInt(ftInMatch[1], 10) || 0;
    const inches = parseInt(ftInMatch[2], 10) || 0;
    const cm = Math.round((feet * 12 + inches) * 2.54);
    if (cm > 0) return `${cm} cm`;
  }

  if (Number.isFinite(rawNum) && rawNum > 0) {
    if (rawNum > 120) return `${Math.round(rawNum)} cm`;
    return `${Math.round(rawNum * 2.54)} cm`;
  }

  return '-';
}

function formatWeightToKg(athlete) {
  const rawDisplay = String(athlete?.displayWeight || '').trim();
  const rawNum = Number(athlete?.weight);

  if (rawDisplay.toLowerCase().includes('kg')) return rawDisplay;

  const lbsMatch = rawDisplay.match(/(\d+(?:\.\d+)?)\s*lbs?/i);
  if (lbsMatch) {
    const lbs = parseFloat(lbsMatch[1]);
    if (lbs > 0) return `${Math.round(lbs * 0.45359237)} kg`;
  }

  if (Number.isFinite(rawNum) && rawNum > 0) {
    return `${Math.round(rawNum * 0.45359237)} kg`;
  }

  return '-';
}

function formatBirthDateIndo(rawDate) {
  if (!rawDate) return '';
  try {
    const d = new Date(rawDate);
    if (isNaN(d.getTime())) return String(rawDate).trim();
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) {
    return '';
  }
}

function formatShortDateIndo(rawDate) {
  if (!rawDate) return '-';
  try {
    const d = new Date(rawDate);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  } catch (e) {
    return '-';
  }
}

function formatBirthPlace(athlete) {
  const bp = athlete?.birthPlace;
  if (!bp) return '';
  const parts = [bp.city, bp.state, bp.country].filter(Boolean);
  return parts.length ? parts.join(', ') : '';
}

function closePlayerDetail() {
  const modal = document.getElementById('player-detail-modal');
  if (modal) modal.classList.add('hidden');
  if (typeof checkResetZIndex === 'function') checkResetZIndex();
}

function switchPlayerDetailTab(tabName) {
  const tabs = ['profile', 'stats', 'gamelog'];
  tabs.forEach(t => {
    const btn = document.getElementById(`ptab-btn-${t}`);
    const pane = document.getElementById(`ptab-pane-${t}`);
    const isActive = t === tabName;

    if (btn) {
      btn.className = `flex-1 py-1.5 px-2.5 rounded-full text-[11px] font-bold transition whitespace-nowrap ${
        isActive
          ? 'bg-white/[0.14] text-white border border-white/[0.22]'
          : 'text-slate-400 hover:text-slate-200 border border-transparent'
      }`;
    }
    if (pane) {
      pane.classList.toggle('hidden', !isActive);
    }
  });
}

function openTeamFromPlayerModal(leagueId, teamId, teamName) {
  if (!teamId || typeof openTeamDetail !== 'function') return;
  closePlayerDetail();
  openTeamDetail(leagueId || 'all', String(teamId), teamName || 'Tim');
}

function renderPlayerDetailSkeleton(body) {
  body.innerHTML = `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-4 space-y-4">
      <div class="flex items-center gap-3.5">
        <div class="bgs-skel w-16 h-16 rounded-full shrink-0"></div>
        <div class="space-y-2 flex-1">
          <div class="bgs-skel h-4 w-40"></div>
          <div class="bgs-skel h-3 w-28"></div>
          <div class="bgs-skel h-3 w-24"></div>
        </div>
      </div>
      <div class="grid grid-cols-3 gap-2 pt-1">
        <div class="bgs-skel h-14 rounded-xl"></div>
        <div class="bgs-skel h-14 rounded-xl"></div>
        <div class="bgs-skel h-14 rounded-xl"></div>
      </div>
    </div>
    <div class="bgs-skel h-9 rounded-full"></div>
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-4 space-y-3">
      <div class="bgs-skel h-3.5 w-32"></div>
      <div class="bgs-skel h-10 rounded-xl"></div>
      <div class="bgs-skel h-10 rounded-xl"></div>
    </div>
  `;
}

function buildPlayerStatTile(label, value, valueClass = 'text-white') {
  return `
    <div class="bg-[#131822] border border-white/[0.07] rounded-xl p-2.5 text-center">
      <div class="text-sm font-black tabular-nums ${valueClass}">${value}</div>
      <div class="text-[10px] text-slate-400 font-semibold mt-0.5 truncate">${label}</div>
    </div>
  `;
}

function extractEspnSeasonStats(payload) {
  const result = {
    apps: null, minutes: null, goals: null, assists: null,
    shots: null, shotsOnTarget: null, passPct: null,
    yellows: null, reds: null, saves: null, cleanSheets: null
  };

  const cats = payload?.statistics?.categories || payload?.statsSummary?.statistics || [];
  const flat = [];

  if (Array.isArray(cats)) {
    cats.forEach(c => {
      if (Array.isArray(c?.stats)) flat.push(...c.stats);
      else if (c?.name && (c?.displayValue !== undefined || c?.value !== undefined)) flat.push(c);
    });
  }

  flat.forEach(st => {
    const key = String(st.name || st.abbreviation || st.displayName || '').toLowerCase();
    const val = st.displayValue ?? st.value;
    if (val === undefined || val === null || val === '') return;

    if (result.apps === null && (key === 'appearances' || key === 'app' || key === 'gp')) result.apps = val;
    if (result.minutes === null && (key === 'minutes' || key === 'min')) result.minutes = val;
    if (result.goals === null && (key === 'totalgoals' || key === 'goals' || key === 'g')) result.goals = val;
    if (result.assists === null && (key === 'goalassists' || key === 'assists' || key === 'a')) result.assists = val;
    if (result.shotsOnTarget === null && (key === 'shotsontarget' || key === 'shots on target' || key === 'sot' || key === 'st')) result.shotsOnTarget = val;
    if (result.shots === null && (key === 'totalshots' || key === 'shots' || key === 'sh')) result.shots = val;
    if (result.passPct === null && (key.includes('pass') && (key.includes('pct') || key.includes('percent') || key.includes('acc')))) result.passPct = val;
    if (result.yellows === null && (key === 'yellowcards' || key === 'yellow cards' || key === 'yc')) result.yellows = val;
    if (result.reds === null && (key === 'redcards' || key === 'red cards' || key === 'rc')) result.reds = val;
    if (result.saves === null && key === 'saves') result.saves = val;
    if (result.cleanSheets === null && (key === 'cleansheets' || key === 'clean sheets' || key === 'shutouts')) result.cleanSheets = val;
  });

  return result;
}

function buildInjuryBadgeHtml(athlete) {
  const injuries = athlete?.injuries;
  if (!Array.isArray(injuries) || injuries.length === 0) return '';

  const inj = injuries[0];
  const status = String(inj?.status || 'Cedera').trim();
  const detail = String(inj?.details?.type || inj?.longComment || inj?.shortComment || '').trim();
  const isOut = /out|injur|suspend/i.test(status);

  const badgeCls = isOut
    ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
    : 'bg-amber-500/15 border-amber-500/35 text-amber-300';

  return `
    <div class="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold ${badgeCls}">
      <i class="fa-solid ${isOut ? 'fa-kit-medical' : 'fa-triangle-exclamation'}"></i>
      <span class="truncate max-w-[210px]">${status}${detail ? ` • ${detail}` : ''}</span>
    </div>
  `;
}

function parseMatchResultBadge(scoreText, gameResultText) {
  const gr = String(gameResultText || '').trim().toUpperCase();
  const sc = String(scoreText || '').trim();

  // Jika skor seri (misal: "1-1", "0-0") selalu beri status D (Draw/Seri)
  const scoreMatch = sc.match(/^(\d+)\s*[-:]\s*(\d+)$/);
  if (scoreMatch && parseInt(scoreMatch[1], 10) === parseInt(scoreMatch[2], 10)) {
    return 'D';
  }
  if (gr === 'D' || gr === 'T' || gr.startsWith('DRAW') || gr.startsWith('TIE')) return 'D';
  if (gr.startsWith('W')) return 'W';
  if (gr.startsWith('L')) return 'L';
  return 'D';
}

function parseEspnGamelogData(gamelogJson) {
  const eventsMap = gamelogJson?.events || {};
  const seasonTypes = gamelogJson?.seasonTypes || [];
  const labelNames = Array.isArray(gamelogJson?.names) ? gamelogJson.names : [];
  const allRows = [];

  // Gunakan pencocokan EKSAK agar "foulsSuffered" tidak terbaca sebagai "redCards"
  const getExactIdx = (...names) =>
    labelNames.findIndex(n => names.includes(String(n || '').toLowerCase().trim()));

  const idxMin = getExactIdx('minutes', 'min', 'minutesplayed');
  const idxG = getExactIdx('totalgoals', 'goals', 'g');
  const idxA = getExactIdx('goalassists', 'assists', 'a');
  const idxShots = getExactIdx('totalshots', 'shots', 'sh');
  const idxSot = getExactIdx('shotsontarget', 'sot', 'st');
  const idxYc = getExactIdx('yellowcards', 'yc', 'yellow card');
  const idxRc = getExactIdx('redcards', 'rc', 'red card');
  const idxSaves = getExactIdx('saves', 'sv');

  for (const st of seasonTypes) {
    const cats = st?.categories || [];
    for (const cat of cats) {
      const evs = cat?.events || [];
      for (const evItem of evs) {
        const eid = evItem?.eventId;
        const meta = eventsMap[eid];
        if (!meta) continue;

        const statsArr = Array.isArray(evItem?.stats) ? evItem.stats : [];
        const score = meta.score || meta.gameResult || '-';
        const rawMin = idxMin >= 0 ? statsArr[idxMin] : null;
        const minVal = rawMin !== null && rawMin !== undefined && rawMin !== '' && rawMin !== '--' ? rawMin : null;

        allRows.push({
          date: meta.gameDate || '',
          opponent: meta.opponent?.shortDisplayName || meta.opponent?.displayName || 'Lawan',
          score,
          result: parseMatchResultBadge(score, meta.gameResult),
          minutes: minVal,
          goals: idxG >= 0 ? parseInt(statsArr[idxG], 10) || 0 : 0,
          assists: idxA >= 0 ? parseInt(statsArr[idxA], 10) || 0 : 0,
          shots: idxShots >= 0 ? parseInt(statsArr[idxShots], 10) || 0 : 0,
          shotsOnTarget: idxSot >= 0 ? parseInt(statsArr[idxSot], 10) || 0 : 0,
          yellows: idxYc >= 0 ? parseInt(statsArr[idxYc], 10) || 0 : 0,
          reds: idxRc >= 0 ? parseInt(statsArr[idxRc], 10) || 0 : 0,
          saves: idxSaves >= 0 ? parseInt(statsArr[idxSaves], 10) || 0 : 0
        });
      }
    }
  }

  allRows.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  // Hitung ringkasan statistik dari gamelog sebagai fallback jika stats bio kosong
  const aggregated = allRows.length > 0 ? {
    apps: allRows.length,
    minutes: allRows.some(r => r.minutes !== null) ? allRows.reduce((s, r) => s + (parseInt(r.minutes, 10) || 0), 0) : null,
    goals: allRows.reduce((s, r) => s + r.goals, 0),
    assists: allRows.reduce((s, r) => s + r.assists, 0),
    shots: idxShots >= 0 ? allRows.reduce((s, r) => s + r.shots, 0) : null,
    shotsOnTarget: idxSot >= 0 ? allRows.reduce((s, r) => s + r.shotsOnTarget, 0) : null,
    passPct: null,
    yellows: allRows.reduce((s, r) => s + r.yellows, 0),
    reds: allRows.reduce((s, r) => s + r.reds, 0),
    saves: idxSaves >= 0 && allRows.some(r => r.saves > 0) ? allRows.reduce((s, r) => s + r.saves, 0) : null,
    cleanSheets: null
  } : null;

  return {
    recent5: allRows.slice(0, 5),
    aggregated
  };
}

async function openPlayerDetail(playerInfo = {}, event = null) {
  if (event) event.stopPropagation();

  const modal = document.getElementById('player-detail-modal');
  const titleEl = document.getElementById('player-modal-title');
  const body = document.getElementById('player-modal-body');
  if (!modal || !body) return;

  const baseName = playerInfo.name || 'Pemain';
  const pId = playerInfo.id ? String(playerInfo.id) : '';
  if (titleEl) titleEl.innerText = baseName;

  const nextZ = typeof getNextZIndex === 'function' ? getNextZIndex() : 80;
  modal.style.zIndex = Math.max(nextZ, 90);
  modal.classList.remove('hidden');
  renderPlayerDetailSkeleton(body);

  let athlete = null;
  let seasonStats = {
    apps: null, minutes: null, goals: null, assists: null,
    shots: null, shotsOnTarget: null, passPct: null,
    yellows: null, reds: null, saves: null, cleanSheets: null
  };
  let gamelogRows = [];
  let statsFromGamelog = false;

  if (pId && /^\d+$/.test(pId) && pId.length >= 4) {
    const [bioRes, logRes] = await Promise.allSettled([
      fetch(`https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/${pId}`),
      fetch(`https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/${pId}/gamelog`)
    ]);

    if (bioRes.status === 'fulfilled' && bioRes.value.ok) {
      try {
        const json = await bioRes.value.json();
        athlete = json.athlete || null;
        seasonStats = extractEspnSeasonStats(json);
      } catch (e) {}
    }

    if (logRes.status === 'fulfilled' && logRes.value.ok) {
      try {
        const logJson = await logRes.value.json();
        const parsed = parseEspnGamelogData(logJson);
        gamelogRows = parsed.recent5;

        const hasBioStats = Object.values(seasonStats).some(v => v !== null && v !== undefined && v !== '');
        if (!hasBioStats && parsed.aggregated) {
          seasonStats = parsed.aggregated;
          statsFromGamelog = true;
        }
      } catch (e) {}
    }
  }

  const fullName = athlete?.fullName || athlete?.displayName || baseName;
  const safeName = String(fullName).replace(/'/g, "\\'");
  const jersey = athlete?.jersey || playerInfo.jersey || '';
  const position = athlete?.position?.displayName || athlete?.position?.name || playerInfo.position || '-';
  const clubName = athlete?.team?.displayName || playerInfo.teamName || '';
  const safeClubName = String(clubName).replace(/'/g, "\\'");
  const clubId = athlete?.team?.id || '';
  const clubLogo = athlete?.team?.logos?.[0]?.href || '';
  const activeLeagueId = (typeof currentOpenModal !== 'undefined' && currentOpenModal?.leagueId) ? currentOpenModal.leagueId : 'all';

  const age = athlete?.age || playerInfo.age || '-';
  const height = formatHeightToCm(athlete);
  const weight = formatWeightToKg(athlete);
  const birthDate = formatBirthDateIndo(athlete?.dateOfBirth || athlete?.displayDOB || athlete?.birthDate);
  const birthPlace = formatBirthPlace(athlete);
  const country = athlete?.citizenship || athlete?.birthPlace?.country || playerInfo.country || '-';
  const flag = typeof getCountryFlag === 'function' && country !== '-' ? getCountryFlag(country) : '';
  const isFav = isPlayerFavorite(pId);
  const injuryBadgeHtml = buildInjuryBadgeHtml(athlete);

  if (titleEl) titleEl.innerText = fullName;

  // Performa di pertandingan aktif (dari modal Lineup)
  const me = playerInfo.matchEvents || null;
  let matchEventsHtml = '';
  if (me && (me.goals || me.penGoals || me.penMiss || me.assists || me.yellows || me.reds)) {
    const chips = [];
    if (me.goals) chips.push(`<span class="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold"><i class="fa-solid fa-futbol mr-1"></i>${me.goals} Gol</span>`);
    if (me.penGoals) chips.push(`<span class="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-amber-400/30 text-amber-300 text-[11px] font-bold"><i class="fa-solid fa-circle-dot mr-1"></i>${me.penGoals} Penalti</span>`);
    if (me.penMiss) chips.push(`<span class="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-bold"><i class="fa-solid fa-circle-xmark mr-1"></i>${me.penMiss} Penalti Gagal</span>`);
    if (me.assists) chips.push(`<span class="px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-500/30 text-sky-300 text-[11px] font-bold"><i class="fa-solid fa-shoe-prints mr-1"></i>${me.assists} Assist</span>`);
    if (me.yellows) chips.push(`<span class="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[11px] font-bold"><i class="fa-solid fa-square mr-1"></i>${me.yellows} Kuning</span>`);
    if (me.reds) chips.push(`<span class="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-bold"><i class="fa-solid fa-square mr-1"></i>${me.reds} Merah</span>`);

    matchEventsHtml = `
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-4 space-y-2.5">
        <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">Aksi di Pertandingan Ini</h4>
        <div class="flex flex-wrap gap-1.5">${chips.join('')}</div>
      </div>
    `;
  }

  // Kartu Klub Bisa Diklik
  const clubCardHtml = clubName ? `
    <div ${clubId ? `onclick="openTeamFromPlayerModal('${activeLeagueId}', '${clubId}', '${safeClubName}')"` : ''}
      class="bg-[#121824] border border-white/[0.07] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 ${clubId ? 'cursor-pointer hover:bg-white/[0.04] transition' : ''}">
      <div class="flex items-center gap-3 min-w-0">
        ${clubLogo
          ? `<img src="${clubLogo}" class="w-8 h-8 object-contain shrink-0" alt="${clubName}">`
          : `<div class="w-8 h-8 rounded-full bg-white/[0.06] flex items-center justify-center shrink-0"><i class="fa-solid fa-shield text-xs text-slate-400"></i></div>`}
        <div class="min-w-0">
          <div class="text-[10px] text-slate-400 font-semibold uppercase tracking-wide">Klub Saat Ini</div>
          <div class="text-xs font-extrabold text-white truncate">${clubName}</div>
        </div>
      </div>
      ${clubId ? `<i class="fa-solid fa-chevron-right text-slate-500 text-xs shrink-0"></i>` : ''}
    </div>
  ` : '';

  // Tab Statistik Musim
  const hasSeasonStats = Object.values(seasonStats).some(v => v !== null && v !== undefined && v !== '');
  const passPctDisplay = seasonStats.passPct !== null
    ? (String(seasonStats.passPct).includes('%') ? seasonStats.passPct : `${seasonStats.passPct}%`)
    : null;

  const statsPaneHtml = hasSeasonStats ? `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-4 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">Statistik Musim</h4>
        ${statsFromGamelog ? `<span class="text-[9.5px] text-slate-400 font-semibold">Dari log laga</span>` : ''}
      </div>
      <div class="grid grid-cols-3 gap-2">
        ${seasonStats.apps !== null ? buildPlayerStatTile('Penampilan', seasonStats.apps) : ''}
        ${seasonStats.minutes !== null ? buildPlayerStatTile('Menit', seasonStats.minutes) : ''}
        ${seasonStats.goals !== null ? buildPlayerStatTile('Gol', seasonStats.goals, 'text-emerald-400') : ''}
        ${seasonStats.assists !== null ? buildPlayerStatTile('Assist', seasonStats.assists, 'text-sky-400') : ''}
        ${seasonStats.shots !== null ? buildPlayerStatTile('Tembakan', seasonStats.shots) : ''}
        ${seasonStats.shotsOnTarget !== null ? buildPlayerStatTile('Tepat Sasaran', seasonStats.shotsOnTarget, 'text-teal-400') : ''}
        ${passPctDisplay !== null ? buildPlayerStatTile('Operan %', passPctDisplay, 'text-indigo-300') : ''}
        ${seasonStats.saves !== null ? buildPlayerStatTile('Penyelamatan', seasonStats.saves, 'text-teal-400') : ''}
        ${seasonStats.cleanSheets !== null ? buildPlayerStatTile('Clean Sheet', seasonStats.cleanSheets, 'text-emerald-400') : ''}
        ${seasonStats.yellows !== null ? buildPlayerStatTile('Kartu Kuning', seasonStats.yellows, 'text-amber-400') : ''}
        ${seasonStats.reds !== null ? buildPlayerStatTile('Kartu Merah', seasonStats.reds, 'text-rose-400') : ''}
      </div>
    </div>
  ` : `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-6 text-center text-slate-400 text-xs">
      Statistik musim belum tersedia untuk pemain atau kompetisi ini.
    </div>
  `;

  // Tab 5 Pertandingan Terakhir
  const gamelogPaneHtml = gamelogRows.length > 0 ? `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden">
      <div class="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between">
        <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">5 Laga Terakhir</h4>
        <span class="text-[10px] text-slate-400 font-semibold">Terbaru</span>
      </div>
      <div class="divide-y divide-white/[0.05]">
        ${gamelogRows.map(r => {
          const resCls = r.result === 'W'
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
            : r.result === 'L'
            ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
            : 'bg-slate-500/20 text-slate-300 border-white/10';

          const badges = [];
          if (r.goals > 0) badges.push(`<span class="text-emerald-400 font-bold text-[10px]"><i class="fa-solid fa-futbol mr-0.5"></i>${r.goals}</span>`);
          if (r.assists > 0) badges.push(`<span class="text-sky-400 font-bold text-[10px]"><i class="fa-solid fa-shoe-prints mr-0.5"></i>${r.assists}</span>`);
          if (r.yellows > 0) badges.push(`<span class="w-2 h-2.5 rounded-[2px] bg-amber-400 inline-block"></span>`);
          if (r.reds > 0) badges.push(`<span class="w-2 h-2.5 rounded-[2px] bg-rose-500 inline-block"></span>`);

          return `
            <div class="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-slate-100 truncate">vs ${r.opponent}</div>
                <div class="text-[10px] text-slate-400 mt-0.5">${formatShortDateIndo(r.date)}${r.minutes !== null ? ` • ${r.minutes}'` : ''}</div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${badges.join('')}
                <span class="px-2 py-0.5 rounded-full border text-[10px] font-black tabular-nums ${resCls}">${r.score}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  ` : `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-6 text-center text-slate-400 text-xs">
      Riwayat 5 pertandingan terakhir belum tersedia di server ESPN.
    </div>
  `;

  body.innerHTML = `
    <div class="bg-gradient-to-b from-[#171f2e] to-[#121824] border border-white/[0.08] rounded-2xl p-4 space-y-4">
      <div class="flex items-center gap-3.5">
        <div class="relative shrink-0">
          <div class="w-16 h-16 rounded-full bg-[#1a2130] border-2 border-emerald-400/50 overflow-hidden flex items-center justify-center">
            <img src="${PLAIN_PERSON_HEADSHOT}" referrerpolicy="no-referrer" loading="lazy"
              class="w-full h-full object-cover object-top scale-110"
              onload="loadMultiTierPlayerPhoto(this, '${pId}', '${safeName}')"
              onerror="handlePlayerImgError(this, '${safeName}')"
              alt="${fullName}">
          </div>
          ${jersey ? `<span class="absolute -bottom-1 -right-1 bg-[#0b0e14] text-white font-black text-[10px] px-1.5 py-0.5 rounded-full border border-white/15">#${jersey}</span>` : ''}
        </div>
        <div class="min-w-0 flex-1">
          <h3 class="text-base font-black text-white leading-tight truncate">${fullName}</h3>
          <div class="text-xs text-emerald-400 font-bold mt-0.5 truncate">${position}</div>
          ${clubName ? `<div class="text-[11px] text-slate-400 font-medium mt-0.5 truncate">${clubName}</div>` : ''}
          ${injuryBadgeHtml}
        </div>
        ${pId ? `
        <button id="btn-fav-player-modal"
          onclick="togglePlayerFavorite('${pId}', '${safeName}', '${safeClubName}')"
          class="w-9 h-9 rounded-full border flex items-center justify-center transition shrink-0 ${
            isFav
              ? 'bg-amber-500/20 border-amber-400/40 text-amber-400'
              : 'bg-white/[0.06] border-white/[0.08] text-slate-300 hover:text-amber-400'
          }"
          title="${isFav ? 'Hapus dari Favorit' : 'Simpan ke Favorit'}">
          <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-star text-xs"></i>
        </button>` : ''}
      </div>

      <div class="grid grid-cols-3 gap-2">
        ${buildPlayerStatTile('Usia', age !== '-' ? `${age} thn` : '-')}
        ${buildPlayerStatTile('Tinggi', height)}
        ${buildPlayerStatTile('Berat', weight)}
      </div>
    </div>

    <div class="bg-[#121824] border border-white/[0.07] p-1 rounded-full flex items-center gap-1">
      <button id="ptab-btn-profile" onclick="switchPlayerDetailTab('profile')"
        class="flex-1 py-1.5 px-2.5 rounded-full text-[11px] font-bold transition whitespace-nowrap bg-white/[0.14] text-white border border-white/[0.22]">
        Profil
      </button>
      <button id="ptab-btn-stats" onclick="switchPlayerDetailTab('stats')"
        class="flex-1 py-1.5 px-2.5 rounded-full text-[11px] font-bold transition whitespace-nowrap text-slate-400 hover:text-slate-200 border border-transparent">
        Statistik
      </button>
      <button id="ptab-btn-gamelog" onclick="switchPlayerDetailTab('gamelog')"
        class="flex-1 py-1.5 px-2.5 rounded-full text-[11px] font-bold transition whitespace-nowrap text-slate-400 hover:text-slate-200 border border-transparent">
        Laga Terakhir
      </button>
    </div>

    <div id="ptab-pane-profile" class="space-y-3">
      ${matchEventsHtml}
      ${clubCardHtml}
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden">
        <div class="px-4 py-2.5 border-b border-white/[0.06]">
          <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">Profil Pemain</h4>
        </div>
        <div class="divide-y divide-white/[0.05] text-xs">
          <div class="flex items-center justify-between gap-3 px-4 py-2.5">
            <span class="text-slate-400">Negara</span>
            <span class="text-slate-100 font-semibold text-right truncate">${flag ? flag + ' ' : ''}${country}</span>
          </div>
          ${birthDate ? `
          <div class="flex items-center justify-between gap-3 px-4 py-2.5">
            <span class="text-slate-400">Tanggal Lahir</span>
            <span class="text-slate-100 font-semibold text-right truncate">${birthDate}</span>
          </div>` : ''}
          ${birthPlace ? `
          <div class="flex items-center justify-between gap-3 px-4 py-2.5">
            <span class="text-slate-400">Tempat Lahir</span>
            <span class="text-slate-100 font-semibold text-right truncate">${birthPlace}</span>
          </div>` : ''}
          <div class="flex items-center justify-between gap-3 px-4 py-2.5">
            <span class="text-slate-400">Posisi</span>
            <span class="text-slate-100 font-semibold text-right truncate">${position}</span>
          </div>
          <div class="flex items-center justify-between gap-3 px-4 py-2.5">
            <span class="text-slate-400">Nomor Punggung</span>
            <span class="text-slate-100 font-semibold text-right">${jersey || '-'}</span>
          </div>
        </div>
      </div>
    </div>

    <div id="ptab-pane-stats" class="hidden space-y-3">
      ${statsPaneHtml}
    </div>

    <div id="ptab-pane-gamelog" class="hidden space-y-3">
      ${gamelogPaneHtml}
    </div>
  `;
}
