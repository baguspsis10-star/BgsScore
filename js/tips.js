// ============================================================
// BGS SCOREHUB - SMART POISSON TIPS & MARKETS MODULE v6
// ============================================================

(function () {
  const MAX_GOALS = 6;
  let currentTipsFilter = 'top';
  let currentTipsData = null;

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
    if (prob >= 0.65) return { label: 'Aman', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
    if (prob >= 0.48) return { label: 'Sedang', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
    return { label: 'Berisiko', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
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

  // ---------- ALASAN OTOMATIS BERDASARKAN DATA NYATA ----------
  function buildPickReason(pick, lambdaH, lambdaA, homeName, awayName, hStats, aStats, usedFactors) {
    const totalXg = lambdaH + lambdaA;
    const gap = Math.abs(lambdaH - lambdaA);
    const fH = hStats ? `(${hStats.scored.toFixed(1)} gol, ${hStats.conceded.toFixed(1)} kebobolan)` : '';
    const fA = aStats ? `(${aStats.scored.toFixed(1)} gol, ${aStats.conceded.toFixed(1)} kebobolan)` : '';
    const tag = usedFactors ? ` [${usedFactors}]` : '';

    switch (pick.rule) {
      case '1X2_H':
        return `${homeName} unggul jelas secara xG (${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}), selisih ${gap.toFixed(2)} gol dengan faktor kandang ${fH}${tag}.`.trim();
      case '1X2_A':
        return `${awayName} lebih dominan meski tandang (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)}) ${fA}${tag}.`.trim();
      case 'AH_H':
        if (pick.line === 0) return `Peluang ${homeName} sedikit di atas ${awayName} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}); line (0) aman jika berakhir seri${tag}.`;
        if (pick.line < 0) return `${homeName} dominan (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}), berpeluang menang lebih dari 1 gol${tag}.`;
        return `Laga cenderung ketat (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}); ${homeName} berpeluang besar tidak kalah${tag}.`;
      case 'AH_A':
        if (pick.line === 0) return `${awayName} unggul tipis (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)}); line (0) mengembalikan modal jika imbang${tag}.`;
        if (pick.line < 0) return `${awayName} diproyeksikan menguasai laga (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)}), cocok untuk handicap minus${tag}.`;
        return `${awayName} cukup solid untuk mengimbangi tuan rumah (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${tag}.`;
      case 'OU_OVER':
        return `Proyeksi total gol tinggi (${totalXg.toFixed(2)} xG)${hStats && aStats ? ` — rata-rata gabungan ${(hStats.scored + aStats.scored).toFixed(1)} gol/laga` : ''}${tag}.`;
      case 'OU_UNDER':
        return `Proyeksi total gol rendah (${totalXg.toFixed(2)} xG), kedua tim cenderung rapat dan minim peluang bersih${tag}.`;
      case 'BTTS_YES':
        return `Kedua tim sama-sama berpotensi mencetak gol (xG ${lambdaH.toFixed(2)} & ${lambdaA.toFixed(2)}) dengan lini belakang yang cukup terbuka${tag}.`;
      case 'BTTS_NO':
        return `Salah satu tim diproyeksikan kesulitan mencetak gol (xG terendah ${Math.min(lambdaH, lambdaA).toFixed(2)})${tag}.`;
      case 'T1_OVER':
        return `${homeName} tajam dengan proyeksi ${lambdaH.toFixed(2)} gol ${fH}${tag}.`.trim();
      case 'T2_OVER':
        return `${awayName} produktif dengan proyeksi ${lambdaA.toFixed(2)} gol ${fA}${tag}.`.trim();
      case 'DC_1X':
        return `Laga cukup berimbang, tetapi ${homeName} punya keunggulan kandang (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)})${tag}.`;
      case 'DC_X2':
        return `Laga cukup berimbang, tetapi ${awayName} sedikit lebih unggul (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${tag}.`;
      default:
        return `Dipilih dari kombinasi peluang terbaik model Poisson (${toPct(pick.prob)}) dengan xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}${tag}.`;
    }
  }

  // ---------- GENERATE ALL MARKETS & 1 BEST PICK ----------
  function calculateAllMarkets(lambdaH, lambdaA, homeName, awayName, sampleInfo, finalResult, hStats, aStats, usedFactors) {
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
      { market: '1X2', pick: `${homeName} Menang (1)`, prob: pHome, rule: '1X2_H', bonus: gapXg >= 0.7 ? 0.08 : 0 },
      { market: '1X2', pick: `${awayName} Menang (2)`, prob: pAway, rule: '1X2_A', bonus: gapXg <= -0.7 ? 0.08 : 0 },
      { market: 'Handicap', pick: `Handicap 1 (0) — ${homeName}`, prob: ahH0.prob, rule: 'AH_H', line: 0, bonus: (gapXg >= 0.2 && gapXg < 0.75) ? 0.14 : 0 },
      { market: 'Handicap', pick: `Handicap 2 (0) — ${awayName}`, prob: ahA0.prob, rule: 'AH_A', line: 0, bonus: (gapXg <= -0.2 && gapXg > -0.75) ? 0.14 : 0 },
      { market: 'Handicap', pick: `Handicap 1 (-1) — ${homeName}`, prob: ahHMinus1.prob, rule: 'AH_H', line: -1, bonus: gapXg >= 1.15 ? 0.13 : -0.05 },
      { market: 'Handicap', pick: `Handicap 2 (-1) — ${awayName}`, prob: ahAMinus1.prob, rule: 'AH_A', line: -1, bonus: gapXg <= -1.15 ? 0.13 : -0.05 },
      { market: 'Double Chance', pick: `1X (${homeName} / Seri)`, prob: pHome + pDraw, rule: 'DC_1X', bonus: (gapXg >= -0.05 && gapXg < 0.45) ? 0.03 : -0.08 },
      { market: 'Double Chance', pick: `X2 (Seri / ${awayName})`, prob: pDraw + pAway, rule: 'DC_X2', bonus: (gapXg <= 0.05 && gapXg > -0.45) ? 0.03 : -0.08 },
      { market: 'Total Gol', pick: 'Over 2.5 Gol', prob: totalLines[2].overProb, rule: 'OU_OVER', line: 2.5, bonus: totalXg >= 2.8 ? 0.15 : 0 },
      { market: 'Total Gol', pick: 'Under 2.5 Gol', prob: totalLines[2].underProb, rule: 'OU_UNDER', line: 2.5, bonus: totalXg <= 2.2 ? 0.15 : 0 },
      { market: 'Total Gol', pick: 'Over 3.0 Gol', prob: totalLines[3].overProb, rule: 'OU_OVER', line: 3.0, bonus: totalXg >= 3.35 ? 0.16 : -0.04 },
      { market: 'Total Gol', pick: 'Under 2.0 Gol', prob: totalLines[1].underProb, rule: 'OU_UNDER', line: 2.0, bonus: totalXg <= 1.85 ? 0.14 : -0.04 },
      { market: 'BTTS', pick: 'BTTS - Yes (Kedua Tim Gol)', prob: pBTTS, rule: 'BTTS_YES', bonus: (lambdaH >= 1.25 && lambdaA >= 1.2) ? 0.15 : -0.03 },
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

    const bestPickReason = buildPickReason(bestPick, lambdaH, lambdaA, homeName, awayName, hStats, aStats, usedFactors);

    let bestPickStatus = null;
    if (finalResult && finalResult.isFinished) {
      bestPickStatus = evaluatePick(bestPick, finalResult.homeScore, finalResult.awayScore);
    }

    const otherPicks = scoredCandidates
      .filter(c => c.market !== bestPick.market)
      .slice(0, 2);

    return {
      lambdaH, lambdaA, homeName, awayName, sampleInfo, finalResult,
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

  // ---------- FETCH WEIGHTED FORM, H2H & ODDS ----------
  function extractWeightedFromLastFive(lastFiveEntry, teamId) {
    if (!lastFiveEntry || !Array.isArray(lastFiveEntry.events)) return null;
    let scoredSum = 0, concededSum = 0, weightSum = 0, count = 0;

    // Bobot lebih tinggi untuk pertandingan paling baru
    const events = lastFiveEntry.events.slice(0, 6);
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
        const w = Math.max(1.0, 1.8 - idx * 0.2);
        scoredSum += myScore * w;
        concededSum += oppScore * w;
        weightSum += w;
        count++;
      }
    });

    if (weightSum === 0) return null;
    return { scored: scoredSum / weightSum, conceded: concededSum / weightSum, sample: count };
  }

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

  function extractFromPickcenter(summary) {
    const pc = summary?.pickcenter?.[0];
    if (!pc) return null;
    const ou = parseFloat(pc.overUnder);
    const homeML = parseFloat(pc.homeTeamOdds?.moneyLine);
    const awayML = parseFloat(pc.awayTeamOdds?.moneyLine);
    if (isNaN(ou) || ou <= 0) return null;

    const mlToProb = (ml) => {
      if (isNaN(ml)) return NaN;
      return ml < 0 ? (-ml) / (-ml + 100) : 100 / (ml + 100);
    };

    const pH = mlToProb(homeML);
    const pA = mlToProb(awayML);
    if (isNaN(pH) || isNaN(pA)) {
      return { lambdaH: clamp(ou * 0.54, 0.35, 3.6), lambdaA: clamp(ou * 0.46, 0.25, 3.2), label: `Odds O/U ${ou}` };
    }

    const sum = pH + pA;
    const shareH = clamp(pH / sum, 0.2, 0.8);
    return {
      lambdaH: clamp(ou * shareH, 0.3, 3.8),
      lambdaA: clamp(ou * (1 - shareH), 0.25, 3.5),
      label: `Odds O/U ${ou}`
    };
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

  async function fetchTeamGoalStats(leagueId, teamId) {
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
            const st = e.status?.type || e.competitions?.[0]?.status?.type;
            return (st?.completed === true || st?.state === 'post') && e.competitions?.[0]?.competitors?.length === 2;
          })
          .sort((a, b) => new Date(b.date) - new Date(a.date))
          .slice(0, 6);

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
            const w = Math.max(1.0, 1.8 - idx * 0.2);
            scoredSum += myScore * w;
            concededSum += oppScore * w;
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

  // FIX: Hindari teks pencetak gol (e.g. "Gianluca Scamacca 87'") & angka menit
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
        if (t.includes("'") || t.includes('’')) return false; // Buang pencetak gol ("7'", "87'")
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

  function normalizeText(str) {
    return (str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function getActiveMatchContext() {
    const { homeName, awayName } = extractTeamNamesFromHeader();
    const hKey = normalizeText(homeName);
    const aKey = normalizeText(awayName);

    if (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents)) {
      // 1. Cek kalau ada eventId aktif secara global
      const activeId = window.currentEventId || window.activeEventId || '';
      let found = activeId ? cachedEvents.find(e => String(e.id) === String(activeId)) : null;

      // 2. Fallback pencocokan nama tim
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
          eventId: found.id || '',
          leagueId: found.leagueId || found.league?.slug || 'eng.1',
          homeId: h?.team?.id || '',
          awayId: a?.team?.id || '',
          homeName: h?.team?.shortDisplayName || h?.team?.displayName || homeName,
          awayName: a?.team?.shortDisplayName || a?.team?.displayName || awayName,
          isFinished,
          homeScore: parseScore(h?.score),
          awayScore: parseScore(a?.score)
        };
      }
    }

    const domScore = extractScoreFromHeaderDOM();
    return {
      eventId: window.currentEventId || '',
      leagueId: window.currentLeagueId || 'eng.1',
      homeId: '',
      awayId: '',
      homeName,
      awayName,
      isFinished: domScore.isFinished,
      homeScore: domScore.homeScore,
      awayScore: domScore.awayScore
    };
  }

  // ---------- UI BUILDERS ----------
  function marketRow(label, prob, odds, extra = '') {
    return `
      <div class="flex items-center justify-between py-2 px-2.5 rounded-xl bg-[#0e121b] border border-white/[0.05] hover:border-white/[0.12] transition">
        <div class="min-w-0 pr-2">
          <div class="text-[11px] font-semibold text-slate-200 truncate">${label}</div>
          ${extra ? `<div class="text-[9.5px] text-slate-500 mt-0.5">${extra}</div>` : ''}
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="text-[10.5px] font-bold text-slate-400">${toPct(prob)}</span>
          <span class="min-w-[44px] text-center px-2 py-1 rounded-lg bg-[#1a2130] border border-white/[0.08] text-[11px] font-extrabold text-emerald-400">${odds}</span>
        </div>
      </div>
    `;
  }

  function renderResultBadge(status) {
    if (!status) return '';
    if (status === 'WIN') {
      return `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-[10.5px] font-black tracking-wide flex items-center gap-1"><i class="fa-solid fa-circle-check"></i> BENAR</span>`;
    }
    if (status === 'LOSE') {
      return `<span class="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-400 text-[10.5px] font-black tracking-wide flex items-center gap-1"><i class="fa-solid fa-circle-xmark"></i> SALAH</span>`;
    }
    return `<span class="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10.5px] font-black tracking-wide flex items-center gap-1"><i class="fa-solid fa-minus-circle"></i> SERI (PUSH)</span>`;
  }

  function renderFilterPills() {
    const filters = [
      { id: 'top', label: 'Top Tips' },
      { id: 'main', label: '1X2 & DC' },
      { id: 'ah', label: 'Handicap' },
      { id: 'totals', label: 'Total 1/2' },
      { id: 'btts', label: 'BTTS & Combo' },
      { id: 'half', label: '1H & Skor' }
    ];
    return `
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        ${filters.map(f => `
          <button onclick="window.setTipsFilter('${f.id}')" class="px-3 py-1.5 rounded-xl text-[10.5px] font-bold whitespace-nowrap transition border ${
            currentTipsFilter === f.id
              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
              : 'bg-[#131822] text-slate-400 border-white/[0.07] hover:text-white'
          }">${f.label}</button>
        `).join('')}
      </div>
    `;
  }

  function renderTipsContent() {
    const container = document.getElementById('mcontent-tips');
    if (!container || !currentTipsData) return;
    const d = currentTipsData;
    const bp = d.bestPick;
    const bpRisk = getRiskMeta(bp.prob);

    const bestPickCard = `
      <div class="bg-[#131822] border border-emerald-500/30 rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[9.5px] font-black uppercase tracking-wider">1 Tips Terbaik</span>
            <span class="text-[9.5px] font-bold text-slate-400">${bp.market}</span>
          </div>
          ${d.bestPickStatus ? renderResultBadge(d.bestPickStatus) : `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${bpRisk.cls}">${bpRisk.label}</span>`}
        </div>
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-sm font-black text-white leading-tight">${bp.pick}</div>
            ${d.finalResult?.isFinished ? `<div class="text-[10px] text-slate-400 mt-1">Skor Akhir: <b class="text-white">${d.finalResult.homeScore} - ${d.finalResult.awayScore}</b></div>` : `<div class="text-[10px] text-slate-400 mt-0.5">Estimasi Fair Odds & Probabilitas</div>`}
          </div>
          <div class="text-right shrink-0">
            <div class="text-base font-black text-emerald-400">${toFairOdds(bp.prob)}</div>
            <div class="text-[10px] font-bold text-slate-400">${toPct(bp.prob)}</div>
          </div>
        </div>
        <div class="pt-2 border-t border-white/[0.06] text-[10.5px] leading-relaxed text-slate-300 flex items-start gap-1.5">
          <i class="fa-solid fa-circle-info text-emerald-400 mt-0.5 shrink-0"></i>
          <span>${d.bestPickReason}</span>
        </div>
      </div>
    `;

    const headerCard = `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="text-xs font-extrabold text-white flex items-center gap-1.5">
            <i class="fa-solid fa-chart-line text-emerald-400"></i> Model Poisson xG
          </div>
          <span class="text-[9.5px] font-semibold text-slate-400 bg-[#0e121b] px-2 py-0.5 rounded-lg border border-white/[0.06]">${d.sampleInfo}</span>
        </div>
        <div class="grid grid-cols-2 gap-2 text-center">
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2">
            <div class="text-[10px] text-slate-400 truncate">${d.homeName}</div>
            <div class="text-base font-black text-emerald-400 mt-0.5">${d.lambdaH.toFixed(2)}</div>
            <div class="text-[9px] text-slate-500">Est. Gol (xG)</div>
          </div>
          <div class="bg-[#0e121b] border border-white/[0.06] rounded-xl p-2">
            <div class="text-[10px] text-slate-400 truncate">${d.awayName}</div>
            <div class="text-base font-black text-sky-400 mt-0.5">${d.lambdaA.toFixed(2)}</div>
            <div class="text-[9px] text-slate-500">Est. Gol (xG)</div>
          </div>
        </div>
      </div>
    `;

    let bodyHtml = '';

    if (currentTipsFilter === 'top') {
      const othersHtml = d.otherPicks.map(p => {
        const r = getRiskMeta(p.prob);
        return `
          <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 mb-1">
                <span class="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">${p.market}</span>
                <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${r.cls}">${r.label}</span>
              </div>
              <div class="text-xs font-extrabold text-white truncate">${p.pick}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-sm font-black text-emerald-400">${toFairOdds(p.prob)}</div>
              <div class="text-[10px] font-semibold text-slate-400">${toPct(p.prob)}</div>
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div class="space-y-2">${othersHtml}</div>
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-slate-300">Ringkasan Utama</div>
          ${marketRow(`${d.homeName} (1)`, d.oneXtwo.pHome, toFairOdds(d.oneXtwo.pHome))}
          ${marketRow('Seri (X)', d.oneXtwo.pDraw, toFairOdds(d.oneXtwo.pDraw))}
          ${marketRow(`${d.awayName} (2)`, d.oneXtwo.pAway, toFairOdds(d.oneXtwo.pAway))}
          ${marketRow('Over 2.5 Gol', d.totalLines[2].overProb, d.totalLines[2].overOdds)}
          ${marketRow('BTTS - Yes', d.btts.yes, toFairOdds(d.btts.yes))}
        </div>
      `;
    } else if (currentTipsFilter === 'main') {
      bodyHtml = `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">1X2 Full Time</div>
          ${marketRow(`1 — ${d.homeName}`, d.oneXtwo.pHome, toFairOdds(d.oneXtwo.pHome))}
          ${marketRow('X — Seri', d.oneXtwo.pDraw, toFairOdds(d.oneXtwo.pDraw))}
          ${marketRow(`2 — ${d.awayName}`, d.oneXtwo.pAway, toFairOdds(d.oneXtwo.pAway))}
        </div>
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-sky-400 uppercase tracking-wider">Double Chance</div>
          ${marketRow(`1X (${d.homeName} / Seri)`, d.dc.p1X, toFairOdds(d.dc.p1X))}
          ${marketRow(`X2 (Seri / ${d.awayName})`, d.dc.pX2, toFairOdds(d.dc.pX2))}
          ${marketRow(`12 (${d.homeName} / ${d.awayName})`, d.dc.p12, toFairOdds(d.dc.p12))}
        </div>
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-amber-400 uppercase tracking-wider">Handicap Eropa (3-Way)</div>
          ${marketRow(`${d.homeName} (-1)`, d.ehMinus1.hW, toFairOdds(d.ehMinus1.hW))}
          ${marketRow('Seri (-1)', d.ehMinus1.d, toFairOdds(d.ehMinus1.d))}
          ${marketRow(`${d.awayName} (+1)`, d.ehMinus1.aW, toFairOdds(d.ehMinus1.aW))}
          ${marketRow(`${d.homeName} (+1)`, d.ehPlus1.hW, toFairOdds(d.ehPlus1.hW))}
          ${marketRow(`${d.awayName} (-1)`, d.ehPlus1.aW, toFairOdds(d.ehPlus1.aW))}
        </div>
      `;
    } else if (currentTipsFilter === 'ah') {
      bodyHtml = `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Asian Handicap (AH)</span>
            <span class="text-[9.5px] text-slate-500">Home / Away</span>
          </div>
          <div class="space-y-1.5">
            ${d.ahMarkets.map(row => `
              <div class="grid grid-cols-2 gap-1.5">
                <div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[#0e121b] border border-white/[0.05]">
                  <span class="text-[10.5px] font-bold text-slate-200">H ${row.hLabel}</span>
                  <span class="text-[11px] font-extrabold text-emerald-400">${row.hRes.fairOdds}</span>
                </div>
                <div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[#0e121b] border border-white/[0.05]">
                  <span class="text-[10.5px] font-bold text-slate-200">A ${row.aLabel}</span>
                  <span class="text-[11px] font-extrabold text-sky-400">${row.aRes.fairOdds}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (currentTipsFilter === 'totals') {
      const renderOUBlock = (title, color, lines) => `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold ${color} uppercase tracking-wider">${title}</div>
          <div class="space-y-1.5">
            ${lines.map(l => `
              <div class="grid grid-cols-2 gap-1.5">
                <div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[#0e121b] border border-white/[0.05]">
                  <span class="text-[10.5px] font-bold text-slate-200">Over ${l.line}</span>
                  <div class="text-right">
                    <span class="text-[11px] font-extrabold text-emerald-400">${l.overOdds}</span>
                    <span class="text-[9px] text-slate-500 ml-1">${toPct(l.overProb)}</span>
                  </div>
                </div>
                <div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[#0e121b] border border-white/[0.05]">
                  <span class="text-[10.5px] font-bold text-slate-200">Under ${l.line}</span>
                  <div class="text-right">
                    <span class="text-[11px] font-extrabold text-amber-400">${l.underOdds}</span>
                    <span class="text-[9px] text-slate-500 ml-1">${toPct(l.underProb)}</span>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      bodyHtml =
        renderOUBlock('Total Gol (Over / Under)', 'text-emerald-400', d.totalLines) +
        renderOUBlock(`Total 1 — ${d.homeName}`, 'text-sky-400', d.total1Lines) +
        renderOUBlock(`Total 2 — ${d.awayName}`, 'text-rose-400', d.total2Lines);
    } else if (currentTipsFilter === 'btts') {
      bodyHtml = `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">BTTS (Kedua Tim Cetak Gol)</div>
          ${marketRow('Yes (Keduanya Gol)', d.btts.yes, toFairOdds(d.btts.yes))}
          ${marketRow('No (Salah Satu / 0-0)', d.btts.no, toFairOdds(d.btts.no))}
        </div>
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-sky-400 uppercase tracking-wider">Combo Populer</div>
          ${d.combos.map(c => marketRow(c.label, c.prob, toFairOdds(c.prob))).join('')}
        </div>
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-amber-400 uppercase tracking-wider">Ganjil / Genap (Odd / Even)</div>
          ${marketRow('Ganjil (Odd)', d.oddEven.odd, toFairOdds(d.oddEven.odd))}
          ${marketRow('Genap (Even)', d.oddEven.even, toFairOdds(d.oddEven.even))}
        </div>
      `;
    } else if (currentTipsFilter === 'half') {
      bodyHtml = `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Babak 1 (1H) — 1X2</div>
          ${marketRow(`1H ${d.homeName}`, d.firstHalf.pHome, toFairOdds(d.firstHalf.pHome))}
          ${marketRow('1H Seri', d.firstHalf.pDraw, toFairOdds(d.firstHalf.pDraw))}
          ${marketRow(`1H ${d.awayName}`, d.firstHalf.pAway, toFairOdds(d.firstHalf.pAway))}
        </div>
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-sky-400 uppercase tracking-wider">Babak 1 (1H) — Over / Under</div>
          ${d.firstHalf.totals.map(l => `
            <div class="grid grid-cols-2 gap-1.5">
              <div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[#0e121b] border border-white/[0.05]">
                <span class="text-[10.5px] font-bold text-slate-200">1H Over ${l.line}</span>
                <span class="text-[11px] font-extrabold text-emerald-400">${l.overOdds}</span>
              </div>
              <div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[#0e121b] border border-white/[0.05]">
                <span class="text-[10.5px] font-bold text-slate-200">1H Under ${l.line}</span>
                <span class="text-[11px] font-extrabold text-amber-400">${l.underOdds}</span>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 space-y-2">
          <div class="text-[11px] font-bold text-amber-400 uppercase tracking-wider">Top 5 Correct Score</div>
          ${d.topScores.map(s => marketRow(`Skor ${s.score}`, s.prob, toFairOdds(s.prob))).join('')}
        </div>
      `;
    }

    container.innerHTML = bestPickCard + headerCard + renderFilterPills() + bodyHtml + `
      <p class="text-[10px] text-slate-500 text-center pt-1 pb-2">
        Model Poisson berbobot (Form + H2H + Odds) • Bukan jaminan hasil.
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
    container.innerHTML = `
      <div class="flex flex-col items-center justify-center py-10 text-slate-400 gap-2">
        <i class="fa-solid fa-circle-notch fa-spin text-xl text-emerald-400"></i>
        <p class="text-xs font-semibold">Menganalisis form, H2H & odds...</p>
      </div>
    `;

    try {
      const ctx = getActiveMatchContext();
      const summary = await fetchMatchSummary(ctx.leagueId, ctx.eventId);
      const finalResult = extractFinalScore(summary, ctx);

      let hStats = null, aStats = null;
      if (Array.isArray(summary?.lastFiveGames) && summary.lastFiveGames.length >= 2) {
        const hEntry = summary.lastFiveGames.find(g => String(g.team?.id) === String(ctx.homeId)) || summary.lastFiveGames[0];
        const aEntry = summary.lastFiveGames.find(g => String(g.team?.id) === String(ctx.awayId)) || summary.lastFiveGames[1];
        hStats = extractWeightedFromLastFive(hEntry, hEntry?.team?.id || ctx.homeId);
        aStats = extractWeightedFromLastFive(aEntry, aEntry?.team?.id || ctx.awayId);
      }

      if (!hStats || !aStats) {
        const [sh, sa] = await Promise.all([
          hStats ? Promise.resolve(hStats) : fetchTeamGoalStats(ctx.leagueId, ctx.homeId),
          aStats ? Promise.resolve(aStats) : fetchTeamGoalStats(ctx.leagueId, ctx.awayId)
        ]);
        hStats = sh;
        aStats = sa;
      }

      const h2h = extractH2HGoals(summary, ctx.homeId, ctx.awayId);
      const anchor = extractFromPickcenter(summary);

      let lambdaH, lambdaA;
      const factors = [];

      if (hStats && aStats) {
        lambdaH = clamp(((hStats.scored + aStats.conceded) / 2) * 1.10, 0.30, 3.8);
        lambdaA = clamp(((aStats.scored + hStats.conceded) / 2) * 0.94, 0.25, 3.4);
        factors.push(`Form ${hStats.sample}v${aStats.sample}`);

        if (h2h) {
          lambdaH = clamp(lambdaH * 0.78 + h2h.hAvg * 0.22, 0.30, 3.8);
          lambdaA = clamp(lambdaA * 0.78 + h2h.aAvg * 0.22, 0.25, 3.4);
          factors.push(`H2H ${h2h.count}`);
        }

        if (anchor) {
          lambdaH = clamp(lambdaH * 0.55 + anchor.lambdaH * 0.45, 0.30, 3.8);
          lambdaA = clamp(lambdaA * 0.55 + anchor.lambdaA * 0.45, 0.25, 3.4);
          factors.push(anchor.label);
        }
      } else if (anchor) {
        lambdaH = anchor.lambdaH;
        lambdaA = anchor.lambdaA;
        factors.push(anchor.label);
      } else {
        container.innerHTML = `
          <div class="bg-[#131822] border border-white/[0.08] rounded-2xl p-5 text-center space-y-2">
            <i class="fa-solid fa-triangle-exclamation text-amber-400 text-xl"></i>
            <div class="text-xs font-bold text-white">Data form & odds asli belum tersedia</div>
            <p class="text-[11px] text-slate-400">
              Sumber data untuk <b>${ctx.homeName}</b> vs <b>${ctx.awayName}</b> tidak mengembalikan riwayat skor maupun odds.
            </p>
          </div>
        `;
        return;
      }

      const sampleInfo = factors.join(' • ');
      currentTipsData = calculateAllMarkets(lambdaH, lambdaA, ctx.homeName, ctx.awayName, sampleInfo, finalResult, hStats, aStats, sampleInfo);
      renderTipsContent();
    } catch (err) {
      container.innerHTML = `
        <div class="bg-[#131822] border border-rose-500/30 rounded-2xl p-4 text-center space-y-1.5">
          <div class="text-xs font-bold text-rose-400">Gagal memuat Tips</div>
          <div class="text-[10.5px] text-slate-300 break-words">${err?.message || err}</div>
        </div>
      `;
    }
  };

  const originalSwitch = window.switchModalTab;
  window.switchModalTab = function (tabName) {
    const allTabs = ['summary', 'stats', 'lineup', 'odds', 'tips', 'standings', 'h2h'];

    if (typeof originalSwitch === 'function' && tabName !== 'tips') {
      originalSwitch(tabName);
    }

    allTabs.forEach(t => {
      const btn = document.getElementById(`mtab-${t}`);
      const content = document.getElementById(`mcontent-${t}`);
      if (!btn || !content) return;

      btn.classList.remove('hidden');

      if (t === tabName) {
        btn.className = 'flex-1 py-2 px-3 text-[11px] font-extrabold tab-pill-active rounded-xl transition-all duration-200 whitespace-nowrap';
        content.classList.remove('hidden');
      } else if (tabName === 'tips') {
        btn.className = 'flex-1 py-2 px-3 text-[11px] font-semibold tab-pill-inactive rounded-xl transition-all duration-200 whitespace-nowrap';
        content.classList.add('hidden');
      }
    });

    if (tabName === 'tips') {
      window.loadMatchTipsTab();
    } else {
      const tipsContent = document.getElementById('mcontent-tips');
      const tipsBtn = document.getElementById('mtab-tips');
      if (tipsContent) tipsContent.classList.add('hidden');
      if (tipsBtn) {
        tipsBtn.className = 'flex-1 py-2 px-3 text-[11px] font-semibold tab-pill-inactive rounded-xl transition-all duration-200 whitespace-nowrap';
      }
    }
  };
})();
