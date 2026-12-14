// ==========================================
// API & NETWORK DATA FETCHING MODULE (ESPN API + LIGA 1/2 + WIKIPEDIA PHOTO LOADER + AUTO-SETTLE + FLOATING SYNC + ALL-COMPETITION FORM & H2H WITH LOGOS)
// ==========================================

// URL Backend Replit BRI Liga 1 (Fallback / Legacy Reference)
const REPLIT_LIGA1_URL = 'https://node-express-app--bgsdesign22.replit.app/api/Liga1';
const REPLIT_LIGA1_FINISHED_URL = 'https://node-express-app--bgsdesign22.replit.app/api/liga1/finished';
const REPLIT_LIGA1_STANDINGS_URL = 'https://node-express-app--bgsdesign22.replit.app/api/liga1/standings';

const LIGA1_TEAM_LOGO_IDS = {
  'PERSIK KEDIRI': '4241',
  'MADURA UNITED FC': '2444',
  'MADURA UNITED': '2444',
  'ISENMULANG KALTENG FC': '24993',
  'PERSEBAYA SURABAYA': '2446',
  'PERSITA': '4244',
  'GARUDAYAKSA FC': '26645',
  'GARUDAYAKSA': '26645',
  'AREMA FC': '2438',
  'BHAYANGKARA PRESISI LAMPUNG FC': '2443',
  'BALI UNITED FC': '2448',
  'PERSIJAP JEPARA': '11132',
  'PSIM YOGYAKARTA': '4235',
  'PERSIJA JAKARTA': '10134',
  'JAVA UNITED FC': '22409',
  'BORNEO FC SAMARINDA': '2442',
  'BORNEO SAMARINDA': '2442',
  'PSS SLEMAN': '3882',
  'PSM MAKASSAR': '2441',
  'PERSIB BANDUNG': '2445',
  'DEWA UNITED BANTEN FC': '3412',
  'DEWA UNITED BANTEN': '3412'
};

function normalizeLiga1TeamName(name) {
  return String(name || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function getLiga1TeamLogo(teamName, providedLogo = '') {
  if (
    typeof providedLogo === 'string' &&
    /^https?:\/\//i.test(providedLogo)
  ) {
    return providedLogo;
  }

  const normalizedName = normalizeLiga1TeamName(teamName);
  const teamId = LIGA1_TEAM_LOGO_IDS[normalizedName];

  if (teamId) {
    return `https://media.api-sports.io/football/teams/${teamId}.png`;
  }

  return `https://ui-avatars.com/api/?name=${encodeURIComponent(teamName || 'Team')}&background=15803d&color=fff&bold=true&rounded=true`;
}

async function fetchLiga1Standings() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(REPLIT_LIGA1_STANDINGS_URL, {
      signal: controller.signal,
      cache: 'no-store'
    });

    if (!res.ok) {
      throw new Error(`Liga 1 standings HTTP ${res.status}`);
    }

    const payload = await res.json();

    if (!Array.isArray(payload)) {
      throw new Error('Format klasemen Liga 1 tidak valid');
    }

    return payload
      .filter(row => row && typeof row === 'object' && row.team)
      .map(row => ({
        position: Number(row.position) || 0,
        team: String(row.team),
        played: Number(row.played) || 0,
        won: Number(row.won) || 0,
        drawn: Number(row.drawn) || 0,
        lost: Number(row.lost) || 0,
        goalsFor: Number(row.goalsFor) || 0,
        goalsAgainst: Number(row.goalsAgainst) || 0,
        goalDifference: Number(row.goalDifference) || 0,
        points: Number(row.points) || 0,
        form: String(row.form || '')
      }))
      .sort((a, b) => a.position - b.position);
  } finally {
    clearTimeout(timeoutId);
  }
}

function normalizeLiga1DateKey(dateValue) {
  const value = String(dateValue || '');
  const match = value.match(/^(\d{4})-?(\d{2})-?(\d{2})/);

  return match
    ? `${match[1]}${match[2]}${match[3]}`
    : '';
}

function mapLiga1Matches(rawMatches, dateFilter = '', fallbackStatus = 'scheduled') {
  const selectedDateKey = normalizeLiga1DateKey(dateFilter);

  const filteredMatches = selectedDateKey
    ? rawMatches.filter(match => {
        return (
          normalizeLiga1DateKey(match.date) ===
          selectedDateKey
        );
      })
    : rawMatches;

  return filteredMatches.map(match => {
    let state = 'pre';
    const statusLower = String(
      match.status || fallbackStatus || ''
    ).toLowerCase();

    if (
      statusLower === 'ft' ||
      statusLower === 'finished' ||
      statusLower === 'post'
    ) {
      state = 'post';
    } else if (
      statusLower === 'live' ||
      statusLower === 'ht' ||
      statusLower === 'halftime' ||
      statusLower === 'in'
    ) {
      state = 'in';
    }

    let safeDate = new Date().toISOString();
    if (match.date) {
      safeDate = match.date.includes('T')
        ? match.date
        : `${match.date}T15:30:00Z`;
    }

    const statusObj = {
      type: {
        state,
        completed: state === 'post',
        description: match.status
          ? String(match.status).toUpperCase()
          : String(fallbackStatus || 'SCHEDULED').toUpperCase(),
        shortDetail: match.status
          ? String(match.status).toUpperCase()
          : String(fallbackStatus || 'SCHEDULED').toUpperCase()
      }
    };

    const homeTeamName = match.homeTeam || 'Home Team';
    const awayTeamName = match.awayTeam || 'Away Team';

    const homeTeamLogo = getLiga1TeamLogo(
      homeTeamName,
      match.homeLogo || match.homeTeamLogo
    );

    const awayTeamLogo = getLiga1TeamLogo(
      awayTeamName,
      match.awayLogo || match.awayTeamLogo
    );

    return {
      id:
        match.id ||
        `indo-${Date.now()}-${Math.random()}`,

      date: safeDate,
      name: `${homeTeamName} vs ${awayTeamName}`,
      shortName: `${homeTeamName.substring(0, 3)} vs ${awayTeamName.substring(0, 3)}`,
      leagueName: 'BRI Liga 1',
      leagueId: 'indonesia.1',
      leagueFlag: '🇮🇩',
      leagueLogo: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2205.png',
      status: statusObj,

      competitions: [
        {
          id:
            match.id ||
            `comp-${Date.now()}`,
          date: safeDate,
          status: statusObj,

          competitors: [
            {
              homeAway: 'home',
              score:
                match.homeScore !== null &&
                match.homeScore !== undefined
                  ? String(match.homeScore)
                  : '-',

              team: {
                id: `team-home-${encodeURIComponent(homeTeamName)}`,
                displayName: homeTeamName,
                shortDisplayName: homeTeamName,
                logo: homeTeamLogo
              }
            },

            {
              homeAway: 'away',
              score:
                match.awayScore !== null &&
                match.awayScore !== undefined
                  ? String(match.awayScore)
                  : '-',

              team: {
                id: `team-away-${encodeURIComponent(awayTeamName)}`,
                displayName: awayTeamName,
                shortDisplayName: awayTeamName,
                logo: awayTeamLogo
              }
            }
          ]
        }
      ]
    };
  });
}

