// ============================================================
// BGS SCOREHUB - REALISTIC MULTI-FACTOR TIPS MODULE v9 (LOCKED SNAPSHOT)
// ============================================================

(function () {
  const MAX_GOALS = 6;
  const LOCKED_TIPS_KEY = 'bgs_locked_tips_v1';
  let currentTipsFilter = 'top';
  let currentTipsData = null;

  // ---------- LOCKED SNAPSHOT STORAGE ----------
  function readLockedTipsStore() {
    try {
      return JSON.parse(localStorage.getItem(LOCKED_TIPS_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  function getLockedTipSnapshot(eventId) {
    if (!eventId) return null;
    const store = readLockedTipsStore();
    return store[String(eventId)] || null;
  }

  function saveLockedTipSnapshot(eventId, tipsData, matchState) {
    if (!eventId || !tipsData) return;
    try {
      const store = readLockedTipsStore();
      const key = String(eventId);
      const existing = store[key];

      // Jangan pernah menimpa snapshot yang sudah terkunci saat pre-match
      if (existing && existing.lockedState === 'pre') return;
      // Jangan menimpa snapshot live/post yang sudah ada (supaya tetap stabil)
      if (existing && matchState !== 'pre') return;

      store[key] = {
        ...tipsData,
        lockedState: matchState || 'pre',
        lockedAt: Date.now()
      };

      // Batasi maksimal 150 laga terakhir agar localStorage tetap ringan
      const keys = Object.keys(store);
      if (keys.length > 150) {
        keys
          .sort((a, b) => (store[a]?.lockedAt || 0) - (store[b]?.lockedAt || 0))
          .slice(0, keys.length - 150)
          .forEach(k => delete store[k]);
      }

      localStorage.setItem(LOCKED_TIPS_KEY, JSON.stringify(store));
    } catch (_) {}
  }

  function getLockedStateLabel(lockedState) {
    if (lockedState === 'pre') return 'Terkunci · Pre-match';
    if (lockedState === 'in') return 'Terkunci · Live';
    if (lockedState === 'post') return 'Terkunci · FT';
    return '';
  }

  // ---------- MATH HELPERS ----------
  function factorial(n) {
    if (n <= 1) return 1;
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
  }

  function poissonPmf(k, lambda) {
    return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function toPct(p) {
    return clamp(p * 100, 0.1, 99.9).toFixed(1) + '%';
  }

  function toFairOdds(p) {
    if (!p || p <= 0.001) return '-';
    return clamp(1 / p, 1.01, 50.0).toFixed(2);
  }

  function getRiskMeta(prob) {
    if (prob >= 0.65) return { label: 'Aman', cls: 'bg-white/[0.06] text-slate-200 border-white/[0.10]' };
    if (prob >= 0.48) return { label: 'Sedang', cls: 'bg-white/[0.04] text-slate-300 border-white/[0.08]' };
    return { label: 'Berisiko', cls: 'bg-white/[0.03] text-slate-400 border-white/[0.07]' };
  }

  function parseScore(val) {
    if (val === null || val === undefined) return NaN;
    if (typeof val === 'number') return val;
    if (typeof val === 'object') {
      const n = parseFloat(val.value ?? val.displayValue);
      return isNaN(n) ? NaN : n;
    }
    const n = parseFloat(String(val).trim());
    return isNaN(n) ? NaN : n;
  }

  function normalizeText(str) {
    return (str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function calcAsianHandicapFair(matrix, line, side = 'home') {
    let winFull = 0, winHalf = 0, push = 0, loseHalf = 0, loseFull = 0;

    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        const p = matrix[h][a];
        const diff = side === 'home' ? (h - a) + line : (a - h) + line;
        if (diff > 0.26) winFull += p;
        else if (Math.abs(diff - 0.25) < 0.02) winHalf += p;
        else if (Math.abs(diff) < 0.02) push += p;
        else if (Math.abs(diff + 0.25) < 0.02) loseHalf += p;
        else loseFull += p;
      }
    }

    const denom = winFull + 0.5 * winHalf;
    const risk = loseFull + 0.5 * loseHalf;
    const fairOdds = denom > 0.001 ? 1 + (risk / denom) : 50;
    const effectiveProb = denom / Math.max(denom + risk, 0.001);

    return {
      prob: effectiveProb,
      fairOdds: clamp(fairOdds, 1.01, 50).toFixed(2),
      pushPct: (push * 100).toFixed(0)
    };
  }

  function calcTotalLine(matrix, line, side = 'total') {
    let over = 0, push = 0, under = 0;
    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        const p = matrix[h][a];
        const val = side === 'home' ? h : side === 'away' ? a : h + a;
        if (val > line) over += p;
        else if (val === line) push += p;
        else under += p;
      }
    }
    const overProb = over / Math.max(over + under, 0.001);
    const underProb = under / Math.max(over + under, 0.001);
    return {
      overProb,
      underProb,
      overOdds: toFairOdds(overProb),
      underOdds: toFairOdds(underProb),
      pushPct: (push * 100).toFixed(0)
    };
  }

  function buildMatrix(lambdaH, lambdaA) {
    const matrix = [];
    let total = 0;
    for (let h = 0; h <= MAX_GOALS; h++) {
      const row = [];
      for (let a = 0; a <= MAX_GOALS; a++) {
        const p = poissonPmf(h, lambdaH) * poissonPmf(a, lambdaA);
        row.push(p);
        total += p;
      }
      matrix.push(row);
    }
    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        matrix[h][a] /= total;
      }
    }
    return matrix;
  }

  // ---------- EVALUASI BENAR / SALAH SAAT FT ----------
  function evaluatePick(pick, hScore, aScore) {
    if (!pick || isNaN(hScore) || isNaN(aScore)) return null;
    const total = hScore + aScore;
    let status = 'LOSE';

    switch (pick.rule) {
      case '1X2_H': status = hScore > aScore ? 'WIN' : 'LOSE'; break;
      case '1X2_A': status = aScore > hScore ? 'WIN' : 'LOSE'; break;
      case 'DC_1X': status = hScore >= aScore ? 'WIN' : 'LOSE'; break;
      case 'DC_X2': status = aScore >= hScore ? 'WIN' : 'LOSE'; break;
      case 'AH_H': {
        const diff = (hScore - aScore) + pick.line;
        if (diff > 0.25) status = 'WIN';
        else if (Math.abs(diff) < 0.01) status = 'PUSH';
        else status = 'LOSE';
        break;
      }
      case 'AH_A': {
        const diff = (aScore - hScore) + pick.line;
        if (diff > 0.25) status = 'WIN';
        else if (Math.abs(diff) < 0.01) status = 'PUSH';
        else status = 'LOSE';
        break;
      }
      case 'OU_OVER':
        if (total > pick.line) status = 'WIN';
        else if (total === pick.line) status = 'PUSH';
        else status = 'LOSE';
        break;
      case 'OU_UNDER':
        if (total < pick.line) status = 'WIN';
        else if (total === pick.line) status = 'PUSH';
        else status = 'LOSE';
        break;
      case 'BTTS_YES': status = (hScore > 0 && aScore > 0) ? 'WIN' : 'LOSE'; break;
      case 'BTTS_NO': status = (hScore === 0 || aScore === 0) ? 'WIN' : 'LOSE'; break;
      case 'T1_OVER': status = hScore > pick.line ? 'WIN' : 'LOSE'; break;
      case 'T2_OVER': status = aScore > pick.line ? 'WIN' : 'LOSE'; break;
      default: return null;
    }

    return status;
  }

  // ---------- ALASAN OTOMATIS ----------
  function buildPickReason(pick, lambdaH, lambdaA, homeName, awayName, hStats, aStats, standingInfo, oddsInfo, usedFactors) {
    const totalXg = lambdaH + lambdaA;
    const gap = Math.abs(lambdaH - lambdaA);
    const rankNote = standingInfo
      ? ` (peringkat #${standingInfo.hRank} vs #${standingInfo.aRank})`
      : '';
    const oddsNote = oddsInfo && oddsInfo.o1 && oddsInfo.o2
      ? `, selaras odds pasar ${oddsInfo.o1.toFixed(2)} vs ${oddsInfo.o2.toFixed(2)}`
      : '';
    const tag = usedFactors ? ` · ${usedFactors}` : '';

    switch (pick.rule) {
      case '1X2_H':
        return `${homeName} lebih diunggulkan${rankNote} dengan proyeksi xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}${oddsNote}${tag}.`;
      case '1X2_A':
        return `${awayName} lebih dominan meski tandang${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${oddsNote}${tag}.`;
      case 'AH_H':
        if (pick.line === 0) return `${homeName} unggul tipis${rankNote} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)})${oddsNote}; line (0) aman jika imbang${tag}.`;
        if (pick.line < 0) return `${homeName} unggul signifikan${rankNote} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}, selisih ${gap.toFixed(2)})${oddsNote}${tag}.`;
        return `Laga cenderung ketat${rankNote} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}); ${homeName} punya kans besar tidak kalah${tag}.`;
      case 'AH_A':
        if (pick.line === 0) return `${awayName} unggul tipis${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${oddsNote}; line (0) aman jika imbang${tag}.`;
        if (pick.line < 0) return `${awayName} dominan${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${oddsNote}, cocok untuk handicap minus${tag}.`;
        return `${awayName} cukup solid untuk mengimbangi tuan rumah${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${tag}.`;
      case 'OU_OVER':
        return `Proyeksi total gol tinggi (${totalXg.toFixed(2)} xG)${rankNote}${hStats && aStats ? `, tren gabungan ${(hStats.scored + aStats.scored).toFixed(1)} gol/laga` : ''}${tag}.`;
      case 'OU_UNDER':
        return `Proyeksi total gol rendah (${totalXg.toFixed(2)} xG)${rankNote}, kedua tim cenderung bermain hati-hati dan rapat${tag}.`;
      case 'BTTS_YES':
        return `Kedua tim sama-sama punya peluang cetak gol (xG ${lambdaH.toFixed(2)} & ${lambdaA.toFixed(2)})${rankNote} dengan lini belakang terbuka${tag}.`;
      case 'BTTS_NO':
        return `Salah satu tim diproyeksikan sulit menembus pertahanan lawan (xG terendah ${Math.min(lambdaH, lambdaA).toFixed(2)})${rankNote}${tag}.`;
      case 'T1_OVER':
        return `${homeName} cukup produktif${rankNote} dengan proyeksi ${lambdaH.toFixed(2)} gol${oddsNote}${tag}.`;
      case 'T2_OVER':
        return `${awayName} cukup tajam${rankNote} dengan proyeksi ${lambdaA.toFixed(2)} gol${oddsNote}${tag}.`;
      case 'DC_1X':
        return `${homeName} lebih aman di kandang${rankNote} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)})${oddsNote}${tag}.`;
      case 'DC_X2':
        return `${awayName} berpeluang mencuri poin${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${oddsNote}${tag}.`;
      default:
        return `Kombinasi peluang terbaik (${toPct(pick.prob)}) dari xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}${rankNote}${tag}.`;
    }
  }

  // ---------- GENERATE ALL MARKETS & 1 BEST PICK ----------
  function calculateAllMarkets(lambdaH, lambdaA, homeName, awayName, sampleInfo, finalResult, hStats, aStats, standingInfo, oddsInfo) {
    const m = buildMatrix(lambdaH, lambdaA);
    const m1H = buildMatrix(lambdaH * 0.44, lambdaA * 0.44);

    let pHome = 0, pDraw = 0, pAway = 0;
    let pBTTS = 0, pOdd = 0;
    let p1H_Home = 0, p1H_Draw = 0, p1H_Away = 0;
    let pHomeO15 = 0, pAwayO15 = 0, pO25BTTS = 0, pU25NoBTTS = 0;
    const scoreList = [];

    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        const p = m[h][a];
        if (h > a) pHome += p;
        else if (h === a) pDraw += p;
        else pAway += p;

        if (h > 0 && a > 0) pBTTS += p;
        if ((h + a) % 2 === 1) pOdd += p;
        if (h > a && h + a > 1.5) pHomeO15 += p;
        if (a > h && h + a > 1.5) pAwayO15 += p;
        if (h + a > 2.5 && h > 0 && a > 0) pO25BTTS += p;
        if (h + a < 2.5 && !(h > 0 && a > 0)) pU25NoBTTS += p;

        scoreList.push({ score: `${h}-${a}`, prob: p });

        const p1 = m1H[h][a];
        if (h > a) p1H_Home += p1;
        else if (h === a) p1H_Draw += p1;
        else p1H_Away += p1;
      }
    }

    const calcEH = (lineH) => {
      let hW = 0, d = 0, aW = 0;
      for (let h = 0; h <= MAX_GOALS; h++) {
        for (let a = 0; a <= MAX_GOALS; a++) {
          const p = m[h][a];
          if (h + lineH > a) hW += p;
          else if (h + lineH === a) d += p;
          else aW += p;
        }
      }
      return { hW, d, aW };
    };

    const topScores = scoreList.sort((a, b) => b.prob - a.prob).slice(0, 5);

    const ahLines = [-1.5, -1.25, -1.0, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5];
    const ahMarkets = ahLines.map(line => {
      const hRes = calcAsianHandicapFair(m, line, 'home');
      const aRes = calcAsianHandicapFair(m, -line, 'away');
      const hLabel = line > 0 ? `+${line}` : `${line}`;
      const aLabel = -line > 0 ? `+${-line}` : `${-line}`;
      return { line, hLabel, aLabel, hRes, aRes };
    });

    const totalLines = [1.5, 2.0, 2.5, 3.0, 3.5].map(l => ({ line: l, ...calcTotalLine(m, l, 'total') }));
    const total1Lines = [0.5, 1.5, 2.5].map(l => ({ line: l, ...calcTotalLine(m, l, 'home') }));
    const total2Lines = [0.5, 1.5, 2.5].map(l => ({ line: l, ...calcTotalLine(m, l, 'away') }));
    const h1TotalLines = [0.5, 1.5].map(l => ({ line: l, ...calcTotalLine(m1H, l, 'total') }));

    const ehMinus1 = calcEH(-1);
    const ehPlus1 = calcEH(1);

    const ahH0 = calcAsianHandicapFair(m, 0, 'home');
    const ahA0 = calcAsianHandicapFair(m, 0, 'away');
    const ahHMinus1 = calcAsianHandicapFair(m, -1, 'home');
    const ahAMinus1 = calcAsianHandicapFair(m, -1, 'away');
    const ahHPlus05 = calcAsianHandicapFair(m, 0.5, 'home');
    const ahAPlus05 = calcAsianHandicapFair(m, 0.5, 'away');

    const totalXg = lambdaH + lambdaA;
    const gapXg = lambdaH - lambdaA;

    const candidates = [
      { market: '1X2', pick: `${homeName} Menang (1)`, prob: pHome, rule: '1X2_H', bonus: gapXg >= 0.65 ? 0.10 : 0 },
      { market: '1X2', pick: `${awayName} Menang (2)`, prob: pAway, rule: '1X2_A', bonus: gapXg <= -0.65 ? 0.10 : 0 },
      { market: 'Handicap', pick: `Handicap 1 (0) — ${homeName}`, prob: ahH0.prob, rule: 'AH_H', line: 0, bonus: (gapXg >= 0.18 && gapXg < 0.70) ? 0.14 : 0 },
      { market: 'Handicap', pick: `Handicap 2 (0) — ${awayName}`, prob: ahA0.prob, rule: 'AH_A', line: 0, bonus: (gapXg <= -0.18 && gapXg > -0.70) ? 0.14 : 0 },
      { market: 'Handicap', pick: `Handicap 1 (-1) — ${homeName}`, prob: ahHMinus1.prob, rule: 'AH_H', line: -1, bonus: gapXg >= 1.10 ? 0.13 : -0.05 },
      { market: 'Handicap', pick: `Handicap 2 (-1) — ${awayName}`, prob: ahAMinus1.prob, rule: 'AH_A', line: -1, bonus: gapXg <= -1.10 ? 0.13 : -0.05 },
      { market: 'Double Chance', pick: `1X (${homeName} / Seri)`, prob: pHome + pDraw, rule: 'DC_1X', bonus: (gapXg >= -0.05 && gapXg < 0.45) ? 0.04 : -0.08 },
      { market: 'Double Chance', pick: `X2 (Seri / ${awayName})`, prob: pDraw + pAway, rule: 'DC_X2', bonus: (gapXg <= 0.05 && gapXg > -0.45) ? 0.04 : -0.08 },
      { market: 'Total Gol', pick: 'Over 2.5 Gol', prob: totalLines[2].overProb, rule: 'OU_OVER', line: 2.5, bonus: totalXg >= 2.8 ? 0.15 : 0 },
      { market: 'Total Gol', pick: 'Under 2.5 Gol', prob: totalLines[2].underProb, rule: 'OU_UNDER', line: 2.5, bonus: totalXg <= 2.2 ? 0.15 : 0 },
      { market: 'Total Gol', pick: 'Over 3.0 Gol', prob: totalLines[3].overProb, rule: 'OU_OVER', line: 3.0, bonus: totalXg >= 3.35 ? 0.16 : -0.04 },
      { market: 'Total Gol', pick: 'Under 2.0 Gol', prob: totalLines[1].underProb, rule: 'OU_UNDER', line: 2.0, bonus: totalXg <= 1.85 ? 0.14 : -0.04 },
      { market: 'BTTS', pick: 'BTTS - Yes (Kedua Tim Gol)', prob: pBTTS, rule: 'BTTS_YES', bonus: (lambdaH >= 1.25 && lambdaA >= 1.2) ? 0.14 : -0.03 },
      { market: 'BTTS', pick: 'BTTS - No', prob: 1 - pBTTS, rule: 'BTTS_NO', bonus: (lambdaH < 0.9 || lambdaA < 0.85) ? 0.11 : -0.03 },
      { market: 'Total 1', pick: `${homeName} Over 1.5 Gol`, prob: total1Lines[1].overProb, rule: 'T1_OVER', line: 1.5, bonus: lambdaH >= 1.85 ? 0.12 : -0.02 },
      { market: 'Total 2', pick: `${awayName} Over 1.5 Gol`, prob: total2Lines[1].overProb, rule: 'T2_OVER', line: 1.5, bonus: lambdaA >= 1.75 ? 0.12 : -0.02 },
      { market: 'Asian Handicap', pick: `AH ${homeName} +0.5`, prob: ahHPlus05.prob, rule: 'AH_H', line: 0.5, bonus: -0.06 },
      { market: 'Asian Handicap', pick: `AH ${awayName} +0.5`, prob: ahAPlus05.prob, rule: 'AH_A', line: 0.5, bonus: -0.06 }
    ];

    const scoredCandidates = candidates
      .filter(c => c.prob >= 0.48 && c.prob <= 0.78)
      .map(c => {
        const distFromIdeal = Math.abs(c.prob - 0.61);
        const score = (0.30 - distFromIdeal) + (c.bonus || 0);
        return { ...c, score };
      })
      .sort((a, b) => b.score - a.score);

    const bestPick = scoredCandidates[0] || {
      market: 'Total Gol',
      pick: totalXg >= 2.5 ? 'Over 2.5 Gol' : 'Under 2.5 Gol',
      prob: totalXg >= 2.5 ? totalLines[2].overProb : totalLines[2].underProb,
      rule: totalXg >= 2.5 ? 'OU_OVER' : 'OU_UNDER',
      line: 2.5
    };

    const bestPickReason = buildPickReason(bestPick, lambdaH, lambdaA, homeName, awayName, hStats, aStats, standingInfo, oddsInfo, sampleInfo);

    let bestPickStatus = null;
    if (finalResult && finalResult.isFinished) {
      bestPickStatus = evaluatePick(bestPick, finalResult.homeScore, finalResult.awayScore);
    }

    const otherPicks = scoredCandidates
      .filter(c => c.market !== bestPick.market)
      .slice(0, 2);

    return {
      lambdaH, lambdaA, homeName, awayName, sampleInfo, finalResult, standingInfo, oddsInfo,
      bestPick, bestPickReason, bestPickStatus, otherPicks,
      oneXtwo: { pHome, pDraw, pAway },
      dc: { p1X: pHome + pDraw, pX2: pDraw + pAway, p12: pHome + pAway },
      ehMinus1, ehPlus1,
      ahMarkets,
      totalLines, total1Lines, total2Lines,
      btts: { yes: pBTTS, no: 1 - pBTTS },
      combos: [
        { label: '1 & Over 1.5', prob: pHomeO15 },
        { label: '2 & Over 1.5', prob: pAwayO15 },
        { label: 'Over 2.5 & BTTS', prob: pO25BTTS },
        { label: 'Under 2.5 & No BTTS', prob: pU25NoBTTS }
      ],
      firstHalf: { pHome: p1H_Home, pDraw: p1H_Draw, pAway: p1H_Away, totals: h1TotalLines },
      oddEven: { odd: pOdd, even: 1 - pOdd },
      topScores
    };
  }

  // ---------- 1. EXTRACT FORM 5 LAGA TERAKHIR (WITH OUTLIER DAMPENING) ----------
  function extractWeightedFromLastFive(lastFiveEntry, teamId) {
    if (!lastFiveEntry || !Array.isArray(lastFiveEntry.events)) return null;
    let scoredSum = 0, concededSum = 0, weightSum = 0, count = 0;

    const events = lastFiveEntry.events.slice(0, 5);
    events.forEach((evt, idx) => {
      let myScore = NaN, oppScore = NaN;
      const comps = evt.competitions?.[0]?.competitors || evt.competitors || [];
      if (comps.length === 2) {
        const me = comps.find(c => String(c.team?.id ?? c.id) === String(teamId));
        const opp = comps.find(c => String(c.team?.id ?? c.id) !== String(teamId));
        if (me && opp) {
          myScore = parseScore(me.score);
          oppScore = parseScore(opp.score);
        }
      } else if (evt.score && typeof evt.score === 'string' && evt.score.includes('-')) {
        const parts = evt.score.split('-').map(s => parseInt(s.trim(), 10));
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
          const isHome = evt.atVs !== '@';
          myScore = isHome ? parts[0] : parts[1];
          oppScore = isHome ? parts[1] : parts[0];
        }
      }

      if (!isNaN(myScore) && !isNaN(oppScore)) {
        const dampMy = myScore > 3 ? 3 + (myScore - 3) * 0.35 : myScore;
        const dampOpp = oppScore > 3 ? 3 + (oppScore - 3) * 0.35 : oppScore;
        const w = Math.max(1.0, 1.6 - idx * 0.15);
        scoredSum += dampMy * w;
        concededSum += dampOpp * w;
        weightSum += w;
        count++;
      }
    });

    if (weightSum === 0) return null;
    return { scored: scoredSum / weightSum, conceded: concededSum / weightSum, sample: count };
  }

  // ---------- 2. EXTRACT H2H ----------
  function extractH2HGoals(summary, homeId, awayId) {
    const games = summary?.headToHeadGames?.[0]?.events;
    if (!Array.isArray(games) || games.length === 0) return null;
    let hTotal = 0, aTotal = 0, count = 0;

    for (const g of games.slice(0, 5)) {
      const comps = g.competitions?.[0]?.competitors || g.competitors || [];
      if (comps.length !== 2) continue;
      const h = comps.find(c => String(c.team?.id ?? c.id) === String(homeId));
      const a = comps.find(c => String(c.team?.id ?? c.id) === String(awayId));
      const hs = parseScore(h?.score);
      const as = parseScore(a?.score);
      if (!isNaN(hs) && !isNaN(as)) {
        hTotal += hs;
        aTotal += as;
        count++;
      }
    }

    if (count === 0) return null;
    return { hAvg: hTotal / count, aAvg: aTotal / count, count };
  }

  // ---------- 3. EXTRACT ODDS ASLI (API PICKCENTER -> OPENING ODDS CACHE -> DOM) ----------
  function mlToDecimal(ml) {
    const n = parseFloat(ml);
    if (isNaN(n) || n === 0) return NaN;
    return n < 0 ? 1 + (100 / (-n)) : 1 + (n / 100);
  }

  function extractRealOdds(summary, eventId) {
    let o1 = NaN, oX = NaN, o2 = NaN, ou = NaN;

    // A. Dari ESPN summary.pickcenter
    const pc = summary?.pickcenter?.[0];
    if (pc) {
      ou = parseFloat(pc.overUnder);
      o1 = mlToDecimal(pc.homeTeamOdds?.moneyLine);
      o2 = mlToDecimal(pc.awayTeamOdds?.moneyLine);
      oX = mlToDecimal(pc.drawOdds?.moneyLine);
    }

    // B. Gunakan OPENING odds tersimpan dari odds.js (bukan odds live yang sudah berubah)
    if ((isNaN(o1) || isNaN(o2)) && eventId) {
      try {
        const hist = JSON.parse(localStorage.getItem('bgs_odds_history') || '{}');
        const opening = hist[String(eventId)]?.opening;
        if (opening) {
          o1 = parseFloat(opening.home);
          oX = parseFloat(opening.draw);
          o2 = parseFloat(opening.away);
        }
      } catch (_) {}
    }

    // C. Fallback terakhir: DOM tab Odds (#mcontent-odds)
    if (isNaN(o1) || isNaN(o2)) {
      const oddsEl = document.getElementById('mcontent-odds');
      if (oddsEl) {
        const text = oddsEl.textContent || '';
        const nums = (text.match(/\b\d+\.\d{2}\b/g) || [])
          .map(v => parseFloat(v))
          .filter(v => v >= 1.05 && v <= 25.0);
        if (nums.length >= 3) {
          o1 = nums[0];
          oX = nums[1];
          o2 = nums[2];
        }
      }
    }

    if (isNaN(o1) || isNaN(o2)) return null;

    const inv1 = 1 / o1;
    const invX = (!isNaN(oX) && oX > 1.01) ? 1 / oX : 0.25;
    const inv2 = 1 / o2;
    const sum = inv1 + invX + inv2;
    const p1 = inv1 / sum;
    const pX = invX / sum;
    const p2 = inv2 / sum;

    const baseTotal = (!isNaN(ou) && ou > 1.2 && ou < 5.0) ? ou : 2.60;
    const shareH = clamp((p1 + 0.5 * pX), 0.18, 0.82);

    return {
      o1, oX, o2, p1, pX, p2,
      ou: !isNaN(ou) ? ou : null,
      lambdaH: clamp(baseTotal * shareH, 0.35, 3.6),
      lambdaA: clamp(baseTotal * (1 - shareH), 0.25, 3.4),
      label: `Odds ${o1.toFixed(2)}/${o2.toFixed(2)}`
    };
  }

  // ---------- 4. FETCH KLASEMEN (PERINGKAT, POIN, GF/GA SEMUSIM) ----------
  async function fetchStandingsData(leagueId, homeId, awayId, homeName, awayName) {
    if (!leagueId) return null;
    try {
      const res = await fetch(`https://site.api.espn.com/apis/v2/sports/soccer/${leagueId}/standings`);
      if (!res.ok) return null;
      const data = await res.json();

      const entries = [];
      const walk = (node) => {
        if (!node) return;
        if (Array.isArray(node.standings?.entries)) entries.push(...node.standings.entries);
        if (Array.isArray(node.children)) node.children.forEach(walk);
      };
      walk(data);
      if (entries.length === 0) return null;

      const parseEntry = (e) => {
        const getStat = (names) => {
          const s = (e.stats || []).find(st => names.includes(st.name));
          return s ? parseFloat(s.value) : NaN;
        };
        const mp = getStat(['gamesPlayed']);
        const pts = getStat(['points']);
        const gf = getStat(['pointsFor', 'goalsFor']);
        const ga = getStat(['pointsAgainst', 'goalsAgainst']);
        const rank = getStat(['rank']);
        return {
          id: String(e.team?.id || ''),
          name: e.team?.shortDisplayName || e.team?.displayName || '',
          rank: !isNaN(rank) ? rank : NaN,
          mp: !isNaN(mp) && mp > 0 ? mp : 1,
          pts: !isNaN(pts) ? pts : 0,
          gfAvg: !isNaN(gf) && mp > 0 ? gf / mp : NaN,
          gaAvg: !isNaN(ga) && mp > 0 ? ga / mp : NaN,
          ppg: !isNaN(pts) && mp > 0 ? pts / mp : 1.0
        };
      };

      const parsed = entries.map((e, i) => {
        const obj = parseEntry(e);
        if (isNaN(obj.rank)) obj.rank = i + 1;
        return obj;
      });

      const hKey = normalizeText(homeName);
      const aKey = normalizeText(awayName);

      const findTeam = (id, key) =>
        parsed.find(t => id && t.id === String(id)) ||
        parsed.find(t => key && (normalizeText(t.name).includes(key) || key.includes(normalizeText(t.name))));

      const h = findTeam(homeId, hKey);
      const a = findTeam(awayId, aKey);
      if (!h || !a || isNaN(h.gfAvg) || isNaN(a.gfAvg)) return null;

      return {
        hRank: h.rank,
        aRank: a.rank,
        hPts: h.pts,
        aPts: a.pts,
        hPpg: h.ppg,
        aPpg: a.ppg,
        lambdaH: clamp(((h.gfAvg + a.gaAvg) / 2) * 1.08, 0.35, 3.6),
        lambdaA: clamp(((a.gfAvg + h.gaAvg) / 2) * 0.94, 0.25, 3.4),
        label: `Peringkat #${h.rank}v#${a.rank}`
      };
    } catch (_) {
      return null;
    }
  }

  function extractScoreFromHeaderDOM() {
    const headerEl = document.getElementById('modal-score-header');
    if (!headerEl) return { isFinished: false, homeScore: NaN, awayScore: NaN };
    const text = headerEl.textContent || '';
    const isFinished = /\b(FT|AET|PEN|Selesai|Full Time)\b/i.test(text);
    const scoreMatch = text.match(/\b(\d+)\s*[-–:]\s*(\d+)\b/);
    if (isFinished && scoreMatch) {
      return {
        isFinished: true,
        homeScore: parseInt(scoreMatch[1], 10),
        awayScore: parseInt(scoreMatch[2], 10)
      };
    }
    return { isFinished: false, homeScore: NaN, awayScore: NaN };
  }

  function extractFinalScore(summary, ctx) {
    const hComp = summary?.header?.competitions?.[0];
    if (hComp) {
      const st = hComp.status?.type;
      const isFinished = st?.completed === true || st?.state === 'post';
      if (isFinished && Array.isArray(hComp.competitors) && hComp.competitors.length === 2) {
        const home = hComp.competitors.find(c => c.homeAway === 'home');
        const away = hComp.competitors.find(c => c.homeAway === 'away');
        const hs = parseScore(home?.score);
        const as = parseScore(away?.score);
        if (!isNaN(hs) && !isNaN(as)) {
          return { isFinished: true, homeScore: hs, awayScore: as };
        }
      }
    }

    if (ctx.isFinished && !isNaN(ctx.homeScore) && !isNaN(ctx.awayScore)) {
      return { isFinished: true, homeScore: ctx.homeScore, awayScore: ctx.awayScore };
    }

    return extractScoreFromHeaderDOM();
  }

  function resolveMatchState(summary, ctx) {
    const st = summary?.header?.competitions?.[0]?.status?.type;
    if (st?.state === 'pre' || st?.state === 'in' || st?.state === 'post') {
      return st.state;
    }
    if (ctx.matchState) return ctx.matchState;
    if (ctx.isFinished) return 'post';
    return 'pre';
  }

  async function fetchMatchSummary(leagueId, eventId) {
    if (!eventId) return null;
    const lId = leagueId || 'eng.1';
    try {
      const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lId}/summary?event=${eventId}`);
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  async function fetchTeamGoalStats(leagueId, teamId, excludeEventId) {
    if (!teamId) return null;
    const tryLeagues = Array.from(new Set([
      leagueId,
      'all',
      'uefa.europa.conf', 'uefa.champions', 'uefa.europa',
      'eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'ned.1', 'idn.1'
    ].filter(Boolean)));

    for (const lId of tryLeagues.slice(0, 5)) {
      try {
        const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lId}/teams/${teamId}/schedule`);
        if (!res.ok) continue;
        const data = await res.json();
        const finished = (data.events || [])
          .filter(e => {
            if (excludeEventId && String(e.id) === String(excludeEventId)) return false;
            const st = e.status?.type || e.competitions?.[0]?.status?.type;
            return (st?.completed === true || st?.state === 'post') && e.competitions?.[0]?.competitors?.length === 2;
          })
          .sort((a, b) => new Date(b.date) - new Date(a.date))
          .slice(0, 5);

        if (finished.length === 0) continue;

        let scoredSum = 0, concededSum = 0, weightSum = 0, count = 0;
        finished.forEach((evt, idx) => {
          const comps = evt.competitions[0].competitors;
          const me = comps.find(c => String(c.team?.id) === String(teamId));
          const opp = comps.find(c => String(c.team?.id) !== String(teamId));
          if (!me || !opp) return;
          const myScore = parseScore(me.score);
          const oppScore = parseScore(opp.score);
          if (!isNaN(myScore) && !isNaN(oppScore)) {
            const dampMy = myScore > 3 ? 3 + (myScore - 3) * 0.35 : myScore;
            const dampOpp = oppScore > 3 ? 3 + (oppScore - 3) * 0.35 : oppScore;
            const w = Math.max(1.0, 1.6 - idx * 0.15);
            scoredSum += dampMy * w;
            concededSum += dampOpp * w;
            weightSum += w;
            count++;
          }
        });

        if (weightSum > 0) {
          return { scored: scoredSum / weightSum, conceded: concededSum / weightSum, sample: count };
        }
      } catch (_) {}
    }

    return null;
  }

  function extractTeamNamesFromHeader() {
    const headerEl = document.getElementById('modal-score-header');
    if (!headerEl) return { homeName: 'Tuan Rumah', awayName: 'Tamu' };

    const clone = headerEl.cloneNode(true);
    clone.querySelectorAll('button, svg, i').forEach(el => el.remove());

    const banned = /^(vs|ft|ht|aet|pen|live|poster|apungkan|skor|wib|wita|wit|sen|sel|rab|kam|jum|sab|min|jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des|\d+|\d+[:.\-]\d+)$/i;

    const candidates = Array.from(clone.querySelectorAll('h2, h3, h4, p, span, div'))
      .filter(el => el.children.length === 0)
      .map(el => el.textContent.trim().replace(/\s+/g, ' '))
      .filter(t => {
        if (t.length < 2 || t.length > 32) return false;
        if (banned.test(t)) return false;
        if (t.includes("'") || t.includes('’')) return false;
        if (/\b\d+\s*'\b|\(\s*p\s*\)|og/i.test(t)) return false;
        if (/^(sen|sel|rab|kam|jum|sab|min),/i.test(t)) return false;
        if (/^\d{1,2}[.:]\d{2}$/.test(t)) return false;
        if (/des\s*•|jan\s*•|feb\s*•|mar\s*•|apr\s*•|mei\s*•|jun\s*•|jul\s*•|agu\s*•|sep\s*•|okt\s*•|nov\s*•/i.test(t)) return false;
        return true;
      });

    if (candidates.length >= 2) {
      return {
        homeName: candidates[0],
        awayName: candidates[1]
      };
    }

    return { homeName: 'Tuan Rumah', awayName: 'Tamu' };
  }

  function getActiveMatchContext() {
    const { homeName, awayName } = extractTeamNamesFromHeader();
    const hKey = normalizeText(homeName);
    const aKey = normalizeText(awayName);

    const openModalId = (typeof currentOpenModal !== 'undefined' && currentOpenModal?.eventId)
      ? String(currentOpenModal.eventId)
      : '';

    if (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents)) {
      const activeId = openModalId || window.currentEventId || window.activeEventId || '';
      let found = activeId ? cachedEvents.find(e => String(e.id) === String(activeId)) : null;

      if (!found) {
        found = cachedEvents.find(evt => {
          const comps = evt.competitions?.[0]?.competitors || [];
          const h = comps.find(c => c.homeAway === 'home');
          const a = comps.find(c => c.homeAway === 'away');
          if (!h || !a) return false;

          const eh1 = normalizeText(h.team?.displayName);
          const eh2 = normalizeText(h.team?.shortDisplayName);
          const ea1 = normalizeText(a.team?.displayName);
          const ea2 = normalizeText(a.team?.shortDisplayName);

          const homeMatch = hKey && ((eh1 && (eh1.includes(hKey) || hKey.includes(eh1))) || (eh2 && (eh2.includes(hKey) || hKey.includes(eh2))));
          const awayMatch = aKey && ((ea1 && (ea1.includes(aKey) || aKey.includes(ea1))) || (ea2 && (ea2.includes(aKey) || aKey.includes(ea2))));

          return homeMatch && awayMatch;
        });
      }

      if (found) {
        const comp = found.competitions[0];
        const h = comp.competitors.find(c => c.homeAway === 'home');
        const a = comp.competitors.find(c => c.homeAway === 'away');
        const st = found.status?.type || comp.status?.type;
        const isFinished = st?.completed === true || st?.state === 'post';

        return {
          eventId: found.id || openModalId || '',
          leagueId: found.leagueId || found.league?.slug || 'eng.1',
          homeId: h?.team?.id || '',
          awayId: a?.team?.id || '',
          homeName: h?.team?.shortDisplayName || h?.team?.displayName || homeName,
          awayName: a?.team?.shortDisplayName || a?.team?.displayName || awayName,
          matchState: st?.state || (isFinished ? 'post' : 'pre'),
          isFinished,
          homeScore: parseScore(h?.score),
          awayScore: parseScore(a?.score)
        };
      }
    }

    const domScore = extractScoreFromHeaderDOM();
    return {
      eventId: openModalId || window.currentEventId || '',
      leagueId: (typeof currentOpenModal !== 'undefined' && currentOpenModal?.leagueId) || window.currentLeagueId || 'eng.1',
      homeId: '',
      awayId: '',
      homeName,
      awayName,
      matchState: domScore.isFinished ? 'post' : '',
      isFinished: domScore.isFinished,
      homeScore: domScore.homeScore,
      awayScore: domScore.awayScore
    };
  }

  // ---------- MODERN MINIMAL UI BUILDERS ----------
  function marketRow(label, prob, odds, extra = '') {
    return `
      <div class="flex items-center justify-between py-2.5 px-3 border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.02] transition">
        <div class="min-w-0 pr-3">
          <div class="text-[12px] font-medium text-slate-200 truncate">${label}</div>
          ${extra ? `<div class="text-[10px] text-slate-500 mt-0.5">${extra}</div>` : ''}
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <span class="text-[11px] font-medium text-slate-500 tabular-nums">${toPct(prob)}</span>
          <span class="min-w-[46px] text-center px-2 py-1 rounded-lg bg-white/[0.05] border border-white/[0.07] text-[11.5px] font-bold text-slate-100 tabular-nums">${odds}</span>
        </div>
      </div>
    `;
  }

  function renderResultBadge(status) {
    if (!status) return '';
    if (status === 'WIN') {
      return `<span class="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-emerald-300 text-[10px] font-bold tracking-wide flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>BENAR</span>`;
    }
    if (status === 'LOSE') {
      return `<span class="px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-400/25 text-rose-300 text-[10px] font-bold tracking-wide flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>SALAH</span>`;
    }
    return `<span class="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.12] text-slate-200 text-[10px] font-bold tracking-wide">SERI (PUSH)</span>`;
  }

  function renderFilterPills() {
    const filters = [
      { id: 'top', label: 'Top Tips' },
      { id: 'main', label: '1X2 & DC' },
      { id: 'ah', label: 'Handicap' },
      { id: 'totals', label: 'Total Gol' },
      { id: 'btts', label: 'BTTS & Combo' },
      { id: 'half', label: '1H & Skor' }
    ];
    return `
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        ${filters.map(f => `
          <button onclick="window.setTipsFilter('${f.id}')" class="px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition border ${
            currentTipsFilter === f.id
              ? 'bg-slate-100 text-[#0b0e14] border-slate-100'
              : 'bg-[#11151d] text-slate-400 border-white/[0.07] hover:text-slate-100'
          }">${f.label}</button>
        `).join('')}
      </div>
    `;
  }

  function renderSplitGrid(leftLabel, leftOdds, leftProb, rightLabel, rightOdds, rightProb) {
    return `
      <div class="grid grid-cols-2 gap-1.5">
        <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0c0f15] border border-white/[0.05]">
          <span class="text-[11px] font-medium text-slate-300">${leftLabel}</span>
          <div class="flex items-center gap-1.5 tabular-nums">
            ${leftProb !== undefined ? `<span class="text-[9.5px] text-slate-500">${toPct(leftProb)}</span>` : ''}
            <span class="text-[11.5px] font-bold text-white">${leftOdds}</span>
          </div>
        </div>
        <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0c0f15] border border-white/[0.05]">
          <span class="text-[11px] font-medium text-slate-300">${rightLabel}</span>
          <div class="flex items-center gap-1.5 tabular-nums">
            ${rightProb !== undefined ? `<span class="text-[9.5px] text-slate-500">${toPct(rightProb)}</span>` : ''}
            <span class="text-[11.5px] font-bold text-white">${rightOdds}</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderTipsContent() {
    const container = document.getElementById('mcontent-tips');
    if (!container || !currentTipsData) return;
    const d = currentTipsData;
    const bp = d.bestPick;
    const bpRisk = getRiskMeta(bp.prob);
    const lockBadge = getLockedStateLabel(d.lockedState);

    const bestPickCard = `
      <div class="bg-[#11151d] border border-white/[0.08] rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 shrink-0">Rekomendasi Utama</span>
            <span class="w-1 h-1 rounded-full bg-slate-600 shrink-0"></span>
            <span class="text-[10px] font-medium text-slate-500 truncate">${bp.market}</span>
          </div>
          ${d.bestPickStatus ? renderResultBadge(d.bestPickStatus) : `<span class="text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${bpRisk.cls}">${bpRisk.label}</span>`}
        </div>

        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-[16px] font-bold text-white tracking-tight leading-snug">${bp.pick}</div>
            <div class="flex flex-wrap items-center gap-1.5 mt-1">
              ${d.finalResult?.isFinished
                ? `<span class="text-[11px] text-slate-400">Skor akhir <span class="text-slate-100 font-semibold tabular-nums">${d.finalResult.homeScore} – ${d.finalResult.awayScore}</span></span>`
                : `<span class="text-[11px] text-slate-500">Fair odds gabungan multi-faktor</span>`
              }
              ${lockBadge ? `<span class="text-[9.5px] font-semibold px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-slate-400">${lockBadge}</span>` : ''}
            </div>
          </div>
          <div class="text-right shrink-0 tabular-nums">
            <div class="text-[18px] font-bold text-white leading-none">${toFairOdds(bp.prob)}</div>
            <div class="text-[10.5px] font-medium text-slate-400 mt-1">${toPct(bp.prob)}</div>
          </div>
        </div>

        <p class="pt-3 border-t border-white/[0.06] text-[11.5px] leading-relaxed text-slate-400">
          ${d.bestPickReason}
        </p>
      </div>
    `;

    const xgTotal = Math.max(d.lambdaH + d.lambdaA, 0.01);
    const hShare = Math.round((d.lambdaH / xgTotal) * 100);
    const headerCard = `
      <div class="bg-[#11151d] border border-white/[0.07] rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Proyeksi xG</div>
          <span class="text-[10px] font-medium text-slate-500 truncate">${d.sampleInfo}</span>
        </div>
        <div class="flex items-end justify-between gap-4 tabular-nums">
          <div class="min-w-0">
            <div class="text-[11px] text-slate-400 truncate">${d.homeName}${d.standingInfo ? ` <span class="text-slate-500">#${d.standingInfo.hRank}</span>` : ''}</div>
            <div class="text-[20px] font-bold text-white leading-tight mt-0.5">${d.lambdaH.toFixed(2)}</div>
          </div>
          <div class="text-[10px] font-medium text-slate-500 pb-1">Total ${xgTotal.toFixed(2)}</div>
          <div class="min-w-0 text-right">
            <div class="text-[11px] text-slate-400 truncate">${d.standingInfo ? `<span class="text-slate-500">#${d.standingInfo.aRank}</span> ` : ''}${d.awayName}</div>
            <div class="text-[20px] font-bold text-slate-300 leading-tight mt-0.5">${d.lambdaA.toFixed(2)}</div>
          </div>
        </div>
        <div class="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden flex">
          <div class="h-full bg-slate-100 rounded-l-full" style="width:${hShare}%"></div>
          <div class="h-full bg-slate-600 flex-1"></div>
        </div>
      </div>
    `;

    let bodyHtml = '';

    if (currentTipsFilter === 'top') {
      const othersHtml = d.otherPicks.map(p => `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-[10px] font-medium uppercase tracking-wider text-slate-500 mb-0.5">${p.market}</div>
            <div class="text-[12.5px] font-semibold text-slate-100 truncate">${p.pick}</div>
          </div>
          <div class="text-right shrink-0 tabular-nums">
            <div class="text-[13.5px] font-bold text-white">${toFairOdds(p.prob)}</div>
            <div class="text-[10px] font-medium text-slate-500">${toPct(p.prob)}</div>
          </div>
        </div>
      `).join('');

      bodyHtml = `
        <div class="space-y-2">${othersHtml}</div>
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Pasaran Utama</div>
          ${marketRow(`${d.homeName} (1)`, d.oneXtwo.pHome, toFairOdds(d.oneXtwo.pHome))}
          ${marketRow('Seri (X)', d.oneXtwo.pDraw, toFairOdds(d.oneXtwo.pDraw))}
          ${marketRow(`${d.awayName} (2)`, d.oneXtwo.pAway, toFairOdds(d.oneXtwo.pAway))}
          ${marketRow('Over 2.5 Gol', d.totalLines[2].overProb, d.totalLines[2].overOdds)}
          ${marketRow('BTTS - Yes', d.btts.yes, toFairOdds(d.btts.yes))}
        </div>
      `;
    } else if (currentTipsFilter === 'main') {
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">1X2 Full Time</div>
          ${marketRow(`1 — ${d.homeName}`, d.oneXtwo.pHome, toFairOdds(d.oneXtwo.pHome))}
          ${marketRow('X — Seri', d.oneXtwo.pDraw, toFairOdds(d.oneXtwo.pDraw))}
          ${marketRow(`2 — ${d.awayName}`, d.oneXtwo.pAway, toFairOdds(d.oneXtwo.pAway))}
        </div>
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Double Chance</div>
          ${marketRow(`1X (${d.homeName} / Seri)`, d.dc.p1X, toFairOdds(d.dc.p1X))}
          ${marketRow(`X2 (Seri / ${d.awayName})`, d.dc.pX2, toFairOdds(d.dc.pX2))}
          ${marketRow(`12 (${d.homeName} / ${d.awayName})`, d.dc.p12, toFairOdds(d.dc.p12))}
        </div>
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Handicap Eropa</div>
          ${marketRow(`${d.homeName} (-1)`, d.ehMinus1.hW, toFairOdds(d.ehMinus1.hW))}
          ${marketRow('Seri (-1)', d.ehMinus1.d, toFairOdds(d.ehMinus1.d))}
          ${marketRow(`${d.awayName} (+1)`, d.ehMinus1.aW, toFairOdds(d.ehMinus1.aW))}
          ${marketRow(`${d.homeName} (+1)`, d.ehPlus1.hW, toFairOdds(d.ehPlus1.hW))}
          ${marketRow(`${d.awayName} (-1)`, d.ehPlus1.aW, toFairOdds(d.ehPlus1.aW))}
        </div>
      `;
    } else if (currentTipsFilter === 'ah') {
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl p-3.5 space-y-2">
          <div class="flex items-center justify-between px-0.5">
            <span class="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Asian Handicap</span>
            <span class="text-[10px] text-slate-500">Home / Away</span>
          </div>
          <div class="space-y-1.5">
            ${d.ahMarkets.map(row =>
              renderSplitGrid(`H ${row.hLabel}`, row.hRes.fairOdds, undefined, `A ${row.aLabel}`, row.aRes.fairOdds, undefined)
            ).join('')}
          </div>
        </div>
      `;
    } else if (currentTipsFilter === 'totals') {
      const renderOUBlock = (title, lines) => `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl p-3.5 space-y-2">
          <div class="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 px-0.5">${title}</div>
          <div class="space-y-1.5">
            ${lines.map(l =>
              renderSplitGrid(`Over ${l.line}`, l.overOdds, l.overProb, `Under ${l.line}`, l.underOdds, l.underProb)
            ).join('')}
          </div>
        </div>
      `;

      bodyHtml =
        renderOUBlock('Total Gol (Over / Under)', d.totalLines) +
        renderOUBlock(`Total 1 — ${d.homeName}`, d.total1Lines) +
        renderOUBlock(`Total 2 — ${d.awayName}`, d.total2Lines);
    } else if (currentTipsFilter === 'btts') {
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">BTTS (Kedua Tim Gol)</div>
          ${marketRow('Yes (Keduanya Gol)', d.btts.yes, toFairOdds(d.btts.yes))}
          ${marketRow('No (Salah Satu / 0-0)', d.btts.no, toFairOdds(d.btts.no))}
        </div>
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Combo Populer</div>
          ${d.combos.map(c => marketRow(c.label, c.prob, toFairOdds(c.prob))).join('')}
        </div>
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Ganjil / Genap</div>
          ${marketRow('Ganjil (Odd)', d.oddEven.odd, toFairOdds(d.oddEven.odd))}
          ${marketRow('Genap (Even)', d.oddEven.even, toFairOdds(d.oddEven.even))}
        </div>
      `;
    } else if (currentTipsFilter === 'half') {
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Babak 1 (1H) — 1X2</div>
          ${marketRow(`1H ${d.homeName}`, d.firstHalf.pHome, toFairOdds(d.firstHalf.pHome))}
          ${marketRow('1H Seri', d.firstHalf.pDraw, toFairOdds(d.firstHalf.pDraw))}
          ${marketRow(`1H ${d.awayName}`, d.firstHalf.pAway, toFairOdds(d.firstHalf.pAway))}
        </div>
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl p-3.5 space-y-2">
          <div class="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 px-0.5">Babak 1 (1H) — Over / Under</div>
          <div class="space-y-1.5">
            ${d.firstHalf.totals.map(l =>
              renderSplitGrid(`1H Over ${l.line}`, l.overOdds, undefined, `1H Under ${l.line}`, l.underOdds, undefined)
            ).join('')}
          </div>
        </div>
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Top 5 Correct Score</div>
          ${d.topScores.map(s => marketRow(`Skor ${s.score}`, s.prob, toFairOdds(s.prob))).join('')}
        </div>
      `;
    }

    container.innerHTML = bestPickCard + headerCard + renderFilterPills() + bodyHtml + `
      <p class="text-[10px] text-slate-500 text-center pt-1 pb-2">
        Model multi-faktor (Form 5L, Klasemen, Odds & H2H) · Prediksi terkunci otomatis agar konsisten.
      </p>
    `;
  }

  // ---------- PUBLIC ENTRYPOINTS ----------
  window.setTipsFilter = function (filterId) {
    currentTipsFilter = filterId;
    renderTipsContent();
  };

  window.loadMatchTipsTab = async function () {
    const container = document.getElementById('mcontent-tips');
    if (!container) return;

    container.classList.remove('hidden');

    const ctx = getActiveMatchContext();

    // 1. Jika snapshot sudah terkunci di localStorage, langsung pakai (tidak hitung ulang!)
    const locked = getLockedTipSnapshot(ctx.eventId);
    if (locked) {
      const domScore = extractScoreFromHeaderDOM();
      const finalResult = (ctx.isFinished && !isNaN(ctx.homeScore) && !isNaN(ctx.awayScore))
        ? { isFinished: true, homeScore: ctx.homeScore, awayScore: ctx.awayScore }
        : (domScore.isFinished ? domScore : locked.finalResult);

      const bestPickStatus = (finalResult && finalResult.isFinished)
        ? evaluatePick(locked.bestPick, finalResult.homeScore, finalResult.awayScore)
        : null;

      currentTipsData = {
        ...locked,
        finalResult,
        bestPickStatus
      };
      renderTipsContent();
      return;
    }

    container.innerHTML = `
      <div class="flex flex-col items-center justify-center py-12 text-slate-500 gap-2">
        <i class="fa-solid fa-circle-notch fa-spin text-lg text-slate-300"></i>
        <p class="text-[11px] font-medium">Menganalisis peringkat, odds, form & H2H...</p>
      </div>
    `;

    try {
      const [summary, standingInfo] = await Promise.all([
        fetchMatchSummary(ctx.leagueId, ctx.eventId),
        fetchStandingsData(ctx.leagueId, ctx.homeId, ctx.awayId, ctx.homeName, ctx.awayName)
      ]);
      const finalResult = extractFinalScore(summary, ctx);
      const matchState = resolveMatchState(summary, ctx);

      let hStats = null, aStats = null;
      if (Array.isArray(summary?.lastFiveGames) && summary.lastFiveGames.length >= 2) {
        const hEntry = summary.lastFiveGames.find(g => String(g.team?.id) === String(ctx.homeId)) || summary.lastFiveGames[0];
        const aEntry = summary.lastFiveGames.find(g => String(g.team?.id) === String(ctx.awayId)) || summary.lastFiveGames[1];
        hStats = extractWeightedFromLastFive(hEntry, hEntry?.team?.id || ctx.homeId);
        aStats = extractWeightedFromLastFive(aEntry, aEntry?.team?.id || ctx.awayId);
      }

      if (!hStats || !aStats) {
        const [sh, sa] = await Promise.all([
          hStats ? Promise.resolve(hStats) : fetchTeamGoalStats(ctx.leagueId, ctx.homeId, ctx.eventId),
          aStats ? Promise.resolve(aStats) : fetchTeamGoalStats(ctx.leagueId, ctx.awayId, ctx.eventId)
        ]);
        hStats = sh;
        aStats = sa;
      }

      const h2h = extractH2HGoals(summary, ctx.homeId, ctx.awayId);
      const oddsInfo = extractRealOdds(summary, ctx.eventId);

      // Gabungkan sinyal secara proporsional (normalized weighted average)
      const signals = [];
      const labels = [];

      if (hStats && aStats) {
        signals.push({
          w: 0.35,
          h: clamp(((hStats.scored + aStats.conceded) / 2) * 1.08, 0.30, 3.6),
          a: clamp(((aStats.scored + hStats.conceded) / 2) * 0.94, 0.25, 3.4)
        });
        labels.push(`Form ${hStats.sample}v${aStats.sample}`);
      }

      if (standingInfo) {
        signals.push({
          w: 0.20,
          h: standingInfo.lambdaH,
          a: standingInfo.lambdaA
        });
        labels.push(standingInfo.label);
      }

      if (oddsInfo) {
        signals.push({
          w: 0.35,
          h: oddsInfo.lambdaH,
          a: oddsInfo.lambdaA
        });
        labels.push(oddsInfo.label);
      }

      if (h2h) {
        signals.push({
          w: 0.10,
          h: clamp(h2h.hAvg, 0.30, 3.6),
          a: clamp(h2h.aAvg, 0.25, 3.4)
        });
        labels.push(`H2H ${h2h.count}`);
      }

      if (signals.length === 0) {
        container.innerHTML = `
          <div class="bg-[#11151d] border border-white/[0.07] rounded-2xl p-6 text-center space-y-1.5">
            <div class="text-[12.5px] font-semibold text-slate-200">Data analisis belum tersedia</div>
            <p class="text-[11px] text-slate-500">
              Sumber data untuk <b class="text-slate-300">${ctx.homeName}</b> vs <b class="text-slate-300">${ctx.awayName}</b> belum mengembalikan form, peringkat, maupun odds.
            </p>
          </div>
        `;
        return;
      }

      const totalWeight = signals.reduce((s, x) => s + x.w, 0);
      const lambdaH = clamp(signals.reduce((s, x) => s + x.h * x.w, 0) / totalWeight, 0.30, 3.8);
      const lambdaA = clamp(signals.reduce((s, x) => s + x.a * x.w, 0) / totalWeight, 0.25, 3.5);
      const sampleInfo = labels.join(' · ');

      const calculated = calculateAllMarkets(lambdaH, lambdaA, ctx.homeName, ctx.awayName, sampleInfo, finalResult, hStats, aStats, standingInfo, oddsInfo);
      currentTipsData = {
        ...calculated,
        lockedState: matchState
      };

      // Simpan snapshot supaya tips tetap konsisten saat live & FT
      saveLockedTipSnapshot(ctx.eventId, calculated, matchState);
      renderTipsContent();
    } catch (err) {
      container.innerHTML = `
        <div class="bg-[#11151d] border border-white/[0.08] rounded-2xl p-4 text-center space-y-1.5">
          <div class="text-xs font-semibold text-slate-200">Gagal memuat Tips</div>
          <div class="text-[10.5px] text-slate-500 break-words">${err?.message || err}</div>
        </div>
      `;
    }
  };

  const originalSwitch = window.switchModalTab;
  window.switchModalTab = function (tabName) {
    if (typeof originalSwitch === 'function') {
      originalSwitch(tabName);
    }

    const tipsBtn = document.getElementById('mtab-tips');
    const tipsContent = document.getElementById('mcontent-tips');

    if (tabName === 'tips') {
      if (tipsContent) {
        tipsContent.classList.remove('hidden');
      }
      if (tipsBtn && typeof applyTabCapsuleState === 'function') {
        applyTabCapsuleState(tipsBtn);
      }
      window.loadMatchTipsTab();
    } else if (tipsContent) {
      tipsContent.classList.add('hidden');
    }
  };
})();
