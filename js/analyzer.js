// BGS MATCH & ODDS ANALYZER MODULE (CLEAN READABLE UI + 100% REAL DATA)

const BGSAnalyzer = (() => {
  // 1. ANALISIS 5 LAGA TERAKHIR (TREN GOL, O/U, BTTS, CLEAN SHEET)
  function analyzeLast5Matches(matches, teamId, teamName) {
    if (!Array.isArray(matches) || matches.length === 0) return null;

    let played = 0;
    let over15 = 0;
    let over25 = 0;
    let btts = 0;
    let cleanSheets = 0;
    let failedToScore = 0;
    let goalsFor = 0;
    let goalsAgainst = 0;
    let wins = 0;
    let draws = 0;
    let losses = 0;

    matches.slice(0, 5).forEach(ev => {
      const comp = ev.competitions?.[0] || ev;
      const competitors = comp.competitors || [];
      if (competitors.length < 2) return;

      const mySide = competitors.find(c => String(c.team?.id) === String(teamId)) || competitors[0];
      const oppSide = competitors.find(c => String(c.team?.id) !== String(teamId)) || competitors[1];

      const gf = parseInt(mySide?.score?.value ?? mySide?.score ?? '0', 10);
      const ga = parseInt(oppSide?.score?.value ?? oppSide?.score ?? '0', 10);
      if (isNaN(gf) || isNaN(ga)) return;

      played++;
      goalsFor += gf;
      goalsAgainst += ga;

      const totalGoals = gf + ga;
      if (totalGoals >= 2) over15++;
      if (totalGoals >= 3) over25++;
      if (gf > 0 && ga > 0) btts++;
      if (ga === 0) cleanSheets++;
      if (gf === 0) failedToScore++;

      if (gf > ga) wins++;
      else if (gf === ga) draws++;
      else losses++;
    });

    if (played === 0) return null;

    return {
      teamName: teamName || 'Tim',
      played,
      over15Count: over15,
      over25Count: over25,
      bttsCount: btts,
      over15Pct: Math.round((over15 / played) * 100),
      over25Pct: Math.round((over25 / played) * 100),
      bttsPct: Math.round((btts / played) * 100),
      cleanSheets,
      failedToScore,
      avgGf: (goalsFor / played).toFixed(1),
      avgGa: (goalsAgainst / played).toFixed(1),
      avgTotal: ((goalsFor + goalsAgainst) / played).toFixed(1),
      wins,
      draws,
      losses,
      winRatePct: Math.round((wins / played) * 100)
    };
  }

  // 2. EKSTRAK REKOR KANDANG SAJA vs TANDANG SAJA DARI KLASEMEN
  function extractHomeAwaySplit(standingsData, teamId, isHomeTeam) {
    if (!standingsData) return null;

    const collectEntries = (node, list = []) => {
      if (!node || typeof node !== 'object') return list;
      if (Array.isArray(node.entries)) list.push(...node.entries);
      if (Array.isArray(node.children)) node.children.forEach(ch => collectEntries(ch, list));
      if (node.standings) collectEntries(node.standings, list);
      return list;
    };

    const entries = collectEntries(standingsData);
    const entry = entries.find(e => String(e.team?.id) === String(teamId));
    if (!entry || !Array.isArray(entry.stats)) return null;

    const getStat = (names) => {
      for (const n of names) {
        const found = entry.stats.find(s =>
          String(s.name || '').toLowerCase() === n.toLowerCase() ||
          String(s.type || '').toLowerCase() === n.toLowerCase()
        );
        if (found && found.value !== undefined) return Number(found.value);
      }
      return null;
    };

    const prefix = isHomeTeam ? 'home' : 'away';
    const w = getStat([`${prefix}Wins`, `${prefix}W`]);
    const d = getStat([`${prefix}Ties`, `${prefix}Draws`, `${prefix}D`]);
    const l = getStat([`${prefix}Losses`, `${prefix}L`]);
    const gf = getStat([`${prefix}PointsFor`, `${prefix}GoalsFor`, `${prefix}GF`]);
    const ga = getStat([`${prefix}PointsAgainst`, `${prefix}GoalsAgainst`, `${prefix}GA`]);

    if (w === null || d === null || l === null) return null;
    const gp = w + d + l;
    if (gp === 0) return null;

    return {
      label: isHomeTeam ? 'Kandang' : 'Tandang',
      gp,
      w,
      d,
      l,
      gf: gf ?? 0,
      ga: ga ?? 0,
      winRate: Math.round((w / gp) * 100),
      avgGf: gf !== null ? (gf / gp).toFixed(1) : '-',
      avgGa: ga !== null ? (ga / gp).toFixed(1) : '-'
    };
  }

  // RENDER KARTU TREN GOL & PERFORMA KANDANG/TANDANG (DESAIN MUDAH DIPAHAMI)
  function renderFormAndSplitHTML(homeForm, awayForm, homeSplit, awaySplit, homeName, awayName) {
    if (!homeForm && !awayForm && !homeSplit && !awaySplit) return '';

    const hName = homeName || homeForm?.teamName || 'Tuan Rumah';
    const aName = awayName || awayForm?.teamName || 'Tamu';

    const renderDualMetricBar = (title, subtitle, hCount, hPlayed, hPct, aCount, aPlayed, aPct) => `
      <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold text-slate-100">${title}</span>
          <span class="text-[9.5px] text-slate-400">${subtitle}</span>
        </div>

        <div class="grid grid-cols-2 gap-3 tabular-nums">
          <!-- Tuan Rumah -->
          <div class="space-y-1">
            <div class="flex items-center justify-between text-[10.5px]">
              <span class="text-slate-400 font-semibold">${hCount}/${hPlayed} laga</span>
              <span class="font-extrabold text-emerald-400">${hPct}%</span>
            </div>
            <div class="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
              <div class="h-full bg-emerald-400 rounded-full transition-all duration-500" style="width: ${hPct}%"></div>
            </div>
          </div>

          <!-- Tamu -->
          <div class="space-y-1">
            <div class="flex items-center justify-between text-[10.5px]">
              <span class="text-slate-400 font-semibold">${aCount}/${aPlayed} laga</span>
              <span class="font-extrabold text-sky-400">${aPct}%</span>
            </div>
            <div class="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
              <div class="h-full bg-sky-400 rounded-full transition-all duration-500" style="width: ${aPct}%"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    const renderComparisonRow = (label, hVal, aVal, unit = '') => `
      <div class="flex items-center justify-between py-2 px-2.5 text-[11px] tabular-nums">
        <span class="font-extrabold text-emerald-400 w-16 text-left">${hVal}${unit}</span>
        <span class="text-slate-300 font-medium text-center flex-1">${label}</span>
        <span class="font-extrabold text-sky-400 w-16 text-right">${aVal}${unit}</span>
      </div>
    `;

    let formCardHtml = '';
    if (homeForm && awayForm) {
      formCardHtml = `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 space-y-3">
          <div class="flex items-center justify-between pb-2 border-b border-white/[0.07]">
            <div>
              <span class="text-xs font-extrabold text-white flex items-center gap-1.5">
                <i class="fa-solid fa-chart-simple text-emerald-400"></i> Statistik 5 Laga Terakhir
              </span>
              <span class="text-[9.5px] text-slate-400 block mt-0.5">Dihitung dari hasil pertandingan resmi terakhir</span>
            </div>
            <span class="text-[9px] font-bold text-slate-300 bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 rounded-md">
              Data Asli
            </span>
          </div>

          <!-- Header Nama Tim -->
          <div class="grid grid-cols-2 gap-3 px-1 text-[11px] font-extrabold">
            <div class="flex items-center gap-1.5 text-emerald-400 truncate">
              <span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
              <span class="truncate">${hName}</span>
            </div>
            <div class="flex items-center justify-end gap-1.5 text-sky-400 truncate">
              <span class="truncate">${aName}</span>
              <span class="w-2 h-2 rounded-full bg-sky-400 shrink-0"></span>
            </div>
          </div>

          <!-- Bar Terpisah Tiap Tim -->
          <div class="space-y-2">
            ${renderDualMetricBar(
              'Minimal 2 Gol (Over 1.5)',
              'Total gol laga ≥ 2',
              homeForm.over15Count, homeForm.played, homeForm.over15Pct,
              awayForm.over15Count, awayForm.played, awayForm.over15Pct
            )}
            ${renderDualMetricBar(
              'Minimal 3 Gol (Over 2.5)',
              'Total gol laga ≥ 3',
              homeForm.over25Count, homeForm.played, homeForm.over25Pct,
              awayForm.over25Count, awayForm.played, awayForm.over25Pct
            )}
            ${renderDualMetricBar(
              'Kedua Tim Cetak Gol (BTTS)',
              'Skor kedua tim ≥ 1',
              homeForm.bttsCount, homeForm.played, homeForm.bttsPct,
              awayForm.bttsCount, awayForm.played, awayForm.bttsPct
            )}
          </div>

          <!-- Tabel Rincian Angka Yang Jelas -->
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl divide-y divide-white/[0.05]">
            ${renderComparisonRow('Rata-rata Cetak Gol / Laga', homeForm.avgGf, awayForm.avgGf, ' gol')}
            ${renderComparisonRow('Rata-rata Kebobolan / Laga', homeForm.avgGa, awayForm.avgGa, ' gol')}
            ${renderComparisonRow('Nirbobol (Clean Sheet)', `${homeForm.cleanSheets}/${homeForm.played}`, `${awayForm.cleanSheets}/${awayForm.played}`, 'x')}
            ${renderComparisonRow('Gagal Cetak Gol', `${homeForm.failedToScore}/${homeForm.played}`, `${awayForm.failedToScore}/${awayForm.played}`, 'x')}
          </div>
        </div>
      `;
    }

    let splitCardHtml = '';
    if (homeSplit && awaySplit) {
      splitCardHtml = `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between pb-2 border-b border-white/[0.07]">
            <span class="text-xs font-extrabold text-white flex items-center gap-1.5">
              <i class="fa-solid fa-house-flag text-sky-400"></i> Rekor Kandang vs Tandang Musim Ini
            </span>
            <span class="text-[9px] text-slate-400">Klasemen Liga</span>
          </div>

          <div class="grid grid-cols-2 gap-2.5 text-[11px] tabular-nums">
            <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2.5 space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="font-bold text-slate-200 truncate max-w-[65%]">${hName}</span>
                <span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Kandang</span>
              </div>
              <div class="text-sm font-black text-white">${homeSplit.w}M - ${homeSplit.d}S - ${homeSplit.l}K</div>
              <div class="flex items-center justify-between text-[10px] text-slate-400">
                <span>Menang: <strong class="text-emerald-400">${homeSplit.winRate}%</strong></span>
                <span>Gol: <strong class="text-slate-200">${homeSplit.gf}:${homeSplit.ga}</strong></span>
              </div>
            </div>

            <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2.5 space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="font-bold text-slate-200 truncate max-w-[65%]">${aName}</span>
                <span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">Tandang</span>
              </div>
              <div class="text-sm font-black text-white">${awaySplit.w}M - ${awaySplit.d}S - ${awaySplit.l}K</div>
              <div class="flex items-center justify-between text-[10px] text-slate-400">
                <span>Menang: <strong class="text-sky-400">${awaySplit.winRate}%</strong></span>
                <span>Gol: <strong class="text-slate-200">${awaySplit.gf}:${awaySplit.ga}</strong></span>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    return `<div id="bgs-analyzer-form-box" class="space-y-3">${formCardHtml}${splitCardHtml}</div>`;
  }

  // 3. IMPLIED PROBABILITY & VALUE ALERT (TAB ODDS)
  function analyzeOddsValue(homeOdd, drawOdd, awayOdd, homeForm, awayForm, homeName, awayName) {
    const h = parseFloat(homeOdd);
    const d = parseFloat(drawOdd);
    const a = parseFloat(awayOdd);
    if (isNaN(h) || isNaN(d) || isNaN(a) || h <= 1 || d <= 1 || a <= 1) return '';

    const rawH = 1 / h;
    const rawD = 1 / d;
    const rawA = 1 / a;
    const sum = rawH + rawD + rawA;

    const impH = Math.round((rawH / sum) * 100);
    const impD = Math.round((rawD / sum) * 100);
    const impA = Math.max(0, 100 - impH - impD);
    const overround = ((sum - 1) * 100).toFixed(1);

    let valueAlerts = [];
    if (homeForm && homeForm.played >= 3) {
      const diffH = homeForm.winRatePct - impH;
      if (diffH >= 18) {
        valueAlerts.push(`${homeName || 'Tuan Rumah'} menang ${homeForm.winRatePct}% di 5 laga terakhir, lebih tinggi dari peluang odds (${impH}%).`);
      }
    }
    if (awayForm && awayForm.played >= 3) {
      const diffA = awayForm.winRatePct - impA;
      if (diffA >= 18) {
        valueAlerts.push(`${awayName || 'Tamu'} menang ${awayForm.winRatePct}% di 5 laga terakhir, lebih tinggi dari peluang odds (${impA}%).`);
      }
    }

    const alertHtml = valueAlerts.length > 0
      ? `
        <div class="mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 flex items-start gap-2">
          <i class="fa-solid fa-bolt text-amber-400 text-xs mt-0.5 shrink-0"></i>
          <div class="text-[10.5px] text-amber-200 leading-snug">
            <span class="font-extrabold uppercase tracking-wider text-amber-300 block mb-0.5">Peluang Menarik (Value Alert)</span>
            ${valueAlerts.join(' ')}
          </div>
        </div>
      `
      : '';

    return `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between pb-2 border-b border-white/[0.07]">
          <span class="text-xs font-extrabold text-white flex items-center gap-1.5">
            <i class="fa-solid fa-scale-balanced text-sky-400"></i> Peluang Tersirat dari Odds
          </span>
          <span class="text-[9px] font-bold text-slate-400 bg-white/[0.05] px-2 py-0.5 rounded-md">
            Margin Bandar: ${overround}%
          </span>
        </div>

        <div class="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div class="bg-[#0e121b] p-2 rounded-xl border border-white/[0.06]">
            <div class="text-[9.5px] text-slate-400 font-semibold truncate">${homeName || 'Home'} (${h.toFixed(2)})</div>
            <div class="text-sm font-black text-emerald-400 mt-0.5">${impH}%</div>
            ${homeForm ? `<div class="text-[9px] text-slate-400 mt-0.5">Menang 5L: <span class="text-slate-200 font-bold">${homeForm.winRatePct}%</span></div>` : ''}
          </div>
          <div class="bg-[#0e121b] p-2 rounded-xl border border-white/[0.06]">
            <div class="text-[9.5px] text-slate-400 font-semibold">Seri (${d.toFixed(2)})</div>
            <div class="text-sm font-black text-amber-400 mt-0.5">${impD}%</div>
            <div class="text-[9px] text-slate-500 mt-0.5">Peluang Odds</div>
          </div>
          <div class="bg-[#0e121b] p-2 rounded-xl border border-white/[0.06]">
            <div class="text-[9.5px] text-slate-400 font-semibold truncate">${awayName || 'Away'} (${a.toFixed(2)})</div>
            <div class="text-sm font-black text-sky-400 mt-0.5">${impA}%</div>
            ${awayForm ? `<div class="text-[9px] text-slate-400 mt-0.5">Menang 5L: <span class="text-slate-200 font-bold">${awayForm.winRatePct}%</span></div>` : ''}
          </div>
        </div>
        ${alertHtml}
      </div>
    `;
  }

  // 4. EFISIENSI & TEKANAN SERANGAN (TAB STATISTIK)
  function renderLiveAttackAnalyzer(statsObj, homeName, awayName) {
    const hPoss = Number(statsObj.homePoss) || 50;
    const aPoss = Number(statsObj.awayPoss) || 50;
    const hShots = Number(statsObj.homeShots) || 0;
    const aShots = Number(statsObj.awayShots) || 0;
    const hSot = Number(statsObj.homeSot) || 0;
    const aSot = Number(statsObj.awaySot) || 0;
    const hCor = Number(statsObj.homeCorners) || 0;
    const aCor = Number(statsObj.awayCorners) || 0;

    const hAcc = hShots > 0 ? Math.min(100, Math.round((hSot / hShots) * 100)) : 0;
    const aAcc = aShots > 0 ? Math.min(100, Math.round((aSot / aShots) * 100)) : 0;

    const hIndex = (hPoss * 0.4) + (hSot * 8) + (hCor * 3);
    const aIndex = (aPoss * 0.4) + (aSot * 8) + (aCor * 3);
    const totalIdx = hIndex + aIndex || 1;
    const hDom = Math.round((hIndex / totalIdx) * 100);
    const aDom = 100 - hDom;

    return `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 space-y-3">
        <div class="flex items-center justify-between pb-2 border-b border-white/[0.07]">
          <span class="text-xs font-extrabold text-white flex items-center gap-1.5">
            <i class="fa-solid fa-fire-flame-curved text-amber-400"></i> Tekanan & Akurasi Serangan
          </span>
          <span class="text-[9px] text-slate-400">Statistik Laga</span>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-[11px] font-bold tabular-nums">
            <span class="text-slate-200">${homeName} <span class="text-emerald-400">${hDom}%</span></span>
            <span class="text-[9.5px] text-slate-400 uppercase tracking-wider">Dominasi Serangan</span>
            <span class="text-slate-200"><span class="text-sky-400">${aDom}%</span> ${awayName}</span>
          </div>
          <div class="w-full h-2 bg-[#0e121b] rounded-full overflow-hidden flex gap-[2px] p-[1px] border border-white/[0.06]">
            <div class="bg-emerald-400 h-full rounded-l-full transition-all duration-500" style="width: ${hDom}%"></div>
            <div class="bg-sky-400 h-full rounded-r-full transition-all duration-500" style="width: ${aDom}%"></div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2 pt-1 text-[10.5px] tabular-nums">
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2 flex items-center justify-between">
            <span class="text-slate-400">Akurasi Tembakan</span>
            <span class="font-extrabold text-emerald-400">${hAcc}% <span class="text-[9px] text-slate-500">(${hSot}/${hShots})</span></span>
          </div>
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2 flex items-center justify-between">
            <span class="text-slate-400">Akurasi Tembakan</span>
            <span class="font-extrabold text-sky-400">${aAcc}% <span class="text-[9px] text-slate-500">(${aSot}/${aShots})</span></span>
          </div>
        </div>
      </div>
    `;
  }

  // 5. DISTRIBUSI WAKTU GOL PER 15 MENIT (TAB RINGKASAN)
  function renderGoalTimingChart(goalEvents, homeId, awayId, homeName, awayName) {
    if (!Array.isArray(goalEvents) || goalEvents.length === 0) return '';

    const buckets = [
      { label: "0-15'", h: 0, a: 0 },
      { label: "16-30'", h: 0, a: 0 },
      { label: "31-45+'", h: 0, a: 0 },
      { label: "46-60'", h: 0, a: 0 },
      { label: "61-75'", h: 0, a: 0 },
      { label: "76-90+'", h: 0, a: 0 }
    ];

    goalEvents.forEach(g => {
      const min = Number(g.minute) || 0;
      const period = Number(g.period) || (min <= 45 ? 1 : 2);
      let idx = 0;

      if (period === 1 || min <= 45) {
        if (min <= 15) idx = 0;
        else if (min <= 30) idx = 1;
        else idx = 2;
      } else {
        if (min <= 60) idx = 3;
        else if (min <= 75) idx = 4;
        else idx = 5;
      }

      if (g.isHome) buckets[idx].h++;
      else buckets[idx].a++;
    });

    const maxVal = Math.max(1, ...buckets.map(b => Math.max(b.h, b.a)));

    const barsHtml = buckets.map(b => {
      const hHeight = b.h > 0 ? Math.max(22, Math.round((b.h / maxVal) * 100)) : 8;
      const aHeight = b.a > 0 ? Math.max(22, Math.round((b.a / maxVal) * 100)) : 8;

      return `
        <div class="flex flex-col items-center gap-1.5 flex-1">
          <div class="h-14 w-full flex items-end justify-center gap-1 bg-[#0e121b] rounded-lg p-1.5 border border-white/[0.05]">
            <div class="w-2.5 rounded-t transition-all duration-500 ${b.h > 0 ? 'bg-emerald-400' : 'bg-white/[0.06]'}" style="height: ${hHeight}%" title="${homeName}: ${b.h} gol"></div>
            <div class="w-2.5 rounded-t transition-all duration-500 ${b.a > 0 ? 'bg-sky-400' : 'bg-white/[0.06]'}" style="height: ${aHeight}%" title="${awayName}: ${b.a} gol"></div>
          </div>
          <span class="text-[9px] font-bold text-slate-400 tabular-nums">${b.label}</span>
        </div>
      `;
    }).join('');

    return `
      <div class="mt-4 pt-3.5 border-t border-white/[0.07] space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-extrabold text-slate-200 flex items-center gap-1.5">
            <i class="fa-solid fa-stopwatch text-emerald-400"></i> Distribusi Waktu Gol
          </span>
          <div class="flex items-center gap-2.5 text-[9.5px] font-bold">
            <span class="flex items-center gap-1 text-slate-300"><span class="w-2 h-2 rounded-full bg-emerald-400"></span>${homeName}</span>
            <span class="flex items-center gap-1 text-slate-300"><span class="w-2 h-2 rounded-full bg-sky-400"></span>${awayName}</span>
          </div>
        </div>
        <div class="grid grid-cols-6 gap-1.5">
          ${barsHtml}
        </div>
      </div>
    `;
  }

  return {
    analyzeLast5Matches,
    extractHomeAwaySplit,
    renderFormAndSplitHTML,
    analyzeOddsValue,
    renderLiveAttackAnalyzer,
    renderGoalTimingChart
  };
})();