async function fetchLiga1MatchesFromEndpoint(
  endpoint,
  dateFilter = '',
  fallbackStatus = 'scheduled'
) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);

  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      cache: 'no-store'
    });

    clearTimeout(timeoutId);

    if (!res.ok) return [];

    const rawMatches = await res.json();

    if (!Array.isArray(rawMatches)) return [];

    return mapLiga1Matches(
      rawMatches,
      dateFilter,
      fallbackStatus
    );
  } catch (err) {
    clearTimeout(timeoutId);
    return [];
  }
}

async function fetchLigaIndonesiaData(dateFilter = '') {
  return fetchLiga1MatchesFromEndpoint(
    REPLIT_LIGA1_URL,
    dateFilter,
    'scheduled'
  );
}

async function fetchLigaIndonesiaFinishedData(dateFilter = '') {
  return fetchLiga1MatchesFromEndpoint(
    REPLIT_LIGA1_FINISHED_URL,
    dateFilter,
    'finished'
  );
}

// Helper pemecah rentang tanggal "YYYYMMDD-YYYYMMDD" menjadi array tanggal harian
function expandDateRange(rangeStr) {
  if (!rangeStr || !rangeStr.includes('-')) return [rangeStr];
  const [startStr, endStr] = rangeStr.split('-');
  if (startStr.length !== 8 || endStr.length !== 8) return [startStr];
  
  const dates = [];
  let cur = new Date(
    parseInt(startStr.substring(0,4)),
    parseInt(startStr.substring(4,6)) - 1,
    parseInt(startStr.substring(6,8))
  );
  const end = new Date(
    parseInt(endStr.substring(0,4)),
    parseInt(endStr.substring(4,6)) - 1,
    parseInt(endStr.substring(6,8))
  );
  
  let count = 0;
  while (cur <= end && count < 8) {
    dates.push(getFormattedDate(cur));
    cur.setDate(cur.getDate() + 1);
    count++;
  }
  return dates.length > 0 ? dates : [startStr];
}

