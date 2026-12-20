// MODALS & DIALOG CONTROLLER MODULE (OBSIDIAN BOLD STYLE + FULLSCREEN ALL TABS + LIVE COUNTDOWN + CAPSULE TABS + AUTO-SYNC + FLOATING TOAST + MULTI-MATCH PiP + SHARE POSTER + LINEUP TEXT/PITCH TOGGLE + ANALYZER + PLAYER DETAIL + MOMENTUM + FOTMOB BATCH PHOTOS)

let globalModalZIndex = 50;
let modalCountdownTimer = null;

function ensureModalErrorBox() {
  const container = document.getElementById('modal-data-container');
  let errBox = document.getElementById('modal-error-state');
  if (!errBox && container && container.parentElement) {
    errBox = document.createElement('div');
    errBox.id = 'modal-error-state';
    errBox.className = 'hidden px-3 py-4';
    container.parentElement.appendChild(errBox);
  }
  return errBox;
}

// State analitik laga aktif (dipakai bersama oleh tab H2H, Odds, Stats, dan Summary)
let currentMatchAnalyticsState = {
  eventId: null,
  leagueId: null,
  homeId: null,
  awayId: null,
  homeName: '',
  awayName: '',
  homeForm: null,
  awayForm: null,
  homeSplit: null,
  awaySplit: null
};

function getNextZIndex() {
  globalModalZIndex += 2;
  return globalModalZIndex;
}

function checkResetZIndex() {
  const detailHidden = document.getElementById('detail-modal')?.classList.contains('hidden');
  const teamHidden = document.getElementById('team-detail-modal')?.classList.contains('hidden');
  const playerHidden = document.getElementById('player-detail-modal')?.classList.contains('hidden') ?? true;
  const leagueHidden = document.getElementById('league-modal')?.classList.contains('hidden');
  const settingsHidden = document.getElementById('settings-modal')?.classList.contains('hidden');
  if (detailHidden && teamHidden && playerHidden && leagueHidden && settingsHidden) {
    globalModalZIndex = 50;
  }
}

let globalAudioCtx = null;

function getAudioContext() {
  if (!globalAudioCtx) {
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (AudioCtxClass) globalAudioCtx = new AudioCtxClass();
  }
  if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
    globalAudioCtx.resume();
  }
  return globalAudioCtx;
}

function ensureModalMotionStyles() {
  if (document.getElementById('bgs-modal-motion-css')) return;
  const style = document.createElement('style');
  style.id = 'bgs-modal-motion-css';
  style.textContent = `
    @keyframes bgsTabFadeIn {
      0% { opacity: 0; transform: translateY(5px); }
      100% { opacity: 1; transform: translateY(0); }
    }
    @keyframes bgsEventPop {
      0% { opacity: 0; transform: translateY(10px) scale(0.98); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    .bgs-tab-enter {
      animation: bgsTabFadeIn 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .bgs-event-row {
      opacity: 0;
      animation: bgsEventPop 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    /* Full screen untuk semua tab detail pertandingan */
    #detail-modal #modal-data-container {
      width: 100% !important;
      max-width: 100% !important;
      padding-left: 8px !important;
      padding-right: 8px !important;
    }
    /* Container bar tab lebih ramping */
    #detail-modal .bgs-mtab-bar {
      padding: 4px 6px !important;
      gap: 4px !important;
      align-items: center !important;
    }
    /* Ukuran tab lebih proporsional & bentuk KAPSUL */
    #detail-modal [id^="mtab-"],
    #detail-modal .bgs-mtab-bar button {
      position: relative !important;
      z-index: 2 !important;
      flex: 0 0 auto !important;
      min-width: 0 !important;
      height: 30px !important;
      padding: 0 14px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 5px !important;
      font-size: 11px !important;
      line-height: 1 !important;
      white-space: nowrap !important;
      border-radius: 9999px !important;
      border: 1px solid transparent !important;
      background: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      opacity: 1 !important;
      visibility: visible !important;
      transition: color 0.18s ease, background-color 0.2s ease, border-color 0.2s ease !important;
    }
    #detail-modal [id^="mtab-"]::before,
    #detail-modal [id^="mtab-"]::after,
    #detail-modal .bgs-mtab-bar button::before,
    #detail-modal .bgs-mtab-bar button::after {
      content: none !important;
      display: none !important;
    }
    #detail-modal [id^="mtab-"] *,
    #detail-modal .bgs-mtab-bar button * {
      color: inherit !important;
      background: transparent !important;
      box-shadow: none !important;
    }
    #detail-modal [id^="mtab-"].bgs-mtab-active,
    #detail-modal .bgs-mtab-bar button.bgs-mtab-active {
      color: #f8fafc !important;
      -webkit-text-fill-color: #f8fafc !important;
      font-weight: 800 !important;
      background: rgba(255, 255, 255, 0.14) !important;
      border-color: rgba(255, 255, 255, 0.25) !important;
    }
    #detail-modal [id^="mtab-"].bgs-mtab-inactive,
    #detail-modal .bgs-mtab-bar button.bgs-mtab-inactive {
      color: #94a3b8 !important;
      -webkit-text-fill-color: #94a3b8 !important;
      font-weight: 600 !important;
      background: transparent !important;
      border-color: transparent !important;
    }
    /* Badge hitung mundur elegan & gagah */
    .bgs-countdown-badge {
      background: linear-gradient(180deg, #1f2737 0%, #121722 100%) !important;
      border: 1px solid rgba(255, 255, 255, 0.18) !important;
      color: #f1f5f9 !important;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.1) !important;
      letter-spacing: 0.1em !important;
    }
  `;
  document.head.appendChild(style);
}

function formatCleanClock(rawClock) {
  if (!rawClock) return "0'";
  const cleaned = String(rawClock).replace(/'/g, '').trim();
  return `${cleaned}'`;
}

// ==========================================
// LIVE COUNTDOWN TIMER (SEBELUM KICK-OFF)
// ==========================================
function stopModalCountdown() {
  if (modalCountdownTimer) {
    clearInterval(modalCountdownTimer);
    modalCountdownTimer = null;
  }
}

function formatCountdownText(targetMs) {
  const diff = Math.max(0, targetMs - Date.now());
  if (diff <= 0) return 'Segera mulai';

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');

  if (days > 0) return `${days}h ${pad(hours)}j ${pad(mins)}m`;
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

function startModalCountdown(dateIso, elementId = 'modal-match-countdown') {
  stopModalCountdown();
  const targetMs = new Date(dateIso).getTime();
  if (isNaN(targetMs)) return;

  const tick = () => {
    const el = document.getElementById(elementId);
    if (!el) {
      stopModalCountdown();
      return;
    }
    const text = formatCountdownText(targetMs);
    el.textContent = text;
    if (text === 'Segera mulai') stopModalCountdown();
  };

  tick();
  modalCountdownTimer = setInterval(tick, 1000);
}

// ==========================================
// FLOATING ANIMATED EVENT TOAST (NOTIFIKASI MENGAMBANG)
// ==========================================
const FLOATING_TOAST_META = {
  goal: {
    title: 'GOOOAAAL!',
    icon: 'fa-solid fa-futbol fa-bounce',
    accent: 'border-emerald-500/40 bg-[#131822]/95',
    badgeBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
  },
  kickoff1: {
    title: 'KICK OFF BABAK 1',
    icon: 'fa-solid fa-whistle fa-beat-fade',
    accent: 'border-sky-500/40 bg-[#131822]/95',
    badgeBg: 'bg-sky-500/15 text-sky-400 border-sky-500/30'
  },
  kickoff2: {
    title: 'KICK OFF BABAK 2',
    icon: 'fa-solid fa-play fa-beat-fade',
    accent: 'border-sky-500/40 bg-[#131822]/95',
    badgeBg: 'bg-sky-500/15 text-sky-400 border-sky-500/30'
  },
  halftime: {
    title: 'HALF TIME (HT)',
    icon: 'fa-solid fa-pause fa-fade',
    accent: 'border-amber-500/40 bg-[#131822]/95',
    badgeBg: 'bg-amber-500/15 text-amber-400 border-amber-500/30'
  },
  fulltime: {
    title: 'FULL TIME (FT)',
    icon: 'fa-solid fa-flag-checkered fa-bounce',
    accent: 'border-emerald-500/40 bg-[#131822]/95',
    badgeBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
  },
  yellow: {
    title: 'KARTU KUNING',
    icon: 'fa-solid fa-square fa-shake text-amber-400',
    accent: 'border-amber-500/40 bg-[#131822]/95',
    badgeBg: 'bg-amber-500/15 text-amber-400 border-amber-500/30'
  },
  red: {
    title: 'KARTU MERAH!',
    icon: 'fa-solid fa-square fa-shake text-rose-500',
    accent: 'border-rose-500/50 bg-[#131822]/95',
    badgeBg: 'bg-rose-500/15 text-rose-400 border-rose-500/30'
  },
  corner: {
    title: 'TENDANGAN SUDUT',
    icon: 'fa-solid fa-flag fa-beat',
    accent: 'border-indigo-500/40 bg-[#131822]/95',
    badgeBg: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
  },
  lineup: {
    title: 'LINEUP RESMI RILIS',
    icon: 'fa-solid fa-users-line fa-fade',
    accent: 'border-teal-500/40 bg-[#131822]/95',
    badgeBg: 'bg-teal-500/15 text-teal-400 border-teal-500/30'
  },
  warning: {
    title: 'INFO',
    icon: 'fa-solid fa-circle-info',
    accent: 'border-white/15 bg-[#131822]/95',
    badgeBg: 'bg-white/[0.08] text-slate-300 border-white/10'
  }
};

function ensureFloatingToastContainer() {
  let container = document.getElementById('bgs-floating-toast-stack');
  if (!container) {
    container = document.createElement('div');
    container.id = 'bgs-floating-toast-stack';
    container.className = 'fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-sm space-y-2 pointer-events-none';
    document.body.appendChild(container);
  }
  return container;
}

function showFloatingMatchToast(type, subtitle, detailText = '', onClickPayload = null) {
  if (typeof soundSettings !== 'undefined') {
    if (!soundSettings.master && type !== 'warning') return;
    if (soundSettings.floatingToast === false && type !== 'warning') return;
    if (type !== 'warning' && soundSettings[type] === false) return;
  }

  const meta = FLOATING_TOAST_META[type] || FLOATING_TOAST_META.goal;
  const container = ensureFloatingToastContainer();

  while (container.children.length >= 2) {
    container.firstElementChild?.remove();
  }

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto rounded-2xl border ${meta.accent} backdrop-blur-md p-3 shadow-2xl flex items-center gap-3 transition-all duration-300 transform -translate-y-6 opacity-0 cursor-pointer`;

  toast.innerHTML = `
    <div class="w-9 h-9 rounded-xl border ${meta.badgeBg} flex items-center justify-center shrink-0 text-sm">
      <i class="${meta.icon}"></i>
    </div>
    <div class="min-w-0 flex-1">
      <div class="flex items-center justify-between gap-1">
        <span class="text-[10px] font-black tracking-wider uppercase text-white">${meta.title}</span>
        <span class="text-[9px] text-slate-400 font-semibold">FAVORIT</span>
      </div>
      <div class="text-xs font-extrabold text-slate-100 truncate mt-0.5">${subtitle}</div>
      ${detailText ? `<div class="text-[10.5px] text-slate-400 truncate mt-0.5">${detailText}</div>` : ''}
    </div>
    <button class="text-slate-500 hover:text-white p-1 shrink-0" aria-label="Tutup">
      <i class="fa-solid fa-xmark text-xs"></i>
    </button>
  `;

  toast.onclick = (e) => {
    if (e.target.closest('button')) {
      toast.remove();
      return;
    }
    if (onClickPayload && onClickPayload.eventId) {
      openMatchDetail(onClickPayload.leagueId, onClickPayload.eventId, onClickPayload.leagueName);
    }
    toast.remove();
  };

  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('-translate-y-6', 'opacity-0');
    toast.classList.add('translate-y-0', 'opacity-100');
  });

  setTimeout(() => {
    toast.classList.add('-translate-y-4', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

// ==========================================
// PEMANTAU EVENT LAGA / TIM FAVORIT (AUTO TOAST + SOUND)
// ==========================================
const favoriteLiveSnapshots = new Map();
const triggeredFavoriteEventKeys = new Set();

function isEventOrTeamFavorited(evt) {
  if (!evt) return false;
  const comp = evt.competitions?.[0];
  const homeId = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.id;
  const awayId = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.id;
  const matchFav = typeof isFavorite === 'function' ? isFavorite(evt.id) : false;
  const homeFav = typeof isTeamFavorite === 'function' ? isTeamFavorite(homeId) : false;
  const awayFav = typeof isTeamFavorite === 'function' ? isTeamFavorite(awayId) : false;
  return matchFav || homeFav || awayFav;
}

function buildDetailEventKey(eventId, d, idx) {
  const txt = String(d.type?.text || d.text || '').toLowerCase();
  const clock = String(d.clock?.displayValue || idx).replace(/'/g, '').trim();
  const pName = d.participants?.[0]?.athlete?.displayName || '';
  return `${eventId}_det_${txt}_${clock}_${pName}`;
}

function processFavoriteLiveNotification(evt) {
  if (!evt || !isEventOrTeamFavorited(evt)) return;

  const comp = evt.competitions?.[0];
  if (!comp) return;

  const home = comp.competitors?.find(c => c.homeAway === 'home');
  const away = comp.competitors?.find(c => c.homeAway === 'away');
  const homeName = home?.team?.shortDisplayName || home?.team?.displayName || 'Home';
  const awayName = away?.team?.shortDisplayName || away?.team?.displayName || 'Away';
  const hScore = Number(home?.score) || 0;
  const aScore = Number(away?.score) || 0;
  const state = evt.status?.type?.state || 'pre';
  const shortDetail = String(evt.status?.type?.shortDetail || '').toUpperCase();
  const matchTitle = `${homeName} ${hScore} - ${aScore} ${awayName}`;
  const clickPayload = {
    leagueId: evt.leagueId || 'all',
    eventId: evt.id,
    leagueName: evt.leagueName || 'Pertandingan'
  };

  const detailsList = evt.details || comp.details || [];
  const prev = favoriteLiveSnapshots.get(String(evt.id));

  if (!prev) {
    if (Array.isArray(detailsList)) {
      detailsList.forEach((d, idx) => {
        triggeredFavoriteEventKeys.add(buildDetailEventKey(evt.id, d, idx));
      });
    }
    favoriteLiveSnapshots.set(String(evt.id), {
      state,
      shortDetail,
      hScore,
      aScore
    });
    return;
  }

  if (prev.state === 'pre' && state === 'in') {
    const key = `${evt.id}_ko1`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('kickoff1');
      showFloatingMatchToast('kickoff1', `${homeName} vs ${awayName}`, 'Pertandingan telah dimulai!', clickPayload);
    }
  }

  if (prev.shortDetail !== 'HT' && shortDetail === 'HT') {
    const key = `${evt.id}_ht`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('halftime');
      showFloatingMatchToast('halftime', matchTitle, 'Babak pertama berakhir (HT)', clickPayload);
    }
  }

  if (prev.shortDetail === 'HT' && state === 'in' && shortDetail !== 'HT') {
    const key = `${evt.id}_ko2`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('kickoff2');
      showFloatingMatchToast('kickoff2', matchTitle, 'Babak kedua dimulai!', clickPayload);
    }
  }

  if (state === 'in' && (hScore > prev.hScore || aScore > prev.aScore)) {
    const scorerSide = hScore > prev.hScore ? homeName : awayName;
    const key = `${evt.id}_goal_${hScore}_${aScore}`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('goal');
      showFloatingMatchToast('goal', matchTitle, `Gol dicetak oleh ${scorerSide} (${shortDetail || 'LIVE'})`, clickPayload);
    }
  }

  if (prev.state === 'in' && state === 'post') {
    const key = `${evt.id}_ft`;
    if (!triggeredFavoriteEventKeys.has(key)) {
      triggeredFavoriteEventKeys.add(key);
      playEventSound('fulltime');
      showFloatingMatchToast('fulltime', matchTitle, 'Pertandingan selesai (FT)', clickPayload);
    }
  }

  if (state === 'in' && Array.isArray(detailsList)) {
    detailsList.forEach((d, idx) => {
      const evKey = buildDetailEventKey(evt.id, d, idx);
      if (triggeredFavoriteEventKeys.has(evKey)) return;
      triggeredFavoriteEventKeys.add(evKey);

      const txt = String(d.type?.text || d.text || '').toLowerCase();
      const rawClock = String(d.clock?.displayValue || idx).replace(/'/g, '').trim();
      const pName = d.participants?.[0]?.athlete?.displayName || '';

      if (txt.includes('red') || txt.includes('merah')) {
        playEventSound('red');
        showFloatingMatchToast('red', matchTitle, `Kartu Merah ${pName ? '(' + pName + ')' : ''} • ${rawClock}'`, clickPayload);
      } else if (txt.includes('yellow') || txt.includes('kuning')) {
        playEventSound('yellow');
        showFloatingMatchToast('yellow', matchTitle, `Kartu Kuning ${pName ? '(' + pName + ')' : ''} • ${rawClock}'`, clickPayload);
      } else if (txt.includes('corner') || txt.includes('sudut')) {
        playEventSound('corner');
        showFloatingMatchToast('corner', matchTitle, `Tendangan Sudut • ${rawClock}'`, clickPayload);
      }
    });
  }

  favoriteLiveSnapshots.set(String(evt.id), {
    state,
    shortDetail,
    hScore,
    aScore
  });
}

