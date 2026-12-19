// ==========================================
// PLAYER DETAIL MODULE (OBSIDIAN STYLE)
// ==========================================

function closePlayerDetail() {
  const modal = document.getElementById('player-detail-modal');
  if (modal) modal.classList.add('hidden');
  if (typeof checkResetZIndex === 'function') checkResetZIndex();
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
      <div class="grid grid-cols-3 gap-2 pt-2">
        <div class="bgs-skel h-14 rounded-xl"></div>
        <div class="bgs-skel h-14 rounded-xl"></div>
        <div class="bgs-skel h-14 rounded-xl"></div>
      </div>
    </div>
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
  const result = { apps: null, goals: null, assists: null, yellows: null, reds: null, saves: null };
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

    if (result.apps === null && (key.includes('appearance') || key === 'app' || key === 'gp')) result.apps = val;
    if (result.goals === null && (key === 'totalgoals' || key === 'goals' || key === 'g')) result.goals = val;
    if (result.assists === null && (key.includes('assist') || key === 'a')) result.assists = val;
    if (result.yellows === null && (key.includes('yellow') || key === 'yc')) result.yellows = val;
    if (result.reds === null && (key.includes('red') || key === 'rc')) result.reds = val;
    if (result.saves === null && key.includes('save')) result.saves = val;
  });

  return result;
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

  if (typeof getNextZIndex === 'function') {
    modal.style.zIndex = getNextZIndex();
  }
  modal.classList.remove('hidden');
  renderPlayerDetailSkeleton(body);

  let athlete = null;
  let seasonStats = { apps: null, goals: null, assists: null, yellows: null, reds: null, saves: null };

  if (pId && /^\d+$/.test(pId) && pId.length >= 4) {
    try {
      const res = await fetch(`https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/${pId}`);
      if (res.ok) {
        const json = await res.json();
        athlete = json.athlete || null;
        seasonStats = extractEspnSeasonStats(json);
      }
    } catch (e) {}
  }

  const fullName = athlete?.fullName || athlete?.displayName || baseName;
  const safeName = String(fullName).replace(/'/g, "\\'");
  const jersey = athlete?.jersey || playerInfo.jersey || '';
  const position = athlete?.position?.displayName || athlete?.position?.name || playerInfo.position || '-';
  const clubName = athlete?.team?.displayName || playerInfo.teamName || '';
  const age = athlete?.age || playerInfo.age || '-';
  const height = athlete?.displayHeight || '-';
  const weight = athlete?.displayWeight || '-';
  const country = athlete?.citizenship || athlete?.birthPlace?.country || playerInfo.country || '-';
  const flag = typeof getCountryFlag === 'function' && country !== '-' ? getCountryFlag(country) : '';

  if (titleEl) titleEl.innerText = fullName;

  // Performa di pertandingan aktif (jika dibuka dari tab Lineup)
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

  const hasSeasonStats = Object.values(seasonStats).some(v => v !== null && v !== undefined && v !== '');
  const statsHtml = hasSeasonStats ? `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-4 space-y-2.5">
      <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">Statistik Musim</h4>
      <div class="grid grid-cols-3 gap-2">
        ${seasonStats.apps !== null ? buildPlayerStatTile('Penampilan', seasonStats.apps) : ''}
        ${seasonStats.goals !== null ? buildPlayerStatTile('Gol', seasonStats.goals, 'text-emerald-400') : ''}
        ${seasonStats.assists !== null ? buildPlayerStatTile('Assist', seasonStats.assists, 'text-sky-400') : ''}
        ${seasonStats.saves !== null ? buildPlayerStatTile('Penyelamatan', seasonStats.saves, 'text-teal-400') : ''}
        ${seasonStats.yellows !== null ? buildPlayerStatTile('Kartu Kuning', seasonStats.yellows, 'text-amber-400') : ''}
        ${seasonStats.reds !== null ? buildPlayerStatTile('Kartu Merah', seasonStats.reds, 'text-rose-400') : ''}
      </div>
    </div>
  ` : '';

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
        </div>
      </div>

      <div class="grid grid-cols-3 gap-2">
        ${buildPlayerStatTile('Usia', age !== '-' ? `${age} thn` : '-')}
        ${buildPlayerStatTile('Tinggi', height)}
        ${buildPlayerStatTile('Berat', weight)}
      </div>
    </div>

    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden">
      <div class="px-4 py-2.5 border-b border-white/[0.06]">
        <h4 class="text-xs font-extrabold uppercase tracking-wide text-white">Profil Pemain</h4>
      </div>
      <div class="divide-y divide-white/[0.05] text-xs">
        <div class="flex items-center justify-between gap-3 px-4 py-2.5">
          <span class="text-slate-400">Negara</span>
          <span class="text-slate-100 font-semibold text-right truncate">${flag ? flag + ' ' : ''}${country}</span>
        </div>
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

    ${matchEventsHtml}
    ${statsHtml}
  `;
}