// Helper pintar untuk fetch pertandingan dengan ekstraksi nama & bendera liga yang akurat
async function fetchMatchesByLeagueOrAll(leagueId, dateStr) {
  const slug = (!leagueId || leagueId === 'all') ? 'all' : leagueId;
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${dateStr}`);
    if (!res.ok) return [];
    const data = await res.json();
    
    const rootLeague = data.leagues?.[0];

    return (data.events || []).map(evt => {
      const comp = evt.competitions?.[0];
      
      let extractedSlug = evt.league?.slug || comp?.league?.slug || evt.season?.slug || rootLeague?.slug;
      
      if (!extractedSlug && evt.uid) {
        const uidMatch = evt.uid.match(/~l:([^~]+)/);
        if (uidMatch) extractedSlug = uidMatch[1];
      }

      let rawName = evt.league?.name || comp?.league?.name || evt.season?.name || rootLeague?.name || evt.leagueName;

      if (!rawName && extractedSlug) {
        rawName = extractedSlug
          .split(/[.-]/)
          .map(word => word.charAt(0).toUpperCase() + word.slice(1))
          .join(' ');
      }

      const foundLeague = typeof LEAGUES !== 'undefined' 
        ? LEAGUES.find(l => 
            (extractedSlug && (l.id === extractedSlug || extractedSlug.startsWith(l.id + '.'))) || 
            (slug !== 'all' && l.id === slug) ||
            (rawName && l.name.toLowerCase() === rawName.toLowerCase()) ||
            (rawName && rawName.toLowerCase().includes(l.name.toLowerCase()))
          ) 
        : null;

      const finalLeagueName = foundLeague?.name || rawName || 'Pertandingan';
      const finalLeagueId = foundLeague?.id || extractedSlug || slug;
      const finalLeagueFlag = foundLeague?.flag || (typeof getLeagueFlag === 'function' ? getLeagueFlag(finalLeagueId) : '⚽');
      const finalLeagueLogo = foundLeague?.logo || evt.league?.logos?.[0]?.href || rootLeague?.logos?.[0]?.href || '';

      return {
        ...evt,
        leagueName: finalLeagueName,
        leagueId: finalLeagueId,
        leagueLogo: finalLeagueLogo,
        leagueFlag: finalLeagueFlag
      };
    }).filter(event => !isExcludedNcaamatch(event));
  } catch (e) {
    return [];
  }
}

// Helper fetch batch teroptimasi
async function fetchBatchLeagues(leaguesList, getDateStrFn) {
  if (!leaguesList || leaguesList.length === 0) return [];
  
  const sampleDate = getDateStrFn(leaguesList[0]);
  const dateList = expandDateRange(sampleDate);

  if (leaguesList.length >= 10) {
    const promises = dateList.map(d => fetchMatchesByLeagueOrAll('all', d));
    const results = await Promise.all(promises);
    const eventMap = new Map();
    results.flat().forEach(e => eventMap.set(e.id, e));
    return Array.from(eventMap.values());
  }

  const BATCH_SIZE = 5;
  let allEvents = [];

  for (let i = 0; i < leaguesList.length; i += BATCH_SIZE) {
    const batch = leaguesList.slice(i, i + BATCH_SIZE);
    const promises = batch.map(async (league) => {
      const leagueDateList = expandDateRange(getDateStrFn(league));
      const datePromises = leagueDateList.map(d => fetchMatchesByLeagueOrAll(league.id, d));
      const dateResults = await Promise.all(datePromises);
      const map = new Map();
      dateResults.flat().forEach(e => map.set(e.id, e));
      return Array.from(map.values());
    });

    const results = await Promise.all(promises);
    allEvents.push(...results.flat());
  }

  return allEvents;
}

// 1. ESPN League Logo Loader
async function loadMultiTierLeagueLogo(img, leagueId, leagueName, primaryUrl) {
  if (!leagueName || (typeof dataSaverMode !== 'undefined' && dataSaverMode) || img.dataset.logoProcessed === 'true') return;
  img.dataset.logoProcessed = 'true';

  const cacheKey = `league_logo_${leagueId}`;

  if (typeof leagueLogoCache !== 'undefined' && leagueLogoCache[cacheKey]) {
    img.src = leagueLogoCache[cacheKey];
    return;
  }

  try {
    if (typeof getPhotoFromCache === 'function') {
      const dbCached = await getPhotoFromCache(cacheKey);
      if (dbCached) {
        if (typeof leagueLogoCache !== 'undefined') leagueLogoCache[cacheKey] = dbCached;
        img.src = dbCached;
        return;
      }
    }
  } catch (e) {}

  if (primaryUrl) {
    if (typeof leagueLogoCache !== 'undefined') leagueLogoCache[cacheKey] = primaryUrl;
    try {
      if (typeof savePhotoToCache === 'function') {
        await savePhotoToCache(cacheKey, primaryUrl);
      }
    } catch (e) {}
    img.src = primaryUrl;
    img.onerror = () => {
      img.src = generateUnlicensedLeagueBadge(leagueId, leagueName);
    };
    return;
  }

  img.src = generateUnlicensedLeagueBadge(leagueId, leagueName);
}

// ==========================================
// 2. WIKIPEDIA & ESPN MULTI-TIER PLAYER PHOTO LOADER (ANTI-BLOCK & ANTI-LOGO)
// ==========================================
const wikiPhotoQueue = [];
let activeWikiPhotoRequests = 0;
const MAX_CONCURRENT_WIKI_PHOTO = 2;
const WIKI_PHOTO_DELAY_MS = 160;
const failedPlayerPhotoCache = new Set();

function enqueueWikiPhotoTask(taskFn) {
  return new Promise((resolve) => {
    wikiPhotoQueue.push({ taskFn, resolve });
    processWikiPhotoQueue();
  });
}

async function processWikiPhotoQueue() {
  if (activeWikiPhotoRequests >= MAX_CONCURRENT_WIKI_PHOTO || wikiPhotoQueue.length === 0) {
    return;
  }

  activeWikiPhotoRequests++;
  const { taskFn, resolve } = wikiPhotoQueue.shift();

  try {
    const result = await taskFn();
    resolve(result);
  } catch (err) {
    resolve(null);
  } finally {
    setTimeout(() => {
      activeWikiPhotoRequests--;
      processWikiPhotoQueue();
    }, WIKI_PHOTO_DELAY_MS);
  }
}

async function searchWikipediaFootballerThumb(playerName, lang = 'en') {
  const query = lang === 'id'
    ? `${playerName} pemain sepak bola`
    : `${playerName} footballer`;

  const endpoint = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=pageimages|description&piprop=thumbnail&pithumbsize=240`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) return null;

    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    if (pages.length === 0) return null;

    pages.sort((a, b) => (a.index || 99) - (b.index || 99));

    const footballKeywords = /football|soccer|midfielder|defender|forward|striker|goalkeeper|winger|sepak bola|pemain bola|kiper|bek|gelandang|penyerang/i;
    const clubOrLogoKeywords = /football club|soccer club|f\.c\.|s\.c\.|national.*team|tim nasional/i;
    const badImageKeywords = /\.svg|logo|crest|emblem|badge|flag_of|kit_|jersey|stadium|trophy/i;

    const isValidPlayerPage = (p) => {
      const src = p.thumbnail?.source || '';
      const desc = p.description || '';
      if (!src || badImageKeywords.test(src)) return false;
      if (clubOrLogoKeywords.test(desc)) return false;
      return true;
    };

    const bestMatch =
      pages.find(p => isValidPlayerPage(p) && footballKeywords.test(p.description || '')) ||
      pages.find(p => {
        if (!isValidPlayerPage(p)) return false;
        if (typeof isPlayerNameMatching === 'function') {
          return isPlayerNameMatching(playerName, p.title);
        }
        return String(p.title || '').toLowerCase().includes(playerName.toLowerCase());
      });

    return bestMatch?.thumbnail?.source || null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWikipediaPlayerPhotoSafe(cleanedName) {
  return enqueueWikiPhotoTask(async () => {
    let thumbUrl = await searchWikipediaFootballerThumb(cleanedName, 'en');
    if (!thumbUrl) {
      thumbUrl = await searchWikipediaFootballerThumb(cleanedName, 'id');
    }
    return thumbUrl;
  });
}

function applySafePlayerImage(img, url, fallbackName) {
  img.referrerPolicy = 'no-referrer';
  img.onerror = () => showPlayerCircleFallback(img, fallbackName);
  img.src = url;
}

async function safeGetPhotoCache(key) {
  try {
    if (typeof getPhotoFromCache === 'function') {
      return await getPhotoFromCache(key);
    }
  } catch (e) {}
  return null;
}

async function safeSavePhotoCache(key, val) {
  try {
    if (typeof savePhotoToCache === 'function') {
      await savePhotoToCache(key, val);
    }
  } catch (e) {}
}

// Multi-Tier Player Photo Loader (Memory -> IndexedDB -> ESPN -> Wikipedia Anti-Block -> Avatar)
async function loadMultiTierPlayerPhoto(img, pId, pName) {
  if (!pName || (typeof dataSaverMode !== 'undefined' && dataSaverMode) || img.dataset.photoProcessed === 'true') return;
  img.dataset.photoProcessed = 'true';
  img.referrerPolicy = 'no-referrer';

  const cleanedName = typeof cleanPlayerName === 'function'
    ? cleanPlayerName(pName)
    : String(pName).trim();

  if (!cleanedName || cleanedName.toLowerCase() === 'pemain') {
    showPlayerCircleFallback(img, 'P');
    return;
  }

  const cacheKey = `player_wiki_v3_${cleanedName.toLowerCase()}`;

  if (typeof playerPhotoCache !== 'undefined' && playerPhotoCache[cacheKey]) {
    applySafePlayerImage(img, playerPhotoCache[cacheKey], cleanedName);
    return;
  }
  if (failedPlayerPhotoCache.has(cacheKey)) {
    showPlayerCircleFallback(img, cleanedName);
    return;
  }

  const dbCached = await safeGetPhotoCache(cacheKey);
  if (dbCached) {
    if (dbCached === 'NONE') {
      failedPlayerPhotoCache.add(cacheKey);
      showPlayerCircleFallback(img, cleanedName);
    } else {
      if (typeof playerPhotoCache !== 'undefined') playerPhotoCache[cacheKey] = dbCached;
      applySafePlayerImage(img, dbCached, cleanedName);
    }
    return;
  }

  const isNumericEspnId = /^\d+$/.test(String(pId || '').trim());
  if (isNumericEspnId) {
    const espnUrl = `https://a.espncdn.com/i/headshots/soccer/players/full/${pId}.png`;
    const espnLoaded = await new Promise((resolve) => {
      const testImg = new Image();
      testImg.referrerPolicy = 'no-referrer';
      testImg.onload = () => resolve(true);
      testImg.onerror = () => resolve(false);
      testImg.src = espnUrl;
    });

    if (espnLoaded) {
      if (typeof playerPhotoCache !== 'undefined') playerPhotoCache[cacheKey] = espnUrl;
      await safeSavePhotoCache(cacheKey, espnUrl);
      applySafePlayerImage(img, espnUrl, cleanedName);
      return;
    }
  }

  const wikiUrl = await fetchWikipediaPlayerPhotoSafe(cleanedName);
  if (wikiUrl) {
    if (typeof playerPhotoCache !== 'undefined') playerPhotoCache[cacheKey] = wikiUrl;
    await safeSavePhotoCache(cacheKey, wikiUrl);
    applySafePlayerImage(img, wikiUrl, cleanedName);
    return;
  }

  failedPlayerPhotoCache.add(cacheKey);
  await safeSavePhotoCache(cacheKey, 'NONE');
  showPlayerCircleFallback(img, cleanedName);
}