// ==========================================
// MULTI-MATCH FLOATING WIDGET (IN-APP CARD + HD EXTERNAL PiP KELUAR WEB)
// ==========================================
const PINNED_FLOAT_MATCHES_KEY = 'bgs_pinned_float_matches_v2';
const MAX_PINNED_FLOAT_MATCHES = 3;

let currentModalMatchSnapshot = null;
let currentPosterMatchData = null;

let pinnedFloatMatches = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(PINNED_FLOAT_MATCHES_KEY) || 'null');
    if (Array.isArray(saved)) return saved.slice(0, MAX_PINNED_FLOAT_MATCHES);
    const legacy = JSON.parse(localStorage.getItem('bgs_pinned_float_match_v1') || 'null');
    if (legacy && legacy.eventId) {
      localStorage.removeItem('bgs_pinned_float_match_v1');
      return [legacy];
    }
  } catch (e) {}
  return [];
})();

let pipCanvas = null;
let pipVideo = null;
let pipLogoCache = {};

function initPiPElements() {
  if (!pipCanvas) {
    pipCanvas = document.createElement('canvas');
    pipCanvas.width = 640;
    pipCanvas.height = 640;
  }

  if (!pipVideo) {
    pipVideo = document.createElement('video');
    pipVideo.muted = true;
    pipVideo.playsInline = true;
    pipVideo.style.position = 'fixed';
    pipVideo.style.width = '1px';
    pipVideo.style.height = '1px';
    pipVideo.style.opacity = '0';
    pipVideo.style.pointerEvents = 'none';
    document.body.appendChild(pipVideo);
  }
}

function loadPiPLogoImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    if (pipLogoCache[url]) return resolve(pipLogoCache[url]);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      pipLogoCache[url] = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, radius);
  } else {
    ctx.rect(x, y, width, height);
  }
}

async function drawFloatingScoreToCanvas() {
  if (!pinnedFloatMatches.length) return;
  initPiPElements();

  const ctx = pipCanvas.getContext('2d');
  const w = pipCanvas.width;
  const h = pipCanvas.height;

  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#131822';
  drawRoundedRectPath(ctx, 20, 20, w - 40, h - 40, 44);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const logoPairs = await Promise.all(
    pinnedFloatMatches.map(async (m) => ({
      homeImg: await loadPiPLogoImage(m.homeLogo),
      awayImg: await loadPiPLogoImage(m.awayLogo)
    }))
  );

  if (pinnedFloatMatches.length === 1) {
    const m = pinnedFloatMatches[0];
    const { homeImg, awayImg } = logoPairs[0];
    const isLive = m.state === 'in';

    const cleanLeague = (m.leagueName || 'LIVE SCORE')
      .replace(/20\d{2}[\s/-]*\d{2}/g, '')
      .trim()
      .toUpperCase();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cleanLeague.substring(0, 24) || 'BGS SCOREHUB', w / 2, 82);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 108);
    ctx.lineTo(w - 60, 108);
    ctx.stroke();

    const drawSingleTeam = (img, name, centerX) => {
      const boxSize = 136;
      const boxY = 165;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      drawRoundedRectPath(ctx, centerX - boxSize / 2, boxY, boxSize, boxSize, 32);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const logoSize = 96;
      const logoPad = (boxSize - logoSize) / 2;

      if (img) {
        const ratio = Math.min(logoSize / (img.width || logoSize), logoSize / (img.height || logoSize));
        const drawW = (img.width || logoSize) * ratio;
        const drawH = (img.height || logoSize) * ratio;
        ctx.drawImage(
          img,
          centerX - drawW / 2,
          boxY + logoPad + (logoSize - drawH) / 2,
          drawW,
          drawH
        );
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '900 32px sans-serif';
        ctx.fillText((name || 'T').substring(0, 3).toUpperCase(), centerX, boxY + 80);
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((name || '').substring(0, 11), centerX, 348);
    };

    drawSingleTeam(homeImg, m.homeName, 145);
    drawSingleTeam(awayImg, m.awayName, w - 145);

    const scoreText = m.state === 'pre' ? 'VS' : `${m.homeScore} - ${m.awayScore}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(scoreText, w / 2, 260);

    const pillW = 190;
    const pillH = 54;
    const pillX = w / 2 - pillW / 2;
    const pillY = 420;

    ctx.fillStyle = isLive ? 'rgba(244, 63, 94, 0.22)' : 'rgba(255, 255, 255, 0.08)';
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 27);
    ctx.fill();

    ctx.strokeStyle = isLive ? 'rgba(244, 63, 94, 0.45)' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isLive ? '#fb7185' : '#cbd5e1';
    ctx.font = '800 26px sans-serif';
    ctx.fillText(m.minuteLabel || 'LIVE', w / 2, pillY + 36);
    return;
  }

  ctx.fillStyle = '#10b981';
  ctx.font = '900 21px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`BGS LIVE • ${pinnedFloatMatches.length} LAGA`, 46, 74);

  const count = pinnedFloatMatches.length;
  const startY = 104;
  const availH = h - startY - 36;
  const gap = 16;
  const rowH = (availH - gap * (count - 1)) / count;

  pinnedFloatMatches.forEach((m, idx) => {
    const { homeImg, awayImg } = logoPairs[idx];
    const rowY = startY + idx * (rowH + gap);
    const centerY = rowY + rowH / 2;
    const isLive = m.state === 'in';

    ctx.fillStyle = '#1a2130';
    drawRoundedRectPath(ctx, 36, rowY, w - 72, rowH, 26);
    ctx.fill();

    ctx.strokeStyle = isLive ? 'rgba(244, 63, 94, 0.35)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const drawRowLogo = (img, xCenter) => {
      const size = count === 2 ? 64 : 52;
      if (img) {
        const ratio = Math.min(size / (img.width || size), size / (img.height || size));
        const dw = (img.width || size) * ratio;
        const dh = (img.height || size) * ratio;
        ctx.drawImage(img, xCenter - dw / 2, centerY - dh / 2, dw, dh);
      } else {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(xCenter, centerY, size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawRowLogo(homeImg, 84);
    ctx.fillStyle = '#f8fafc';
    ctx.font = count === 2 ? '800 24px sans-serif' : '800 21px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText((m.homeName || '').substring(0, 8), 124, centerY + 8);

    const scoreText = m.state === 'pre' ? 'VS' : `${m.homeScore}-${m.awayScore}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = count === 2 ? '900 38px sans-serif' : '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(scoreText, 305, centerY + 11);

    ctx.fillStyle = '#f8fafc';
    ctx.font = count === 2 ? '800 24px sans-serif' : '800 21px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText((m.awayName || '').substring(0, 8), 452, centerY + 8);
    drawRowLogo(awayImg, 492);

    const badgeW = 68;
    const badgeH = 38;
    const badgeX = w - 46 - badgeW;
    const badgeY = centerY - badgeH / 2;

    ctx.fillStyle = isLive ? 'rgba(244, 63, 94, 0.25)' : 'rgba(255, 255, 255, 0.08)';
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 14);
    ctx.fill();

    ctx.fillStyle = isLive ? '#fb7185' : '#cbd5e1';
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((m.minuteLabel || 'LIVE').substring(0, 6), badgeX + badgeW / 2, centerY + 6);
  });
}

async function startExternalFloatingPiP() {
  if (!pinnedFloatMatches.length) return;

  if (!('pictureInPictureEnabled' in document)) {
    showFloatingMatchToast('warning', 'Tidak Didukung', 'Browser ini tidak mendukung Picture-in-Picture luar layar.');
    return;
  }

  try {
    await drawFloatingScoreToCanvas();

    if (!pipVideo.srcObject) {
      pipVideo.srcObject = pipCanvas.captureStream(5);
    }

    await pipVideo.play();
    if (document.pictureInPictureElement !== pipVideo) {
      await pipVideo.requestPictureInPicture();
    }
  } catch (err) {
    console.error('PiP Error:', err);
    showFloatingMatchToast('warning', 'Gagal Mengapungkan', 'Aktifkan izin Picture-in-Picture di pengaturan browser HP.');
  }
}

function isMatchPinnedFloat(eventId) {
  if (!eventId) return false;
  return pinnedFloatMatches.some(m => String(m.eventId) === String(eventId));
}

function savePinnedFloatMatches() {
  localStorage.setItem(PINNED_FLOAT_MATCHES_KEY, JSON.stringify(pinnedFloatMatches));
}

function pinFloatingMatch(leagueId, eventId, leagueName) {
  const targetId = String(eventId || currentOpenModal?.eventId || currentModalMatchSnapshot?.eventId || '');
  if (!targetId) return;

  const existingIdx = pinnedFloatMatches.findIndex(m => String(m.eventId) === targetId);
  if (existingIdx !== -1) {
    unpinFloatingMatch(targetId);
    showFloatingMatchToast('warning', 'Sematkan Dilepas', 'Pertandingan dihapus dari kartu mengambang.');
    return;
  }

  const evt = (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents))
    ? cachedEvents.find(e =>
        String(e.id) === targetId ||
        String(e.competitions?.[0]?.id) === targetId
      )
    : null;

  let item = null;

  if (evt) {
    const comp = evt.competitions?.[0];
    const home = comp?.competitors?.find(c => c.homeAway === 'home') || comp?.competitors?.[0];
    const away = comp?.competitors?.find(c => c.homeAway === 'away') || comp?.competitors?.[1];

    item = {
      leagueId: evt.leagueId || leagueId || 'all',
      eventId: targetId,
      leagueName: evt.leagueName || leagueName || 'Pertandingan',
      homeName: home?.team?.shortDisplayName || home?.team?.displayName || 'Home',
      awayName: away?.team?.shortDisplayName || away?.team?.displayName || 'Away',
      homeLogo: typeof getTeamLogo === 'function' ? getTeamLogo(home?.team) : (home?.team?.logo || ''),
      awayLogo: typeof getTeamLogo === 'function' ? getTeamLogo(away?.team) : (away?.team?.logo || ''),
      homeScore: home?.score ?? '-',
      awayScore: away?.score ?? '-',
      state: evt.status?.type?.state || 'pre',
      minuteLabel: formatFloatingMatchMinute(evt)
    };
  } else if (currentModalMatchSnapshot && String(currentModalMatchSnapshot.eventId) === targetId) {
    item = { ...currentModalMatchSnapshot };
  }

  if (!item) return;

  if (pinnedFloatMatches.length >= MAX_PINNED_FLOAT_MATCHES) {
    pinnedFloatMatches.shift();
  }
  pinnedFloatMatches.push(item);

  savePinnedFloatMatches();
  renderFloatingMatchWidget();
  updatePinButtonStateInModal(targetId);

  if (document.pictureInPictureElement) {
    drawFloatingScoreToCanvas();
  }
  showFloatingMatchToast(
    'warning',
    `Laga Disematkan (${pinnedFloatMatches.length}/${MAX_PINNED_FLOAT_MATCHES})`,
    'Tekan ikon PiP pada kartu mini untuk mengapungkan di luar layar.'
  );
}

function unpinFloatingMatch(eventId = null) {
  if (eventId) {
    pinnedFloatMatches = pinnedFloatMatches.filter(m => String(m.eventId) !== String(eventId));
  } else {
    pinnedFloatMatches = [];
  }

  savePinnedFloatMatches();
  renderFloatingMatchWidget();
  if (eventId) updatePinButtonStateInModal(eventId);

  if (pinnedFloatMatches.length === 0) {
    document.getElementById('bgs-floating-match-widget')?.remove();
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
  } else if (document.pictureInPictureElement) {
    drawFloatingScoreToCanvas();
  }
}

function updatePinButtonStateInModal(eventId) {
  const btn = document.getElementById('btn-pin-floating-match');
  if (!btn) return;
  const pinned = isMatchPinnedFloat(eventId);
  btn.className = `w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
    pinned
      ? 'bg-amber-500/20 border-amber-400/40 text-amber-400'
      : 'bg-white/[0.06] border-white/[0.08] text-slate-200 hover:bg-white/[0.14] hover:text-emerald-400'
  }`;
  btn.title = pinned
    ? `Lepas Sematan (${pinnedFloatMatches.length}/${MAX_PINNED_FLOAT_MATCHES})`
    : 'Apungkan Skor';
}

function formatFloatingMatchMinute(evt) {
  const state = evt?.status?.type?.state;
  if (state === 'in') {
    return evt.status?.type?.shortDetail || 'LIVE';
  }
  if (state === 'post') {
    return 'FT';
  }
  try {
    const d = new Date(evt.date);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return 'PRE';
  }
}

