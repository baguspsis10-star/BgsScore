// ==========================================
// PLAYER DETAIL MODULE (OBSIDIAN STYLE - MODERN STATS & GAMELOG + FOTMOB PHOTOS)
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

function formatFullShortDateIndo(rawDate) {
  if (!rawDate) return '-';
  try {
    const d = new Date(rawDate);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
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

function buildStatProgressRow(label, valueDisplay, pct = 0, barClass = 'bg-emerald-400', valueClass = 'text-white') {
  const safePct = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return `
    <div class="space-y-1.5">
      <div class="flex items-center justify-between text-xs">
        <span class="text-slate-300 font-medium">${label}</span>
        <span class="font-extrabold tabular-nums ${valueClass}">${valueDisplay}</span>
      </div>
      <div class="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
        <div class="h-full rounded-full transition-all duration-500 ${barClass}" style="width: ${safePct}%"></div>
      </div>
    </div>
  `;
}

function buildModernStatsPaneHtml(seasonStats, statsFromGamelog) {
  const hasSeasonStats = Object.values(seasonStats).some(v => v !== null && v !== undefined && v !== '');
  if (!hasSeasonStats) {
    return `
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-8 text-center space-y-1.5">
        <i class="fa-solid fa-chart-simple text-2xl text-slate-600 block mb-1"></i>
        <div class="text-xs font-bold text-slate-200">Statistik Belum Tersedia</div>
        <p class="text-[11px] text-slate-400">Data musim belum dirilis untuk pemain atau kompetisi ini.</p>
      </div>
    `;
  }

  const apps = seasonStats.apps !== null ? Number(seasonStats.apps) || 0 : null;
  const goals = seasonStats.goals !== null ? Number(seasonStats.goals) || 0 : null;
  const assists = seasonStats.assists !== null ? Number(seasonStats.assists) || 0 : null;
  const minutes = seasonStats.minutes !== null ? seasonStats.minutes : null;
  const shots = seasonStats.shots !== null ? Number(seasonStats.shots) || 0 : null;
  const sot = seasonStats.shotsOnTarget !== null ? Number(seasonStats.shotsOnTarget) || 0 : null;
  const yellows = seasonStats.yellows !== null ? Number(seasonStats.yellows) || 0 : 0;
  const reds = seasonStats.reds !== null ? Number(seasonStats.reds) || 0 : 0;
  const saves = seasonStats.saves !== null ? Number(seasonStats.saves) || 0 : null;
  const cleanSheets = seasonStats.cleanSheets !== null ? Number(seasonStats.cleanSheets) || 0 : null;

  const passPctRaw = seasonStats.passPct !== null ? parseFloat(String(seasonStats.passPct).replace('%', '')) : null;
  const passPctDisplay = passPctRaw !== null && Number.isFinite(passPctRaw) ? `${Math.round(passPctRaw)}%` : null;

  const shotAccPct = shots !== null && shots > 0 && sot !== null ? Math.round((sot / shots) * 100) : null;
  const goalContributions = (goals || 0) + (assists || 0);
  const perMatchPct = (val) => (apps && apps > 0 && val !== null) ? Math.min(100, Math.round((val / apps) * 100)) : 0;

  const heroCardHtml = `
    <div class="bg-gradient-to-br from-[#172030] via-[#121824] to-[#101520] border border-white/[0.08] rounded-2xl p-4 space-y-3 shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="w-1.5 h-4 rounded-full bg-emerald-400"></span>
          <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">Ringkasan Musim</h4>
        </div>
        ${statsFromGamelog ? `<span class="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[9.5px] font-semibold text-slate-400">Dari log laga</span>` : ''}
      </div>

      <div class="grid grid-cols-3 gap-2">
        <div class="bg-[#0e131d]/90 border border-white/[0.06] rounded-xl py-3 px-2 text-center">
          <div class="text-xl font-black text-white tabular-nums leading-none">${apps !== null ? apps : '-'}</div>
          <div class="text-[10px] text-slate-400 font-semibold mt-1.5">Laga</div>
        </div>
        <div class="bg-emerald-500/[0.08] border border-emerald-500/20 rounded-xl py-3 px-2 text-center">
          <div class="text-xl font-black text-emerald-400 tabular-nums leading-none">${goals !== null ? goals : '-'}</div>
          <div class="text-[10px] text-emerald-200/80 font-semibold mt-1.5">Gol</div>
        </div>
        <div class="bg-sky-500/[0.08] border border-sky-500/20 rounded-xl py-3 px-2 text-center">
          <div class="text-xl font-black text-sky-400 tabular-nums leading-none">${assists !== null ? assists : '-'}</div>
          <div class="text-[10px] text-sky-200/80 font-semibold mt-1.5">Assist</div>
        </div>
      </div>

      <div class="flex items-center justify-between text-[11px] pt-2 border-t border-white/[0.06] text-slate-400">
        <span class="flex items-center gap-1.5">
          <i class="fa-solid fa-bolt text-emerald-400 text-[10px]"></i>
          Kontribusi Gol (G+A): <strong class="text-white tabular-nums">${goalContributions}</strong>
        </span>
        ${minutes !== null ? `
        <span class="flex items-center gap-1.5 tabular-nums">
          <i class="fa-regular fa-clock text-slate-500 text-[10px]"></i>
          <strong class="text-slate-200">${minutes}'</strong>
        </span>` : ''}
      </div>
    </div>
  `;

  const perfRows = [];
  if (shots !== null) {
    perfRows.push(buildStatProgressRow('Total Tembakan', shots, Math.min(100, shots * 10), 'bg-slate-200', 'text-white'));
  }
  if (sot !== null) {
    perfRows.push(buildStatProgressRow('Tepat Sasaran', sot, shots && shots > 0 ? (sot / shots) * 100 : perMatchPct(sot), 'bg-teal-400', 'text-teal-300'));
  }
  if (shotAccPct !== null) {
    perfRows.push(buildStatProgressRow('Akurasi Tembakan', `${shotAccPct}%`, shotAccPct, 'bg-emerald-400', 'text-emerald-300'));
  }
  if (passPctDisplay !== null) {
    perfRows.push(buildStatProgressRow('Akurasi Operan', passPctDisplay, passPctRaw, 'bg-indigo-400', 'text-indigo-300'));
  }
  if (saves !== null) {
    perfRows.push(buildStatProgressRow('Penyelamatan', saves, Math.min(100, saves * 5), 'bg-cyan-400', 'text-cyan-300'));
  }
  if (cleanSheets !== null) {
    perfRows.push(buildStatProgressRow('Clean Sheet', cleanSheets, perMatchPct(cleanSheets), 'bg-emerald-400', 'text-emerald-300'));
  }

  const perfCardHtml = perfRows.length > 0 ? `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-4 space-y-3.5">
      <div class="flex items-center justify-between">
        <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">${saves !== null ? 'Performa Kiper' : 'Serangan & Distribusi'}</h4>
        <i class="fa-solid ${saves !== null ? 'fa-hands' : 'fa-crosshairs'} text-xs text-slate-500"></i>
      </div>
      <div class="space-y-3">
        ${perfRows.join('')}
      </div>
    </div>
  ` : '';

  const disciplineCardHtml = `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-4 space-y-3">
      <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">Disiplin</h4>
      <div class="grid grid-cols-2 gap-2.5">
        <div class="bg-amber-500/[0.07] border border-amber-400/20 rounded-xl px-3 py-2.5 flex items-center justify-between">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-3 h-4 rounded-[2px] bg-amber-400 shadow-sm shrink-0"></span>
            <span class="text-[11px] font-semibold text-slate-200 truncate">Kuning</span>
          </div>
          <span class="text-base font-black text-amber-400 tabular-nums">${yellows}</span>
        </div>
        <div class="bg-rose-500/[0.07] border border-rose-500/20 rounded-xl px-3 py-2.5 flex items-center justify-between">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-3 h-4 rounded-[2px] bg-rose-500 shadow-sm shrink-0"></span>
            <span class="text-[11px] font-semibold text-slate-200 truncate">Merah</span>
          </div>
          <span class="text-base font-black text-rose-400 tabular-nums">${reds}</span>
        </div>
      </div>
    </div>
  `;

  return `${heroCardHtml}${perfCardHtml}${disciplineCardHtml}`;
}

function buildModernGamelogPaneHtml(gamelogRows, clubName, clubLogo) {
  if (!gamelogRows || gamelogRows.length === 0) {
    return `
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-8 text-center space-y-1.5">
        <i class="fa-regular fa-calendar-xmark text-2xl text-slate-600 block mb-1"></i>
        <div class="text-xs font-bold text-slate-200">Riwayat Belum Tersedia</div>
        <p class="text-[11px] text-slate-400">Laga terakhir belum tersedia di server ESPN untuk pemain ini.</p>
      </div>
    `;
  }

  const headerClubHtml = clubName ? `
    <div class="px-4 py-3 bg-[#171f2e]/80 border-b border-white/[0.06] flex items-center justify-between gap-2">
      <div class="flex items-center gap-2.5 min-w-0">
        ${clubLogo
          ? `<img src="${clubLogo}" class="w-5 h-5 object-contain shrink-0" alt="${clubName}">`
          : `<div class="w-5 h-5 rounded-full bg-white/[0.08] flex items-center justify-center shrink-0"><i class="fa-solid fa-shield text-[10px] text-slate-400"></i></div>`}
        <span class="text-xs font-extrabold text-white truncate">${clubName}</span>
      </div>
      <span class="text-[10px] font-semibold text-slate-400 shrink-0">${gamelogRows.length} Laga</span>
    </div>
  ` : '';

  const rowsHtml = gamelogRows.map(r => {
    const resMap = {
      W: { letter: 'M', cls: 'bg-emerald-500 text-[#07130e]' },
      L: { letter: 'K', cls: 'bg-rose-500 text-white' },
      D: { letter: 'S', cls: 'bg-slate-500/80 text-white' }
    };
    const resMeta = resMap[r.result] || resMap.D;
    const scoreDisplay = String(r.score || '-').replace('-', ' - ');

    const badges = [];
    if (r.goals > 0) {
      badges.push(`<span class="inline-flex items-center gap-0.5 text-emerald-400 font-bold text-[10px]"><i class="fa-solid fa-futbol"></i>${r.goals > 1 ? r.goals : ''}</span>`);
    }
    if (r.assists > 0) {
      badges.push(`<span class="inline-flex items-center gap-0.5 text-sky-400 font-bold text-[10px]"><i class="fa-solid fa-shoe-prints"></i>${r.assists > 1 ? r.assists : ''}</span>`);
    }
    if (r.yellows > 0) {
      badges.push(`<span class="w-2.5 h-3.5 rounded-[2px] bg-amber-400 inline-block shadow-sm"></span>`);
    }
    if (r.reds > 0) {
      badges.push(`<span class="w-2.5 h-3.5 rounded-[2px] bg-rose-500 inline-block shadow-sm"></span>`);
    }

    const numericMin = r.minutes !== null ? parseInt(r.minutes, 10) : NaN;
    const hasActivity = r.goals > 0 || r.assists > 0 || r.yellows > 0 || r.reds > 0 || r.shots > 0 || r.saves > 0;
    const explicitlyBench = !hasActivity && (r.minutes === '0' || numericMin === 0 || r.appearances === 0);

    let rightStatusHtml = '';
    if (!Number.isNaN(numericMin) && numericMin > 0) {
      rightStatusHtml = `<span class="px-2 py-0.5 rounded-lg bg-[#1d2535] border border-white/[0.1] text-[10.5px] font-extrabold text-slate-100 tabular-nums">${numericMin}'</span>`;
    } else if (explicitlyBench) {
      rightStatusHtml = `
        <span class="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
          <span>Bangku</span>
          <span class="w-6 h-6 rounded-full bg-white/[0.06] border border-white/[0.08] flex items-center justify-center">
            <i class="fa-solid fa-chair text-[10px] text-slate-300"></i>
          </span>
        </span>`;
    } else if (r.appearances > 0 || hasActivity) {
      rightStatusHtml = `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-bold text-emerald-300">Tampil</span>`;
    }

    return `
      <div class="px-4 py-3 space-y-2 hover:bg-white/[0.025] transition-colors">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10.5px] font-medium text-slate-400">${formatFullShortDateIndo(r.date)}</span>
          ${r.league ? `<span class="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-[9px] font-bold uppercase tracking-wider text-slate-300 truncate max-w-[175px]">${r.league}</span>` : ''}
        </div>

        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            ${r.opponentLogo
              ? `<img src="${r.opponentLogo}" loading="lazy" class="w-7 h-7 object-contain shrink-0" alt="${r.opponent}">`
              : `<div class="w-7 h-7 rounded-full bg-white/[0.06] border border-white/[0.08] flex items-center justify-center shrink-0">
                   <i class="fa-solid fa-shield-halved text-[11px] text-slate-400"></i>
                 </div>`}
            <div class="min-w-0">
              <div class="text-[12.5px] font-bold text-slate-100 truncate">${r.opponent}</div>
              <div class="flex items-center gap-1.5 mt-0.5">
                <span class="w-4 h-4 rounded-[4px] ${resMeta.cls} text-[9.5px] font-black flex items-center justify-center leading-none shrink-0">${resMeta.letter}</span>
                <span class="text-[11px] font-semibold text-slate-300 tabular-nums">${scoreDisplay}</span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            ${badges.length ? `<div class="flex items-center gap-1.5">${badges.join('')}</div>` : ''}
            ${rightStatusHtml}
          </div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
      ${headerClubHtml}
      <div class="divide-y divide-white/[0.05]">
        ${rowsHtml}
      </div>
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
  const labelShort = Array.isArray(gamelogJson?.labels) ? gamelogJson.labels : [];
  const allRows = [];

  const getExactIdx = (...names) => {
    let idx = labelNames.findIndex(n => names.includes(String(n || '').toLowerCase().trim()));
    if (idx === -1 && labelShort.length) {
      idx = labelShort.findIndex(n => names.includes(String(n || '').toLowerCase().trim()));
    }
    return idx;
  };

  const idxApp = getExactIdx('appearances', 'app', 'gp');
  const idxMin = getExactIdx('minutes', 'min', 'minutesplayed', 'mp');
  const idxG = getExactIdx('totalgoals', 'goals', 'g');
  const idxA = getExactIdx('goalassists', 'assists', 'a');
  const idxShots = getExactIdx('totalshots', 'shots', 'sh');
  const idxSot = getExactIdx('shotsontarget', 'sot', 'st');
  const idxYc = getExactIdx('yellowcards', 'yc', 'yellow card');
  const idxRc = getExactIdx('redcards', 'rc', 'red card');
  const idxSaves = getExactIdx('saves', 'sv');

  for (const st of seasonTypes) {
    const fallbackLeague = st?.displayName || '';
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
        const minVal = rawMin !== null && rawMin !== undefined && rawMin !== '' && rawMin !== '--' ? String(rawMin).trim() : null;
        const rawApp = idxApp >= 0 ? statsArr[idxApp] : null;
        const appVal = rawApp !== null && rawApp !== undefined && rawApp !== '' && rawApp !== '--' ? parseInt(rawApp, 10) : null;

        allRows.push({
          date: meta.gameDate || '',
          league: meta.leagueName || meta.leagueAbbreviation || meta.seasonType?.name || fallbackLeague,
          opponent: meta.opponent?.shortDisplayName || meta.opponent?.displayName || 'Lawan',
          opponentLogo: meta.opponent?.logo || meta.opponent?.logos?.[0]?.href || '',
          score,
          result: parseMatchResultBadge(score, meta.gameResult),
          appearances: Number.isNaN(appVal) ? null : appVal,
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
    recent5: allRows.slice(0, 6),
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
  const safeNameAttr = String(fullName).replace(/"/g, '&quot;');
  const jersey = athlete?.jersey || playerInfo.jersey || '';
  const position = athlete?.position?.displayName || athlete?.position?.name || playerInfo.position || '-';
  const clubName = athlete?.team?.displayName || playerInfo.teamName || '';
  const safeClubName = String(clubName).replace(/'/g, "\\'");
  const safeClubAttr = String(clubName).replace(/"/g, '&quot;');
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

  const statsPaneHtml = buildModernStatsPaneHtml(seasonStats, statsFromGamelog);
  const gamelogPaneHtml = buildModernGamelogPaneHtml(gamelogRows, clubName, clubLogo);

  body.innerHTML = `
    <div class="bg-gradient-to-b from-[#171f2e] to-[#121824] border border-white/[0.08] rounded-2xl p-4 space-y-4">
      <div class="flex items-center gap-3.5">
        <div class="relative shrink-0">
          <div class="w-16 h-16 rounded-full bg-[#1a2130] border-2 border-emerald-400/50 overflow-hidden flex items-center justify-center">
            <img src="${PLAIN_PERSON_HEADSHOT}" referrerpolicy="no-referrer" loading="lazy"
              data-fotmob-name="${safeNameAttr}" data-fotmob-team="${safeClubAttr}"
              class="w-full h-full object-cover object-top scale-110"
              onerror="handlePlayerImgError(this, '${safeName}')"
              alt="${safeNameAttr}">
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

  if (typeof window.hydrateFotmobImages === 'function') {
    window.hydrateFotmobImages(body);
  }
}