// Fallback Lingkaran Avatar Bulat
function showPlayerCircleFallback(img, pName) {
  img.onerror = null;
  const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(pName || 'P')}&background=15803d&color=ffffff&bold=true&rounded=true&size=128`;
  img.src = avatarUrl;
}

// Helper Sinkronisasi Semua Modul Fitur Baru
function syncEventDependentModules(eventsList) {
  if (!Array.isArray(eventsList) || eventsList.length === 0) return;

  if (typeof settleAllPredictionsFromEvents === 'function') {
    settleAllPredictionsFromEvents(eventsList);
  }

  if (typeof syncFloatingMatchWidgetFromEvents === 'function') {
    syncFloatingMatchWidgetFromEvents(eventsList);
  }

  eventsList.forEach(evt => {
    if (typeof processFavoriteLiveNotification === 'function') {
      processFavoriteLiveNotification(evt);
    } else if (typeof monitorLiveFavoriteEvents === 'function') {
      monitorLiveFavoriteEvents(evt);
    }
  });
}

// 3. Fetch Detail / Summary Pertandingan (ESPN API + Liga 1/2)
async function fetchMatchSummary(leagueId, eventId) {
  if (!leagueId || !eventId) {
    console.error("League ID atau Event ID tidak valid:", { leagueId, eventId });
    return null;
  }

  if (isLiga1LeagueId(leagueId)) {
    const cachedEvent = Array.isArray(cachedEvents)
      ? cachedEvents.find(event => String(event.id) === String(eventId))
      : null;
    return fetchLiga1MatchDetailSummary(cachedEvent, 'BRI SUPER LEAGUE 2026-27', eventId);
  }

  if (isLiga2LeagueId(leagueId)) {
    const cachedEvent = Array.isArray(cachedEvents)
      ? cachedEvents.find(event => String(event.id) === String(eventId))
      : null;
    return fetchLiga2MatchDetailSummary(cachedEvent, 'Pegadaian Championship 2026-27');
  }

  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueId}/summary?event=${eventId}`);
    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
    
    return await res.json();
  } catch (err) {
    console.error("Gagal mengambil summary dari ESPN API:", err);
    return null;
  }
}

// 4. Fetch All Matches
async function fetchAllMatches() {
  const container = document.getElementById('matches-container');

  try {
    const targetDate = selectedDateFilter || getFormattedDate(new Date());
    let allEvents = [];

    if (isLiga2LeagueId(selectedLeague)) {
      allEvents = await fetchLiga2EventsForDate(targetDate);
    }
    else if (
      selectedLeague === 'idn.1' ||
      selectedLeague === 'indonesia.1' ||
      selectedLeague === 'liga1'
    ) {
      const [upcomingEvents, finishedEvents] = await Promise.all([
        fetchLigaIndonesiaData(targetDate),
        fetchLigaIndonesiaFinishedData(targetDate)
      ]);

      allEvents = [
        ...finishedEvents,
        ...upcomingEvents
      ];
    } 
    else if (selectedLeague === 'all') {
      const [
        espnEvents,
        indoEvents,
        finishedIndoEvents,
        liga2Events
      ] = await Promise.all([
        fetchBatchLeagues(LEAGUES.filter(l => !isLiga2LeagueId(l.id) && !isLiga1LeagueId(l.id)), () => targetDate),
        fetchLigaIndonesiaData(targetDate),
        fetchLigaIndonesiaFinishedData(targetDate),
        fetchLiga2EventsForDate(targetDate)
      ]);

      allEvents = [
        ...finishedIndoEvents,
        ...indoEvents,
        ...liga2Events,
        ...espnEvents
      ];
    } 
    else {
      const targets = LEAGUES.filter(l => l.id === selectedLeague);
      allEvents = await fetchBatchLeagues(targets, () => targetDate);
    }

    const uniqueEvents = new Map();
    allEvents.forEach(event => {
      uniqueEvents.set(String(event.id), event);
    });

    allEvents = sortEventsByFavoriteAndDate(
      Array.from(uniqueEvents.values()).filter(
        event => !isExcludedNcaamatch(event)
      )
    );
    cachedEvents = allEvents;

    syncEventDependentModules(allEvents);
    renderMatchesCards('matches-container', allEvents, selectedLeague === 'all');
  } catch (err) {
    console.error("Gagal mengambil data pertandingan:", err);
  } finally {
    if (container) container.classList.remove('hidden');
  }
}