function syncFloatingMatchWidgetFromEvents(eventsList) {
  if (!pinnedFloatMatches.length || !Array.isArray(eventsList)) return;
  let updated = false;

  pinnedFloatMatches.forEach(m => {
    const found = eventsList.find(e =>
      String(e.id) === String(m.eventId) ||
      String(e.competitions?.[0]?.id) === String(m.eventId)
    );
    if (!found) return;

    const comp = found.competitions?.[0];
    const home = comp?.competitors?.find(c => c.homeAway === 'home') || comp?.competitors?.[0];
    const away = comp?.competitors?.find(c => c.homeAway === 'away') || comp?.competitors?.[1];

    m.homeScore = home?.score ?? m.homeScore;
    m.awayScore = away?.score ?? m.awayScore;
    m.state = found.status?.type?.state || m.state;
    m.minuteLabel = formatFloatingMatchMinute(found);
    updated = true;
  });

  if (updated) {
    savePinnedFloatMatches();
    renderFloatingMatchWidget();
    if (document.pictureInPictureElement) {
      drawFloatingScoreToCanvas();
    }
  }
}

function renderFloatingMatchWidget() {
  let widget = document.getElementById('bgs-floating-match-widget');
  if (!pinnedFloatMatches.length) {
    if (widget) widget.remove();
    return;
  }

  if (!widget) {
    widget = document.createElement('div');
    widget.id = 'bgs-floating-match-widget';
    widget.className = 'fixed bottom-36 left-3 z-[95] bg-[#131822]/95 backdrop-blur-xl border border-white/10 rounded-2xl p-2 shadow-2xl select-none touch-none cursor-grab active:cursor-grabbing max-w-[260px]';
    document.body.appendChild(widget);
    makeElementDraggable(widget);
  }

  const rowsHtml = pinnedFloatMatches.map(m => {
    const isLive = m.state === 'in';
    const scoreDisplay = m.state === 'pre' ? 'VS' : `${m.homeScore}-${m.awayScore}`;
    const safeLeague = (m.leagueName || '').replace(/'/g, "\\'");

    return `
      <div class="flex items-center justify-between gap-1.5 py-1.5 px-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] transition">
        <div onclick="openMatchDetail('${m.leagueId}', '${m.eventId}', '${safeLeague}')" class="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer">
          <img src="${m.homeLogo}" class="w-4 h-4 object-contain shrink-0" alt="">
          <span class="text-[10px] font-bold text-slate-200 truncate w-11">${m.homeName}</span>
          <span class="text-[10.5px] font-black text-white tabular-nums px-1">${scoreDisplay}</span>
          <span class="text-[10px] font-bold text-slate-200 truncate w-11 text-right">${m.awayName}</span>
          <img src="${m.awayLogo}" class="w-4 h-4 object-contain shrink-0" alt="">
          <span class="text-[8px] font-extrabold px-1.5 py-0.5 rounded-full tabular-nums shrink-0 ${
            isLive
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
              : 'bg-white/[0.07] text-slate-400'
          }">${m.minuteLabel}</span>
        </div>
        <button onclick="unpinFloatingMatch('${m.eventId}')" class="w-4 h-4 rounded-full hover:bg-rose-500/25 text-slate-500 hover:text-rose-300 flex items-center justify-center text-[9px] shrink-0" title="Hapus Laga">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    `;
  }).join('');

  widget.innerHTML = `
    <div class="flex items-center justify-between px-1.5 pb-1.5 mb-1 border-b border-white/[0.06]">
      <span class="text-[9px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
        <i class="fa-solid fa-thumbtack text-[8px]"></i> Pantau (${pinnedFloatMatches.length}/${MAX_PINNED_FLOAT_MATCHES})
      </span>
      <div class="flex items-center gap-1">
        <button onclick="startExternalFloatingPiP()" class="px-1.5 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-[9px] font-bold flex items-center gap-1" title="Apungkan di Luar Layar">
          <i class="fa-solid fa-up-right-from-square text-[8px]"></i> PiP
        </button>
        <button onclick="unpinFloatingMatch()" class="w-4 h-4 rounded-md bg-white/[0.06] hover:bg-rose-500/25 text-slate-400 hover:text-rose-300 flex items-center justify-center text-[9px]" title="Tutup Semua">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    </div>
    <div class="space-y-1">
      ${rowsHtml}
    </div>
  `;
}

function makeElementDraggable(el) {
  let startX = 0, startY = 0, initialLeft = 0, initialTop = 0, isDragging = false;

  const onStart = (clientX, clientY) => {
    const rect = el.getBoundingClientRect();
    startX = clientX;
    startY = clientY;
    initialLeft = rect.left;
    initialTop = rect.top;
    el.style.bottom = 'auto';
    el.style.right = 'auto';
    el.style.left = `${initialLeft}px`;
    el.style.top = `${initialTop}px`;
    isDragging = true;
  };

  const onMove = (clientX, clientY) => {
    if (!isDragging) return;
    const dx = clientX - startX;
    const dy = clientY - startY;
    const maxLeft = window.innerWidth - el.offsetWidth - 8;
    const maxTop = window.innerHeight - el.offsetHeight - 8;
    const newLeft = Math.min(Math.max(8, initialLeft + dx), Math.max(8, maxLeft));
    const newTop = Math.min(Math.max(8, initialTop + dy), Math.max(8, maxTop));
    el.style.left = `${newLeft}px`;
    el.style.top = `${newTop}px`;
  };

  const onEnd = () => {
    isDragging = false;
  };

  el.addEventListener('touchstart', (e) => {
    if (e.target.closest('button')) return;
    const t = e.touches[0];
    onStart(t.clientX, t.clientY);
  }, { passive: true });

  el.addEventListener('touchmove', (e) => {
    if (!isDragging) return;
    const t = e.touches[0];
    onMove(t.clientX, t.clientY);
  }, { passive: true });

  el.addEventListener('touchend', onEnd);

  el.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    onStart(e.clientX, e.clientY);
    const mouseMoveHandler = (ev) => onMove(ev.clientX, ev.clientY);
    const mouseUpHandler = () => {
      onEnd();
      window.removeEventListener('mousemove', mouseMoveHandler);
      window.removeEventListener('mouseup', mouseUpHandler);
    };
    window.addEventListener('mousemove', mouseMoveHandler);
    window.addEventListener('mouseup', mouseUpHandler);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  ensureModalMotionStyles();
  bindModalTabBarAutoSync();
  if (pinnedFloatMatches.length) renderFloatingMatchWidget();
});

// ==========================================
// GENERATOR POSTER SKOR GAMBAR (PNG HD + SHARE)
// ==========================================
let latestPosterBlob = null;
let latestPosterFilename = 'bgs-scorehub-match.png';

async function shareMatchPosterImage() {
  if (!currentPosterMatchData) {
    showFloatingMatchToast('warning', 'Data Belum Siap', 'Tunggu detail pertandingan selesai dimuat.');
    return;
  }

  const btn = document.getElementById('btn-share-poster-match');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin text-xs text-sky-400"></i>`;
  }

  try {
    const info = currentPosterMatchData;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#090d16');
    bgGrad.addColorStop(0.5, '#0f1624');
    bgGrad.addColorStop(1, '#080b12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const glowGrad = ctx.createRadialGradient(w / 2, 260, 40, w / 2, 260, 520);
    glowGrad.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
    glowGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, w, 800);

    ctx.fillStyle = '#131822';
    drawRoundedRectPath(ctx, 48, 48, w - 96, h - 96, 48);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    drawRoundedRectPath(ctx, w / 2 - 155, 96, 310, 46, 23);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BGS SCOREHUB', w / 2, 127);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 32px sans-serif';
    ctx.fillText((info.leagueName || 'PERTANDINGAN').toUpperCase().substring(0, 34), w / 2, 198);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 23px sans-serif';
    ctx.fillText(info.formattedTime || '', w / 2, 238);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(100, 274);
    ctx.lineTo(w - 100, 274);
    ctx.stroke();

    const [homeImg, awayImg] = await Promise.all([
      loadPiPLogoImage(info.homeLogo),
      loadPiPLogoImage(info.awayLogo)
    ]);

    const drawPosterTeam = (img, teamName, centerX) => {
      const boxSize = 210;
      const boxY = 330;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      drawRoundedRectPath(ctx, centerX - boxSize / 2, boxY, boxSize, boxSize, 44);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 3;
      ctx.stroke();

      const logoSize = 148;
      const pad = (boxSize - logoSize) / 2;

      if (img) {
        const ratio = Math.min(logoSize / (img.width || logoSize), logoSize / (img.height || logoSize));
        const dw = (img.width || logoSize) * ratio;
        const dh = (img.height || logoSize) * ratio;
        ctx.drawImage(img, centerX - dw / 2, boxY + pad + (logoSize - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '900 46px sans-serif';
        ctx.fillText((teamName || 'TIM').substring(0, 3).toUpperCase(), centerX, boxY + 122);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 32px sans-serif';
      ctx.textAlign = 'center';
      const words = String(teamName || '').split(' ');
      if (words.length >= 2 && teamName.length > 13) {
        const mid = Math.ceil(words.length / 2);
        ctx.fillText(words.slice(0, mid).join(' ').substring(0, 16), centerX, 592);
        ctx.fillText(words.slice(mid).join(' ').substring(0, 16), centerX, 632);
      } else {
        ctx.fillText(String(teamName || '').substring(0, 16), centerX, 602);
      }
    };

    drawPosterTeam(homeImg, info.homeName, 255);
    drawPosterTeam(awayImg, info.awayName, w - 255);

    const scoreText = info.state === 'pre' ? 'VS' : `${info.homeScore} - ${info.awayScore}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 104px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(scoreText, w / 2, 465);

    const isLive = info.state === 'in';
    const statusLabel = isLive ? `LIVE • ${info.statusDetail}` : (info.statusDetail || 'FT');
    const pillW = 240;
    const pillH = 56;
    const pillX = w / 2 - pillW / 2;
    const pillY = 515;

    ctx.fillStyle = isLive ? 'rgba(244, 63, 94, 0.22)' : 'rgba(255, 255, 255, 0.08)';
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 28);
    ctx.fill();

    ctx.strokeStyle = isLive ? 'rgba(244, 63, 94, 0.45)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isLive ? '#fb7185' : '#e2e8f0';
    ctx.font = '800 24px sans-serif';
    ctx.fillText(statusLabel.substring(0, 16), w / 2, pillY + 37);

    let currentY = 685;
    const maxGoals = Math.min(5, Math.max(info.homeGoals.length, info.awayGoals.length));
    if (maxGoals > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.beginPath();
      ctx.moveTo(100, currentY);
      ctx.lineTo(w - 100, currentY);
      ctx.stroke();

      currentY += 42;
      for (let i = 0; i < maxGoals; i++) {
        const hg = info.homeGoals[i];
        const ag = info.awayGoals[i];

        ctx.font = '700 23px sans-serif';
        if (hg) {
          ctx.fillStyle = '#cbd5e1';
          ctx.textAlign = 'right';
          ctx.fillText(`⚽ ${hg.scorer.substring(0, 18)} ${hg.clock}`, w / 2 - 28, currentY);
        }
        if (ag) {
          ctx.fillStyle = '#cbd5e1';
          ctx.textAlign = 'left';
          ctx.fillText(`⚽ ${ag.clock} ${ag.scorer.substring(0, 18)}`, w / 2 + 28, currentY);
        }
        currentY += 38;
      }
      currentY += 14;
    }

    if (info.state !== 'pre' && info.statsSummary) {
      const boxY = Math.max(currentY + 10, 860);
      const boxH = 260;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      drawRoundedRectPath(ctx, 92, boxY, w - 184, boxH, 32);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const drawPosterStatBar = (label, hVal, aVal, isPct, yPos) => {
        const hn = parseFloat(hVal) || 0;
        const an = parseFloat(aVal) || 0;
        const tot = hn + an === 0 ? 1 : hn + an;
        const hp = hn + an === 0 ? 0.5 : hn / tot;

        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 24px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${hVal}${isPct ? '%' : ''}`, 130, yPos);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 21px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, yPos);

        ctx.fillStyle = '#34d399';
        ctx.font = '800 24px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${aVal}${isPct ? '%' : ''}`, w - 130, yPos);

        const barX = 130;
        const barW = w - 260;
        const barY = yPos + 14;
        const barH = 10;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        drawRoundedRectPath(ctx, barX, barY, barW, barH, 5);
        ctx.fill();

        ctx.fillStyle = '#e2e8f0';
        drawRoundedRectPath(ctx, barX, barY, Math.max(8, barW * hp - 3), barH, 5);
        ctx.fill();

        ctx.fillStyle = '#10b981';
        drawRoundedRectPath(ctx, barX + barW * hp + 3, barY, Math.max(8, barW * (1 - hp) - 3), barH, 5);
        ctx.fill();
      };

      drawPosterStatBar('BALL POSSESSION', info.statsSummary.homePoss, info.statsSummary.awayPoss, true, boxY + 58);
      drawPosterStatBar('SHOTS ON TARGET', info.statsSummary.homeSot, info.statsSummary.awaySot, false, boxY + 136);
      drawPosterStatBar('CORNER KICKS', info.statsSummary.homeCor, info.statsSummary.awayCor, false, boxY + 214);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '700 21px sans-serif';
    ctx.textAlign = 'center';
    if (info.stadium && info.stadium !== 'Belum ditentukan') {
      ctx.fillText(`📍 ${info.stadium.substring(0, 44)}`, w / 2, h - 135);
    }
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 22px sans-serif';
    ctx.fillText('BGS ScoreHub • Live Football Score & Stats', w / 2, h - 94);

    const dataUrl = canvas.toDataURL('image/png');
    canvas.toBlob((blob) => {
      latestPosterBlob = blob;
      const cleanHome = String(info.homeName || 'Home').replace(/[^a-z0-9]/gi, '_');
      const cleanAway = String(info.awayName || 'Away').replace(/[^a-z0-9]/gi, '_');
      latestPosterFilename = `BGS_${cleanHome}_vs_${cleanAway}.png`;
      openPosterPreviewModal(dataUrl, info);
    }, 'image/png');

  } catch (err) {
    console.error('Poster Render Error:', err);
    showFloatingMatchToast('warning', 'Gagal Membuat Poster', 'Terjadi kendala saat merender gambar skor.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function openPosterPreviewModal(dataUrl, info) {
  document.getElementById('bgs-poster-preview-modal')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'bgs-poster-preview-modal';
  overlay.className = 'fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4';
  overlay.style.zIndex = getNextZIndex() + 10;

  overlay.innerHTML = `
    <div class="bg-[#131822] border border-white/10 rounded-3xl max-w-sm w-full p-4 space-y-3 shadow-2xl">
      <div class="flex items-center justify-between">
        <span class="text-xs font-extrabold text-white flex items-center gap-2">
          <i class="fa-solid fa-image text-emerald-400"></i> Poster Skor Siap
        </span>
        <button onclick="document.getElementById('bgs-poster-preview-modal')?.remove()" class="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 flex items-center justify-center text-xs">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0b0e14] max-h-[60vh] flex items-center justify-center">
        <img src="${dataUrl}" class="w-full h-auto max-h-[60vh] object-contain" alt="Poster Skor">
      </div>

      <div class="grid grid-cols-2 gap-2 pt-1">
        <a href="${dataUrl}" download="${latestPosterFilename}" class="py-2.5 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
          <i class="fa-solid fa-download text-sky-400"></i> Simpan PNG
        </a>
        <button onclick="triggerNativeSharePoster()" class="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
          <i class="fa-solid fa-share-nodes"></i> Bagikan
        </button>
      </div>
    </div>
  `;

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  document.body.appendChild(overlay);
}

async function triggerNativeSharePoster() {
  if (!latestPosterBlob) return;
  const info = currentPosterMatchData;
  const title = info ? `${info.homeName} vs ${info.awayName} - BGS ScoreHub` : 'BGS ScoreHub';
  const text = info
    ? `${info.homeName} ${info.state === 'pre' ? 'vs' : `${info.homeScore} - ${info.awayScore}`} ${info.awayName} (${info.leagueName})`
    : 'Update skor terbaru di BGS ScoreHub';

  try {
    const file = new File([latestPosterBlob], latestPosterFilename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title,
        text
      });
      return;
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
    console.warn('Native file share fallback:', err);
  }

  const url = URL.createObjectURL(latestPosterBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = latestPosterFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  showFloatingMatchToast('warning', 'Gambar Tersimpan', 'Poster PNG diunduh ke galeri, siap dibagikan ke WhatsApp/Sosmed.');
}

// ==========================================
// LINEUP VIEW MODE SWITCHER (LAPANGAN vs TEKS)
// ==========================================
const LINEUP_VIEW_MODE_KEY = 'bgs_lineup_view_mode_v1';
let currentLineupViewMode = localStorage.getItem(LINEUP_VIEW_MODE_KEY) || 'pitch';

function switchLineupViewMode(mode) {
  currentLineupViewMode = mode === 'text' ? 'text' : 'pitch';
  localStorage.setItem(LINEUP_VIEW_MODE_KEY, currentLineupViewMode);

  const pitchEl = document.getElementById('lineup-view-pitch');
  const textEl = document.getElementById('lineup-view-text');
  const btnPitch = document.getElementById('btn-lineup-mode-pitch');
  const btnText = document.getElementById('btn-lineup-mode-text');

  if (pitchEl && textEl) {
    if (currentLineupViewMode === 'text') {
      pitchEl.classList.add('hidden');
      textEl.classList.remove('hidden');
    } else {
      textEl.classList.add('hidden');
      pitchEl.classList.remove('hidden');
    }
  }

  if (btnPitch && btnText) {
    const activeCls = 'flex-1 py-1.5 px-3 rounded-lg text-[11px] font-extrabold bg-white/[0.10] text-white flex items-center justify-center gap-1.5 transition';
    const inactiveCls = 'flex-1 py-1.5 px-3 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1.5 transition';
    btnPitch.className = currentLineupViewMode === 'pitch' ? activeCls : inactiveCls;
    btnText.className = currentLineupViewMode === 'text' ? activeCls : inactiveCls;
  }
}

// ==========================================
// SETTINGS MODAL CONTROLLER
// ==========================================
function openSettingsModal() {
  document.getElementById('snd-master').checked = soundSettings.master;
  document.getElementById('snd-goal').checked = soundSettings.goal;
  document.getElementById('snd-lineup').checked = soundSettings.lineup ?? true;
  document.getElementById('snd-kickoff1').checked = soundSettings.kickoff1;
  document.getElementById('snd-halftime').checked = soundSettings.halftime;
  document.getElementById('snd-kickoff2').checked = soundSettings.kickoff2;
  document.getElementById('snd-fulltime').checked = soundSettings.fulltime;
  document.getElementById('snd-corner').checked = soundSettings.corner;
  document.getElementById('snd-yellow').checked = soundSettings.yellow;
  document.getElementById('snd-red').checked = soundSettings.red;

  const modal = document.getElementById('settings-modal');
  if (modal && !document.getElementById('snd-floating-toast-row')) {
    const masterCheckbox = document.getElementById('snd-master');
    const targetParent = masterCheckbox?.closest('.space-y-2, .space-y-3, .divide-y') || masterCheckbox?.parentElement?.parentElement;
    if (targetParent) {
      const row = document.createElement('div');
      row.id = 'snd-floating-toast-row';
      row.className = 'flex items-center justify-between py-2 border-t border-white/[0.06]';
      row.innerHTML = `
        <div>
          <div class="text-xs font-bold text-slate-200">Notifikasi Mengambang Favorit</div>
          <div class="text-[10px] text-slate-400">Animasi pop-up gol, kickoff, HT/FT, kartu & corner</div>
        </div>
        <input type="checkbox" id="snd-floating-toast" class="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
          onchange="updateSoundSetting('floatingToast', this.checked)">
      `;
      targetParent.appendChild(row);
    }
  }

  const floatToastCheckbox = document.getElementById('snd-floating-toast');
  if (floatToastCheckbox) {
    floatToastCheckbox.checked = soundSettings.floatingToast ?? true;
  }

  updateNotifPermissionUI();
  modal.style.zIndex = getNextZIndex();
  modal.classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
  checkResetZIndex();
}

function updateSoundSetting(key, val) {
  soundSettings[key] = val;
  localStorage.setItem('bgs_sound_settings', JSON.stringify(soundSettings));
}

function updateNotifPermissionUI() {
  const statusLabel = document.getElementById('notif-permission-status');
  const btn = document.getElementById('btn-request-notif');

  if (!('Notification' in window)) {
    statusLabel.innerText = 'Browser tidak mendukung push notification.';
    btn.classList.add('hidden');
    return;
  }

  if (Notification.permission === 'granted') {
    statusLabel.innerText = 'Izin Notifikasi Aktif';
    btn.innerText = 'Aktif';
    btn.className = 'px-2.5 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-[10px] font-bold cursor-default';
    btn.disabled = true;
  } else if (Notification.permission === 'denied') {
    statusLabel.innerText = 'Izin ditolak di pengaturan browser/HP';
    btn.innerText = 'Ditolak';
    btn.className = 'px-2.5 py-1 bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg text-[10px] font-bold cursor-default';
    btn.disabled = true;
  } else {
    statusLabel.innerText = 'Izin belum diberikan';
    btn.innerText = 'Aktifkan';
    btn.className = 'px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold transition';
    btn.disabled = false;
  }
}

function requestNotificationPermission() {
  if ('Notification' in window) {
    Notification.requestPermission().then(() => {
      updateNotifPermissionUI();
    });
  }
}

function sendPushNotification(title, body) {
  if (!soundSettings.master) return;
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body: body,
        icon: 'https://a.espncdn.com/i/leaguelogos/soccer/500/4.png'
      });
    } catch (e) {
      console.error("Gagal mengirim push notification:", e);
    }
  }
}

