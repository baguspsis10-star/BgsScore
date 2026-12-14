// ============================================================
// BGS SCOREHUB - ADVANCED MATCH & ODDS ANALYZER MODULE
// 1. O/U & BTTS 5-Match Form Analyzer
// 2. Home vs Away Split Comparator
// 3. Implied Probability & Value Alert (Odds)
// 4. Live Shot Accuracy & Attack Dominance Index
// 5. 15-Minute Goal Timing Distribution
// ============================================================

const BGSAnalyzer = {
  // ------------------------------------------------------------
  // 1. TREN GOL & STATISTIK 5 LAGA TERAKHIR (O/U & BTTS ANALYZER)
  // ------------------------------------------------------------
  analyzeLast5Matches(matches, teamId, teamName = '') {
    const valid = (matches || []).slice(0, 5);
    const total = valid.length;
    if (total === 0) return null;

    let over15 = 0, over25 = 0, btts = 0;
    let gf = 0, ga = 0, cleanSheets = 0, failedToScore = 0;
    let wins = 0, draws = 0, losses = 0;

    const normTarget = String(teamName || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    valid.forEach(m => {
      let teamScore = 0;
      let oppScore = 0;

      // Support format ESPN event maupun format objek sederhana { homeScore, awayScore, isHome }
      if (m.competitions?.[0]?.competitors) {
        const comps = m.competitions[0].competitors;
        const me = comps.find(c =>
          String(c.team?.id) === String(teamId) ||
          (normTarget && String(c.team?.displayName || '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(normTarget))
        ) || comps[0];
        const opp = comps.find(c => c !== me) || comps[1];

        teamScore = parseInt(me?.score?.value ?? me?.score ?? 0, 10) || 0;
        oppScore = parseInt(opp?.score?.value ?? opp?.score ?? 0, 10) || 0;
      } else {
        const hScore = parseInt(m.homeScore ?? 0, 10) || 0;
        const aScore = parseInt(m.awayScore ?? 0, 10) || 0;
        const isHome = m.isHome !== undefined
          ? m.isHome
          : String(m.homeTeamId) === String(teamId);
        teamScore = isHome ? hScore : aScore;
        oppScore = isHome ? aScore : hScore;
      }

      const matchTotal = teamScore + oppScore;
      if (matchTotal >= 2) over15++;
      if (matchTotal >= 3) over25++;
      if (teamScore > 0 && oppScore > 0) btts++;
      if (oppScore === 0) cleanSheets++;
      if (teamScore === 0) failedToScore++;

      gf += teamScore;
      ga += oppScore;

      if (teamScore > oppScore) wins++;
      else if (teamScore === oppScore) draws++;
      else losses++;
    });

    return {
      count: total,
      wins,
      draws,
      losses,
      winRate: Math.round((wins / total) * 100),
      over15Pct: Math.round((over15 / total) * 100),
      over25Pct: Math.round((over25 / total) * 100),
      bttsPct: Math.round((btts / total) * 100),
      avgGF: (gf / total).toFixed(1),
      avgGA: (ga / total).toFixed(1),
      cleanSheets,
      failedToScore
    };
  },

  renderFormAndSplitHTML(homeStats, awayStats, homeSplit, awaySplit, homeName, awayName) {
    if (!homeStats && !awayStats && !homeSplit && !awaySplit) return '';

    const metricBar = (label, hVal, aVal, suffix = '%') => `
      <div class="py-2 border-b border-white/[0.06] last:border-b-0">
        <div class="flex items-center justify-between text-[11px] font-bold mb-1 tabular-nums">
          <span class="text-emerald-400">${hVal}${suffix}</span>
          <span class="text-slate-400 text-[10px] uppercase tracking-wider font-semibold">${label}</span>
          <span class="text-sky-400">${aVal}${suffix}</span>
        </div>
        <div class="grid grid-cols-2 gap-1.5 h-1.5">
          <div class="bg-[#0e121b] rounded-full overflow-hidden flex justify-end">
            <div class="bg-emerald-500 h-full rounded-full" style="width: ${Math.min(100, Number(hVal) || 0)}%"></div>
          </div>
          <div class="bg-[#0e121b] rounded-full overflow-hidden">
            <div class="bg-sky-400 h-full rounded-full" style="width: ${Math.min(100, Number(aVal) || 0)}%"></div>
          </div>
        </div>
      </div>
    `;

    let html = `<div id="bgs-analyzer-form-box" class="mt-3 space-y-3">`;

    // Card 1: O/U & BTTS 5 Laga Terakhir
    if (homeStats && awayStats) {
      const combOver25 = Math.round((homeStats.over25Pct + awayStats.over25Pct) / 2);
      const combBtts = Math.round((homeStats.bttsPct + awayStats.bttsPct) / 2);

      html += `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5">
          <div class="flex items-center justify-between mb-2.5">
            <span class="text-xs font-extrabold text-slate-100 flex items-center gap-1.5">
              <i class="fa-solid fa-chart-line text-emerald-400"></i> Tren Gol & O/U (5 Laga Terakhir)
            </span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/[0.05] text-slate-300 tabular-nums">
              Gabungan O2.5: <b class="text-emerald-400">${combOver25}%</b> · BTTS: <b class="text-amber-400">${combBtts}%</b>
            </span>
          </div>

          <div class="flex justify-between text-[10px] font-bold text-slate-400 mb-1.5">
            <span class="truncate max-w-[42%] text-emerald-400">${homeName}</span>
            <span class="truncate max-w-[42%] text-sky-400 text-right">${awayName}</span>
          </div>

          ${metricBar('Over 1.5 Gol', homeStats.over15Pct, awayStats.over15Pct)}
          ${metricBar('Over 2.5 Gol', homeStats.over25Pct, awayStats.over25Pct)}
          ${metricBar('BTTS (Kedua Tim Gol)', homeStats.bttsPct, awayStats.bttsPct)}

          <div class="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-white/[0.07] text-center text-[11px] tabular-nums">
            <div class="bg-[#0e121b] rounded-xl p-2">
              <div class="text-slate-400 text-[9.5px] mb-0.5">AVG Gol / Kebobolan</div>
              <div class="font-extrabold">
                <span class="text-emerald-400">${homeStats.avgGF}</span>/<span class="text-rose-400">${homeStats.avgGA}</span>
                <span class="text-slate-600 mx-1">vs</span>
                <span class="text-sky-400">${awayStats.avgGF}</span>/<span class="text-rose-400">${awayStats.avgGA}</span>
              </div>
            </div>
            <div class="bg-[#0e121b] rounded-xl p-2">
              <div class="text-slate-400 text-[9.5px] mb-0.5">Clean Sheet (5 Laga)</div>
              <div class="font-extrabold">
                <span class="text-emerald-400">${homeStats.cleanSheets}x</span>
                <span class="text-slate-600 mx-1">vs</span>
                <span class="text-sky-400">${awayStats.cleanSheets}x</span>
              </div>
            </div>
            <div class="bg-[#0e121b] rounded-xl p-2">
              <div class="text-slate-400 text-[9.5px] mb-0.5">Gagal Cetak Gol</div>
              <div class="font-extrabold">
                <span class="text-amber-300">${homeStats.failedToScore}x</span>
                <span class="text-slate-600 mx-1">vs</span>
                <span class="text-amber-300">${awayStats.failedToScore}x</span>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // Card 2: Home vs Away Split
    if (homeSplit || awaySplit) {
      html += `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5">
          <div class="text-xs font-extrabold text-slate-100 mb-2.5 flex items-center gap-1.5">
            <i class="fa-solid fa-house-flag text-sky-400"></i> Performa Spesifik Kandang vs Tandang
          </div>
          <div class="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
            <div class="bg-[#0e121b] border border-emerald-500/25 rounded-xl p-2.5">
              <div class="text-[10px] font-bold text-emerald-400 uppercase mb-1">🏠 Kandang (${homeName})</div>
              ${homeSplit ? `
                <div class="text-sm font-black text-white">${homeSplit.record}</div>
                <div class="text-[10.5px] text-slate-400 mt-1">
                  Win Rate: <b class="text-emerald-400">${homeSplit.winPct}%</b> · AVG Gol: <b class="text-slate-200">${homeSplit.avgGF}</b>
                </div>
              ` : `<div class="text-[11px] text-slate-500">Data split belum tersedia</div>`}
            </div>
            <div class="bg-[#0e121b] border border-sky-500/25 rounded-xl p-2.5">
              <div class="text-[10px] font-bold text-sky-400 uppercase mb-1">✈️ Tandang (${awayName})</div>
              ${awaySplit ? `
                <div class="text-sm font-black text-white">${awaySplit.record}</div>
                <div class="text-[10.5px] text-slate-400 mt-1">
                  Win Rate: <b class="text-sky-400">${awaySplit.winPct}%</b> · AVG Gol: <b class="text-slate-200">${awaySplit.avgGF}</b>
                </div>
              ` : `<div class="text-[11px] text-slate-500">Data split belum tersedia</div>`}
            </div>
          </div>
        </div>
      `;
    }

    html += `</div>`;
    return html;
  },

  // ------------------------------------------------------------
  // 2. EKSTRAK HOME / AWAY SPLIT DARI KLASEMEN ESPN
  // ------------------------------------------------------------
  extractHomeAwaySplit(standingsData, teamId, isHomeSide = true) {
    if (!standingsData) return null;
    let entries = [];
    if (standingsData.children?.length) {
      standingsData.children.forEach(g => {
        if (g.standings?.entries) entries.push(...g.standings.entries);
      });
    } else if (standingsData.standings?.entries) {
      entries = standingsData.standings.entries;
    } else if (Array.isArray(standingsData)) {
      entries = standingsData;
    }

    const row = entries.find(e => String(e.team?.id) === String(teamId));
    if (!row || !Array.isArray(row.stats)) return null;

    const getStat = (names) => {
      const found = row.stats.find(s => names.includes(s.name) || names.includes(s.type));
      return found ? found.displayValue || found.value : null;
    };

    // ESPN menyediakan summary string seperti "8-2-1" pada stat name "Home" / "Road" atau "home" / "road"
    const summaryStr = isHomeSide
      ? getStat(['Home', 'home', 'homeRecord'])
      : getStat(['Road', 'Away', 'road', 'away', 'awayRecord']);

    if (summaryStr && String(summaryStr).includes('-')) {
      const parts = String(summaryStr).split('-').map(n => parseInt(n, 10) || 0);
      const [w = 0, d = 0, l = 0] = parts;
      const gp = w + d + l;
      const gfRaw = isHomeSide ? getStat(['homePointsFor', 'pointsFor']) : getStat(['awayPointsFor', 'pointsFor']);
      const totalGp = Number(getStat(['gamesPlayed'])) || gp || 1;
      const avgGF = gfRaw !== null ? (Number(gfRaw) / totalGp).toFixed(1) : '-';

      return {
        record: `${w}M - ${d}S - ${l}K`,
        winPct: gp > 0 ? Math.round((w / gp) * 100) : 0,
        avgGF
      };
    }

    return null;
  },

  // ------------------------------------------------------------
  // 3. IMPLIED PROBABILITY & VALUE INDICATOR (TAB ODDS)
  // ------------------------------------------------------------
  analyzeOddsValue(homeOdds, drawOdds, awayOdds, homeForm, awayForm, homeName, awayName) {
    const hO = parseFloat(homeOdds);
    const dO = parseFloat(drawOdds);
    const aO = parseFloat(awayOdds);
    if (!hO || !aO || hO <= 1 || aO <= 1) return '';

    const rawH = (1 / hO) * 100;
    const rawD = dO > 1 ? (1 / dO) * 100 : 0;
    const rawA = (1 / aO) * 100;
    const marginSum = rawH + rawD + rawA;

    // Normalisasi tanpa overround bandar agar adil dibandingkan dengan win rate
    const impH = Math.round((rawH / marginSum) * 100);
    const impD = dO > 1 ? Math.round((rawD / marginSum) * 100) : 0;
    const impA = Math.max(1, 100 - impH - impD);

    let valueAlertHtml = '';
    if (homeForm && awayForm) {
      const hDiff = homeForm.winRate - impH;
      const aDiff = awayForm.winRate - impA;

      if (hDiff >= 18) {
        valueAlertHtml = `
          <div class="mt-2.5 p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-[11px] text-emerald-300 flex items-start gap-2">
            <i class="fa-solid fa-bolt text-amber-400 mt-0.5"></i>
            <div><b>VALUE ALERT (${homeName}):</b> Win rate 5 laga terakhir <b>${homeForm.winRate}%</b>, jauh lebih tinggi dari peluang tersirat odds (<b>${impH}%</b> @ ${hO.toFixed(2)}).</div>
          </div>`;
      } else if (aDiff >= 18) {
        valueAlertHtml = `
          <div class="mt-2.5 p-2.5 rounded-xl bg-sky-500/12 border border-sky-500/35 text-[11px] text-sky-300 flex items-start gap-2">
            <i class="fa-solid fa-bolt text-amber-400 mt-0.5"></i>
            <div><b>VALUE ALERT (${awayName}):</b> Win rate 5 laga terakhir <b>${awayForm.winRate}%</b>, unggul signifikan dibanding peluang tersirat odds (<b>${impA}%</b> @ ${aO.toFixed(2)}).</div>
          </div>`;
      }
    }

    return `
      <div id="bgs-analyzer-odds-box" class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 mb-3">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs font-extrabold text-slate-100 flex items-center gap-1.5">
            <i class="fa-solid fa-scale-balanced text-amber-400"></i> Implied Probability & Value Check
          </span>
          <span class="text-[10px] text-slate-400 tabular-nums">Margin: ${(marginSum - 100).toFixed(1)}%</span>
        </div>

        <div class="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2">
            <div class="text-[10px] text-slate-400">Home (${hO.toFixed(2)})</div>
            <div class="text-sm font-black text-emerald-400">${impH}%</div>
            ${homeForm ? `<div class="text-[9.5px] text-slate-400 mt-0.5">Form 5L: ${homeForm.winRate}%</div>` : ''}
          </div>
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2">
            <div class="text-[10px] text-slate-400">Draw (${dO > 1 ? dO.toFixed(2) : '-'})</div>
            <div class="text-sm font-black text-slate-200">${impD}%</div>
            <div class="text-[9.5px] text-slate-500 mt-0.5">Implied</div>
          </div>
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2">
            <div class="text-[10px] text-slate-400">Away (${aO.toFixed(2)})</div>
            <div class="text-sm font-black text-sky-400">${impA}%</div>
            ${awayForm ? `<div class="text-[9.5px] text-slate-400 mt-0.5">Form 5L: ${awayForm.winRate}%</div>` : ''}
          </div>
        </div>
        ${valueAlertHtml}
      </div>
    `;
  },

  // ------------------------------------------------------------
  // 4. EFISIENSI & TEKANAN SERANGAN (LIVE MATCH ANALYZER)
  // ------------------------------------------------------------
  renderLiveAttackAnalyzer(statsObj, homeName, awayName) {
    if (!statsObj) return '';
    const {
      homePoss = 50, awayPoss = 50,
      homeShots = 0, awayShots = 0,
      homeSot = 0, awaySot = 0,
      homeCorners = 0, awayCorners = 0
    } = statsObj;

    const totalAll = homeShots + awayShots + homeSot + awaySot + homeCorners + awayCorners;
    if (totalAll === 0) return '';

    const homeAcc = homeShots > 0 ? Math.round((homeSot / homeShots) * 100) : 0;
    const awayAcc = awayShots > 0 ? Math.round((awaySot / awayShots) * 100) : 0;

    // Indeks Dominasi Serangan (Bobot: Possession 35%, Shots on Target 45%, Corners 20%)
    const rawHomePressure = (homePoss * 0.35) + (homeSot * 4.5) + (homeCorners * 2.0);
    const rawAwayPressure = (awayPoss * 0.35) + (awaySot * 4.5) + (awayCorners * 2.0);
    const sumPressure = rawHomePressure + rawAwayPressure || 1;

    const homeDomPct = Math.round((rawHomePressure / sumPressure) * 100);
    const awayDomPct = 100 - homeDomPct;

    return `
      <div id="bgs-analyzer-live-box" class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 mb-3">
        <div class="flex items-center justify-between mb-2.5">
          <span class="text-xs font-extrabold text-slate-100 flex items-center gap-1.5">
            <i class="fa-solid fa-fire-flame-curved text-rose-400"></i> Efisiensi & Tekanan Serangan
          </span>
          <span class="text-[10px] font-bold text-slate-400">Attack Index</span>
        </div>

        <!-- Indeks Dominasi Serangan -->
        <div class="mb-3">
          <div class="flex justify-between text-[11px] font-extrabold mb-1 tabular-nums">
            <span class="text-emerald-400">${homeName} ${homeDomPct}%</span>
            <span class="text-[10px] text-slate-400 font-semibold">Dominasi Serangan</span>
            <span class="text-sky-400">${awayDomPct}% ${awayName}</span>
          </div>
          <div class="w-full h-2.5 bg-[#0e121b] rounded-full overflow-hidden flex">
            <div class="bg-emerald-500 h-full transition-all duration-300" style="width: ${homeDomPct}%"></div>
            <div class="bg-sky-400 h-full transition-all duration-300" style="width: ${awayDomPct}%"></div>
          </div>
        </div>

        <!-- Akurasi Tembakan -->
        <div class="grid grid-cols-2 gap-2 text-center tabular-nums">
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2">
            <div class="text-[10px] text-slate-400">Akurasi Tembakan Home</div>
            <div class="text-sm font-black text-emerald-400">${homeAcc}%</div>
            <div class="text-[9.5px] text-slate-500">${homeSot} on target / ${homeShots} shots</div>
          </div>
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2">
            <div class="text-[10px] text-slate-400">Akurasi Tembakan Away</div>
            <div class="text-sm font-black text-sky-400">${awayAcc}%</div>
            <div class="text-[9.5px] text-slate-500">${awaySot} on target / ${awayShots} shots</div>
          </div>
        </div>
      </div>
    `;
  },

  // ------------------------------------------------------------
  // 5. DISTRIBUSI WAKTU GOL (GOAL TIMING 15 MENITAN)
  // ------------------------------------------------------------
  renderGoalTimingChart(goalEvents, homeTeamId, awayTeamId, homeName, awayName) {
    if (!Array.isArray(goalEvents) || goalEvents.length === 0) return '';

    const buckets = [
      { label: "0-15'", min: 0, max: 15, h: 0, a: 0 },
      { label: "16-30'", min: 16, max: 30, h: 0, a: 0 },
      { label: "31-45+'", min: 31, max: 45, h: 0, a: 0 },
      { label: "46-60'", min: 46, max: 60, h: 0, a: 0 },
      { label: "61-75'", min: 61, max: 75, h: 0, a: 0 },
      { label: "76-90+'", min: 76, max: 120, h: 0, a: 0 }
    ];

    goalEvents.forEach(ev => {
      const rawMin = parseInt(String(ev.minute ?? ev.clock?.displayValue ?? '0').replace(/[^0-9]/g, ''), 10);
      if (!rawMin && rawMin !== 0) return;
      const period = Number(ev.period || 1);
      // Pastikan tambahan waktu babak 1 (45+2) masuk ke bucket 31-45+'
      const effectiveMin = (period === 1 && rawMin >= 45) ? 45 : rawMin;
      const slot = buckets.find(b => effectiveMin >= b.min && effectiveMin <= b.max) || buckets[5];

      const isHome = ev.isHome !== undefined
        ? ev.isHome
        : String(ev.teamId ?? ev.team?.id) === String(homeTeamId);

      if (isHome) slot.h++;
      else slot.a++;
    });

    const maxGoal = Math.max(1, ...buckets.map(b => Math.max(b.h, b.a)));

    return `
      <div id="bgs-analyzer-timing-box" class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 mt-3">
        <div class="flex items-center justify-between mb-3">
          <span class="text-xs font-extrabold text-slate-100 flex items-center gap-1.5">
            <i class="fa-regular fa-clock text-emerald-400"></i> Distribusi Waktu Gol (15 Menitan)
          </span>
          <div class="flex items-center gap-2 text-[10px] font-bold">
            <span class="text-emerald-400">● ${homeName}</span>
            <span class="text-sky-400">● ${awayName}</span>
          </div>
        </div>

        <div class="grid grid-cols-6 gap-1.5 items-end h-24 pt-3 px-1 bg-[#0e121b] rounded-xl border border-white/[0.05] tabular-nums">
          ${buckets.map(b => {
            const hPct = b.h > 0 ? Math.max(18, Math.round((b.h / maxGoal) * 100)) : 4;
            const aPct = b.a > 0 ? Math.max(18, Math.round((b.a / maxGoal) * 100)) : 4;
            return `
              <div class="flex flex-col items-center justify-end h-full pb-1.5">
                <div class="flex items-end gap-1 h-14 w-full justify-center">
                  <div class="w-2.5 rounded-t bg-emerald-500 flex items-start justify-center" style="height: ${hPct}%" title="${homeName}: ${b.h} gol">
                    ${b.h > 0 ? `<span class="text-[8px] font-black text-white -mt-3">${b.h}</span>` : ''}
                  </div>
                  <div class="w-2.5 rounded-t bg-sky-400 flex items-start justify-center" style="height: ${aPct}%" title="${awayName}: ${b.a} gol">
                    ${b.a > 0 ? `<span class="text-[8px] font-black text-white -mt-3">${b.a}</span>` : ''}
                  </div>
                </div>
                <span class="text-[9px] font-bold text-slate-400 mt-1.5">${b.label}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }
};