// 5. Fetch Live Matches Structured
async function fetchLiveMatchesStructured() {
  const container = document.getElementById('live-container');
  if (!container) return;

  try {
    const today = new Date();
    const yesterday = new Date(today.getTime() - (24 * 60 * 60 * 1000));
    const dateRangeStr = `${getFormattedDate(yesterday)}-${getFormattedDate(today)}`;

    const [allEventsRaw, indoEvents, liga2Events] = await Promise.all([
      fetchBatchLeagues(LEAGUES.filter(l => !isLiga2LeagueId(l.id) && !isLiga1LeagueId(l.id)), () => dateRangeStr),
      fetchLigaIndonesiaData(),
      fetchLiga2EventsForDate()
    ]);

    const eventMap = new Map();
    allEventsRaw.forEach(evt => eventMap.set(evt.id, evt));
    indoEvents.forEach(evt => eventMap.set(evt.id, evt));
    liga2Events.forEach(evt => eventMap.set(evt.id, evt));

    let allEvents = Array.from(eventMap.values()).filter(
      event => !isExcludedNcaamatch(event)
    );
    
    cachedEvents = allEvents;
    syncEventDependentModules(allEvents);

    const now = new Date();
    const past24h = new Date(now.getTime() - (24 * 60 * 60 * 1000));
    const next12h = new Date(now.getTime() + (12 * 60 * 60 * 1000));

    const finishedEvents = sortEventsByFavoriteAndDate(allEvents.filter(e => {
      const d = new Date(e.date);
      return e.status?.type?.state === 'post' && d >= past24h;
    }));

    const liveEvents = sortEventsByFavoriteAndDate(allEvents.filter(e => e.status?.type?.state === 'in'));

    const upcomingEvents = sortEventsByFavoriteAndDate(allEvents.filter(e => {
      const d = new Date(e.date);
      return e.status?.type?.state === 'pre' && d > now && d <= next12h;
    }));

    container.innerHTML = '';

    const finishedSec = document.createElement('div');
    finishedSec.className = 'space-y-2.5';
    finishedSec.innerHTML = `
      <button onclick="toggleFinishedInLiveView()" class="w-full bg-[#131822] border border-white/[0.07] p-3 rounded-xl flex items-center justify-between text-xs text-emerald-400 font-bold hover:bg-[#1a2130] transition shadow-lg">
        <span class="flex items-center gap-2">
          <i class="fa-solid fa-circle-check text-emerald-400"></i> Pertandingan Selesai (24 Jam Terakhir) (${finishedEvents.length})
        </span>
        <i id="finished-toggle-icon" class="fa-solid fa-chevron-${showFinishedInLive ? 'up' : 'down'} text-[10px]"></i>
      </button>
      <div id="live-finished-grid" class="space-y-2.5 ${showFinishedInLive ? '' : 'hidden'}"></div>
    `;
    container.appendChild(finishedSec);
    renderMatchesCards('live-finished-grid', finishedEvents, true);

    const liveSec = document.createElement('div');
    liveSec.className = 'space-y-2.5';
    liveSec.innerHTML = `
      <div class="flex items-center justify-between pb-1 border-b border-white/[0.07] text-slate-300">
        <span class="text-xs font-bold text-red-400 uppercase tracking-wider flex items-center gap-1.5">
          <span class="flex h-2 w-2 relative">
            <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
            <span class="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
          </span>
          Pertandingan Sedang Live
        </span>
        <span class="text-[10px] bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-0.5 rounded-full font-bold">${liveEvents.length}</span>
      </div>
      <div id="live-active-grid" class="space-y-2.5"></div>
    `;
    container.appendChild(liveSec);
    renderMatchesCards('live-active-grid', liveEvents, true);

    const upcomingSec = document.createElement('div');
    upcomingSec.className = 'space-y-2.5';
    upcomingSec.innerHTML = `
      <button onclick="toggleUpcomingInLiveView()" class="w-full bg-[#131822] border border-white/[0.07] p-3 rounded-xl flex items-center justify-between text-xs text-blue-400 font-bold hover:bg-[#1a2130] transition shadow-lg">
        <span class="flex items-center gap-2">
          <i class="fa-regular fa-calendar-days text-blue-400"></i> Pertandingan Mendatang (12 Jam Ke Depan) (${upcomingEvents.length})
        </span>
        <i id="upcoming-toggle-icon" class="fa-solid fa-chevron-${showUpcomingInLive ? 'up' : 'down'} text-[10px]"></i>
      </button>
      <div id="live-upcoming-grid" class="space-y-2.5 ${showUpcomingInLive ? '' : 'hidden'}"></div>
    `;
    container.appendChild(upcomingSec);
    renderMatchesCards('live-upcoming-grid', upcomingEvents, true);
  } catch (err) {
    console.error("Gagal memuat laga live:", err);
  } finally {
    container.classList.remove('hidden');
  }
}