function playWhistlePattern(pattern) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    let startTime = ctx.currentTime;

    pattern.forEach((dur) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine'; osc2.type = 'sine';
      osc1.frequency.setValueAtTime(2600, startTime);
      osc2.frequency.setValueAtTime(2625, startTime);

      gain.gain.setValueAtTime(0.01, startTime);
      gain.gain.linearRampToValueAtTime(0.25, startTime + 0.03);
      gain.gain.setValueAtTime(0.25, startTime + dur - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

      osc1.connect(gain); osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(startTime); osc2.start(startTime);
      osc1.stop(startTime + dur); osc2.stop(startTime + dur);

      startTime += dur + 0.15;
    });
  } catch(e) { console.error(e); }
}

function playEventSound(type) {
  if (!soundSettings.master || !soundSettings[type]) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (type === 'goal') {
      const bufferSize = ctx.sampleRate * 3.0; 
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, ctx.currentTime);
      filter.Q.setValueAtTime(1.2, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.4, ctx.currentTime + 0.4);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 3.0);

      noise.connect(filter); filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start(); noise.stop(ctx.currentTime + 3.0);

    } else if (type === 'kickoff1' || type === 'kickoff2') {
      playWhistlePattern([0.4]);
    } else if (type === 'halftime') {
      playWhistlePattern([0.3, 0.8]);
    } else if (type === 'fulltime') {
      playWhistlePattern([0.3, 0.3, 1.0]);
    } else if (type === 'corner') {
      playWhistlePattern([0.25]);
    } else if (type === 'yellow') {
      playWhistlePattern([0.2]);
    } else if (type === 'red') {
      playWhistlePattern([0.2, 0.4]);
    }
  } catch (e) {
    console.error("Audio error:", e);
  }
}

function openLeagueModal() {
  renderLeagueModalGrid();
  const modal = document.getElementById('league-modal');
  modal.style.zIndex = getNextZIndex();
  modal.classList.remove('hidden');
}

function closeLeagueModal() {
  document.getElementById('league-modal').classList.add('hidden');
  checkResetZIndex();
}

function renderLeagueModalGrid() {
  const grid = document.getElementById('league-selector-grid');
  grid.innerHTML = `
    <button onclick="selectLeagueFromModal('all')" class="w-full p-2.5 bg-[#131822] hover:bg-[#1a2130] border ${selectedLeague === 'all' ? 'border-emerald-500/60 bg-emerald-950/20' : 'border-white/[0.07]'} rounded-xl flex items-center gap-2.5 transition text-left mb-2">
      <i class="fa-solid fa-globe text-emerald-400 text-base"></i>
      <div>
        <div class="text-xs font-bold text-white">Semua Liga</div>
        <div class="text-[9.5px] text-slate-400">Tampilkan seluruh pertandingan global</div>
      </div>
    </button>
    ${renderCategorizedLeagueGrid('selectLeagueFromModal')}
  `;
}

function selectLeagueFromModal(leagueId) {
  closeLeagueModal();
  changeLeague(leagueId);
}

// ==========================================
// INTEGRASI ANALYZER: 5 LAGA TERAKHIR & HOME/AWAY SPLIT
// ==========================================
function renderFormAndSplitToH2HTab() {
  if (typeof BGSAnalyzer === 'undefined') return;
  const h2hContainer = document.getElementById('mcontent-h2h');
  if (!h2hContainer) return;

  const st = currentMatchAnalyticsState;
  const html = BGSAnalyzer.renderFormAndSplitHTML(
    st.homeForm,
    st.awayForm,
    st.homeSplit,
    st.awaySplit,
    st.homeName,
    st.awayName
  );
  if (!html) return;

  const existing = document.getElementById('bgs-analyzer-form-box');
  if (existing) existing.remove();
  h2hContainer.insertAdjacentHTML('afterbegin', html);
}

async function loadMatchFormAndSplitAnalytics(leagueSlug, standingsLeagueId, eventId, homeId, awayId, homeName, awayName) {
  if (typeof BGSAnalyzer === 'undefined') return;

  currentMatchAnalyticsState = {
    eventId: String(eventId),
    leagueId: leagueSlug,
    homeId: String(homeId || ''),
    awayId: String(awayId || ''),
    homeName: homeName || 'Home',
    awayName: awayName || 'Away',
    homeForm: null,
    awayForm: null,
    homeSplit: null,
    awaySplit: null
  };

  try {
    if (typeof fetchStandings === 'function' && standingsLeagueId) {
      const standingsData = await fetchStandings(standingsLeagueId);
      if (currentMatchAnalyticsState.eventId !== String(eventId)) return;

      currentMatchAnalyticsState.homeSplit = BGSAnalyzer.extractHomeAwaySplit(standingsData, homeId, true);
      currentMatchAnalyticsState.awaySplit = BGSAnalyzer.extractHomeAwaySplit(standingsData, awayId, false);
      renderFormAndSplitToH2HTab();
    }
  } catch (e) {}

  const fetchTeamLast5 = async (teamId) => {
    if (!teamId || isLiga1LeagueId(leagueSlug) || isLiga2LeagueId(leagueSlug)) return [];
    try {
      const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/${teamId}/schedule`);
      if (!res.ok) return [];
      const json = await res.json();
      const events = json.events || [];
      return events
        .filter(ev => ev.competitions?.[0]?.status?.type?.state === 'post' || ev.status?.type?.state === 'post')
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 5);
    } catch (e) {
      return [];
    }
  };

  try {
    const [homeLast5, awayLast5] = await Promise.all([
      fetchTeamLast5(homeId),
      fetchTeamLast5(awayId)
    ]);

    if (currentMatchAnalyticsState.eventId !== String(eventId)) return;

    currentMatchAnalyticsState.homeForm = BGSAnalyzer.analyzeLast5Matches(homeLast5, homeId, homeName);
    currentMatchAnalyticsState.awayForm = BGSAnalyzer.analyzeLast5Matches(awayLast5, awayId, awayName);

    renderFormAndSplitToH2HTab();

    if (typeof refreshOddsValueIndicator === 'function') {
      refreshOddsValueIndicator(eventId);
    }
  } catch (e) {}
}

// ==========================================
// BUKA DETAIL PERTANDINGAN (FULL SCREEN)
// ==========================================
async function openMatchDetail(leagueId, eventId, leagueName, isSilent = false) {
  currentOpenModal = { leagueId, eventId: String(eventId), leagueName };
  const modal = document.getElementById('detail-modal');
  const loading = document.getElementById('modal-loading');
  const container = document.getElementById('modal-data-container');
  const errBox = ensureModalErrorBox();
  const flag = typeof getLeagueFlag === 'function' ? getLeagueFlag(leagueId) : '⚽';

  if (!isSilent) {
    if (typeof closeTeamModal === 'function') closeTeamModal();
    modal.style.zIndex = getNextZIndex();
  }
  document.getElementById('modal-league-name').innerText = `${flag ? flag + ' ' : ''}${leagueName}`;

  modal.classList.remove('hidden');

  if (!isSilent) {
    loading.classList.remove('hidden');
    container.classList.add('hidden');
    if (errBox) errBox.classList.add('hidden');
    switchModalTab('summary');
  }

  try {
    const cachedEvt = (typeof cachedEvents !== 'undefined' && Array.isArray(cachedEvents)) 
      ? cachedEvents.find(e => String(e.id) === String(eventId)) 
      : null;

    const candidateLeagues = Array.from(new Set([
      leagueId,
      cachedEvt?.leagueId,
      cachedEvt?.league?.slug,
      cachedEvt?.season?.slug,
      'esp.1', 'eng.1', 'ita.1', 'ger.1', 'fra.1', 'usa.1', 'idn.1', 'fifa.friendly', 'club.friendly'
    ].filter(l => l && l !== 'all')));

    let data = null;

    if (isLiga1LeagueId(leagueId) || isLiga1LeagueId(cachedEvt?.leagueId)) {
      data = await fetchLiga1MatchDetailSummary(cachedEvt, leagueName, eventId);
    } else if (isLiga2LeagueId(leagueId) || isLiga2LeagueId(cachedEvt?.leagueId)) {
      data = await fetchLiga2MatchDetailSummary(cachedEvt, leagueName);
    }

    for (const slug of data ? [] : candidateLeagues) {
      try {
        const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/summary?event=${eventId}`);
        if (res.ok) {
          const json = await res.json();
          if (json && json.header && json.header.competitions) {
            data = json;
            break;
          }
        }
      } catch (e) {}
    }

    if (!data || !data.header || !data.header.competitions) {
      data = buildLiga1SummaryFromCachedEvent(cachedEvt, leagueId, leagueName);
    }

    if (!data || !data.header || !data.header.competitions) {
      throw new Error("Detail pertandingan tidak ditemukan.");
    }

    const realLeagueSlug = data.header?.league?.slug || 
                           data.leagues?.[0]?.slug || 
                           data.header?.competitions?.[0]?.league?.slug || 
                           cachedEvt?.leagueId || 
                           leagueId;

    const standingsLeagueId = normalizeLiga1LeagueId(realLeagueSlug);

    const realLeagueName = data.header?.league?.name || 
                           data.leagues?.[0]?.name || 
                           data.header?.competitions?.[0]?.league?.name || 
                           leagueName;

    document.getElementById('modal-league-name').innerText = `${realLeagueName}`;

    const header = data.header?.competitions?.[0];
    const home = header?.competitors?.find(c => c.homeAway === 'home');
    const away = header?.competitors?.find(c => c.homeAway === 'away');

    const homeTeamName = home?.team?.displayName || home?.team?.shortDisplayName || '';
    const awayTeamName = away?.team?.displayName || away?.team?.shortDisplayName || '';
    const homeShortName = home?.team?.shortDisplayName || homeTeamName;
    const awayShortName = away?.team?.shortDisplayName || awayTeamName;

    renderModalCompleteData(data, realLeagueSlug);

    if (typeof renderOddsTabContent === 'function') {
      renderOddsTabContent(data, eventId);
    }

    if (!isSilent) {
      if (isLiga1LeagueId(realLeagueSlug) || isLiga2LeagueId(realLeagueSlug)) {
        fetchModalStandings(standingsLeagueId, home?.team?.id, away?.team?.id, homeTeamName, awayTeamName);
        document.getElementById('mcontent-h2h').innerHTML = `<div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-6 text-center text-slate-400 text-xs">Data H2H Liga Indonesia belum disediakan oleh API iLeague.</div>`;
        loadMatchFormAndSplitAnalytics(realLeagueSlug, standingsLeagueId, eventId, home?.team?.id, away?.team?.id, homeShortName, awayShortName);
      } else if (realLeagueSlug && home?.team?.id && away?.team?.id) {
        fetchModalStandings(standingsLeagueId, home.team.id, away.team.id, homeTeamName, awayTeamName);
        Promise.resolve(
          fetchFormAndH2H(realLeagueSlug, home.team.id, away.team.id, home.team.displayName, away.team.displayName, data.headToHead || data.h2h || [])
        ).finally(() => {
          renderFormAndSplitToH2HTab();
        });
        loadMatchFormAndSplitAnalytics(realLeagueSlug, standingsLeagueId, eventId, home.team.id, away.team.id, homeShortName, awayShortName);
      } else {
        document.getElementById('mcontent-standings').innerHTML = `<div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-6 text-center text-slate-400 text-xs">Klasemen tidak tersedia.</div>`;
        document.getElementById('mcontent-h2h').innerHTML = `<div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-6 text-center text-slate-400 text-xs">Data riwayat tidak tersedia.</div>`;
      }
    }

    loading.classList.add('hidden');
    if (errBox) errBox.classList.add('hidden');
    container.classList.remove('hidden');
  } catch (err) {
    console.error("Detail Fetch Error:", err);
    if (!isSilent) {
      const targetErr = ensureModalErrorBox();
      if (targetErr) {
        targetErr.innerHTML = `
          <div class="bg-[#131822] border border-white/[0.07] rounded-2xl text-center py-12 px-4 text-slate-400 space-y-2">
            <i class="fa-solid fa-circle-exclamation text-2xl text-amber-400"></i>
            <p class="text-xs">Rincian pertandingan belum tersedia di ${
              isLiga1LeagueId(leagueId)
                ? 'API Liga 1'
                : isLiga2LeagueId(leagueId)
                ? 'API Liga 2'
                : 'server ESPN'
            }.</p>
            <p class="text-[10px] text-rose-400 font-mono break-all mt-2">${err?.message || err}</p>
          </div>
        `;
        targetErr.classList.remove('hidden');
      }
      loading.classList.add('hidden');
      container.classList.add('hidden');
    }
  }
}

