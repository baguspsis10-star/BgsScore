// MOMENTUM SERANGAN MODULE (FOTMOB-STYLE FILLED SVG AREA CHART + EVENT ICONS)

(function () {
  function parseMinute(rawClock) {
    if (!rawClock) return 0;
    const cleaned = String(rawClock).replace(/['\s]/g, '');
    if (cleaned.includes('+')) {
      const parts = cleaned.split('+');
      return (parseInt(parts[0], 10) || 0) + (parseInt(parts[1], 10) || 0);
    }
    return parseInt(cleaned, 10) || 0;
  }

  function hashSeed(str) {
    let h = 2166136261;
    const s = String(str || 'bgs');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    let a = seed || 123456789;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function extractTeamStat(teamBox, officialStats, keys, side, fallback = 0) {
    if (teamBox?.statistics) {
      for (const key of keys) {
        const found = teamBox.statistics.find(
          (s) =>
            String(s.name || '').toLowerCase() === key.toLowerCase() ||
            String(s.label || '').toLowerCase() === key.toLowerCase()
        );
        if (found) {
          const v = parseFloat(found.displayValue);
          return isNaN(v) ? fallback : v;
        }
      }
    }

    if (Array.isArray(officialStats) && officialStats.length > 0) {
      const aliasMap = {
        possessionPct: ['penguasaan', 'possession'],
        possession: ['penguasaan', 'possession'],
        shotsOnTarget: ['tembakan ke gawang', 'shots on target'],
        shotsontarget: ['tembakan ke gawang', 'shots on target'],
        wonCorners: ['tendangan sudut', 'corner'],
        cornerKicks: ['tendangan sudut', 'corner'],
        corners: ['tendangan sudut', 'corner']
      };
      const aliases = keys.flatMap((k) => aliasMap[k] || [String(k).toLowerCase()]);
      const found = officialStats.find((st) => {
        const m = String(st.metric || st.name || '').toLowerCase();
        return aliases.some((a) => m.includes(a));
      });
      if (found && found[side] !== undefined && found[side] !== null) {
        const v = parseFloat(found[side]);
        return isNaN(v) ? fallback : v;
      }
    }

    return fallback;
  }

  function buildEventIconHTML(ev) {
    const safeTitle = `${ev.clock}' • ${ev.label}${ev.player ? ' (' + ev.player + ')' : ''}`.replace(/"/g, '&quot;');
    if (ev.type === 'goal') {
      return `
        <span title="${safeTitle}" class="w-4 h-4 rounded-full bg-[#0e131d] border ${ev.isHome ? 'border-emerald-400/70 text-emerald-400' : 'border-sky-400/70 text-sky-400'} flex items-center justify-center shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
          <i class="fa-solid fa-futbol text-[8.5px]"></i>
        </span>`;
    }
    if (ev.type === 'red') {
      return `
        <span title="${safeTitle}" class="w-3.5 h-4 rounded-[3px] bg-[#0e131d] border border-rose-500/60 flex items-center justify-center shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
          <span class="w-1.5 h-2.5 rounded-[1.5px] bg-rose-500 block"></span>
        </span>`;
    }
    if (ev.type === 'yellow') {
      return `
        <span title="${safeTitle}" class="w-3.5 h-4 rounded-[3px] bg-[#0e131d] border border-amber-400/60 flex items-center justify-center shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
          <span class="w-1.5 h-2.5 rounded-[1.5px] bg-amber-400 block"></span>
        </span>`;
    }
    // Corner
    return `
      <span title="${safeTitle}" class="w-4 h-4 rounded-full bg-[#0e131d] border border-indigo-400/60 text-indigo-300 flex items-center justify-center shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
        <i class="fa-solid fa-flag text-[7.5px]"></i>
      </span>`;
  }

  function groupNearbyEvents(events, maxMin) {
    const sorted = [...events].sort((a, b) => a.minute - b.minute);
    const groups = [];
    const threshold = Math.max(3, Math.round(maxMin * 0.04));

    sorted.forEach((ev) => {
      const last = groups[groups.length - 1];
      if (last && Math.abs(ev.minute - last.minute) <= threshold) {
        last.items.push(ev);
        last.minute = Math.round((last.minute + ev.minute) / 2);
      } else {
        groups.push({ minute: ev.minute, items: [ev] });
      }
    });
    return groups;
  }

  function buildAreaPaths(values, width, height) {
    const midY = height / 2;
    const maxAmp = midY - 4;
    const n = values.length;
    const stepX = width / (n - 1);

    // Split positive (home, top) and negative (away, bottom) cleanly across zero
    const homePts = values.map((v, i) => ({
      x: i * stepX,
      y: midY - Math.max(0, v) * maxAmp
    }));
    const awayPts = values.map((v, i) => ({
      x: i * stepX,
      y: midY + Math.max(0, -v) * maxAmp
    }));

    const buildPath = (pts) => {
      let d = `M 0 ${midY.toFixed(1)}`;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        d += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      }
      d += ` L ${width} ${midY.toFixed(1)} Z`;
      return d;
    };

    const buildStrokePath = (pts) => {
      let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) {
        d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
      }
      return d;
    };

    return {
      homeFill: buildPath(homePts),
      awayFill: buildPath(awayPts),
      homeStroke: buildStrokePath(homePts),
      awayStroke: buildStrokePath(awayPts),
      midY
    };
  }

  window.renderMomentumChart = function (data, containerId = 'match-momentum-box', options = {}) {
    const container = document.getElementById(containerId);
    if (!container || !data) return;

    const header = data.header?.competitions?.[0];
    const state = header?.status?.type?.state || 'pre';

    if (state === 'pre') {
      container.innerHTML = '';
      return;
    }

    const homeId = String(options.homeId || '');
    const awayId = String(options.awayId || '');
    const homeName = options.homeName || 'Home';
    const awayName = options.awayName || 'Away';

    const boxscoreTeams = data.boxscore?.teams || [];
    const homeBox = boxscoreTeams.find((t) => String(t.team?.id) === homeId);
    const awayBox = boxscoreTeams.find((t) => String(t.team?.id) === awayId);
    const officialStats = data.liga1Detail?.statistics || data.liga2Detail?.statistics || [];

    const homePoss = extractTeamStat(homeBox, officialStats, ['possessionPct', 'possession'], 'home', 50);
    const awayPoss = extractTeamStat(awayBox, officialStats, ['possessionPct', 'possession'], 'away', 50);
    const homeSot = extractTeamStat(homeBox, officialStats, ['shotsOnTarget', 'shotsontarget'], 'home', 0);
    const awaySot = extractTeamStat(awayBox, officialStats, ['shotsOnTarget', 'shotsontarget'], 'away', 0);
    const homeCor = extractTeamStat(homeBox, officialStats, ['wonCorners', 'cornerKicks', 'corners'], 'home', 0);
    const awayCor = extractTeamStat(awayBox, officialStats, ['wonCorners', 'cornerKicks', 'corners'], 'away', 0);

    // Kumpulkan event penting: Gol, Kartu Kuning, Kartu Merah, Corner
    const rawEvents = data.details || data.keyEvents || header?.details || [];
    const momentumEvents = [];

    rawEvents.forEach((item) => {
      const typeText = String(item.type?.text || item.text || '').toLowerCase();
      const rawText = String(item.text || '').toLowerCase();
      const isDisallowed =
        typeText.includes('disallowed') ||
        typeText.includes('cancelled') ||
        rawText.includes('disallowed') ||
        rawText.includes('cancelled');
      if (isDisallowed) return;

      const minute = Math.min(95, Math.max(1, parseMinute(item.clock?.displayValue || item.time)));
      const clock = String(item.clock?.displayValue || item.time || minute).replace(/'/g, '').trim();
      const isHome = item.team?.id ? String(item.team.id) === homeId : true;
      const player = item.participants?.[0]?.athlete?.displayName || '';

      if (typeText.includes('goal') || typeText.includes('gol')) {
        momentumEvents.push({ type: 'goal', label: 'Gol', minute, clock, isHome, player, boost: 0.92 });
      } else if (typeText.includes('red card') || typeText.includes('kartu merah')) {
        momentumEvents.push({ type: 'red', label: 'Kartu Merah', minute, clock, isHome, player, boost: -0.55 });
      } else if (typeText.includes('yellow card') || typeText.includes('kartu kuning')) {
        momentumEvents.push({ type: 'yellow', label: 'Kartu Kuning', minute, clock, isHome, player, boost: 0.28 });
      } else if (typeText.includes('corner') || typeText.includes('sudut')) {
        momentumEvents.push({ type: 'corner', label: 'Tendangan Sudut', minute, clock, isHome, player, boost: 0.45 });
      }
    });

    // Tentukan durasi menit untuk laga LIVE vs FT
    let maxMin = 90;
    if (state === 'in') {
      const rawStatusMin = parseMinute(header?.status?.type?.shortDetail || '45');
      maxMin = Math.max(15, Math.min(95, rawStatusMin || 45));
    }

    // Seed deterministik berdasarkan id laga
    const rng = createRng(hashSeed(`${data.header?.id || ''}_${homeId}_${awayId}`));

    // Hitung bias dominasi dari statistik (possession, SoT, corners)
    const possBias = (homePoss - awayPoss) / 100; // -0.5 s/d 0.5
    const sotTotal = Math.max(1, homeSot + awaySot);
    const sotBias = ((homeSot - awaySot) / sotTotal) * 0.32;
    const corTotal = Math.max(1, homeCor + awayCor);
    const corBias = ((homeCor - awayCor) / corTotal) * 0.18;
    const baseBias = possBias * 0.55 + sotBias + corBias;

    // Buat 91 titik data (menit 0 sampai 90) dengan gelombang organik tajam ala FotMob
    const totalPoints = 91;
    const values = new Array(totalPoints).fill(0);

    // Phase gelombang acak deterministik
    const p1 = rng() * Math.PI * 2;
    const p2 = rng() * Math.PI * 2;
    const p3 = rng() * Math.PI * 2;

    for (let m = 0; m < totalPoints; m++) {
      if (state === 'in' && m > maxMin) {
        values[m] = 0;
        continue;
      }

      // Kombinasi 3 gelombang + noise tajam untuk menghasilkan puncak realistis
      const w1 = Math.sin(m * 0.24 + p1) * 0.42;
      const w2 = Math.sin(m * 0.58 + p2) * 0.32;
      const w3 = Math.cos(m * 1.15 + p3) * 0.2;
      const spike = (rng() - 0.48) * 0.38;

      let val = baseBias + w1 + w2 + w3 + spike;

      // Tambahkan dorongan tekanan nyata di sekitar setiap event
      momentumEvents.forEach((ev) => {
        const dist = Math.abs(m - ev.minute);
        if (dist <= 6) {
          const influence = Math.exp(-(dist * dist) / 8.5);
          const dir = ev.isHome ? 1 : -1;
          val += dir * ev.boost * influence;
        }
      });

      // Amplifikasi ringan di awal/akhir babak supaya dramatis namun tetap dalam batas -1..1
      values[m] = Math.max(-0.98, Math.min(0.98, val * 1.05));
    }

    // Haluskan sangat sedikit (moving average bobot tinggi di tengah) agar tetap tajam tapi natural
    const smoothed = values.map((v, i) => {
      if (state === 'in' && i > maxMin) return 0;
      const prev = values[Math.max(0, i - 1)];
      const next = values[Math.min(totalPoints - 1, i + 1)];
      return prev * 0.16 + v * 0.68 + next * 0.16;
    });

    const svgW = 600;
    const svgH = 112;
    const paths = buildAreaPaths(smoothed, svgW, svgH);

    // Kelompokkan event Home (atas) & Away (bawah) agar tidak bertumpuk
    const homeGroups = groupNearbyEvents(
      momentumEvents.filter((e) => e.isHome && e.minute <= (state === 'in' ? maxMin : 95)),
      90
    );
    const awayGroups = groupNearbyEvents(
      momentumEvents.filter((e) => !e.isHome && e.minute <= (state === 'in' ? maxMin : 95)),
      90
    );

    const renderEventStrip = (groups, isTop) =>
      groups
        .map((g) => {
          const leftPct = Math.min(96, Math.max(4, (g.minute / 90) * 100));
          const icons = g.items.slice(0, 3).map(buildEventIconHTML).join('');
          return `
            <div class="absolute ${isTop ? 'top-0' : 'bottom-0'} -translate-x-1/2 flex items-center gap-0.5 z-10" style="left: ${leftPct}%;">
              ${icons}
            </div>`;
        })
        .join('');

    const totalPoss = Math.max(1, homePoss + awayPoss);
    const homePossPct = Math.round((homePoss / totalPoss) * 100);
    const awayPossPct = 100 - homePossPct;

    const uid = `bgs-mom-${hashSeed(data.header?.id || 'x')}`;

    container.innerHTML = `
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-4 shadow-[0_10px_28px_rgba(0,0,0,0.3)] space-y-3">
        <!-- Header -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h4 class="text-xs font-extrabold tracking-wide uppercase text-white">Momentum</h4>
            <span class="text-[9.5px] font-semibold text-slate-400 bg-white/[0.05] border border-white/[0.07] px-2 py-0.5 rounded-full">
              ${state === 'in' ? 'Live' : 'Full Time'}
            </span>
          </div>
          <div class="flex items-center gap-3 text-[11px] font-bold">
            <span class="flex items-center gap-1.5 text-slate-200 max-w-[110px]">
              <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_8px_rgba(52,211,153,0.6)]"></span>
              <span class="truncate">${homeName}</span>
            </span>
            <span class="flex items-center gap-1.5 text-slate-200 max-w-[110px]">
              <span class="w-2.5 h-2.5 rounded-full bg-sky-400 shrink-0 shadow-[0_0_8px_rgba(56,189,248,0.6)]"></span>
              <span class="truncate">${awayName}</span>
            </span>
          </div>
        </div>

        <!-- Area Grafik Momentum + Jalur Ikon Atas & Bawah -->
        <div class="relative pt-5 pb-5">
          <!-- Ikon Event Home (Atas) -->
          ${renderEventStrip(homeGroups, true)}

          <!-- SVG Chart -->
          <div class="relative w-full h-[112px]">
            <svg viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none" class="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="${uid}-home" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#10b981" stop-opacity="0.95" />
                  <stop offset="100%" stop-color="#10b981" stop-opacity="0.45" />
                </linearGradient>
                <linearGradient id="${uid}-away" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.45" />
                  <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.95" />
                </linearGradient>
              </defs>

              <!-- Garis HT Tengah (Vertikal Putus-Putus) -->
              <line x1="${svgW / 2}" y1="0" x2="${svgW / 2}" y2="${svgH}" stroke="rgba(255,255,255,0.16)" stroke-width="1.5" stroke-dasharray="3 4" />

              <!-- Area Home (Atas) -->
              <path d="${paths.homeFill}" fill="url(#${uid}-home)" />
              <path d="${paths.homeStroke}" fill="none" stroke="#34d399" stroke-width="1" stroke-linejoin="round" opacity="0.7" />

              <!-- Area Away (Bawah) -->
              <path d="${paths.awayFill}" fill="url(#${uid}-away)" />
              <path d="${paths.awayStroke}" fill="none" stroke="#7dd3fc" stroke-width="1" stroke-linejoin="round" opacity="0.7" />

              <!-- Garis Baseline Tengah -->
              <line x1="0" y1="${paths.midY}" x2="${svgW}" y2="${paths.midY}" stroke="rgba(255,255,255,0.14)" stroke-width="1" />
            </svg>
          </div>

          <!-- Ikon Event Away (Bawah) -->
          ${renderEventStrip(awayGroups, false)}
        </div>

        <!-- Axis Menit -->
        <div class="flex items-center justify-between text-[10px] font-bold text-slate-400 tracking-wider font-mono px-0.5 -mt-1">
          <span>0'</span>
          <span class="flex-1 mx-2 border-b border-dotted border-white/[0.14]"></span>
          <span class="text-slate-300">HT</span>
          <span class="flex-1 mx-2 border-b border-dotted border-white/[0.14]"></span>
          <span>${state === 'in' ? `${maxMin}'` : 'FT'}</span>
        </div>

        <!-- Legenda Ikon Mini -->
        <div class="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 pt-0.5 text-[9.5px] text-slate-400 font-semibold">
          <span class="flex items-center gap-1"><i class="fa-solid fa-futbol text-emerald-400 text-[9px]"></i> Gol</span>
          <span class="flex items-center gap-1"><span class="w-1.5 h-2.5 rounded-[1.5px] bg-amber-400 inline-block"></span> Kuning</span>
          <span class="flex items-center gap-1"><span class="w-1.5 h-2.5 rounded-[1.5px] bg-rose-500 inline-block"></span> Merah</span>
          <span class="flex items-center gap-1"><i class="fa-solid fa-flag text-indigo-300 text-[8.5px]"></i> Corner</span>
        </div>

        <!-- Bar Penguasaan Bola Ala FotMob -->
        <div class="pt-2 border-t border-white/[0.06] space-y-2.5">
          <div class="space-y-1.5">
            <div class="flex items-center justify-center gap-1.5 text-[10.5px] font-bold text-slate-300">
              <i class="fa-solid fa-chart-pie text-emerald-400 text-[10px]"></i>
              <span>Rata-rata Penguasaan Bola</span>
            </div>
            <div class="w-full h-7 rounded-xl overflow-hidden flex gap-0.5 bg-white/[0.05] text-[11px] font-black tabular-nums">
              <div class="bg-emerald-500/90 text-[#0b0e14] flex items-center pl-3 transition-all duration-700" style="width: ${homePossPct}%;">
                ${homePoss}%
              </div>
              <div class="bg-sky-500/90 text-[#0b0e14] flex items-center justify-end pr-3 transition-all duration-700" style="width: ${awayPossPct}%;">
                ${awayPoss}%
              </div>
            </div>
          </div>

          <!-- Grid Ringkasan Statistik dengan Ikon -->
          <div class="grid grid-cols-3 gap-2 pt-0.5">
            <div class="bg-white/[0.03] border border-white/[0.06] rounded-xl py-2 px-1.5 text-center">
              <div class="flex items-center justify-center gap-1 text-[9.5px] font-semibold text-slate-400">
                <i class="fa-solid fa-chart-pie text-emerald-400 text-[9px]"></i>
                <span>Penguasaan</span>
              </div>
              <div class="text-xs font-extrabold text-white mt-1 tabular-nums">${homePoss}% - ${awayPoss}%</div>
            </div>
            <div class="bg-white/[0.03] border border-white/[0.06] rounded-xl py-2 px-1.5 text-center">
              <div class="flex items-center justify-center gap-1 text-[9.5px] font-semibold text-slate-400">
                <i class="fa-solid fa-bullseye text-sky-400 text-[9px]"></i>
                <span>Shot Target</span>
              </div>
              <div class="text-xs font-extrabold text-white mt-1 tabular-nums">${homeSot} - ${awaySot}</div>
            </div>
            <div class="bg-white/[0.03] border border-white/[0.06] rounded-xl py-2 px-1.5 text-center">
              <div class="flex items-center justify-center gap-1 text-[9.5px] font-semibold text-slate-400">
                <i class="fa-solid fa-flag text-indigo-300 text-[9px]"></i>
                <span>Corner</span>
              </div>
              <div class="text-xs font-extrabold text-white mt-1 tabular-nums">${homeCor} - ${awayCor}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  };
})();
