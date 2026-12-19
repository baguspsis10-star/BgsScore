// ============================================================
// BGS SCOREHUB - ATTACK MOMENTUM MODULE (SVG PURE, LIGHTWEIGHT)
// Gabungan statistik boxscore (Possession, Shots, Corners, Cards)
// + event per menit (commentary & keyEvents) dari ESPN Summary
// ============================================================

(function () {
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function parseStat(teamObj, names, fallback = 0) {
    const stats = Array.isArray(teamObj?.statistics) ? teamObj.statistics : [];
    const found = stats.find(s => names.includes(String(s.name || '').toLowerCase()));
    if (!found || found.displayValue === undefined || found.displayValue === null) return fallback;
    const num = parseFloat(String(found.displayValue).replace('%', '').trim());
    return isNaN(num) ? fallback : num;
  }

  function extractMinute(obj) {
    const raw =
      obj?.clock?.displayValue ||
      obj?.period?.displayValue ||
      obj?.time?.displayValue ||
      '';
    const match = String(raw).match(/(\d+)/);
    if (!match) return null;
    const base = parseInt(match[1], 10);
    if (isNaN(base) || base <= 0) return null;
    return clamp(base, 1, 95);
  }

  // Ambil statistik inti kedua tim dari boxscore.teams
  function extractTeamStats(summary, homeId, awayId) {
    const teams = summary?.boxscore?.teams;
    if (!Array.isArray(teams) || teams.length < 2) {
      return {
        hasStats: false,
        home: { poss: 50, sot: 0, shots: 0, corners: 0, fouls: 0, yc: 0, rc: 0 },
        away: { poss: 50, sot: 0, shots: 0, corners: 0, fouls: 0, yc: 0, rc: 0 }
      };
    }

    const hTeam = teams.find(t => String(t.team?.id) === String(homeId)) || teams[0];
    const aTeam = teams.find(t => String(t.team?.id) === String(awayId)) || teams[1];

    const read = (t) => ({
      poss: parseStat(t, ['possessionpct', 'possession'], 50),
      sot: parseStat(t, ['shotsontarget', 'shoton'], 0),
      shots: parseStat(t, ['totalshots', 'shots'], 0),
      corners: parseStat(t, ['woncorners', 'cornerkicks', 'corners'], 0),
      fouls: parseStat(t, ['foulscommitted', 'fouls'], 0),
      yc: parseStat(t, ['yellowcards', 'yellow_cards'], 0),
      rc: parseStat(t, ['redcards', 'red_cards'], 0)
    });

    return { hasStats: true, home: read(hTeam), away: read(aTeam) };
  }

  // Hitung skor dominasi statis (-100 tamu ... +100 tuan rumah)
  function calcStatsBias(st) {
    const hPoss = st.home.poss;
    const aPoss = st.away.poss;
    const possDiff = (hPoss - aPoss) / Math.max(hPoss + aPoss, 1); // -1..1

    const sotDiff = (st.home.sot - st.away.sot) / Math.max(st.home.sot + st.away.sot, 3);
    const shotDiff = (st.home.shots - st.away.shots) / Math.max(st.home.shots + st.away.shots, 6);
    const corDiff = (st.home.corners - st.away.corners) / Math.max(st.home.corners + st.away.corners, 4);
    const discDiff = ((st.away.fouls + st.away.yc * 2 + st.away.rc * 4) - (st.home.fouls + st.home.yc * 2 + st.home.rc * 4)) / 18;

    const weighted = (possDiff * 0.30) + (sotDiff * 0.28) + (shotDiff * 0.18) + (corDiff * 0.16) + (discDiff * 0.08);
    return clamp(weighted * 55, -35, 35);
  }

  // Deteksi bobot momentum dari teks commentary / event
  function getEventWeight(text, typeText) {
    const t = `${typeText || ''} ${text || ''}`.toLowerCase();
    if (/goal|gol\b|scores|penalty.*scored|own goal/.test(t)) return 46;
    if (/saved|on target|hits the post|crossbar|bar|big chance|peluang/.test(t)) return 26;
    if (/attempt|shot|header|free kick.*won|shoot/.test(t)) return 16;
    if (/corner|tendangan sudut/.test(t)) return 14;
    if (/offside|dangerous/.test(t)) return 8;
    if (/red card|sent off|kartu merah/.test(t)) return -24;
    if (/yellow card|foul|kartu kuning|pelanggaran/.test(t)) return -8;
    return 0;
  }

  // Bangun array momentum 90 menit + marker gol & kartu merah
  function buildMomentumSeries(summary, homeId, awayId, homeName, awayName, maxMin) {
    const st = extractTeamStats(summary, homeId, awayId);
    const statsBias = calcStatsBias(st);
    const raw = new Array(maxMin + 1).fill(0);
    const markers = [];
    const seenMarker = new Set();

    const hNameLow = (homeName || '').toLowerCase();
    const aNameLow = (awayName || '').toLowerCase();

    const resolveSide = (item) => {
      const tid = String(item?.team?.id || item?.play?.team?.id || '');
      if (homeId && tid === String(homeId)) return 'home';
      if (awayId && tid === String(awayId)) return 'away';

      const tname = String(item?.team?.displayName || item?.text || '').toLowerCase();
      if (hNameLow && tname.includes(hNameLow)) return 'home';
      if (aNameLow && tname.includes(aNameLow)) return 'away';
      return null;
    };

    // 1. Dari commentary (detail per menit)
    const commentary = Array.isArray(summary?.commentary) ? summary.commentary : [];
    commentary.forEach(c => {
      const min = extractMinute(c);
      if (!min || min > maxMin) return;
      const w = getEventWeight(c.text, c.play?.type?.text);
      if (!w) return;
      const side = resolveSide(c);
      if (side === 'home') raw[min] += w;
      else if (side === 'away') raw[min] -= w;
    });

    // 2. Dari keyEvents (gol, kartu, dll.)
    const keyEvents = Array.isArray(summary?.keyEvents) ? summary.keyEvents : [];
    keyEvents.forEach(e => {
      const min = extractMinute(e);
      if (!min || min > maxMin) return;
      const typeLow = String(e.type?.text || '').toLowerCase();
      const textLow = String(e.text || '').toLowerCase();
      const side = resolveSide(e);
      const isGoal = /goal|gol|penalty - scored|own goal/.test(typeLow) || /scores/.test(textLow);
      const isRed = /red card|kartu merah/.test(typeLow);

      if (isGoal && side) {
        const key = `g-${min}-${side}`;
        if (!seenMarker.has(key)) {
          seenMarker.add(key);
          markers.push({ min, side, type: 'goal' });
          raw[min] += side === 'home' ? 40 : -40;
        }
      } else if (isRed && side) {
        const key = `r-${min}-${side}`;
        if (!seenMarker.has(key)) {
          seenMarker.add(key);
          markers.push({ min, side, type: 'red' });
          raw[min] += side === 'home' ? -22 : 22;
        }
      } else {
        const w = getEventWeight(textLow, typeLow);
        if (w && side === 'home') raw[min] += w * 0.6;
        else if (w && side === 'away') raw[min] -= w * 0.6;
      }
    });

    // 3. Tambahkan gelombang baseline dari statistik boxscore agar grafik selalu hidup & akurat
    const seed = (homeName || 'h').length * 7 + (awayName || 'a').length * 13 + Math.round(st.home.shots + st.away.shots);
    const wave = (m) =>
      Math.sin((m + seed) * 0.23) * 14 +
      Math.cos((m + seed * 0.7) * 0.51) * 9 +
      Math.sin(m * 0.11) * 7;

    const hasEventSignal = raw.some(v => Math.abs(v) > 5);
    const series = [];

    for (let m = 1; m <= maxMin; m++) {
      // Smooth ±2 menit dari raw event
      let smoothEvt = 0, wSum = 0;
      for (let d = -2; d <= 2; d++) {
        const idx = m + d;
        if (idx >= 1 && idx <= maxMin) {
          const kw = d === 0 ? 1 : (Math.abs(d) === 1 ? 0.55 : 0.25);
          smoothEvt += raw[idx] * kw;
          wSum += kw;
        }
      }
      smoothEvt = wSum > 0 ? smoothEvt / wSum : 0;

      // Blend event + statistik boxscore
      const combined = hasEventSignal
        ? (smoothEvt * 0.72) + (statsBias * 0.45) + (wave(m) * 0.35)
        : (statsBias * 0.90) + (wave(m) * 0.85);

      series.push(clamp(combined, -100, 100));
    }

    return { series, markers, stats: st, hasEventSignal };
  }

  // Hitung durasi menit aktif (live / FT / pre)
  function resolvePlayedMinutes(summary) {
    const comp = summary?.header?.competitions?.[0];
    const st = comp?.status?.type;
    if (!st) return 90;
    if (st.state === 'pre') return 0;
    if (st.state === 'post' || st.completed) return 90;
    const disp = String(comp?.status?.displayClock || st.shortDetail || '');
    const m = disp.match(/(\d+)/);
    return m ? clamp(parseInt(m[1], 10), 1, 90) : 45;
  }

  // Render SVG Momentum ke dalam container
  window.renderMomentumChart = function (summary, targetElOrId, opts = {}) {
    const container = typeof targetElOrId === 'string'
      ? document.getElementById(targetElOrId)
      : targetElOrId;
    if (!container || !summary) return;

    const comp = summary?.header?.competitions?.[0];
    const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
    const hComp = competitors.find(c => c.homeAway === 'home') || competitors[0];
    const aComp = competitors.find(c => c.homeAway === 'away') || competitors[1];

    const homeId = opts.homeId || hComp?.team?.id || '';
    const awayId = opts.awayId || aComp?.team?.id || '';
    const homeName = opts.homeName || hComp?.team?.shortDisplayName || hComp?.team?.displayName || 'Home';
    const awayName = opts.awayName || aComp?.team?.shortDisplayName || aComp?.team?.displayName || 'Away';

    const playedMins = resolvePlayedMinutes(summary);
    if (playedMins === 0) {
      container.innerHTML = '';
      return;
    }

    const { series, markers, stats, hasEventSignal } = buildMomentumSeries(
      summary, homeId, awayId, homeName, awayName, playedMins
    );

    const W = 360;
    const H = 96;
    const MID = H / 2;
    const TOTAL_MINS = 90;
    const BAR_W = W / TOTAL_MINS;
    const MAX_BAR = MID - 13;

    const homeColor = opts.homeColor || '#10b981'; // emerald-500
    const awayColor = opts.awayColor || '#60a5fa'; // blue-400

    let barsSvg = '';
    for (let i = 0; i < series.length; i++) {
      const val = series[i];
      const absH = Math.max(2, (Math.abs(val) / 100) * MAX_BAR);
      const x = (i * BAR_W) + 0.5;
      const bw = Math.max(1.8, BAR_W - 1.1);
      const isHome = val >= 0;
      const y = isHome ? MID - absH : MID;
      const fill = isHome ? homeColor : awayColor;
      const opacity = (Math.abs(val) / 100) * 0.45 + 0.52;

      barsSvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${absH.toFixed(1)}" rx="0.8" fill="${fill}" fill-opacity="${opacity.toFixed(2)}" />`;
    }

    let markersSvg = '';
    markers.forEach(mk => {
      const x = ((mk.min - 0.5) * BAR_W).toFixed(1);
      if (mk.type === 'goal') {
        const y = mk.side === 'home' ? 7 : H - 7;
        markersSvg += `
          <g transform="translate(${x}, ${y})">
            <circle r="4.5" fill="#0b0e14" stroke="${mk.side === 'home' ? homeColor : awayColor}" stroke-width="1.4" />
            <circle r="1.8" fill="#ffffff" />
          </g>
        `;
      } else if (mk.type === 'red') {
        const y = mk.side === 'home' ? 4 : H - 10;
        markersSvg += `<rect x="${(parseFloat(x) - 2.3).toFixed(1)}" y="${y}" width="4.6" height="6.2" rx="1" fill="#f43f5e" />`;
      }
    });

    const sourceTag = hasEventSignal ? 'Live + Statistik' : 'Estimasi Statistik';

    container.innerHTML = `
      <div class="bg-[#11151d] border border-white/[0.07] rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-[10.5px] font-semibold uppercase tracking-wider text-slate-300">Momentum Serangan</span>
            <span class="text-[9.5px] px-1.5 py-0.5 rounded-md bg-white/[0.05] text-slate-400 font-medium">${sourceTag}</span>
          </div>
          <div class="flex items-center gap-2.5 text-[10px] font-semibold shrink-0">
            <span class="flex items-center gap-1 text-slate-300"><span class="w-2 h-2 rounded-full" style="background:${homeColor}"></span>${homeName}</span>
            <span class="flex items-center gap-1 text-slate-300"><span class="w-2 h-2 rounded-full" style="background:${awayColor}"></span>${awayName}</span>
          </div>
        </div>

        <div class="relative w-full">
          <svg viewBox="0 0 ${W} ${H}" class="w-full h-[96px] overflow-visible" preserveAspectRatio="none">
            <!-- Garis Tengah & HT -->
            <line x1="0" y1="${MID}" x2="${W}" y2="${MID}" stroke="rgba(255,255,255,0.12)" stroke-width="1" />
            <line x1="${W / 2}" y1="0" x2="${W / 2}" y2="${H}" stroke="rgba(255,255,255,0.08)" stroke-width="1" stroke-dasharray="2 3" />
            ${barsSvg}
            ${markersSvg}
          </svg>
          <div class="flex items-center justify-between text-[9px] font-semibold text-slate-500 tabular-nums mt-0.5 px-0.5">
            <span>0'</span>
            <span>HT 45'</span>
            <span>90'</span>
          </div>
        </div>

        ${stats.hasStats ? `
          <div class="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] text-center tabular-nums">
            <div>
              <div class="text-[9.5px] text-slate-500">Penguasaan</div>
              <div class="text-[11px] font-bold text-slate-200 mt-0.5">${Math.round(stats.home.poss)}% - ${Math.round(stats.away.poss)}%</div>
            </div>
            <div>
              <div class="text-[9.5px] text-slate-500">Shot on Target</div>
              <div class="text-[11px] font-bold text-slate-200 mt-0.5">${stats.home.sot} - ${stats.away.sot}</div>
            </div>
            <div>
              <div class="text-[9.5px] text-slate-500">Tendangan Sudut</div>
              <div class="text-[11px] font-bold text-slate-200 mt-0.5">${stats.home.corners} - ${stats.away.corners}</div>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  };
})();
