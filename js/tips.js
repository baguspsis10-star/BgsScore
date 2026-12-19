// ============================================================
// BGS SCOREHUB - REALISTIC MULTI-FACTOR TIPS MODULE v12
// (LOCKED + 5L CORNERS/CARDS + AUTO-SCROLL FILTER PILLS)
// ============================================================

(function () {
  const MAX_GOALS = 6;
  const LOCKED_TIPS_KEY = 'bgs_locked_tips_v3';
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

      if (existing && existing.lockedState === 'pre' && existing.marketPicks) return;
      if (existing && matchState !== 'pre' && existing.marketPicks) return;

      store[key] = {
        ...tipsData,
        lockedState: matchState || 'pre',
        lockedAt: Date.now()
      };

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
    if (prob >= 0.65) return { label: 'Aman', cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-400/20' };
    if (prob >= 0.48) return { label: 'Sedang', cls: 'bg-amber-500/10 text-amber-300 border-amber-400/20' };
    return { label: 'Berisiko', cls: 'bg-rose-500/10 text-rose-300 border-rose-400/20' };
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

  function formatLine(val) {
    return val > 0 ? `+${val}` : `${val}`;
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
    let overFull = 0, overHalf = 0, push = 0, underHalf = 0, underFull = 0;
    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        const p = matrix[h][a];
        const val = side === 'home' ? h : side === 'away' ? a : h + a;
        const diff = val - line;
        if (diff > 0.26) overFull += p;
        else if (Math.abs(diff - 0.25) < 0.02) overHalf += p;
        else if (Math.abs(diff) < 0.02) push += p;
        else if (Math.abs(diff + 0.25) < 0.02) underHalf += p;
        else underFull += p;
      }
    }
    const overWin = overFull + 0.5 * overHalf;
    const underWin = underFull + 0.5 * underHalf;
    const totalActive = Math.max(overWin + underWin, 0.001);
    const overProb = overWin / totalActive;
    const underProb = underWin / totalActive;
    return {
      overProb,
      underProb,
      overOdds: toFairOdds(overProb),
      underOdds: toFairOdds(underProb),
      pushPct: (push * 100).toFixed(0)
    };
  }

  function calcPoissonCountOU(lambda, line, maxCount = 24) {
    let over = 0, push = 0, under = 0;
    for (let k = 0; k <= maxCount; k++) {
      const p = poissonPmf(k, lambda);
      if (k > line) over += p;
      else if (k === line) push += p;
      else under += p;
    }
    const denom = Math.max(over + under, 0.001);
    const overProb = over / denom;
    const underProb = under / denom;
    return {
      line,
      overProb,
      underProb,
      overOdds: toFairOdds(overProb),
      underOdds: toFairOdds(underProb)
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
  function evalOverUnderStatus(actual, line, isOver) {
    if (actual === null || actual === undefined || isNaN(actual)) return null;
    const diff = actual - line;
    const isQuarter = Math.abs(line % 0.5) > 0.01;
    if (isQuarter) {
      if (diff >= 0.49) return isOver ? 'WIN' : 'LOSE';
      if (Math.abs(diff - 0.25) < 0.02) return isOver ? 'HALF_WIN' : 'HALF_LOSE';
      if (Math.abs(diff + 0.25) < 0.02) return isOver ? 'HALF_LOSE' : 'HALF_WIN';
      return isOver ? 'LOSE' : 'WIN';
    }
    if (diff > 0.01) return isOver ? 'WIN' : 'LOSE';
    if (diff < -0.01) return isOver ? 'LOSE' : 'WIN';
    return 'PUSH';
  }

  function evaluatePick(pick, finalResult) {
    if (!pick || !finalResult?.isFinished) return null;
    const hScore = Number(finalResult.homeScore);
    const aScore = Number(finalResult.awayScore);
    if (isNaN(hScore) || isNaN(aScore)) return null;
    const total = hScore + aScore;

    switch (pick.rule) {
      case '1X2_H': return hScore > aScore ? 'WIN' : 'LOSE';
      case '1X2_D': return hScore === aScore ? 'WIN' : 'LOSE';
      case '1X2_A': return aScore > hScore ? 'WIN' : 'LOSE';

      case 'DC_1X': return hScore >= aScore ? 'WIN' : 'LOSE';
      case 'DC_X2': return aScore >= hScore ? 'WIN' : 'LOSE';
      case 'DC_12': return hScore !== aScore ? 'WIN' : 'LOSE';

      case 'BTTS_YES': return (hScore > 0 && aScore > 0) ? 'WIN' : 'LOSE';
      case 'BTTS_NO': return (hScore === 0 || aScore === 0) ? 'WIN' : 'LOSE';

      case 'EH_H': return (hScore + pick.line) > aScore ? 'WIN' : 'LOSE';
      case 'EH_D': return (hScore + pick.line) === aScore ? 'WIN' : 'LOSE';
      case 'EH_A': return (hScore + pick.line) < aScore ? 'WIN' : 'LOSE';

      case 'AH_H': {
        const diff = (hScore - aScore) + pick.line;
        if (diff >= 0.49) return 'WIN';
        if (Math.abs(diff - 0.25) < 0.02) return 'HALF_WIN';
        if (Math.abs(diff) < 0.02) return 'PUSH';
        if (Math.abs(diff + 0.25) < 0.02) return 'HALF_LOSE';
        return 'LOSE';
      }
      case 'AH_A': {
        const diff = (aScore - hScore) + pick.line;
        if (diff >= 0.49) return 'WIN';
        if (Math.abs(diff - 0.25) < 0.02) return 'HALF_WIN';
        if (Math.abs(diff) < 0.02) return 'PUSH';
        if (Math.abs(diff + 0.25) < 0.02) return 'HALF_LOSE';
        return 'LOSE';
      }

      case 'OU_OVER':
      case 'AOU_OVER':
        return evalOverUnderStatus(total, pick.line, true);
      case 'OU_UNDER':
      case 'AOU_UNDER':
        return evalOverUnderStatus(total, pick.line, false);

      case 'T1_OVER': return evalOverUnderStatus(hScore, pick.line, true);
      case 'T1_UNDER': return evalOverUnderStatus(hScore, pick.line, false);
      case 'T2_OVER': return evalOverUnderStatus(aScore, pick.line, true);
      case 'T2_UNDER': return evalOverUnderStatus(aScore, pick.line, false);

      case 'CORNERS_OVER':
        return (finalResult.cornersTotal !== null && finalResult.cornersTotal !== undefined && !isNaN(finalResult.cornersTotal))
          ? evalOverUnderStatus(Number(finalResult.cornersTotal), pick.line, true)
          : 'NO_STAT';
      case 'CORNERS_UNDER':
        return (finalResult.cornersTotal !== null && finalResult.cornersTotal !== undefined && !isNaN(finalResult.cornersTotal))
          ? evalOverUnderStatus(Number(finalResult.cornersTotal), pick.line, false)
          : 'NO_STAT';

      case 'CARDS_OVER':
        return (finalResult.yellowCardsTotal !== null && finalResult.yellowCardsTotal !== undefined && !isNaN(finalResult.yellowCardsTotal))
          ? evalOverUnderStatus(Number(finalResult.yellowCardsTotal), pick.line, true)
          : 'NO_STAT';
      case 'CARDS_UNDER':
        return (finalResult.yellowCardsTotal !== null && finalResult.yellowCardsTotal !== undefined && !isNaN(finalResult.yellowCardsTotal))
          ? evalOverUnderStatus(Number(finalResult.yellowCardsTotal), pick.line, false)
          : 'NO_STAT';

      default: return null;
    }
  }

  // ---------- ALASAN OTOMATIS ----------
  function buildPickReason(pick, lambdaH, lambdaA, homeName, awayName, hStats, aStats, standingInfo, oddsInfo, usedFactors, lambdaCorners, lambdaCards, cornerMeta, cardMeta) {
    const totalXg = lambdaH + lambdaA;
    const gap = Math.abs(lambdaH - lambdaA);
    const rankNote = standingInfo
      ? ` (peringkat #${standingInfo.hRank} vs #${standingInfo.aRank})`
      : '';
    const oddsNote = oddsInfo && oddsInfo.o1 && oddsInfo.o2
      ? `, selaras odds pasar ${oddsInfo.o1.toFixed(2)} vs ${oddsInfo.o2.toFixed(2)}`
      : '';
    const tag = usedFactors ? ` · ${usedFactors}` : '';

    const cornerHistNote = cornerMeta?.usedHistory
      ? ` berdasarkan riwayat sudut ${cornerMeta.sampleLabel} (proyeksi ${lambdaCorners.toFixed(1)})`
      : ` berdasarkan proyeksi intensitas laga (${lambdaCorners.toFixed(1)} sudut)`;

    const cardHistNote = cardMeta?.usedHistory
      ? ` berdasarkan riwayat kartu ${cardMeta.sampleLabel} (proyeksi ${lambdaCards.toFixed(1)})`
      : ` berdasarkan proyeksi duel laga (${lambdaCards.toFixed(1)} kartu kuning)`;

    switch (pick.rule) {
      case '1X2_H':
        return `${homeName} lebih diunggulkan${rankNote} dengan proyeksi xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}${oddsNote}${tag}.`;
      case '1X2_D':
        return `Kekuatan kedua tim relatif berimbang${rankNote} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)})${tag}.`;
      case '1X2_A':
        return `${awayName} lebih dominan meski tandang${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${oddsNote}${tag}.`;
      case 'DC_1X':
        return `${homeName} punya kans besar tidak kalah di kandang${rankNote} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)})${tag}.`;
      case 'DC_X2':
        return `${awayName} berpeluang mencuri poin${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${tag}.`;
      case 'DC_12':
        return `Laga cenderung terbuka dan kecil potensi imbang${rankNote} (total xG ${totalXg.toFixed(2)})${tag}.`;
      case 'EH_H':
      case 'EH_A':
        return `Handicap Eropa paling optimal berdasarkan selisih proyeksi gol ${gap.toFixed(2)}${rankNote}${oddsNote}${tag}.`;
      case 'AH_H':
        if (pick.line === 0) return `${homeName} unggul tipis${rankNote} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)})${oddsNote}; line 0 aman jika imbang${tag}.`;
        if (pick.line < 0) return `${homeName} unggul signifikan${rankNote} (xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}, selisih ${gap.toFixed(2)})${oddsNote}${tag}.`;
        return `Laga cenderung ketat${rankNote}; ${homeName} dengan voor ${formatLine(pick.line)} punya peluang aman${tag}.`;
      case 'AH_A':
        if (pick.line === 0) return `${awayName} unggul tipis${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${oddsNote}; line 0 aman jika imbang${tag}.`;
        if (pick.line < 0) return `${awayName} dominan${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${oddsNote}, cocok untuk handicap minus${tag}.`;
        return `${awayName} cukup solid dengan voor ${formatLine(pick.line)}${rankNote} (xG ${lambdaA.toFixed(2)} vs ${lambdaH.toFixed(2)})${tag}.`;
      case 'OU_OVER':
      case 'AOU_OVER':
        return `Proyeksi total gol tinggi (${totalXg.toFixed(2)} xG)${rankNote}${hStats && aStats ? `, tren gabungan ${(hStats.scored + aStats.scored).toFixed(1)} gol/laga` : ''}${tag}.`;
      case 'OU_UNDER':
      case 'AOU_UNDER':
        return `Proyeksi total gol rendah (${totalXg.toFixed(2)} xG)${rankNote}, kedua tim cenderung bermain hati-hati dan rapat${tag}.`;
      case 'BTTS_YES':
        return `Kedua tim sama-sama berpeluang cetak gol (xG ${lambdaH.toFixed(2)} & ${lambdaA.toFixed(2)})${rankNote}${tag}.`;
      case 'BTTS_NO':
        return `Salah satu tim diproyeksikan sulit menembus pertahanan lawan (xG terendah ${Math.min(lambdaH, lambdaA).toFixed(2)})${rankNote}${tag}.`;
      case 'T1_OVER':
        return `${homeName} cukup produktif${rankNote} dengan proyeksi ${lambdaH.toFixed(2)} gol${tag}.`;
      case 'T1_UNDER':
        return `Proyeksi gol ${homeName} terbatas (${lambdaH.toFixed(2)} xG)${rankNote}${tag}.`;
      case 'T2_OVER':
        return `${awayName} cukup tajam${rankNote} dengan proyeksi ${lambdaA.toFixed(2)} gol${tag}.`;
      case 'T2_UNDER':
        return `Proyeksi gol ${awayName} terbatas (${lambdaA.toFixed(2)} xG)${rankNote}${tag}.`;
      case 'CORNERS_OVER':
        return `Potensi tendangan sudut cukup tinggi${cornerHistNote}, mendukung Over ${pick.line}.`;
      case 'CORNERS_UNDER':
        return `Tempo tendangan sudut diperkirakan terkendali${cornerHistNote}, cocok untuk Under ${pick.line}.`;
      case 'CARDS_OVER':
        return `Potensi pelanggaran & kartu cukup tinggi${cardHistNote}, mendukung Over ${pick.line}.`;
      case 'CARDS_UNDER':
        return `Laga diproyeksikan relatif bersih${cardHistNote}, cocok untuk Under ${pick.line}.`;
      default:
        return `Kombinasi peluang terbaik (${toPct(pick.prob)}) dari xG ${lambdaH.toFixed(2)} vs ${lambdaA.toFixed(2)}${rankNote}${tag}.`;
    }
  }

  function pickClosestToIdeal(list, idealProb = 0.60, minProb = 0.42, maxProb = 0.80) {
    const filtered = list.filter(c => c.prob >= minProb && c.prob <= maxProb);
    const pool = filtered.length ? filtered : list;
    return [...pool].sort((a, b) => {
      const sa = (0.35 - Math.abs(a.prob - idealProb)) + (a.bonus || 0);
      const sb = (0.35 - Math.abs(b.prob - idealProb)) + (b.bonus || 0);
      return sb - sa;
    })[0];
  }

  // ---------- GENERATE ALL 10 MARKETS & BEST PICK PER MARKET ----------
  function calculateAllMarkets(lambdaH, lambdaA, homeName, awayName, sampleInfo, finalResult, hStats, aStats, standingInfo, oddsInfo, hBoxStats, aBoxStats) {
    const m = buildMatrix(lambdaH, lambdaA);

    let pHome = 0, pDraw = 0, pAway = 0, pBTTS = 0;
    const scoreList = [];

    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        const p = m[h][a];
        if (h > a) pHome += p;
        else if (h === a) pDraw += p;
        else pAway += p;
        if (h > 0 && a > 0) pBTTS += p;
        scoreList.push({ score: `${h}-${a}`, prob: p });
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

    const totalXg = lambdaH + lambdaA;
    const gapXg = lambdaH - lambdaA;

    // 1. 1X2
    const oneXtwo = { pHome, pDraw, pAway };

    // 2. Double Chance
    const dc = { p1X: pHome + pDraw, pX2: pDraw + pAway, p12: pHome + pAway };

    // 3. BTTS
    const btts = { yes: pBTTS, no: 1 - pBTTS };

    // 4. Total (Over/Under Standar)
    const totalLines = [1.5, 2.5, 3.5, 4.5].map(l => ({ line: l, ...calcTotalLine(m, l, 'total') }));

    // 5. Handicap Eropa
    const ehMinus1 = calcEH(-1);
    const ehPlus1 = calcEH(1);

    // 6. Total Individu (Home & Away)
    const total1Lines = [0.5, 1.5, 2.5].map(l => ({ line: l, ...calcTotalLine(m, l, 'home') }));
    const total2Lines = [0.5, 1.5, 2.5].map(l => ({ line: l, ...calcTotalLine(m, l, 'away') }));

    // 7. Total Asia
    const asianTotalLines = [1.75, 2.0, 2.25, 2.5, 2.75, 3.0, 3.25, 3.5].map(l => ({ line: l, ...calcTotalLine(m, l, 'total') }));

    // 8. Handicap Asia
    const ahLines = [-1.5, -1.25, -1.0, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5];
    const ahMarkets = ahLines.map(line => {
      const hRes = calcAsianHandicapFair(m, line, 'home');
      const aRes = calcAsianHandicapFair(m, -line, 'away');
      return { line, hLabel: formatLine(line), aLabel: formatLine(-line), hRes, aRes };
    });

    // 9. Tendangan Sudut (70% riwayat 5 laga + 30% baseline xG)
    const baseCorners = clamp(8.2 + (totalXg - 2.3) * 1.15 + Math.abs(gapXg) * 0.65, 7.5, 12.8);
    let histCorners = null;
    const hCornerSample = hBoxStats?.cornersSample || 0;
    const aCornerSample = aBoxStats?.cornersSample || 0;
    if (hCornerSample > 0 && aCornerSample > 0) {
      histCorners = (hBoxStats.cornersFor + aBoxStats.cornersAgainst) / 2 + (aBoxStats.cornersFor + hBoxStats.cornersAgainst) / 2;
    } else if (hCornerSample > 0) {
      histCorners = hBoxStats.cornersTotal;
    } else if (aCornerSample > 0) {
      histCorners = aBoxStats.cornersTotal;
    }

    const cornerMeta = {
      usedHistory: histCorners !== null,
      sampleLabel: `${hCornerSample}v${aCornerSample} laga`
    };
    const lambdaCorners = histCorners !== null
      ? clamp(histCorners * 0.70 + baseCorners * 0.30, 6.0, 14.5)
      : baseCorners;
    const cornerLines = [7.5, 8.5, 9.5, 10.5, 11.5].map(l => calcPoissonCountOU(lambdaCorners, l, 22));

    // 10. Kartu Kuning (70% riwayat 5 laga + 30% baseline duel/peringkat)
    const closenessBonus = clamp(0.75 - Math.abs(gapXg) * 0.55, 0, 0.75);
    const baseCards = clamp(3.35 + closenessBonus + (standingInfo && Math.abs(standingInfo.hRank - standingInfo.aRank) <= 4 ? 0.35 : 0), 2.8, 5.6);
    let histCards = null;
    const hCardSample = hBoxStats?.cardsSample || 0;
    const aCardSample = aBoxStats?.cardsSample || 0;
    if (hCardSample > 0 && aCardSample > 0) {
      histCards = hBoxStats.cardsFor + aBoxStats.cardsFor;
    } else if (hCardSample > 0) {
      histCards = hBoxStats.cardsTotal;
    } else if (aCardSample > 0) {
      histCards = aBoxStats.cardsTotal;
    }

    const cardMeta = {
      usedHistory: histCards !== null,
      sampleLabel: `${hCardSample}v${aCardSample} laga`
    };
    const lambdaCards = histCards !== null
      ? clamp(histCards * 0.70 + baseCards * 0.30, 1.8, 7.5)
      : baseCards;
    const cardLines = [2.5, 3.5, 4.5, 5.5].map(l => calcPoissonCountOU(lambdaCards, l, 14));

    const attachReason = (pickObj) => ({
      ...pickObj,
      odds: toFairOdds(pickObj.prob),
      reason: buildPickReason(pickObj, lambdaH, lambdaA, homeName, awayName, hStats, aStats, standingInfo, oddsInfo, sampleInfo, lambdaCorners, lambdaCards, cornerMeta, cardMeta)
    });

    // Best Pick untuk SETIAP Pasaran
    const best1X2 = attachReason([...[
      { market: '1X2', pick: `${homeName} Menang (1)`, prob: pHome, rule: '1X2_H' },
      { market: '1X2', pick: 'Seri (X)', prob: pDraw, rule: '1X2_D' },
      { market: '1X2', pick: `${awayName} Menang (2)`, prob: pAway, rule: '1X2_A' }
    ]].sort((a, b) => b.prob - a.prob)[0]);

    const bestDC = attachReason(pickClosestToIdeal([
      { market: 'Double Chance', pick: `1X (${homeName} / Seri)`, prob: dc.p1X, rule: 'DC_1X' },
      { market: 'Double Chance', pick: `X2 (Seri / ${awayName})`, prob: dc.pX2, rule: 'DC_X2' },
      { market: 'Double Chance', pick: `12 (${homeName} / ${awayName})`, prob: dc.p12, rule: 'DC_12', bonus: totalXg >= 2.7 ? 0.04 : -0.04 }
    ], 0.68, 0.50, 0.85));

    const bestBTTS = attachReason([...[
      { market: 'BTTS', pick: 'BTTS - Yes (Keduanya Gol)', prob: btts.yes, rule: 'BTTS_YES' },
      { market: 'BTTS', pick: 'BTTS - No', prob: btts.no, rule: 'BTTS_NO' }
    ]].sort((a, b) => b.prob - a.prob)[0]);

    const totalCandidates = [];
    totalLines.forEach(l => {
      totalCandidates.push({ market: 'Total Gol', pick: `Over ${l.line} Gol`, prob: l.overProb, rule: 'OU_OVER', line: l.line });
      totalCandidates.push({ market: 'Total Gol', pick: `Under ${l.line} Gol`, prob: l.underProb, rule: 'OU_UNDER', line: l.line });
    });
    const bestTotal = attachReason(pickClosestToIdeal(totalCandidates, 0.60, 0.48, 0.78));

    const bestEH = attachReason(pickClosestToIdeal([
      { market: 'Handicap', pick: `${homeName} (-1)`, prob: ehMinus1.hW, rule: 'EH_H', line: -1, bonus: gapXg >= 0.9 ? 0.08 : 0 },
      { market: 'Handicap', pick: `${awayName} (+1)`, prob: ehMinus1.aW, rule: 'EH_A', line: -1 },
      { market: 'Handicap', pick: `${homeName} (+1)`, prob: ehPlus1.hW, rule: 'EH_H', line: 1 },
      { market: 'Handicap', pick: `${awayName} (-1)`, prob: ehPlus1.aW, rule: 'EH_A', line: 1, bonus: gapXg <= -0.9 ? 0.08 : 0 }
    ], 0.60, 0.42, 0.80));

    const teamTotalCandidates = [];
    total1Lines.forEach(l => {
      teamTotalCandidates.push({ market: 'Total Individu', pick: `${homeName} Over ${l.line}`, prob: l.overProb, rule: 'T1_OVER', line: l.line });
      teamTotalCandidates.push({ market: 'Total Individu', pick: `${homeName} Under ${l.line}`, prob: l.underProb, rule: 'T1_UNDER', line: l.line });
    });
    total2Lines.forEach(l => {
      teamTotalCandidates.push({ market: 'Total Individu', pick: `${awayName} Over ${l.line}`, prob: l.overProb, rule: 'T2_OVER', line: l.line });
      teamTotalCandidates.push({ market: 'Total Individu', pick: `${awayName} Under ${l.line}`, prob: l.underProb, rule: 'T2_UNDER', line: l.line });
    });
    const bestTeamTotal = attachReason(pickClosestToIdeal(teamTotalCandidates, 0.62, 0.50, 0.79));

    const asianTotalCandidates = [];
    asianTotalLines.forEach(l => {
      asianTotalCandidates.push({ market: 'Total Asia', pick: `Asian Over ${l.line}`, prob: l.overProb, rule: 'AOU_OVER', line: l.line });
      asianTotalCandidates.push({ market: 'Total Asia', pick: `Asian Under ${l.line}`, prob: l.underProb, rule: 'AOU_UNDER', line: l.line });
    });
    const bestAsianTotal = attachReason(pickClosestToIdeal(asianTotalCandidates, 0.58, 0.48, 0.74));

    const ahCandidates = [];
    ahMarkets.forEach(row => {
      ahCandidates.push({ market: 'Handicap Asia', pick: `AH ${homeName} ${row.hLabel}`, prob: row.hRes.prob, rule: 'AH_H', line: row.line });
      ahCandidates.push({ market: 'Handicap Asia', pick: `AH ${awayName} ${row.aLabel}`, prob: row.aRes.prob, rule: 'AH_A', line: -row.line });
    });
    const bestAH = attachReason(pickClosestToIdeal(ahCandidates, 0.59, 0.48, 0.74));

    const cornerCandidates = [];
    cornerLines.forEach(l => {
      cornerCandidates.push({ market: 'Tendangan Sudut', pick: `Over ${l.line} Sudut`, prob: l.overProb, rule: 'CORNERS_OVER', line: l.line });
      cornerCandidates.push({ market: 'Tendangan Sudut', pick: `Under ${l.line} Sudut`, prob: l.underProb, rule: 'CORNERS_UNDER', line: l.line });
    });
    const bestCorners = attachReason(pickClosestToIdeal(cornerCandidates, 0.58, 0.48, 0.74));

    const cardCandidates = [];
    cardLines.forEach(l => {
      cardCandidates.push({ market: 'Kartu Kuning', pick: `Over ${l.line} Kartu`, prob: l.overProb, rule: 'CARDS_OVER', line: l.line });
      cardCandidates.push({ market: 'Kartu Kuning', pick: `Under ${l.line} Kartu`, prob: l.underProb, rule: 'CARDS_UNDER', line: l.line });
    });
    const bestCards = attachReason(pickClosestToIdeal(cardCandidates, 0.58, 0.48, 0.74));

    const marketPicks = {
      '1x2': best1X2,
      dc: bestDC,
      btts: bestBTTS,
      total: bestTotal,
      eh: bestEH,
      team_total: bestTeamTotal,
      asian_total: bestAsianTotal,
      asian_hc: bestAH,
      corners: bestCorners,
      cards: bestCards
    };

    const topPool = [best1X2, bestDC, bestTotal, bestBTTS, bestAH, bestTeamTotal]
      .filter(p => p.prob >= 0.48 && p.prob <= 0.78)
      .sort((a, b) => Math.abs(a.prob - 0.61) - Math.abs(b.prob - 0.61));

    const bestPick = topPool[0] || bestTotal;
    const otherPicks = Object.values(marketPicks)
      .filter(p => p.market !== bestPick.market)
      .slice(0, 3);

    const bestPickStatus = (finalResult && finalResult.isFinished)
      ? evaluatePick(bestPick, finalResult)
      : null;

    return {
      lambdaH, lambdaA, lambdaCorners, lambdaCards,
      cornerMeta, cardMeta,
      homeName, awayName, sampleInfo, finalResult, standingInfo, oddsInfo,
      bestPick, bestPickReason: bestPick.reason, bestPickStatus, otherPicks,
      marketPicks,
      oneXtwo, dc, btts,
      totalLines, ehMinus1, ehPlus1,
      total1Lines, total2Lines,
      asianTotalLines, ahMarkets,
      cornerLines, cardLines,
      topScores: scoreList.sort((a, b) => b.prob - a.prob).slice(0, 5)
    };
  }

  // ---------- 1. EXTRACT FORM 5 LAGA TERAKHIR ----------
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

  // ---------- 1B. EXTRACT RIWAYAT 5 LAGA UNTUK SUDUT & KARTU ----------
  function extractTeamStatValue(teamObj, names) {
    const stats = Array.isArray(teamObj?.statistics) ? teamObj.statistics : [];
    const match = stats.find(st => names.includes(String(st.name || '').toLowerCase()));
    if (!match || match.displayValue === undefined) return NaN;
    const val = parseFloat(match.displayValue);
    return isNaN(val) ? NaN : val;
  }

  async function fetchTeamRecentBoxscoreStats(leagueId, teamId, lastFiveEntry, excludeEventId) {
    if (!teamId) return null;

    const eventRefs = [];
    const seenIds = new Set();

    const pushRef = (id, slug) => {
      const sid = String(id || '');
      if (!sid || seenIds.has(sid) || (excludeEventId && sid === String(excludeEventId))) return;
      seenIds.add(sid);
      eventRefs.push({ id: sid, league: slug || leagueId || 'eng.1' });
    };

    if (lastFiveEntry && Array.isArray(lastFiveEntry.events)) {
      lastFiveEntry.events.slice(0, 6).forEach(evt => {
        const slug = evt.league?.slug || evt.competitions?.[0]?.league?.slug || leagueId;
        pushRef(evt.id, slug);
      });
    }

    if (eventRefs.length < 5) {
      const tryLeagues = Array.from(new Set([leagueId, 'all', 'eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1'].filter(Boolean)));
      for (const lId of tryLeagues.slice(0, 3)) {
        try {
          const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lId}/teams/${teamId}/schedule`);
          if (!res.ok) continue;
          const data = await res.json();
          const finished = (data.events || [])
            .filter(e => {
              const st = e.status?.type || e.competitions?.[0]?.status?.type;
              return st?.completed === true || st?.state === 'post';
            })
            .sort((a, b) => new Date(b.date) - new Date(a.date));

          finished.forEach(e => pushRef(e.id, e.league?.slug || lId));
          if (eventRefs.length >= 5) break;
        } catch (_) {}
      }
    }

    const targets = eventRefs.slice(0, 5);
    if (targets.length === 0) return null;

    const results = await Promise.allSettled(
      targets.map(ref => fetchMatchSummary(ref.league, ref.id))
    );

    let cForSum = 0, cAgSum = 0, cTotSum = 0, cWeight = 0, cSample = 0;
    let yForSum = 0, yTotSum = 0, yWeight = 0, ySample = 0;

    results.forEach((res, idx) => {
      if (res.status !== 'fulfilled' || !res.value) return;
      const teams = res.value?.boxscore?.teams;
      if (!Array.isArray(teams) || teams.length < 2) return;

      const me = teams.find(t => String(t.team?.id) === String(teamId));
      const opp = teams.find(t => String(t.team?.id) !== String(teamId));
      if (!me || !opp) return;

      const w = Math.max(1.0, 1.5 - idx * 0.12);

      const myCorners = extractTeamStatValue(me, ['woncorners', 'cornerkicks', 'corners']);
      const oppCorners = extractTeamStatValue(opp, ['woncorners', 'cornerkicks', 'corners']);
      if (!isNaN(myCorners) && !isNaN(oppCorners)) {
        cForSum += myCorners * w;
        cAgSum += oppCorners * w;
        cTotSum += (myCorners + oppCorners) * w;
        cWeight += w;
        cSample++;
      }

      const myCards = extractTeamStatValue(me, ['yellowcards', 'yellow_cards']);
      const oppCards = extractTeamStatValue(opp, ['yellowcards', 'yellow_cards']);
      if (!isNaN(myCards) && !isNaN(oppCards)) {
        yForSum += myCards * w;
        yTotSum += (myCards + oppCards) * w;
        yWeight += w;
        ySample++;
      }
    });

    if (cSample === 0 && ySample === 0) return null;

    return {
      cornersSample: cSample,
      cornersFor: cWeight > 0 ? cForSum / cWeight : 0,
      cornersAgainst: cWeight > 0 ? cAgSum / cWeight : 0,
      cornersTotal: cWeight > 0 ? cTotSum / cWeight : 0,
      cardsSample: ySample,
      cardsFor: yWeight > 0 ? yForSum / yWeight : 0,
      cardsTotal: yWeight > 0 ? yTotSum / yWeight : 0
    };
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

  // ---------- 3. EXTRACT ODDS ASLI ----------
  function mlToDecimal(ml) {
    const n = parseFloat(ml);
    if (isNaN(n) || n === 0) return NaN;
    return n < 0 ? 1 + (100 / (-n)) : 1 + (n / 100);
  }

  function extractRealOdds(summary, eventId) {
    let o1 = NaN, oX = NaN, o2 = NaN, ou = NaN;

    const pc = summary?.pickcenter?.[0];
    if (pc) {
      ou = parseFloat(pc.overUnder);
      o1 = mlToDecimal(pc.homeTeamOdds?.moneyLine);
      o2 = mlToDecimal(pc.awayTeamOdds?.moneyLine);
      oX = mlToDecimal(pc.drawOdds?.moneyLine);
    }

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

  // ---------- 4. FETCH KLASEMEN ----------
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

  function extractBoxscoreTotals(summary) {
    const teams = summary?.boxscore?.teams;
    if (!Array.isArray(teams) || teams.length < 2) {
      return { cornersTotal: null, yellowCardsTotal: null };
    }

    const sumStat = (names) => {
      let total = 0;
      let foundAny = false;
      teams.forEach(t => {
        const val = extractTeamStatValue(t, names);
        if (!isNaN(val)) {
          total += val;
          foundAny = true;
        }
      });
      return foundAny ? total : null;
    };

    return {
      cornersTotal: sumStat(['woncorners', 'cornerkicks', 'corners']),
      yellowCardsTotal: sumStat(['yellowcards', 'yellow_cards'])
    };
  }

  function extractScoreFromHeaderDOM() {
    const headerEl = document.getElementById('modal-score-header');
    if (!headerEl) return { isFinished: false, homeScore: NaN, awayScore: NaN, cornersTotal: null, yellowCardsTotal: null };
    const text = headerEl.textContent || '';
    const isFinished = /\b(FT|AET|PEN|Selesai|Full Time)\b/i.test(text);
    const scoreMatch = text.match(/\b(\d+)\s*[-–:]\s*(\d+)\b/);
    if (isFinished && scoreMatch) {
      return {
        isFinished: true,
        homeScore: parseInt(scoreMatch[1], 10),
        awayScore: parseInt(scoreMatch[2], 10),
        cornersTotal: null,
        yellowCardsTotal: null
      };
    }
    return { isFinished: false, homeScore: NaN, awayScore: NaN, cornersTotal: null, yellowCardsTotal: null };
  }

  function extractFinalScore(summary, ctx) {
    const boxTotals = extractBoxscoreTotals(summary);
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
          return { isFinished: true, homeScore: hs, awayScore: as, ...boxTotals };
        }
      }
    }

    if (ctx.isFinished && !isNaN(ctx.homeScore) && !isNaN(ctx.awayScore)) {
      return { isFinished: true, homeScore: ctx.homeScore, awayScore: ctx.awayScore, ...boxTotals };
    }

    const dom = extractScoreFromHeaderDOM();
    return { ...dom, ...boxTotals };
  }

  function resolveMatchState(summary, ctx) {
    const st = summary?.header?.competitions?.[0]?.status?.type;
    if (st?.state === 'pre' || st?.state === 'in' || st?.state === 'post') return st.state;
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
      return { homeName: candidates[0], awayName: candidates[1] };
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
      return `<span class="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold tracking-wide flex items-center gap-1.5 shrink-0"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>BENAR</span>`;
    }
    if (status === 'HALF_WIN') {
      return `<span class="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-emerald-300 text-[10px] font-bold tracking-wide shrink-0">½ BENAR</span>`;
    }
    if (status === 'HALF_LOSE') {
      return `<span class="px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-400/25 text-rose-300 text-[10px] font-bold tracking-wide shrink-0">½ SALAH</span>`;
    }
    if (status === 'LOSE') {
      return `<span class="px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-300 text-[10px] font-bold tracking-wide flex items-center gap-1.5 shrink-0"><span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>SALAH</span>`;
    }
    if (status === 'PUSH') {
      return `<span class="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.12] text-slate-200 text-[10px] font-bold tracking-wide shrink-0">SERI (PUSH)</span>`;
    }
    if (status === 'NO_STAT') {
      return `<span class="px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/[0.10] text-slate-400 text-[10px] font-semibold tracking-wide shrink-0">MENUNGGU DATA</span>`;
    }
    return '';
  }

  function renderRecommendationCard(pick, d, labelTitle) {
    if (!pick) return '';
    const risk = getRiskMeta(pick.prob);
    const lockBadge = getLockedStateLabel(d.lockedState);
    const status = (d.finalResult && d.finalResult.isFinished)
      ? evaluatePick(pick, d.finalResult)
      : null;

    let extraStatNote = '';
    if (d.finalResult?.isFinished) {
      if ((pick.rule === 'CORNERS_OVER' || pick.rule === 'CORNERS_UNDER') && d.finalResult.cornersTotal !== null && d.finalResult.cornersTotal !== undefined) {
        extraStatNote = `Total sudut <span class="text-slate-100 font-semibold tabular-nums">${d.finalResult.cornersTotal}</span>`;
      } else if ((pick.rule === 'CARDS_OVER' || pick.rule === 'CARDS_UNDER') && d.finalResult.yellowCardsTotal !== null && d.finalResult.yellowCardsTotal !== undefined) {
        extraStatNote = `Total kartu kuning <span class="text-slate-100 font-semibold tabular-nums">${d.finalResult.yellowCardsTotal}</span>`;
      } else {
        extraStatNote = `Skor akhir <span class="text-slate-100 font-semibold tabular-nums">${d.finalResult.homeScore} – ${d.finalResult.awayScore}</span>`;
      }
    }

    return `
      <div class="bg-[#11151d] border border-emerald-500/20 rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-400 shrink-0">${labelTitle}</span>
            <span class="w-1 h-1 rounded-full bg-slate-600 shrink-0"></span>
            <span class="text-[10px] font-medium text-slate-400 truncate">${pick.market}</span>
          </div>
          ${status ? renderResultBadge(status) : `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${risk.cls}">${risk.label}</span>`}
        </div>

        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-[15.5px] font-bold text-white tracking-tight leading-snug">${pick.pick}</div>
            <div class="flex flex-wrap items-center gap-1.5 mt-1">
              ${extraStatNote
                ? `<span class="text-[11px] text-slate-400">${extraStatNote}</span>`
                : `<span class="text-[11px] text-slate-500">Fair odds gabungan multi-faktor</span>`
              }
              ${lockBadge ? `<span class="text-[9.5px] font-semibold px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-slate-400">${lockBadge}</span>` : ''}
            </div>
          </div>
          <div class="text-right shrink-0 tabular-nums">
            <div class="text-[18px] font-bold text-white leading-none">${pick.odds || toFairOdds(pick.prob)}</div>
            <div class="text-[10.5px] font-medium text-emerald-400 mt-1">${toPct(pick.prob)}</div>
          </div>
        </div>

        <p class="pt-3 border-t border-white/[0.06] text-[11.5px] leading-relaxed text-slate-400">
          ${pick.reason}
        </p>
      </div>
    `;
  }

  function renderFilterPills() {
    const filters = [
      { id: 'top', label: 'Top Tips' },
      { id: '1x2', label: '1X2' },
      { id: 'dc', label: 'Double Chance' },
      { id: 'btts', label: 'BTTS' },
      { id: 'total', label: 'Total' },
      { id: 'eh', label: 'Handicap' },
      { id: 'team_total', label: 'Total Individu' },
      { id: 'asian_total', label: 'Total Asia' },
      { id: 'asian_hc', label: 'Handicap Asia' },
      { id: 'corners', label: 'Tendangan Sudut' },
      { id: 'cards', label: 'Kartu Kuning' }
    ];
    return `
      <div id="tips-filter-bar" class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 scroll-smooth">
        ${filters.map(f => `
          <button data-filter-id="${f.id}" onclick="window.setTipsFilter('${f.id}')" class="px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition border ${
            currentTipsFilter === f.id
              ? 'bg-slate-100 text-[#0b0e14] border-slate-100'
              : 'bg-[#11151d] text-slate-400 border-white/[0.07] hover:text-slate-100'
          }">${f.label}</button>
        `).join('')}
      </div>
    `;
  }

  function scrollActiveFilterIntoView(prevScrollLeft) {
    const bar = document.getElementById('tips-filter-bar');
    if (!bar) return;

    if (typeof prevScrollLeft === 'number') {
      bar.scrollLeft = prevScrollLeft;
    }

    const activeBtn = bar.querySelector(`[data-filter-id="${currentTipsFilter}"]`);
    if (!activeBtn) return;

    const targetLeft = activeBtn.offsetLeft - (bar.clientWidth / 2) + (activeBtn.offsetWidth / 2);
    const maxScroll = Math.max(0, bar.scrollWidth - bar.clientWidth);
    const clamped = Math.max(0, Math.min(targetLeft, maxScroll));

    requestAnimationFrame(() => {
      bar.scrollTo({ left: clamped, behavior: 'smooth' });
    });
  }

  function renderSplitGrid(leftLabel, leftOdds, leftProb, rightLabel, rightOdds, rightProb) {
    return `
      <div class="grid grid-cols-2 gap-1.5">
        <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0c0f15] border border-white/[0.05]">
          <span class="text-[11px] font-medium text-slate-300 truncate pr-1">${leftLabel}</span>
          <div class="flex items-center gap-1.5 tabular-nums shrink-0">
            ${leftProb !== undefined ? `<span class="text-[9.5px] text-slate-500">${toPct(leftProb)}</span>` : ''}
            <span class="text-[11.5px] font-bold text-white">${leftOdds}</span>
          </div>
        </div>
        <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0c0f15] border border-white/[0.05]">
          <span class="text-[11px] font-medium text-slate-300 truncate pr-1">${rightLabel}</span>
          <div class="flex items-center gap-1.5 tabular-nums shrink-0">
            ${rightProb !== undefined ? `<span class="text-[9.5px] text-slate-500">${toPct(rightProb)}</span>` : ''}
            <span class="text-[11.5px] font-bold text-white">${rightOdds}</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderOUBlock(title, lines, subtitle = '') {
    return `
      <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl p-3.5 space-y-2">
        <div class="flex items-center justify-between px-0.5">
          <span class="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">${title}</span>
          ${subtitle ? `<span class="text-[10px] text-slate-500">${subtitle}</span>` : ''}
        </div>
        <div class="space-y-1.5">
          ${lines.map(l =>
            renderSplitGrid(`Over ${l.line}`, l.overOdds, l.overProb, `Under ${l.line}`, l.underOdds, l.underProb)
          ).join('')}
        </div>
      </div>
    `;
  }

  function renderTipsContent() {
    const container = document.getElementById('mcontent-tips');
    if (!container || !currentTipsData) return;

    const prevScrollLeft = document.getElementById('tips-filter-bar')?.scrollLeft ?? 0;
    const d = currentTipsData;
    const mp = d.marketPicks || {};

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

    let topPickCard = renderRecommendationCard(d.bestPick, d, 'Rekomendasi Utama');
    let bodyHtml = '';

    if (currentTipsFilter === 'top') {
      const othersHtml = (d.otherPicks || []).map(p => {
        const st = d.finalResult?.isFinished ? evaluatePick(p, d.finalResult) : null;
        return `
          <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="text-[10px] font-medium uppercase tracking-wider text-slate-500 mb-0.5">${p.market}</div>
              <div class="text-[12.5px] font-semibold text-slate-100 truncate">${p.pick}</div>
            </div>
            <div class="flex items-center gap-2.5 shrink-0">
              ${st ? renderResultBadge(st) : ''}
              <div class="text-right tabular-nums">
                <div class="text-[13.5px] font-bold text-white">${p.odds || toFairOdds(p.prob)}</div>
                <div class="text-[10px] font-medium text-slate-500">${toPct(p.prob)}</div>
              </div>
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div class="space-y-2">${othersHtml}</div>
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Ringkasan Pasaran</div>
          ${marketRow(`${d.homeName} (1)`, d.oneXtwo.pHome, toFairOdds(d.oneXtwo.pHome))}
          ${marketRow('Seri (X)', d.oneXtwo.pDraw, toFairOdds(d.oneXtwo.pDraw))}
          ${marketRow(`${d.awayName} (2)`, d.oneXtwo.pAway, toFairOdds(d.oneXtwo.pAway))}
          ${marketRow('Over 2.5 Gol', d.totalLines[1].overProb, d.totalLines[1].overOdds)}
          ${marketRow('BTTS - Yes', d.btts.yes, toFairOdds(d.btts.yes))}
        </div>
      `;
    } else if (currentTipsFilter === '1x2') {
      topPickCard = renderRecommendationCard(mp['1x2'], d, 'Pilihan Terbaik 1X2');
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">1X2 Full Time</div>
          ${marketRow(`1 — ${d.homeName}`, d.oneXtwo.pHome, toFairOdds(d.oneXtwo.pHome))}
          ${marketRow('X — Seri', d.oneXtwo.pDraw, toFairOdds(d.oneXtwo.pDraw))}
          ${marketRow(`2 — ${d.awayName}`, d.oneXtwo.pAway, toFairOdds(d.oneXtwo.pAway))}
        </div>
      `;
    } else if (currentTipsFilter === 'dc') {
      topPickCard = renderRecommendationCard(mp.dc, d, 'Pilihan Terbaik Double Chance');
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Double Chance</div>
          ${marketRow(`1X (${d.homeName} / Seri)`, d.dc.p1X, toFairOdds(d.dc.p1X))}
          ${marketRow(`X2 (Seri / ${d.awayName})`, d.dc.pX2, toFairOdds(d.dc.pX2))}
          ${marketRow(`12 (${d.homeName} / ${d.awayName})`, d.dc.p12, toFairOdds(d.dc.p12))}
        </div>
      `;
    } else if (currentTipsFilter === 'btts') {
      topPickCard = renderRecommendationCard(mp.btts, d, 'Pilihan Terbaik BTTS');
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">BTTS (Kedua Tim Gol)</div>
          ${marketRow('Yes (Keduanya Gol)', d.btts.yes, toFairOdds(d.btts.yes))}
          ${marketRow('No (Salah Satu / 0-0)', d.btts.no, toFairOdds(d.btts.no))}
        </div>
      `;
    } else if (currentTipsFilter === 'total') {
      topPickCard = renderRecommendationCard(mp.total, d, 'Pilihan Terbaik Total');
      bodyHtml = renderOUBlock('Total Gol (Over / Under)', d.totalLines);
    } else if (currentTipsFilter === 'eh') {
      topPickCard = renderRecommendationCard(mp.eh, d, 'Pilihan Terbaik Handicap');
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-white/[0.05] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Handicap Eropa</div>
          ${marketRow(`${d.homeName} (-1)`, d.ehMinus1.hW, toFairOdds(d.ehMinus1.hW))}
          ${marketRow('Seri (-1)', d.ehMinus1.d, toFairOdds(d.ehMinus1.d))}
          ${marketRow(`${d.awayName} (+1)`, d.ehMinus1.aW, toFairOdds(d.ehMinus1.aW))}
          ${marketRow(`${d.homeName} (+1)`, d.ehPlus1.hW, toFairOdds(d.ehPlus1.hW))}
          ${marketRow('Seri (+1)', d.ehPlus1.d, toFairOdds(d.ehPlus1.d))}
          ${marketRow(`${d.awayName} (-1)`, d.ehPlus1.aW, toFairOdds(d.ehPlus1.aW))}
        </div>
      `;
    } else if (currentTipsFilter === 'team_total') {
      topPickCard = renderRecommendationCard(mp.team_total, d, 'Pilihan Terbaik Total Individu');
      bodyHtml =
        renderOUBlock(`Total 1 — ${d.homeName}`, d.total1Lines) +
        renderOUBlock(`Total 2 — ${d.awayName}`, d.total2Lines);
    } else if (currentTipsFilter === 'asian_total') {
      topPickCard = renderRecommendationCard(mp.asian_total, d, 'Pilihan Terbaik Total Asia');
      bodyHtml = renderOUBlock('Total Asia (Asian O/U)', d.asianTotalLines, 'Termasuk .25 / .75');
    } else if (currentTipsFilter === 'asian_hc') {
      topPickCard = renderRecommendationCard(mp.asian_hc, d, 'Pilihan Terbaik Handicap Asia');
      bodyHtml = `
        <div class="bg-[#11151d] border border-white/[0.06] rounded-2xl p-3.5 space-y-2">
          <div class="flex items-center justify-between px-0.5">
            <span class="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Handicap Asia</span>
            <span class="text-[10px] text-slate-500">Home / Away</span>
          </div>
          <div class="space-y-1.5">
            ${d.ahMarkets.map(row =>
              renderSplitGrid(`H ${row.hLabel}`, row.hRes.fairOdds, undefined, `A ${row.aLabel}`, row.aRes.fairOdds, undefined)
            ).join('')}
          </div>
        </div>
      `;
    } else if (currentTipsFilter === 'corners') {
      topPickCard = renderRecommendationCard(mp.corners, d, 'Pilihan Terbaik Tendangan Sudut');
      const sub = d.cornerMeta?.usedHistory
        ? `5L: ${d.cornerMeta.sampleLabel} · ~${d.lambdaCorners.toFixed(1)}`
        : `Proyeksi ~${d.lambdaCorners.toFixed(1)}`;
      bodyHtml = renderOUBlock('Tendangan Sudut (Corners)', d.cornerLines, sub);
    } else if (currentTipsFilter === 'cards') {
      topPickCard = renderRecommendationCard(mp.cards, d, 'Pilihan Terbaik Kartu Kuning');
      const sub = d.cardMeta?.usedHistory
        ? `5L: ${d.cardMeta.sampleLabel} · ~${d.lambdaCards.toFixed(1)}`
        : `Proyeksi ~${d.lambdaCards.toFixed(1)}`;
      bodyHtml = renderOUBlock('Kartu Kuning (Yellow Cards)', d.cardLines, sub);
    }

    container.innerHTML = renderFilterPills() + topPickCard + headerCard + bodyHtml + `
      <p class="text-[10px] text-slate-500 text-center pt-1 pb-2">
        Model multi-faktor (Form 5L, Klasemen, Odds, H2H & Boxscore 5L) · Semua pasaran terkunci otomatis.
      </p>
    `;

    scrollActiveFilterIntoView(prevScrollLeft);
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
    const locked = getLockedTipSnapshot(ctx.eventId);

    if (locked && locked.marketPicks) {
      let finalResult = locked.finalResult || { isFinished: false, homeScore: NaN, awayScore: NaN, cornersTotal: null, yellowCardsTotal: null };

      const domScore = extractScoreFromHeaderDOM();
      const isNowFinished = (ctx.isFinished && !isNaN(ctx.homeScore) && !isNaN(ctx.awayScore)) || domScore.isFinished || finalResult.isFinished;

      if (isNowFinished) {
        finalResult = {
          isFinished: true,
          homeScore: !isNaN(ctx.homeScore) ? ctx.homeScore : (domScore.isFinished ? domScore.homeScore : finalResult.homeScore),
          awayScore: !isNaN(ctx.awayScore) ? ctx.awayScore : (domScore.isFinished ? domScore.awayScore : finalResult.awayScore),
          cornersTotal: finalResult.cornersTotal ?? null,
          yellowCardsTotal: finalResult.yellowCardsTotal ?? null
        };

        if (finalResult.cornersTotal === null || finalResult.yellowCardsTotal === null) {
          const summary = await fetchMatchSummary(ctx.leagueId, ctx.eventId);
          const box = extractBoxscoreTotals(summary);
          if (box.cornersTotal !== null) finalResult.cornersTotal = box.cornersTotal;
          if (box.yellowCardsTotal !== null) finalResult.yellowCardsTotal = box.yellowCardsTotal;
        }
      }

      const bestPickStatus = finalResult.isFinished ? evaluatePick(locked.bestPick, finalResult) : null;

      currentTipsData = { ...locked, finalResult, bestPickStatus };
      renderTipsContent();
      return;
    }

    container.innerHTML = `
      <div class="flex flex-col items-center justify-center py-12 text-slate-500 gap-2">
        <i class="fa-solid fa-circle-notch fa-spin text-lg text-slate-300"></i>
        <p class="text-[11px] font-medium">Menganalisis form 5L, peringkat, odds, H2H, sudut & kartu...</p>
      </div>
    `;

    try {
      const [summary, standingInfo] = await Promise.all([
        fetchMatchSummary(ctx.leagueId, ctx.eventId),
        fetchStandingsData(ctx.leagueId, ctx.homeId, ctx.awayId, ctx.homeName, ctx.awayName)
      ]);
      const finalResult = extractFinalScore(summary, ctx);
      const matchState = resolveMatchState(summary, ctx);

      let hEntry = null, aEntry = null;
      let hStats = null, aStats = null;
      if (Array.isArray(summary?.lastFiveGames) && summary.lastFiveGames.length >= 2) {
        hEntry = summary.lastFiveGames.find(g => String(g.team?.id) === String(ctx.homeId)) || summary.lastFiveGames[0];
        aEntry = summary.lastFiveGames.find(g => String(g.team?.id) === String(ctx.awayId)) || summary.lastFiveGames[1];
        hStats = extractWeightedFromLastFive(hEntry, hEntry?.team?.id || ctx.homeId);
        aStats = extractWeightedFromLastFive(aEntry, aEntry?.team?.id || ctx.awayId);
      }

      const [sh, sa, hBoxStats, aBoxStats] = await Promise.all([
        hStats ? Promise.resolve(hStats) : fetchTeamGoalStats(ctx.leagueId, ctx.homeId, ctx.eventId),
        aStats ? Promise.resolve(aStats) : fetchTeamGoalStats(ctx.leagueId, ctx.awayId, ctx.eventId),
        fetchTeamRecentBoxscoreStats(ctx.leagueId, hEntry?.team?.id || ctx.homeId, hEntry, ctx.eventId),
        fetchTeamRecentBoxscoreStats(ctx.leagueId, aEntry?.team?.id || ctx.awayId, aEntry, ctx.eventId)
      ]);
      hStats = sh;
      aStats = sa;

      const h2h = extractH2HGoals(summary, ctx.homeId, ctx.awayId);
      const oddsInfo = extractRealOdds(summary, ctx.eventId);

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
        signals.push({ w: 0.20, h: standingInfo.lambdaH, a: standingInfo.lambdaA });
        labels.push(standingInfo.label);
      }

      if (oddsInfo) {
        signals.push({ w: 0.35, h: oddsInfo.lambdaH, a: oddsInfo.lambdaA });
        labels.push(oddsInfo.label);
      }

      if (h2h) {
        signals.push({ w: 0.10, h: clamp(h2h.hAvg, 0.30, 3.6), a: clamp(h2h.aAvg, 0.25, 3.4) });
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

      const calculated = calculateAllMarkets(lambdaH, lambdaA, ctx.homeName, ctx.awayName, sampleInfo, finalResult, hStats, aStats, standingInfo, oddsInfo, hBoxStats, aBoxStats);
      currentTipsData = { ...calculated, lockedState: matchState };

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
    if (typeof originalSwitch === 'function') originalSwitch(tabName);

    const tipsBtn = document.getElementById('mtab-tips');
    const tipsContent = document.getElementById('mcontent-tips');

    if (tabName === 'tips') {
      if (tipsContent) tipsContent.classList.remove('hidden');
      if (tipsBtn && typeof applyTabCapsuleState === 'function') applyTabCapsuleState(tipsBtn);
      window.loadMatchTipsTab();
    } else if (tipsContent) {
      tipsContent.classList.add('hidden');
    }
  };
})();