function buildLiga1SummaryFromCachedEvent(cachedEvent, fallbackLeagueId, fallbackLeagueName) {
  if (!cachedEvent || !Array.isArray(cachedEvent.competitions) || !cachedEvent.competitions[0]) {
    return null;
  }

  const competition = cachedEvent.competitions[0];
  const leagueId = normalizeLiga1LeagueId(cachedEvent.leagueId || fallbackLeagueId);
  const leagueName = cachedEvent.leagueName || fallbackLeagueName || 'BRI Liga 1 Indonesia';

  return {
    header: {
      id: cachedEvent.id,
      date: cachedEvent.date || competition.date || new Date().toISOString(),
      league: { slug: leagueId, name: leagueName },
      competitions: [{
        ...competition,
        id: competition.id || cachedEvent.id,
        date: competition.date || cachedEvent.date || new Date().toISOString(),
        status: competition.status || cachedEvent.status
      }]
    },
    leagues: [{ slug: leagueId, name: leagueName }],
    details: [],
    headToHead: [],
    gameInfo: {}
  };
}

function normalizeLiga1LeagueId(leagueId) {
  const normalizedId = String(leagueId || '').toLowerCase();
  if (normalizedId === 'idn.1' || normalizedId === 'indonesia.1' || normalizedId === 'liga1') return 'idn.1';
  if (isLiga2LeagueId(normalizedId)) return 'idn.2';
  return leagueId;
}