// 6. Fetch Favorited Matches
async function fetchFavoritedMatchesStructured() {
  const container = document.getElementById('fav-container');
  if (!container) return;

  if (favoriteMatches.length === 0 && favoriteTeams.length === 0) {
    container.innerHTML = `
      <div class="text-center py-12 px-4 text-slate-400 bg-[#131822] border border-white/[0.07] rounded-2xl">
        <i class="fa-solid fa-star text-3xl text-amber-500/40 mb-3 block"></i>
        <h3 class="text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">Belum Ada Favorit</h3>
        <p class="text-[11px] text-slate-400">Tekan ikon bintang <i class="fa-regular fa-star text-amber-400"></i> pada pertandingan atau klub untuk menampilkannya di sini.</p>
      </div>
    `;
    container.classList.remove('hidden');
    return;
  }

  try {
    const today = new Date();
    const past2Days = new Date(today.getTime() - (2 * 24 * 60 * 60 * 1000));
    const next7Days = new Date(today.getTime() + (7 * 24 * 60 * 60 * 1000));
    const dateRangeStr = `${getFormattedDate(past2Days)}-${getFormattedDate(next7Days)}`;

    const [allEventsRaw, indoEvents, liga2Events] = await Promise.all([
      fetchBatchLeagues(LEAGUES.filter(l => !isLiga2LeagueId(l.id) && !isLiga1LeagueId(l.id)), () => dateRangeStr),
      fetchLigaIndonesiaData(),
      fetchLiga2EventsForDate()
    ]);

    const eventMap = new Map();
    allEventsRaw.forEach(evt => eventMap.set(evt.id, evt));
    indoEvents.forEach(evt => eventMap.set(evt.id, evt));
    liga2Events.forEach(evt => eventMap.set(evt.id, evt));

    const favEvents = Array.from(eventMap.values())
      .filter(evt => !isExcludedNcaamatch(evt))
      .filter(evt => {
        const comp = evt.competitions?.[0];
        const homeId = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.id;
        const awayId = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.id;

        return isFavorite(evt.id) || isTeamFavorite(homeId) || isTeamFavorite(awayId);
      });

    cachedEvents = favEvents;
    syncEventDependentModules(favEvents);

    const finishedEvents = sortEventsByFavoriteAndDate(favEvents.filter(e => e.status?.type?.state === 'post'));
    const liveEvents = sortEventsByFavoriteAndDate(favEvents.filter(e => e.status?.type?.state === 'in'));
    const upcomingEvents = sortEventsByFavoriteAndDate(favEvents.filter(e => e.status?.type?.state === 'pre'));

    container.innerHTML = '';

    if (finishedEvents.length === 0 && liveEvents.length === 0 && upcomingEvents.length === 0) {
      container.innerHTML = `
        <div class="text-center py-10 text-slate-400 bg-[#131822] border border-white/[0.07] rounded-2xl text-xs">
          <i class="fa-solid fa-calendar-xmark text-2xl mb-2 block text-slate-500"></i>
          Tidak ada jadwal pertandingan untuk klub/pertandingan favorit Anda minggu ini.
        </div>
      `;
      return;
    }

    if (liveEvents.length > 0) {
      const liveSec = document.createElement('div');
      liveSec.className = 'space-y-2.5 mb-4';
      liveSec.innerHTML = `
        <div class="flex items-center justify-between pb-1.5 border-b border-red-500/30 text-slate-300">
          <span class="text-xs font-black text-red-400 uppercase tracking-wider flex items-center gap-1.5">
            <span class="flex h-2 w-2 relative">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
            </span>
            Pertandingan Live (${liveEvents.length})
          </span>
        </div>
        <div id="fav-active-grid" class="space-y-2.5"></div>
      `;
      container.appendChild(liveSec);
      renderMatchesCards('fav-active-grid', liveEvents, true);
    }

    if (finishedEvents.length > 0) {
      showFinishedInFav = false;
      const finishedSec = document.createElement('div');
      finishedSec.className = 'space-y-2.5 mb-4';
      finishedSec.innerHTML = `
        <button onclick="toggleFinishedInFavView()" class="w-full bg-[#131822] border border-emerald-500/50 p-3 rounded-xl flex items-center justify-between text-xs text-emerald-400 font-bold hover:bg-[#1a2130] transition shadow-lg">
          <span class="flex items-center gap-2">
            <i class="fa-solid fa-circle-check text-emerald-400"></i> Pertandingan Selesai (${finishedEvents.length})
          </span>
          <i id="fav-finished-toggle-icon" class="fa-solid fa-chevron-down text-[10px]"></i>
        </button>
        <div id="fav-finished-grid" class="space-y-2.5 hidden"></div>
      `;
      container.appendChild(finishedSec);
      renderMatchesCards('fav-finished-grid', finishedEvents, true, 'finished-fav');
    }

    if (upcomingEvents.length > 0) {
      showUpcomingInFav = true;
      const upcomingSec = document.createElement('div');
      upcomingSec.className = 'space-y-2.5 pt-2 border-t border-white/[0.07]';
      upcomingSec.innerHTML = `
        <button onclick="toggleUpcomingInFavView()" class="w-full bg-[#131822] border border-white/[0.07] p-3 rounded-xl flex items-center justify-between text-xs text-blue-400 font-bold hover:bg-[#1a2130] transition shadow-lg">
          <span class="flex items-center gap-2">
            <i class="fa-regular fa-calendar-days text-blue-400"></i> Pertandingan Mendatang (${upcomingEvents.length})
          </span>
          <i id="fav-upcoming-toggle-icon" class="fa-solid fa-chevron-up text-[10px]"></i>
        </button>
        <div id="fav-upcoming-grid" class="space-y-2.5"></div>
      `;
      container.appendChild(upcomingSec);
      renderMatchesCards('fav-upcoming-grid', upcomingEvents, true);
    }
  } catch (err) {
    console.error("Gagal memuat favorit:", err);
  } finally {
    container.classList.remove('hidden');
  }
}

// Helper Ekstrak Nama Turnamen dari Event ESPN (Liga, Cup, UCL, UEL, dll.)
function extractMatchCompetitionName(m) {
  const comp = m.competitions?.[0] || m;
  let extractedSlug =
    m.league?.slug ||
    comp?.league?.slug ||
    m.season?.slug ||
    m.leagueId ||
    '';

  if (!extractedSlug && m.uid) {
    const uidMatch = String(m.uid).match(/~l:([^~]+)/);
    if (uidMatch) extractedSlug = uidMatch[1];
  }

  let rawName =
    m.leagueName ||
    m.league?.abbreviation ||
    m.league?.shortName ||
    m.league?.name ||
    comp?.league?.name ||
    m.season?.name ||
    '';

  if (typeof LEAGUES !== 'undefined' && Array.isArray(LEAGUES)) {
    const found = LEAGUES.find(l =>
      (extractedSlug && (l.id === extractedSlug || extractedSlug.startsWith(l.id + '.'))) ||
      (rawName && l.name.toLowerCase() === rawName.toLowerCase())
    );
    if (found?.name) return found.name;
  }

  if (rawName) return rawName;

  if (extractedSlug) {
    const slugMap = {
      'uefa.champions': 'UEFA Champions League',
      'uefa.europa': 'UEFA Europa League',
      'uefa.europa.conf': 'Conference League',
      'eng.fa': 'FA Cup',
      'eng.league_cup': 'EFL Cup',
      'esp.copa_del_rey': 'Copa del Rey',
      'ita.coppa_italia': 'Coppa Italia',
      'ger.dfb_pokal': 'DFB-Pokal',
      'fra.coupe_de_france': 'Coupe de France'
    };
    if (slugMap[extractedSlug]) return slugMap[extractedSlug];
    return extractedSlug
      .split(/[._-]/)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  return 'Kompetisi Resmi';
}

// Helper Resolusi Logo Klub Aman
function resolveMatchTeamLogo(teamObj) {
  if (!teamObj) return 'https://a.espncdn.com/i/teamlogos/soccer/500/default-team-logo-500.png';
  if (typeof getTeamLogo === 'function') {
    const url = getTeamLogo(teamObj);
    if (url) return url;
  }
  return teamObj.logo || teamObj.logos?.[0]?.href || 'https://a.espncdn.com/i/teamlogos/soccer/500/default-team-logo-500.png';
}

// 7. Fetch Riwayat Pertandingan Selesai Tim (SEMUA KOMPETISI: Liga, Cup, UCL, dll.)
async function fetchTeamFinishedSchedulePool(leagueId, teamId) {
  if (!teamId) return [];
  const currentYear = new Date().getFullYear();

  // Gunakan slug 'all' agar semua kompetisi (Liga domestik, Cup, UCL, UEL, Super Cup) ikut tertarik
  const urls = [
    `https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/${teamId}/schedule`,
    `https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/${teamId}/schedule?season=${currentYear - 1}`,
    `https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/${teamId}/schedule?season=${currentYear - 2}`
  ];

  // Tambahkan fallback spesifik liga jika tersedia
  if (leagueId && leagueId !== 'all') {
    urls.push(`https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueId}/teams/${teamId}/schedule`);
  }

  const results = await Promise.all(urls.map(async (url) => {
    try {
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      return data.events || [];
    } catch (e) {
      return [];
    }
  }));

  const combinedMap = new Map();
  results.flat().forEach(e => {
    const state = e.competitions?.[0]?.status?.type?.state || e.status?.type?.state;
    if (state === 'post') {
      const idKey = String(e.id);
      const existing = combinedMap.get(idKey);
      // Prioritaskan objek event yang memiliki informasi nama liga/turnamen lebih lengkap
      if (!existing || (!existing.league && e.league)) {
        combinedMap.set(idKey, e);
      }
    }
  });

  return Array.from(combinedMap.values())
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

async function fetchTeamRecentMatches(leagueId, teamId) {
  try {
    const pool = await fetchTeamFinishedSchedulePool(leagueId, teamId);
    return pool.slice(0, 5);
  } catch (e) {
    return [];
  }
}

// Helper Render Baris Form 5 Laga Terakhir (Dengan Logo Klub + Nama Turnamen + Tanggal + Monokrom Elegan)
function buildSafeFormBlockHtml(teamName, matches, teamId) {
  if (!Array.isArray(matches) || matches.length === 0) {
    return `
      <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3 text-xs text-slate-400">
        <span class="font-bold text-slate-200">${teamName}</span> — Belum ada riwayat 5 laga terakhir.
      </div>
    `;
  }

  // Ringkasan strip M/S/K mini di header klub
  const formPills = matches.slice(0, 5).map(m => {
    const comp = m.competitions?.[0] || m;
    const hTeam = comp.competitors?.find(c => c.homeAway === 'home') || comp.competitors?.[0];
    const aTeam = comp.competitors?.find(c => c.homeAway === 'away') || comp.competitors?.[1];
    const hScore = parseInt(hTeam?.score?.value ?? hTeam?.score ?? '0', 10);
    const aScore = parseInt(aTeam?.score?.value ?? aTeam?.score ?? '0', 10);
    const isHome = String(hTeam?.team?.id) === String(teamId);
    const myGoals = isHome ? hScore : aScore;
    const oppGoals = isHome ? aScore : hScore;

    if (myGoals > oppGoals) {
      return `<span class="w-4 h-4 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 text-[9px] font-extrabold flex items-center justify-center">M</span>`;
    }
    if (myGoals < oppGoals) {
      return `<span class="w-4 h-4 rounded bg-rose-500/15 text-rose-400 border border-rose-500/25 text-[9px] font-extrabold flex items-center justify-center">K</span>`;
    }
    return `<span class="w-4 h-4 rounded bg-white/[0.06] text-slate-300 border border-white/[0.08] text-[9px] font-extrabold flex items-center justify-center">S</span>`;
  }).join('');

  const rows = matches.slice(0, 5).map(m => {
    const comp = m.competitions?.[0] || m;
    const hTeam = comp.competitors?.find(c => c.homeAway === 'home') || comp.competitors?.[0];
    const aTeam = comp.competitors?.find(c => c.homeAway === 'away') || comp.competitors?.[1];
    const hScore = parseInt(hTeam?.score?.value ?? hTeam?.score ?? '0', 10);
    const aScore = parseInt(aTeam?.score?.value ?? aTeam?.score ?? '0', 10);

    const hLogo = resolveMatchTeamLogo(hTeam?.team);
    const aLogo = resolveMatchTeamLogo(aTeam?.team);
    const hName = hTeam?.team?.shortDisplayName || hTeam?.team?.displayName || 'Home';
    const aName = aTeam?.team?.shortDisplayName || aTeam?.team?.displayName || 'Away';

    const compName = extractMatchCompetitionName(m);
    const dateLabel = typeof formatLocalDate === 'function'
      ? formatLocalDate(m.date).split('•')[0].trim()
      : (m.date || '').split('T')[0];

    const isHome = String(hTeam?.team?.id) === String(teamId);
    const myGoals = isHome ? hScore : aScore;
    const oppGoals = isHome ? aScore : hScore;

    let badge = '<span class="w-5 h-5 rounded-md bg-white/[0.06] text-slate-300 border border-white/[0.08] font-bold text-[10px] flex items-center justify-center shrink-0">S</span>';
    if (myGoals > oppGoals) {
      badge = '<span class="w-5 h-5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 font-bold text-[10px] flex items-center justify-center shrink-0">M</span>';
    } else if (myGoals < oppGoals) {
      badge = '<span class="w-5 h-5 rounded-md bg-rose-500/15 text-rose-400 border border-rose-500/25 font-bold text-[10px] flex items-center justify-center shrink-0">K</span>';
    }

    return `
      <div class="bg-[#0e121b] px-2.5 py-2 rounded-xl border border-white/[0.05] space-y-1.5">
        <div class="flex items-center justify-between text-[9.5px] text-slate-500">
          <span class="font-semibold text-slate-400 truncate max-w-[68%]">${compName}</span>
          <span class="tabular-nums shrink-0">${dateLabel}</span>
        </div>

        <div class="flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <div class="flex items-center justify-end gap-1.5 flex-1 min-w-0">
            <span class="${isHome ? 'font-bold text-white' : 'font-medium text-slate-300'} truncate text-right">${hName}</span>
            <img src="${hLogo}" loading="lazy" class="w-4 h-4 object-contain shrink-0" alt="">
          </div>

          <span class="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.07] font-extrabold text-slate-100 text-[11px] shrink-0">
            ${hScore} - ${aScore}
          </span>

          <div class="flex items-center justify-start gap-1.5 flex-1 min-w-0">
            <img src="${aLogo}" loading="lazy" class="w-4 h-4 object-contain shrink-0" alt="">
            <span class="${!isHome ? 'font-bold text-white' : 'font-medium text-slate-300'} truncate text-left">${aName}</span>
          </div>

          ${badge}
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 space-y-2.5">
      <div class="flex items-center justify-between pb-2 border-b border-white/[0.07]">
        <span class="text-xs font-bold text-white truncate">${teamName}</span>
        <div class="flex items-center gap-1 shrink-0">${formPills}</div>
      </div>
      <div class="space-y-1.5">${rows}</div>
    </div>
  `;
}

// Normalisasi array Head-to-Head dari ESPN Summary atau dari Jadwal Multi-Musim
function resolveHeadToHeadMatches(rawH2h, schedulePool, homeTeamId, awayTeamId) {
  let normalized = [];

  if (Array.isArray(rawH2h) && rawH2h.length > 0) {
    rawH2h.forEach(item => {
      if (Array.isArray(item?.events)) {
        normalized.push(...item.events);
      } else if (item?.competitions || item?.competitors) {
        normalized.push(item);
      }
    });
  }

  const hId = String(homeTeamId || '');
  const aId = String(awayTeamId || '');
  const extractCompetitors = (m) => m.competitions?.[0]?.competitors || m.competitors || [];

  let validMatches = normalized.filter(m => {
    const comps = extractCompetitors(m);
    if (comps.length < 2) return false;
    const ids = comps.map(c => String(c.team?.id || ''));
    return ids.includes(hId) && ids.includes(aId);
  });

  if (validMatches.length === 0 && Array.isArray(schedulePool) && schedulePool.length > 0) {
    validMatches = schedulePool.filter(m => {
      const comps = extractCompetitors(m);
      if (comps.length < 2) return false;
      const ids = comps.map(c => String(c.team?.id || ''));
      return ids.includes(hId) && ids.includes(aId);
    });
  }

  const uniqueMap = new Map();
  validMatches.forEach((m, idx) => {
    const key = String(m.id || `${m.date}_${idx}`);
    uniqueMap.set(key, m);
  });

  return Array.from(uniqueMap.values())
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
    .slice(0, 6);
}

// 8. Fetch dan Render Bagian Form & Head to Head (H2H) Dengan Logo Klub & Nama Turnamen
async function fetchFormAndH2H(leagueId, homeTeamId, awayTeamId, homeName, awayName, h2hEvents) {
  const container = document.getElementById('mcontent-h2h');
  if (!container) return;

  let subContainer = document.getElementById('bgs-h2h-subcontainer');
  if (!subContainer) {
    subContainer = document.createElement('div');
    subContainer.id = 'bgs-h2h-subcontainer';
    subContainer.className = 'space-y-3';
    container.appendChild(subContainer);
  }

  subContainer.innerHTML = `
    <div class="flex flex-col items-center justify-center py-6 text-slate-400 gap-2 bg-[#131822] rounded-2xl border border-white/[0.07]">
      <i class="fa-solid fa-circle-notch fa-spin text-lg text-emerald-400"></i>
      <p class="text-xs">Memuat 5 laga terakhir & riwayat H2H...</p>
    </div>
  `;

  try {
    const [homePool, awayPool] = await Promise.all([
      fetchTeamFinishedSchedulePool(leagueId, homeTeamId),
      fetchTeamFinishedSchedulePool(leagueId, awayTeamId)
    ]);

    const homeRecent = homePool.slice(0, 5);
    const awayRecent = awayPool.slice(0, 5);
    const resolvedH2H = resolveHeadToHeadMatches(h2hEvents, [...homePool, ...awayPool], homeTeamId, awayTeamId);

    let h2hHtml = '';
    if (resolvedH2H.length > 0) {
      h2hHtml = `
        <div class="bg-[#131822] border border-white/[0.07] rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between pb-2 border-b border-white/[0.07]">
            <h4 class="text-xs font-bold text-white flex items-center gap-1.5">
              <i class="fa-solid fa-handshake text-slate-400 text-[11px]"></i> Pertemuan Head to Head
            </h4>
            <span class="text-[9.5px] text-slate-500">${resolvedH2H.length} pertemuan</span>
          </div>
          <div class="space-y-1.5">
            ${resolvedH2H.map(m => {
              const comps = m.competitions?.[0]?.competitors || m.competitors || [];
              const hTeam = comps.find(c => c.homeAway === 'home') || comps[0];
              const aTeam = comps.find(c => c.homeAway === 'away') || comps[1];
              const hScore = hTeam?.score?.value ?? hTeam?.score ?? '0';
              const aScore = aTeam?.score?.value ?? aTeam?.score ?? '0';
              const hLogo = resolveMatchTeamLogo(hTeam?.team);
              const aLogo = resolveMatchTeamLogo(aTeam?.team);
              const compName = extractMatchCompetitionName(m);
              const matchDate = typeof formatLocalDate === 'function'
                ? formatLocalDate(m.date).split('•')[0].trim()
                : (m.date || '').split('T')[0];

              return `
                <div class="bg-[#0e121b] px-2.5 py-2 rounded-xl border border-white/[0.05] space-y-1.5">
                  <div class="flex items-center justify-between text-[9.5px] text-slate-500">
                    <span class="font-semibold text-slate-400 truncate max-w-[68%]">${compName}</span>
                    <span class="tabular-nums shrink-0">${matchDate}</span>
                  </div>

                  <div class="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                    <div class="flex items-center justify-end gap-1.5 flex-1 min-w-0">
                      <span class="font-semibold text-slate-200 truncate text-right">${hTeam?.team?.shortDisplayName || hTeam?.team?.displayName || ''}</span>
                      <img src="${hLogo}" loading="lazy" class="w-4 h-4 object-contain shrink-0" alt="">
                    </div>

                    <span class="font-extrabold bg-white/[0.05] border border-white/[0.07] px-2.5 py-0.5 rounded-md text-slate-100 text-[11px] shrink-0">
                      ${hScore} - ${aScore}
                    </span>

                    <div class="flex items-center justify-start gap-1.5 flex-1 min-w-0">
                      <img src="${aLogo}" loading="lazy" class="w-4 h-4 object-contain shrink-0" alt="">
                      <span class="font-semibold text-slate-200 truncate text-left">${aTeam?.team?.shortDisplayName || aTeam?.team?.displayName || ''}</span>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else {
      h2hHtml = `
        <div class="text-center py-4 text-slate-400 bg-[#131822] rounded-2xl border border-white/[0.07] text-xs">
          Belum ada catatan pertemuan langsung (H2H) dalam 3 musim terakhir.
        </div>
      `;
    }

    subContainer.innerHTML = `
      <div class="space-y-3">
        ${h2hHtml}
        <div class="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2 pt-1">
          <i class="fa-solid fa-clock-rotate-left text-slate-400 text-[11px]"></i> 5 Pertandingan Terakhir (Semua Ajang)
        </div>
        ${buildSafeFormBlockHtml(homeName, homeRecent, homeTeamId)}
        ${buildSafeFormBlockHtml(awayName, awayRecent, awayTeamId)}
      </div>
    `;

    if (typeof renderFormAndSplitToH2HTab === 'function') {
      renderFormAndSplitToH2HTab();
    }
  } catch (err) {
    console.error('H2H render error:', err);
    subContainer.innerHTML = `
      <div class="text-center py-4 text-slate-400 bg-[#131822] rounded-2xl border border-white/[0.07] text-xs">
        Riwayat H2H belum tersedia untuk pertandingan ini.
      </div>
    `;
  }
}