async function fetchModalStandings(leagueId, homeTeamId, awayTeamId, homeTeamName = '', awayTeamName = '') {
  const container = document.getElementById('mcontent-standings');
  if (!container) return;

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-8 text-slate-400 gap-2 bg-[#131822] border border-white/[0.07] rounded-2xl">
      <i class="fa-solid fa-circle-notch fa-spin text-lg text-emerald-400"></i>
      <p class="text-xs">Memuat klasemen liga...</p>
    </div>
  `;

  try {
    const normalizedLeagueId = normalizeLiga1LeagueId(leagueId);
    const targetLeague = normalizedLeagueId === 'idn.1'
      ? { id: 'idn.1', name: 'BRI Liga 1 Indonesia', country: 'Indonesia', flag: '🇮🇩' }
      : isLiga2LeagueId(normalizedLeagueId)
      ? { id: 'idn.2', name: 'Pegadaian Championship 2026-27', country: 'Indonesia', flag: '🇮🇩' }
      : (LEAGUES.find(l => l.id === normalizedLeagueId) || { id: normalizedLeagueId, name: 'Klasemen' });

    container.innerHTML = '';
    await renderLeagueStandingsTable(targetLeague, container, [homeTeamId, awayTeamId], [homeTeamName, awayTeamName]);
  } catch (err) {
    console.error('Gagal memuat klasemen pada detail pertandingan:', err);
    container.innerHTML = `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl text-center py-8 px-4 text-slate-400">
        <i class="fa-solid fa-triangle-exclamation text-xl text-amber-400 mb-2"></i>
        <p class="text-xs font-bold text-slate-200">Klasemen Liga belum bisa dimuat.</p>
        <p class="text-[10.5px] mt-1">Silakan coba buka kembali detail pertandingan.</p>
      </div>
    `;
  }
}

function parseClockMinute(clockStr) {
  if (!clockStr) return 0;
  const str = String(clockStr).replace(/['\s]/g, '');
  if (str.includes('+')) {
    const parts = str.split('+');
    return (parseInt(parts[0]) || 0) + (parseInt(parts[1]) || 0);
  }
  return parseInt(str) || 0;
}

// ==========================================
// RENDER KOMPLIT ISI DETAIL PERTANDINGAN (OBSIDIAN BOLD STYLE)
// ==========================================
function renderModalCompleteData(data, leagueId) {
  ensureModalMotionStyles();

  const header = data.header?.competitions?.[0];
  if (!header) return;

  const home = header.competitors?.find(c => c.homeAway === 'home') || header.competitors?.[0];
  const away = header.competitors?.find(c => c.homeAway === 'away') || header.competitors?.[1];
  if (!home || !away || !home.team || !away.team) return;

  const homeLogo = getTeamLogo(home.team);
  const awayLogo = getTeamLogo(away.team);

  const state = header.status?.type?.state;
  const statusDetail = header.status?.type?.shortDetail || (state === 'post' ? 'FT' : 'PRE');
  const formattedTime = formatLocalDate(header.date);

  const resolvedEventId = String(currentOpenModal?.eventId || data.header?.id || header.id || '');
  const rawLeagueName = data.header?.league?.name || leagueId || 'Pertandingan';

  currentModalMatchSnapshot = {
    leagueId: leagueId || currentOpenModal?.leagueId || 'all',
    eventId: resolvedEventId,
    leagueName: rawLeagueName,
    homeName: home.team.shortDisplayName || home.team.displayName || 'Home',
    awayName: away.team.shortDisplayName || away.team.displayName || 'Away',
    homeLogo,
    awayLogo,
    homeScore: home.score ?? '-',
    awayScore: away.score ?? '-',
    state: state || 'pre',
    minuteLabel: formatFloatingMatchMinute({ date: header.date, status: header.status })
  };

  const gameInfo = data.gameInfo || {};
  const venue = gameInfo.venue || {};
  const liga2Detail = data.liga2Detail || {};
  const liga2Match = liga2Detail.match || {};
  const stadium = liga2Detail.location ||
    (venue.fullName ? `${venue.fullName}${venue.address?.city ? ', ' + venue.address.city : ''}` : 'Belum ditentukan');
  const attendance = liga2Detail.attendance || 'Belum dirilis';
  const kickoffLabel = liga2Detail.kickoffLabel || '';
  const timezoneLabel = liga2Match.timezone || '';

  const officials = gameInfo.officials || [];
  const refereeObj = officials.find(o => (o.position?.name || '').toLowerCase().includes('referee')) || officials[0];
  const referee = refereeObj?.displayName || 'Belum dirilis';

  const weatherObj = gameInfo.weather || {};
  let weather = 'Tidak ada data';
  if (weatherObj.displayValue) {
    weather = weatherObj.displayValue;
  } else if (weatherObj.temperature !== undefined) {
    weather = `${weatherObj.temperature}°C`;
    if (weatherObj.condition) weather += `, ${weatherObj.condition}`;
  }

  // Kartu Info Pertandingan Ringkas
  const matchInfoCardHtml = `
    <div class="bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden mt-3 shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
      <div class="px-4 py-2.5 border-b border-white/[0.06]">
        <h4 class="text-xs font-extrabold tracking-wide uppercase text-white">Info pertandingan</h4>
      </div>
      <div class="divide-y divide-white/[0.05] text-xs">
        <div class="flex items-center justify-between gap-3 px-4 py-2.5">
          <span class="text-slate-400 flex items-center gap-2 shrink-0"><i class="fa-solid fa-location-dot w-4 text-center text-slate-500"></i>Stadion</span>
          <span class="text-slate-100 font-semibold text-right truncate">${stadium}</span>
        </div>
        <div class="flex items-center justify-between gap-3 px-4 py-2.5">
          <span class="text-slate-400 flex items-center gap-2 shrink-0"><i class="fa-solid fa-user-ninja w-4 text-center text-slate-500"></i>${liga2Detail.attendance ? 'Penonton' : 'Wasit'}</span>
          <span class="text-slate-100 font-semibold text-right truncate">${liga2Detail.attendance ? attendance : referee}</span>
        </div>
        <div class="flex items-center justify-between gap-3 px-4 py-2.5">
          <span class="text-slate-400 flex items-center gap-2 shrink-0"><i class="fa-solid fa-cloud-sun w-4 text-center text-slate-500"></i>Cuaca</span>
          <span class="text-slate-100 font-semibold text-right truncate">${weather}</span>
        </div>
        ${data.liga2Detail ? `
        <div class="flex items-center justify-between gap-3 px-4 py-2.5">
          <span class="text-slate-400 flex items-center gap-2 shrink-0"><i class="fa-regular fa-clock w-4 text-center text-slate-500"></i>Kick-off</span>
          <span class="text-slate-100 font-semibold text-right truncate">${kickoffLabel || 'Belum dirilis'} ${timezoneLabel ? `(${timezoneLabel})` : ''}</span>
        </div>` : ''}
      </div>
    </div>
  `;

  const rawEvents = data.details || data.keyEvents || header.details || [];
  const homeGoals = [];
  const awayGoals = [];
  const timingGoalEvents = [];

  const playerEventsMap = {};
  const registerPlayerEvent = (athleteId, type) => {
    if (!athleteId) return;
    const key = String(athleteId);
    if (!playerEventsMap[key]) {
      playerEventsMap[key] = { goals: 0, penGoals: 0, penMiss: 0, assists: 0, yellows: 0, reds: 0 };
    }
    playerEventsMap[key][type] = (playerEventsMap[key][type] || 0) + 1;
  };

  if (rawEvents && rawEvents.length > 0) {
    rawEvents.forEach(item => {
      const typeText = (item.type?.text || item.text || '').toLowerCase();
      const rawText = (item.text || '').toLowerCase();
      const p1 = item.participants?.[0]?.athlete?.id;
      const p2 = item.participants?.[1]?.athlete?.id;

      const isDisallowed = typeText.includes('disallowed') || typeText.includes('cancelled') || rawText.includes('disallowed') || rawText.includes('cancelled');

      if (typeText.includes('missed penalty') || typeText.includes('penalty miss') || (typeText.includes('penalty') && typeText.includes('miss'))) {
        registerPlayerEvent(p1, 'penMiss');
      } else if ((typeText.includes('goal') || typeText.includes('gol')) && !isDisallowed) {
        const cleanClock = formatCleanClock(item.clock?.displayValue || item.time || '0');
        const baseMinute = parseInt(cleanClock.split('+')[0], 10) || 0;
        const scorer = item.participants?.[0]?.athlete?.displayName || item.text || 'Goal';
        const isHome = item.team?.id ? String(item.team.id) === String(home.team.id) : true;
        const isOG = typeText.includes('own goal') || typeText.includes('og');
        const isPen = typeText.includes('penalty') || typeText.includes('penalti');
        
        const goalObj = { scorer: `${scorer}${isOG ? ' (OG)' : ''}`, clock: cleanClock };

        if (isHome) homeGoals.push(goalObj);
        else awayGoals.push(goalObj);

        timingGoalEvents.push({
          minute: baseMinute,
          period: item.period?.number || item.period || (baseMinute <= 45 ? 1 : 2),
          isHome
        });

        if (isPen) registerPlayerEvent(p1, 'penGoals');
        else registerPlayerEvent(p1, 'goals');

        if (p2) registerPlayerEvent(p2, 'assists');
      } else if (typeText.includes('card') || typeText.includes('kartu')) {
        const isRed = typeText.includes('red') || typeText.includes('merah');
        if (isRed) registerPlayerEvent(p1, 'reds');
        else registerPlayerEvent(p1, 'yellows');
      }
    });
  }

  // Pencetak Gol Ringkas di bawah Skor Header
  let goalsHtml = '';
  const maxLen = Math.max(homeGoals.length, awayGoals.length);
  if (maxLen > 0) {
    let rows = '';
    for (let i = 0; i < maxLen; i++) {
      const hG = homeGoals[i];
      const aG = awayGoals[i];
      rows += `
        <div class="grid grid-cols-2 gap-3 text-[11px]">
          <div class="text-right flex items-center justify-end gap-1.5 min-w-0">
            ${hG ? `<span class="truncate text-slate-300 font-medium">${hG.scorer}</span><span class="text-slate-500 font-mono tabular-nums shrink-0">${hG.clock}</span><i class="fa-solid fa-futbol text-[9px] text-emerald-400 shrink-0"></i>` : ''}
          </div>
          <div class="text-left flex items-center justify-start gap-1.5 min-w-0">
            ${aG ? `<i class="fa-solid fa-futbol text-[9px] text-emerald-400 shrink-0"></i><span class="text-slate-500 font-mono tabular-nums shrink-0">${aG.clock}</span><span class="truncate text-slate-300 font-medium">${aG.scorer}</span>` : ''}
          </div>
        </div>
      `;
    }
    goalsHtml = `<div class="mt-3.5 pt-3 border-t border-white/[0.06] space-y-1.5">${rows}</div>`;
  }

  const safeLeagueName = rawLeagueName.replace(/'/g, "\\'");
  const isPinnedNow = isMatchPinnedFloat(resolvedEventId);

  // HEADER SKOR OBSIDIAN BOLD + HITUNG MUNDUR ELEGAN
  document.getElementById('modal-score-header').innerHTML = `
    <div class="relative overflow-hidden bg-gradient-to-b from-[#171f2e] via-[#121824] to-[#0e131d] border border-white/[0.08] rounded-2xl p-4 text-white shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
      <div class="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-24 rounded-full bg-emerald-500/12 blur-2xl"></div>

      <div class="relative flex items-center justify-between gap-2 mb-3.5">
        <span class="text-[10.5px] tracking-wide uppercase text-slate-400 font-bold truncate">${formattedTime}</span>
        <div class="flex items-center gap-1.5 shrink-0">
          <button id="btn-share-poster-match" onclick="shareMatchPosterImage()"
            class="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-slate-200 hover:text-sky-400 flex items-center justify-center transition-colors"
            title="Bagikan Poster Skor">
            <i class="fa-solid fa-image text-[11px]"></i>
          </button>
          <button id="btn-pin-floating-match" onclick="pinFloatingMatch('${leagueId}', '${resolvedEventId}', '${safeLeagueName}')"
            class="w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
              isPinnedNow
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-400'
                : 'bg-white/[0.06] border-white/[0.08] text-slate-200 hover:bg-white/[0.14] hover:text-emerald-400'
            }"
            title="${isPinnedNow ? `Lepas Sematan (${pinnedFloatMatches.length}/${MAX_PINNED_FLOAT_MATCHES})` : 'Apungkan Skor'}">
            <i class="fa-solid fa-thumbtack text-[11px]"></i>
          </button>
        </div>
      </div>

      <div class="relative flex items-center justify-between gap-2">
        <div onclick="openTeamDetail('${leagueId}', '${home.team.id}', '${home.team.displayName.replace(/'/g, "\\'")}')" class="flex flex-col items-center gap-2 w-[34%] text-center cursor-pointer group">
          <img src="${homeLogo}" loading="lazy" class="w-12 h-12 sm:w-14 sm:h-14 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)] group-hover:scale-105 transition-transform duration-200" alt="">
          <span class="font-extrabold text-[12px] tracking-tight text-white leading-tight flex items-center justify-center gap-1 max-w-full">
            <span class="truncate">${home.team.shortDisplayName || home.team.displayName}</span>
            ${isTeamFavorite(home.team.id) ? '<i class="fa-solid fa-star text-amber-400 text-[9px] shrink-0"></i>' : ''}
          </span>
        </div>

        <div class="text-center w-[32%] flex flex-col items-center justify-center">
          <div class="text-[34px] leading-none font-black tracking-tight text-white tabular-nums flex items-center justify-center gap-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
            <span>${state === 'pre' ? 'VS' : (home.score ?? '0')}</span>
            ${state !== 'pre' ? `<span class="text-slate-500 text-2xl font-bold">-</span><span>${away.score ?? '0'}</span>` : ''}
          </div>
          <span class="mt-2.5 px-3 py-1 rounded-full border text-[10.5px] font-extrabold tracking-wider tabular-nums whitespace-nowrap inline-flex items-center justify-center ${
            state === 'in'
              ? 'bg-rose-500/20 text-rose-400 border-rose-500/40 animate-pulse'
              : state === 'pre'
              ? 'bgs-countdown-badge font-mono'
              : 'bg-white/[0.06] text-slate-300 border-white/[0.08]'
          }">
            ${state === 'in'
              ? (header.status?.type?.shortDetail || 'LIVE')
              : state === 'pre'
              ? `<span id="modal-match-countdown">${formatCountdownText(new Date(header.date).getTime())}</span>`
              : statusDetail}
          </span>
        </div>

        <div onclick="openTeamDetail('${leagueId}', '${away.team.id}', '${away.team.displayName.replace(/'/g, "\\'")}')" class="flex flex-col items-center gap-2 w-[34%] text-center cursor-pointer group">
          <img src="${awayLogo}" loading="lazy" class="w-12 h-12 sm:w-14 sm:h-14 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)] group-hover:scale-105 transition-transform duration-200" alt="">
          <span class="font-extrabold text-[12px] tracking-tight text-white leading-tight flex items-center justify-center gap-1 max-w-full">
            <span class="truncate">${away.team.shortDisplayName || away.team.displayName}</span>
            ${isTeamFavorite(away.team.id) ? '<i class="fa-solid fa-star text-amber-400 text-[9px] shrink-0"></i>' : ''}
          </span>
        </div>
      </div>

      ${goalsHtml}
    </div>
  `;

  if (state === 'pre') {
    startModalCountdown(header.date, 'modal-match-countdown');
  } else {
    stopModalCountdown();
  }

  // STATISTIK MATCH
  const boxscoreTeams = data.boxscore?.teams || [];
  const homeBox = boxscoreTeams.find(t => String(t.team?.id) === String(home.team?.id));
  const awayBox = boxscoreTeams.find(t => String(t.team?.id) === String(away.team?.id));
  const officialStats = data.liga1Detail?.statistics || data.liga2Detail?.statistics || [];

  const getStatVal = (teamBox, keys, side = 'home') => {
    if (teamBox?.statistics) {
      for (let key of keys) {
        const st = teamBox.statistics.find(s => s.name?.toLowerCase() === key.toLowerCase() || s.label?.toLowerCase() === key.toLowerCase());
        if (st) {
          const val = parseFloat(st.displayValue);
          return isNaN(val) ? st.displayValue : val;
        }
      }
    }

    const officialKeyMap = {
      possessionPct: ['penguasaan', 'possession'],
      possession: ['penguasaan', 'possession'],
      shotsOnTarget: ['tembakan ke gawang', 'shots on target'],
      shotsOffTarget: ['total tembakan', 'shots off target'],
      totalShots: ['total tembakan', 'total shots'],
      wonCorners: ['tendangan sudut', 'corner'],
      cornerKicks: ['tendangan sudut', 'corner'],
      corners: ['tendangan sudut', 'corner'],
      foulsCommitted: ['pelanggaran', 'foul'],
      fouls: ['pelanggaran', 'foul'],
      yellowCards: ['kartu kuning', 'yellow'],
      yellowcards: ['kartu kuning', 'yellow'],
      redCards: ['kartu merah', 'red'],
      redcards: ['kartu merah', 'red']
    };
    const aliases = keys.flatMap(key => officialKeyMap[key] || [String(key).toLowerCase()]);
    const official = officialStats.find(stat => {
      const metric = String(stat.metric || stat.name || '').toLowerCase();
      return aliases.some(alias => metric.includes(alias));
    });
    if (official) {
      const value = official[side];
      return value === undefined || value === null ? 0 : value;
    }

    return 0;
  };

  const homePoss = getStatVal(homeBox, ['possessionPct', 'possession'], 'home') || 50;
  const awayPoss = getStatVal(awayBox, ['possessionPct', 'possession'], 'away') || 50;
  const homeSot = getStatVal(homeBox, ['shotsOnTarget', 'shotsontarget'], 'home') || 0;
  const awaySot = getStatVal(awayBox, ['shotsOnTarget', 'shotsontarget'], 'away') || 0;
  const homeSoff = getStatVal(homeBox, ['shotsOffTarget'], 'home') || 0;
  const awaySoff = getStatVal(awayBox, ['shotsOffTarget'], 'away') || 0;
  const homeCor = getStatVal(homeBox, ['wonCorners', 'cornerKicks', 'corners'], 'home') || 0;
  const awayCor = getStatVal(awayBox, ['wonCorners', 'cornerKicks', 'corners'], 'away') || 0;

  const explicitHomeTotalShots = getStatVal(homeBox, ['totalShots', 'shotsTotal'], 'home') || 0;
  const explicitAwayTotalShots = getStatVal(awayBox, ['totalShots', 'shotsTotal'], 'away') || 0;
  const homeTotalShots = explicitHomeTotalShots > 0 ? explicitHomeTotalShots : (homeSot + homeSoff);
  const awayTotalShots = explicitAwayTotalShots > 0 ? explicitAwayTotalShots : (awaySot + awaySoff);

  currentPosterMatchData = {
    leagueName: rawLeagueName,
    formattedTime,
    state: state || 'pre',
    statusDetail,
    homeName: home.team.displayName,
    awayName: away.team.displayName,
    homeLogo,
    awayLogo,
    homeScore: home.score ?? '0',
    awayScore: away.score ?? '0',
    homeGoals,
    awayGoals,
    stadium,
    statsSummary: state === 'pre' ? null : {
      homePoss, awayPoss, homeSot, awaySot, homeCor, awayCor
    }
  };

  let statsBlockHtml = '';
  if (state === 'pre') {
    statsBlockHtml = `
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl p-8 text-center">
        <i class="fa-solid fa-chart-simple text-2xl text-slate-600 mb-2 block"></i>
        <h4 class="text-xs font-bold text-slate-200">Statistik Belum Tersedia</h4>
        <p class="text-[11px] text-slate-400 mt-1">Akan tampil otomatis saat pertandingan dimulai.</p>
      </div>
    `;
  } else {
    const renderStatRow = (label, homeVal, awayVal, isPercentage = false) => {
      const hValNum = parseFloat(homeVal) || 0;
      const aValNum = parseFloat(awayVal) || 0;
      const bothZero = hValNum === 0 && aValNum === 0;
      const total = bothZero ? 1 : (hValNum + aValNum);
      const hPct = bothZero ? 50 : Math.min(100, Math.max(0, Math.round((hValNum / total) * 100)));
      const aPct = 100 - hPct;

      const homeLeads = hValNum > aValNum;
      const awayLeads = aValNum > hValNum;

      const homePillClass = homeLeads ? 'bg-slate-200 text-[#0e121b]' : 'text-slate-300';
      const awayPillClass = awayLeads ? 'bg-emerald-500 text-white' : 'text-slate-300';

      const homeBarClass = bothZero ? 'bg-white/[0.08]' : (homeLeads ? 'bg-slate-200' : 'bg-slate-600/60');
      const awayBarClass = bothZero ? 'bg-white/[0.08]' : (awayLeads ? 'bg-emerald-500' : 'bg-emerald-500/35');

      return `
        <div class="py-2.5 space-y-2">
          <div class="flex items-center justify-between text-xs tabular-nums">
            <span class="min-w-[38px] text-center px-2 py-0.5 rounded-full text-[11px] font-extrabold ${homePillClass}">${homeVal}${isPercentage ? '%' : ''}</span>
            <span class="text-slate-300 text-[11.5px] font-medium">${label}</span>
            <span class="min-w-[38px] text-center px-2 py-0.5 rounded-full text-[11px] font-extrabold ${awayPillClass}">${awayVal}${isPercentage ? '%' : ''}</span>
          </div>
          <div class="w-full h-1.5 rounded-full overflow-hidden flex gap-1 bg-white/[0.04]">
            <div class="${homeBarClass} h-full rounded-full transition-all duration-700" style="width: ${hPct}%"></div>
            <div class="${awayBarClass} h-full rounded-full transition-all duration-700" style="width: ${aPct}%"></div>
          </div>
        </div>
      `;
    };

    const liveAttackHtml = typeof BGSAnalyzer !== 'undefined'
      ? BGSAnalyzer.renderLiveAttackAnalyzer(
          {
            homePoss, awayPoss,
            homeShots: homeTotalShots, awayShots: awayTotalShots,
            homeSot, awaySot,
            homeCorners: homeCor, awayCorners: awayCor
          },
          home.team.shortDisplayName || home.team.displayName,
          away.team.shortDisplayName || away.team.displayName
        )
      : '';

    statsBlockHtml = `
      ${liveAttackHtml}
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
        <div class="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
          <div class="flex items-center gap-1.5 min-w-0 max-w-[36%]">
            <span class="w-2 h-2 rounded-full bg-slate-200 shrink-0"></span>
            <span class="text-[11px] font-bold text-slate-200 truncate">${home.team.shortDisplayName || home.team.displayName}</span>
          </div>
          <h3 class="text-xs font-extrabold tracking-wide uppercase text-white">Statistik</h3>
          <div class="flex items-center justify-end gap-1.5 min-w-0 max-w-[36%]">
            <span class="text-[11px] font-bold text-slate-200 truncate">${away.team.shortDisplayName || away.team.displayName}</span>
            <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
          </div>
        </div>
        <div class="px-4 py-1 divide-y divide-white/[0.04]">
          ${renderStatRow('Penguasaan bola', homePoss, awayPoss, true)}
          ${renderStatRow('Tembakan tepat sasaran', homeSot, awaySot)}
          ${renderStatRow('Tembakan meleset', homeSoff, awaySoff)}
          ${renderStatRow('Tendangan sudut', homeCor, awayCor)}
          ${renderStatRow('Pelanggaran', getStatVal(homeBox, ['foulsCommitted', 'fouls'], 'home') || 0, getStatVal(awayBox, ['foulsCommitted', 'fouls'], 'away') || 0)}
          ${renderStatRow('Kartu kuning', getStatVal(homeBox, ['yellowCards', 'yellowcards'], 'home') || 0, getStatVal(awayBox, ['yellowCards', 'yellowcards'], 'away') || 0)}
          ${renderStatRow('Kartu merah', getStatVal(homeBox, ['redCards', 'redcards'], 'home') || 0, getStatVal(awayBox, ['redCards', 'redcards'], 'away') || 0)}
        </div>
      </div>
    `;
  }
  document.getElementById('mcontent-stats').innerHTML = statsBlockHtml;

  // DISTRIBUSI WAKTU GOL (15 MENITAN)
  const goalTimingChartHtml = (typeof BGSAnalyzer !== 'undefined' && timingGoalEvents.length > 0)
    ? BGSAnalyzer.renderGoalTimingChart(
        timingGoalEvents,
        home.team.id,
        away.team.id,
        home.team.shortDisplayName || home.team.displayName,
        away.team.shortDisplayName || away.team.displayName
      )
    : '';

  // TIMELINE EVENTS SUMMARY (SIMETRIS ELEGAN + ANIMASI STAGGER)
  let eventsTimelineHtml = '';
  if (rawEvents && rawEvents.length > 0) {
    const validEvents = rawEvents.filter(item => {
      const typeText = (item.type?.text || item.text || '').toLowerCase();
      const rawText = (item.text || '').toLowerCase();

      if (typeText.includes('delay') || rawText.includes('delay') ||
          typeText.includes('begins') || rawText.includes('begins') ||
          typeText.includes('end ') || rawText.includes('end ') ||
          typeText.includes('half') || rawText.includes('half')) {
        return false;
      }

      return typeText.includes('goal') || typeText.includes('gol') || rawText.includes('goal') ||
             typeText.includes('card') || typeText.includes('kartu') || rawText.includes('card') ||
             typeText.includes('sub') || typeText.includes('substitution') || rawText.includes('substitution') ||
             typeText.includes('penalty') || typeText.includes('penalti') || rawText.includes('penalty') ||
             typeText.includes('var') || typeText.includes('disallowed') || rawText.includes('var') || rawText.includes('disallowed');
    });

    const sortedEvents = validEvents.sort((a, b) => {
      return parseClockMinute(b.clock?.displayValue || b.time) - parseClockMinute(a.clock?.displayValue || a.time);
    });

    const timelineItems = sortedEvents.map((item, idx) => {
      const clock = formatCleanClock(item.clock?.displayValue || item.time);
      const isHomeEvent = item.team?.id ? String(item.team.id) === String(home.team.id) : true;
      const typeText = (item.type?.text || item.text || '').toLowerCase();
      const rawText = (item.text || '').toLowerCase();
      const delayMs = Math.min(idx * 45, 450);

      const getPlayerName = (pIdx = 0) => {
        if (item.participants?.[pIdx]?.athlete) {
          return item.participants[pIdx].athlete.displayName || item.participants[pIdx].athlete.fullName || 'Pemain';
        }
        let raw = item.text || '';
        if (raw.includes('(')) raw = raw.split('(')[0];
        return raw.trim() || 'Pemain';
      };

      const isDisallowed = typeText.includes('disallowed') || typeText.includes('cancelled') || rawText.includes('disallowed') || rawText.includes('cancelled');
      const isPenMiss = typeText.includes('missed penalty') || typeText.includes('penalty miss') || (typeText.includes('penalty') && typeText.includes('miss'));

      let iconHtml = '';
      let contentHtml = '';

      if (isPenMiss || isDisallowed || typeText.includes('var')) {
        const player = getPlayerName(0);
        iconHtml = `<span class="w-7 h-7 rounded-full ${isPenMiss ? 'bg-rose-500/15 ring-1 ring-rose-500/35 text-rose-400' : 'bg-amber-500/15 ring-1 ring-amber-500/35 text-amber-400'} flex items-center justify-center shrink-0"><i class="fa-solid ${isPenMiss ? 'fa-circle-xmark' : 'fa-tv'} text-[11px]"></i></span>`;
        contentHtml = `<div class="min-w-0"><div class="text-[11.5px] font-bold text-slate-100 leading-tight truncate">${player}</div><div class="text-[9.5px] text-slate-400 font-semibold">${isPenMiss ? 'Penalti gagal' : 'VAR'}</div></div>`;
      } else if (typeText.includes('goal') || typeText.includes('gol')) {
        const scorer = getPlayerName(0);
        const isPen = typeText.includes('penalty') || typeText.includes('penalti');
        const isOG = typeText.includes('own goal') || typeText.includes('og');
        iconHtml = `<span class="w-7 h-7 rounded-full bg-emerald-500/20 ring-1 ring-emerald-400/45 text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.28)] flex items-center justify-center shrink-0"><i class="fa-solid fa-futbol text-[11px]"></i></span>`;
        contentHtml = `<div class="min-w-0"><div class="text-[12px] font-extrabold text-white leading-tight truncate">${scorer}</div>${(isPen || isOG) ? `<div class="text-[9.5px] text-emerald-400 font-bold">${isOG ? 'OG' : 'Penalti'}</div>` : ''}</div>`;
      } else if (typeText.includes('sub') || typeText.includes('substitution')) {
        const pIn = getPlayerName(0);
        const pOut = getPlayerName(1);
        iconHtml = `<span class="w-7 h-7 rounded-full bg-white/[0.06] ring-1 ring-white/[0.12] text-slate-300 flex items-center justify-center shrink-0"><i class="fa-solid fa-right-left text-[10px]"></i></span>`;
        contentHtml = `<div class="min-w-0"><div class="text-[11.5px] font-bold text-emerald-400 leading-tight truncate">${pIn}</div><div class="text-[10px] text-slate-400 leading-tight truncate mt-0.5">${pOut}</div></div>`;
      } else if (typeText.includes('card') || typeText.includes('kartu')) {
        const isRed = typeText.includes('red') || typeText.includes('merah');
        const player = getPlayerName(0);
        iconHtml = `<span class="w-7 h-7 rounded-full ${isRed ? 'bg-rose-500/15 ring-1 ring-rose-500/35' : 'bg-amber-500/12 ring-1 ring-amber-400/30'} flex items-center justify-center shrink-0"><span class="w-2.5 h-3.5 ${isRed ? 'bg-rose-500' : 'bg-amber-400'} rounded-[2px] shadow-sm"></span></span>`;
        contentHtml = `<div class="text-[11.5px] font-bold text-slate-100 leading-tight truncate">${player}</div>`;
      } else {
        return '';
      }

      return `
        <div class="bgs-event-row relative grid grid-cols-[1fr_50px_1fr] items-center gap-1.5 py-2.5 px-3 hover:bg-white/[0.025] transition-colors" style="animation-delay: ${delayMs}ms;">
          <div class="flex items-center justify-end gap-2 text-right min-w-0">
            ${isHomeEvent ? `${contentHtml}${iconHtml}` : ''}
          </div>
          <div class="relative z-10 flex items-center justify-center">
            <span class="px-1.5 py-0.5 rounded-full bg-[#1a2232] border border-white/[0.1] text-[10px] font-extrabold text-slate-300 font-mono tabular-nums">${clock}</span>
          </div>
          <div class="flex items-center justify-start gap-2 text-left min-w-0">
            ${!isHomeEvent ? `${iconHtml}${contentHtml}` : ''}
          </div>
        </div>
      `;
    }).join('');

    eventsTimelineHtml = `
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.3)]">
        <div class="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between">
          <h4 class="text-xs font-extrabold tracking-wide uppercase text-white">Kejadian pertandingan</h4>
          <span class="text-[10px] font-bold text-slate-400 tabular-nums">${sortedEvents.length} momen</span>
        </div>
        <div class="relative py-1">
          <div class="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-gradient-to-b from-transparent via-white/[0.1] to-transparent"></div>
          ${timelineItems}
        </div>
      </div>
      ${goalTimingChartHtml ? `<div class="mt-3">${goalTimingChartHtml}</div>` : ''}
      ${matchInfoCardHtml}
    `;
  } else {
    eventsTimelineHtml = `
      <div class="bg-[#121824] border border-white/[0.07] rounded-2xl py-8 px-4 text-center">
        <p class="text-xs font-bold text-slate-300">Belum ada kejadian pertandingan.</p>
        <p class="text-[10.5px] text-slate-500 mt-1">Catatan gol, kartu, dan pergantian pemain akan muncul di sini.</p>
      </div>
      ${matchInfoCardHtml}
    `;
  }

  const predictPanelHtml = typeof buildMatchPredictionPanelHtml === 'function'
    ? buildMatchPredictionPanelHtml(header.id)
    : '';

  document.getElementById('mcontent-summary').innerHTML =
    predictPanelHtml +
    `<div id="match-momentum-box"></div>` +
    eventsTimelineHtml;

  if (typeof window.renderMomentumChart === 'function') {
    window.renderMomentumChart(data, 'match-momentum-box', {
      homeId: home.team.id,
      awayId: away.team.id,
      homeName: home.team.shortDisplayName || home.team.displayName,
      awayName: away.team.shortDisplayName || away.team.displayName
    });
  }

  // ROSTERS / LINEUP (FULL SCREEN + LAPANGAN vs DAFTAR TEKS + KLIK DETAIL PEMAIN + FOTMOB BATCH PHOTOS)
  const rosters = data.rosters || [];
  let lineupHtml = '';

  if (rosters && rosters.length >= 2) {
    const homeRoster = rosters.find(r => String(r.team?.id) === String(home.team?.id)) || rosters[0];
    const awayRoster = rosters.find(r => String(r.team?.id) === String(away.team?.id)) || rosters[1];

    const parsePositionRows = (rosterList) => {
      const starters = rosterList.filter(p => p.starter);
      const gk = [], def = [], mid = [], fwd = [];

      starters.forEach(p => {
        const pos = (p.position?.abbreviation || p.position?.name || '').toUpperCase();
        if (pos.includes('GK') || pos.includes('G')) gk.push(p);
        else if (pos.includes('CB') || pos.includes('LB') || pos.includes('RB') || pos.includes('WB') || pos.includes('DF') || pos.includes('D')) def.push(p);
        else if (pos.includes('CM') || pos.includes('DM') || pos.includes('AM') || pos.includes('LM') || pos.includes('RM') || pos.includes('MF') || pos.includes('M')) mid.push(p);
        else fwd.push(p);
      });
      if (gk.length === 0 && starters.length > 0) gk.push(starters[0]);

      return { starters, gk, def, mid, fwd, subs: rosterList.filter(p => !p.starter) };
    };

    const homeData = parsePositionRows(homeRoster.roster || []);
    const awayData = parsePositionRows(awayRoster.roster || []);

    const homeStartersCount = homeData.gk.length + homeData.def.length + homeData.mid.length + homeData.fwd.length;
    const awayStartersCount = awayData.gk.length + awayData.def.length + awayData.mid.length + awayData.fwd.length;

    if (homeStartersCount > 0 && awayStartersCount > 0) {
      const buildPlayerClickAttr = (p, teamLabel = '') => {
        const pId = p.athlete?.id || '';
        const pName = String(p.athlete?.fullName || p.athlete?.displayName || p.athlete?.shortName || 'Pemain').replace(/'/g, "\\'");
        const pos = String(p.position?.displayName || p.position?.name || p.position?.abbreviation || '').replace(/'/g, "\\'");
        const safeClub = String(teamLabel || '').replace(/'/g, "\\'");
        const ev = pId && playerEventsMap[String(pId)]
          ? JSON.stringify(playerEventsMap[String(pId)]).replace(/"/g, '&quot;')
          : 'null';
        return `onclick="openPlayerDetail({ id: '${pId}', name: '${pName}', jersey: '${p.jersey || ''}', position: '${pos}', teamName: '${safeClub}', matchEvents: ${ev} }, event)"`;
      };

      const getPlayerBadgeHtml = (athleteId) => {
        if (!athleteId) return '';
        const ev = playerEventsMap[String(athleteId)];
        if (!ev) return '';

        let badges = '';
        if (ev.goals) badges += `<span title="Gol" class="bg-emerald-600 text-white text-[8px] font-black px-1 rounded-full flex items-center gap-0.5"><i class="fa-solid fa-futbol text-[7px]"></i>${ev.goals > 1 ? ev.goals : ''}</span>`;
        if (ev.penGoals) badges += `<span title="Gol Penalti" class="bg-emerald-600 text-amber-300 text-[8px] font-black px-1 rounded-full flex items-center gap-0.5"><i class="fa-solid fa-circle-dot text-[7px]"></i>${ev.penGoals > 1 ? ev.penGoals : ''}</span>`;
        if (ev.penMiss) badges += `<span title="Penalti Gagal" class="bg-rose-600 text-white text-[8px] font-black px-1 rounded-full flex items-center gap-0.5"><i class="fa-solid fa-circle-xmark text-[7px]"></i></span>`;
        if (ev.assists) badges += `<span title="Assist" class="bg-sky-600 text-white text-[8px] font-black px-1 rounded-full flex items-center gap-0.5"><i class="fa-solid fa-shoe-prints text-[7px]"></i>${ev.assists > 1 ? ev.assists : ''}</span>`;
        if (ev.yellows) badges += `<div title="Kartu Kuning" class="w-2 h-3 bg-amber-400 rounded-[2px]"></div>`;
        if (ev.reds) badges += `<div title="Kartu Merah" class="w-2 h-3 bg-rose-500 rounded-[2px]"></div>`;

        return badges ? `<div class="absolute -bottom-1 -left-1 flex items-center gap-0.5 z-20">${badges}</div>` : '';
      };

      const getInlineTextBadgeHtml = (athleteId) => {
        if (!athleteId) return '';
        const ev = playerEventsMap[String(athleteId)];
        if (!ev) return '';

        let badges = '';
        if (ev.goals) badges += `<span class="text-emerald-400 text-[9px] font-black inline-flex items-center gap-0.5"><i class="fa-solid fa-futbol"></i>${ev.goals > 1 ? ev.goals : ''}</span>`;
        if (ev.penGoals) badges += `<span class="text-amber-300 text-[9px] font-black inline-flex items-center gap-0.5"><i class="fa-solid fa-circle-dot"></i>${ev.penGoals > 1 ? ev.penGoals : ''}</span>`;
        if (ev.penMiss) badges += `<span class="text-rose-400 text-[9px] font-black"><i class="fa-solid fa-circle-xmark"></i></span>`;
        if (ev.assists) badges += `<span class="text-sky-400 text-[9px] font-black inline-flex items-center gap-0.5"><i class="fa-solid fa-shoe-prints"></i>${ev.assists > 1 ? ev.assists : ''}</span>`;
        if (ev.yellows) badges += `<span class="w-2 h-2.5 bg-amber-400 rounded-[2px] inline-block"></span>`;
        if (ev.reds) badges += `<span class="w-2 h-2.5 bg-rose-500 rounded-[2px] inline-block"></span>`;

        return badges ? `<span class="inline-flex items-center gap-1 shrink-0">${badges}</span>` : '';
      };

      const renderPlayerRow = (players, borderColor = 'border-emerald-400', teamLabel = '') => {
        if (!players || players.length === 0) return '';
        const safeTeamAttr = String(teamLabel || '').replace(/"/g, '&quot;');
        return `
          <div class="flex items-center justify-around w-full px-1 z-10 my-1.5 gap-1">
            ${players.map(p => {
              const pId = p.athlete?.id || '';
              const pFullName = p.athlete?.fullName || p.athlete?.displayName || p.athlete?.shortName || 'Pemain';
              const safeNameAttr = pFullName.replace(/"/g, '&quot;');
              const pMultiLine = formatMultiLineName(pFullName);
              const jersey = p.jersey || '?';
              const badgeHtml = getPlayerBadgeHtml(pId);

              return `
                <div ${buildPlayerClickAttr(p, teamLabel)} class="flex flex-col items-center group relative cursor-pointer flex-1 min-w-0 max-w-[74px] sm:max-w-[92px]">
                  <div class="relative shrink-0">
                    <div class="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 ${borderColor} bg-[#1a2130] overflow-hidden flex items-center justify-center group-hover:scale-105 transition-transform">
                      <img src="${PLAIN_PERSON_HEADSHOT}" referrerpolicy="no-referrer" loading="lazy" data-fotmob-name="${safeNameAttr}" data-fotmob-team="${safeTeamAttr}" class="w-full h-full object-cover object-top scale-110" onerror="handlePlayerImgError(this, '${pFullName.replace(/'/g, "\\'")}')">
                    </div>
                    <span class="absolute -top-1 -right-1 bg-[#0b0e14] text-white font-black text-[8px] px-1 rounded-full z-10 border border-white/10">${jersey}</span>${badgeHtml}
                  </div>
                  <span class="text-[8.5px] sm:text-[10px] font-bold text-white bg-[#0b0e14]/85 px-1.5 py-0.5 rounded w-full text-center mt-1 leading-tight break-words" title="${safeNameAttr}">${pMultiLine}</span>
                </div>
              `;
            }).join('')}
          </div>
        `;
      };

      const renderSubstitutesImage2Style = (homeSubs, awaySubs) => {
        const maxSubs = Math.max(homeSubs.length, awaySubs.length);
        let subRowsHtml = '';

        const renderSubItem = (p, teamLabel = '') => {
          if (!p) return `<div class="flex-1"></div>`;
          const pId = p.athlete?.id || '';
          const pFullName = p.athlete?.fullName || p.athlete?.displayName || 'Pemain';
          const safeNameAttr = pFullName.replace(/"/g, '&quot;');
          const safeTeamAttr = String(teamLabel || '').replace(/"/g, '&quot;');
          const pMultiLine = formatMultiLineName(pFullName);
          const jersey = p.jersey || '?';
          const badgeHtml = getPlayerBadgeHtml(pId);

          return `
            <div ${buildPlayerClickAttr(p, teamLabel)} class="flex items-center gap-2 py-2 px-1 min-w-0 flex-1 cursor-pointer hover:bg-white/[0.04] rounded-lg transition">
              <div class="relative shrink-0">
                <div class="w-8 h-8 rounded-full bg-[#1a2130] overflow-hidden border border-white/[0.08] flex items-center justify-center">
                  <img src="${PLAIN_PERSON_HEADSHOT}" referrerpolicy="no-referrer" loading="lazy" data-fotmob-name="${safeNameAttr}" data-fotmob-team="${safeTeamAttr}" class="w-full h-full object-cover object-top scale-110" onerror="handlePlayerImgError(this, '${pFullName.replace(/'/g, "\\'")}')">
                </div>
                ${badgeHtml}
              </div>
              <div class="min-w-0 flex-1">
                <div class="text-[11px] font-bold text-slate-200 leading-snug break-words">
                  <span class="text-slate-400 mr-1">${jersey}</span>${pMultiLine}
                </div>
              </div>
            </div>
          `;
        };

        for (let i = 0; i < maxSubs; i++) {
          subRowsHtml += `
            <div class="flex items-center border-b border-white/[0.05] last:border-b-0">
              <div class="w-1/2 pr-2 border-r border-white/[0.06]">${renderSubItem(homeSubs[i], home.team.displayName)}</div>
              <div class="w-1/2 pl-2">${renderSubItem(awaySubs[i], away.team.displayName)}</div>
            </div>
          `;
        }

        return `
          <div class="max-w-4xl mx-auto bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden mt-3">
            <div class="px-3.5 py-2.5 border-b border-white/[0.06] flex items-center justify-between">
              <span class="text-xs font-extrabold text-white">Pemain cadangan</span>
              <span class="text-[10.5px] text-slate-400">Substitutes</span>
            </div>
            <div class="px-3">${subRowsHtml}</div>
          </div>
        `;
      };

      const renderTextLineupSection = (title, subtitle, homeList, awayList) => {
        const maxRows = Math.max(homeList.length, awayList.length);
        let rows = '';

        const renderTextPlayerCell = (p, accentColor, teamLabel = '') => {
          if (!p) return `<div class="py-1.5"></div>`;
          const pId = p.athlete?.id || '';
          const pName = p.athlete?.fullName || p.athlete?.displayName || p.athlete?.shortName || 'Pemain';
          const jersey = p.jersey || '-';
          const posAbbr = (p.position?.abbreviation || '').toUpperCase();
          const inlineBadges = getInlineTextBadgeHtml(pId);

          return `
            <div ${buildPlayerClickAttr(p, teamLabel)} class="flex items-center justify-between gap-1.5 py-2 px-1 cursor-pointer hover:bg-white/[0.04] rounded-lg transition">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-[10.5px] font-bold ${accentColor} tabular-nums w-5 shrink-0">${jersey}</span>
                <span class="text-[11px] font-bold text-slate-200 truncate" title="${pName}">${pName}</span>
                ${inlineBadges}
              </div>
              ${posAbbr ? `<span class="text-[8.5px] font-bold text-slate-400 bg-white/[0.05] px-1.5 py-0.5 rounded shrink-0">${posAbbr}</span>` : ''}
            </div>
          `;
        };

        for (let i = 0; i < maxRows; i++) {
          rows += `
            <div class="grid grid-cols-2 border-b border-white/[0.05] last:border-b-0">
              <div class="pr-2 border-r border-white/[0.06]">${renderTextPlayerCell(homeList[i], 'text-slate-400', home.team.displayName)}</div>
              <div class="pl-2">${renderTextPlayerCell(awayList[i], 'text-emerald-400', away.team.displayName)}</div>
            </div>
          `;
        }

        return `
          <div class="bg-[#121824] border border-white/[0.07] rounded-2xl overflow-hidden">
            <div class="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.06]">
              <span class="text-xs font-extrabold text-white">${title}</span>
              <span class="text-[10.5px] text-slate-400">${subtitle}</span>
            </div>
            <div class="px-3">${rows}</div>
          </div>
        `;
      };

      const isTextMode = currentLineupViewMode === 'text';
      const activeToggleCls = 'flex-1 py-1.5 px-3 rounded-lg text-[11px] font-extrabold bg-white/[0.10] text-white flex items-center justify-center gap-1.5 transition';
      const inactiveToggleCls = 'flex-1 py-1.5 px-3 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1.5 transition';

      lineupHtml = `
        <div class="w-full space-y-3">
          <div class="max-w-4xl mx-auto bg-[#121824] border border-white/[0.07] p-1 rounded-xl flex items-center gap-1">
            <button id="btn-lineup-mode-pitch" onclick="switchLineupViewMode('pitch')" class="${!isTextMode ? activeToggleCls : inactiveToggleCls}">
              <i class="fa-solid fa-futbol text-[10px]"></i>
              <span>Lapangan</span>
            </button>
            <button id="btn-lineup-mode-text" onclick="switchLineupViewMode('text')" class="${isTextMode ? activeToggleCls : inactiveToggleCls}">
              <i class="fa-solid fa-list-ul text-[10px]"></i>
              <span>Daftar Teks</span>
            </button>
          </div>

          <div class="max-w-4xl mx-auto bg-[#121824] border border-white/[0.07] px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-[11px]">
            <div class="flex items-center gap-2 text-slate-100 font-bold min-w-0">
              <img src="${homeLogo}" loading="lazy" class="w-4 h-4 object-contain shrink-0">
              <span class="truncate">${home.team.shortDisplayName || home.team.displayName}</span>
              <span class="text-slate-400 font-semibold shrink-0">${homeRoster.formation || 'XI'}</span>
            </div>
            <div class="flex items-center gap-2 text-slate-100 font-bold min-w-0 justify-end">
              <span class="text-slate-400 font-semibold shrink-0">${awayRoster.formation || 'XI'}</span>
              <span class="truncate">${away.team.shortDisplayName || away.team.displayName}</span>
              <img src="${awayLogo}" loading="lazy" class="w-4 h-4 object-contain shrink-0">
            </div>
          </div>

          <div id="lineup-view-pitch" class="${isTextMode ? 'hidden' : ''} w-full">
            <div class="soccer-full-pitch w-full rounded-2xl p-1 py-4 flex flex-col justify-between relative">
              <div class="pitch-watermark">BGS SCORE</div>
              <div class="pitch-watermark-sub pitch-watermark-top">BGS SCORE</div>
              <div class="pitch-watermark-sub pitch-watermark-bottom">BGS SCORE</div>
              <div class="pitch-center-line-full"></div>
              <div class="pitch-center-circle"></div>
              <div class="pitch-center-dot"></div>
              <div class="pitch-penalty-box-top"></div>
              <div class="pitch-penalty-box-bottom"></div>

              <div class="flex-1 flex flex-col justify-around z-10">
                ${renderPlayerRow(homeData.gk, 'border-sky-400', home.team.displayName)}
                ${renderPlayerRow(homeData.def, 'border-sky-400', home.team.displayName)}
                ${renderPlayerRow(homeData.mid, 'border-sky-400', home.team.displayName)}
                ${renderPlayerRow(homeData.fwd, 'border-sky-400', home.team.displayName)}
              </div>

              <div class="flex-1 flex flex-col justify-around z-10">
                ${renderPlayerRow(awayData.fwd, 'border-emerald-400', away.team.displayName)}
                ${renderPlayerRow(awayData.mid, 'border-emerald-400', away.team.displayName)}
                ${renderPlayerRow(awayData.def, 'border-emerald-400', away.team.displayName)}
                ${renderPlayerRow(awayData.gk, 'border-emerald-400', away.team.displayName)}
              </div>
            </div>

            ${renderSubstitutesImage2Style(homeData.subs, awayData.subs)}
          </div>

          <div id="lineup-view-text" class="${!isTextMode ? 'hidden' : ''} max-w-4xl mx-auto space-y-3">
            ${renderTextLineupSection('Starting XI', 'Pemain inti', homeData.starters, awayData.starters)}
            ${renderTextLineupSection('Pemain cadangan', 'Substitutes', homeData.subs, awayData.subs)}
          </div>
        </div>
      `;
    } else {
      lineupHtml = `<div class="max-w-4xl mx-auto text-center py-12 px-4 text-slate-400 bg-[#121824] rounded-2xl border border-white/[0.07] space-y-2"><i class="fa-solid fa-user-slash text-2xl text-slate-600 block"></i><p class="text-xs font-bold text-slate-200">Susunan Pemain Belum Tersedia</p><p class="text-[10.5px] text-slate-500">Lineup resmi belum dirilis.</p></div>`;
    }
  } else {
    lineupHtml = `<div class="max-w-4xl mx-auto text-center py-12 px-4 text-slate-400 bg-[#121824] rounded-2xl border border-white/[0.07] space-y-2"><i class="fa-solid fa-user-slash text-2xl text-slate-600 block"></i><p class="text-xs font-bold text-slate-200">Susunan Pemain Belum Tersedia</p><p class="text-[10.5px] text-slate-500">Lineup resmi belum dirilis.</p></div>`;
  }
  const lineupContainer = document.getElementById('mcontent-lineup');
  lineupContainer.innerHTML = lineupHtml;

  // Batch load foto pemain seluruh Starting XI & Cadangan via /api/squad (1 request per tim)
  if (typeof window.hydrateFotmobImages === 'function') {
    window.hydrateFotmobImages(lineupContainer);
  }
}

// SWITCH TAB DETAIL PERTANDINGAN (CAPSULE + AUTO-SYNC FOR TIPS & ALL TABS)
function applyTabCapsuleState(activeBtn) {
  const tabBar = activeBtn?.parentElement || document.querySelector('#detail-modal .bgs-mtab-bar');
  if (!tabBar) return;
  tabBar.classList.add('bgs-mtab-bar');

  const allTabBtns = tabBar.querySelectorAll('button, [id^="mtab-"]');
  allTabBtns.forEach(btn => {
    const isActive = btn === activeBtn;

    btn.classList.remove(
      'tab-pill-active', 'active', 'bg-white', 'text-black',
      'text-slate-900', 'text-[#0b0e14]', 'shadow', 'shadow-sm',
      'bgs-mtab-active', 'bgs-mtab-inactive'
    );
    btn.classList.add(isActive ? 'bgs-mtab-active' : 'bgs-mtab-inactive');

    btn.style.setProperty('border-radius', '9999px', 'important');
    btn.style.setProperty('padding', '0 14px', 'important');
    btn.style.setProperty('opacity', '1', 'important');
    btn.style.setProperty('visibility', 'visible', 'important');

    if (isActive) {
      btn.style.setProperty('color', '#f8fafc', 'important');
      btn.style.setProperty('-webkit-text-fill-color', '#f8fafc', 'important');
      btn.style.setProperty('background', 'rgba(255, 255, 255, 0.14)', 'important');
      btn.style.setProperty('border', '1px solid rgba(255, 255, 255, 0.25)', 'important');
      btn.style.setProperty('font-weight', '800', 'important');
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    } else {
      btn.style.setProperty('color', '#94a3b8', 'important');
      btn.style.setProperty('-webkit-text-fill-color', '#94a3b8', 'important');
      btn.style.setProperty('background', 'transparent', 'important');
      btn.style.setProperty('border', '1px solid transparent', 'important');
      btn.style.setProperty('font-weight', '600', 'important');
    }

    btn.querySelectorAll('*').forEach(child => {
      child.style.setProperty('color', isActive ? '#f8fafc' : '#94a3b8', 'important');
      child.style.setProperty('-webkit-text-fill-color', isActive ? '#f8fafc' : '#94a3b8', 'important');
      child.style.setProperty('opacity', '1', 'important');
    });
  });
}

function bindModalTabBarAutoSync() {
  const firstTab = document.querySelector('#detail-modal [id^="mtab-"]');
  const tabBar = firstTab?.parentElement;
  if (!tabBar || tabBar.dataset.bgsTabSyncBound === '1') return;

  tabBar.classList.add('bgs-mtab-bar');
  tabBar.dataset.bgsTabSyncBound = '1';

  // Tangkap klik SEMUA tombol di bar tab (termasuk Tips yang punya handler sendiri)
  tabBar.addEventListener('click', (e) => {
    const clickedBtn = e.target.closest('button, [id^="mtab-"]');
    if (!clickedBtn || !tabBar.contains(clickedBtn)) return;
    requestAnimationFrame(() => applyTabCapsuleState(clickedBtn));
  });
}

function switchModalTab(tabName) {
  ensureModalMotionStyles();
  bindModalTabBarAutoSync();

  const dataContainer = document.getElementById('modal-data-container');
  if (dataContainer) {
    dataContainer.classList.add('lineup-fullscreen-mode');
  }

  const allTabBtns = document.querySelectorAll('#detail-modal .bgs-mtab-bar button, #detail-modal [id^="mtab-"]');
  const allTabContents = document.querySelectorAll('#detail-modal [id^="mcontent-"]');

  const targetBtn = Array.from(allTabBtns).find(btn => {
    const key = (btn.id || '').replace('mtab-', '');
    return key === tabName || btn.textContent.trim().toLowerCase() === String(tabName).toLowerCase();
  });

  if (targetBtn) {
    applyTabCapsuleState(targetBtn);
  }

  allTabContents.forEach(content => {
    const key = content.id.replace('mcontent-', '');
    const isActive = key === tabName;
    if (isActive) {
      content.classList.remove('hidden', 'bgs-tab-enter');
      void content.offsetWidth;
      content.classList.add('bgs-tab-enter');
    } else {
      content.classList.add('hidden');
      content.classList.remove('bgs-tab-enter');
    }
  });
}

function closeModal() {
  stopModalCountdown();
  if (typeof closePlayerDetail === 'function') closePlayerDetail();
  currentOpenModal = null;
  currentModalMatchSnapshot = null;
  currentPosterMatchData = null;
  document.getElementById('detail-modal').classList.add('hidden');
  document.getElementById('modal-error-state')?.classList.add('hidden');
  checkResetZIndex();
}
