// FETCH BERITA SEPAK BOLA DETIK SPORT, FILTER KATEGORI, PAGINASI & MODAL BACA BERITA

const DETIK_API_BASE = 'https://detik-bola-api.vercel.app/api';

let allNewsArticles = [];
let displayedNewsCount = 0;
const NEWS_PER_PAGE = 10;
let currentNewsCategory = 'all';
let currentApiPage = 1;
let isLoadingMore = false;

const NEWS_CATEGORIES = [
  { id: 'all', name: 'Semua', icon: 'fa-globe' },
  { id: 'liga-indonesia', name: 'Liga Indonesia', icon: 'fa-flag' },
  { id: 'liga-inggris', name: 'Premier League', icon: 'fa-trophy' },
  { id: 'liga-champions', name: 'UCL', icon: 'fa-star' },
  { id: 'liga-spanyol', name: 'La Liga', icon: 'fa-trophy' },
  { id: 'liga-italia', name: 'Serie A', icon: 'fa-trophy' }
];

// Label rapi untuk badge kategori dari slug URL
function formatCategoryLabel(slug) {
  const map = {
    'all': 'Sepak Bola',
    'sepakbola': 'Sepak Bola',
    'liga-indonesia': 'Liga Indonesia',
    'liga-inggris': 'Liga Inggris',
    'liga-italia': 'Liga Italia',
    'liga-spanyol': 'Liga Spanyol',
    'liga-champions': 'Liga Champions',
    'uefa': 'UEFA',
    'bola-dunia': 'Bola Dunia'
  };
  if (!slug) return 'Sepak Bola';
  const key = slug.toString().toLowerCase();
  return map[key] || slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Skeleton loading card abu-abu berkedip
function renderNewsSkeletons(count = 4) {
  return Array.from({ length: count }).map(() => `
    <div class="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl space-y-3 animate-pulse">
      <div class="w-full h-44 bg-slate-800 rounded-xl"></div>
      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <div class="h-4 w-24 bg-slate-800 rounded-md"></div>
          <div class="h-3 w-20 bg-slate-800 rounded-md"></div>
        </div>
        <div class="h-4 w-11/12 bg-slate-800 rounded"></div>
        <div class="h-4 w-3/4 bg-slate-800 rounded"></div>
      </div>
      <div class="pt-2 border-t border-slate-800/80 flex justify-between">
        <div class="h-3 w-24 bg-slate-800 rounded"></div>
        <div class="h-3 w-20 bg-slate-800 rounded"></div>
      </div>
    </div>
  `).join('');
}

// Nama fungsi dipertahankan agar pemanggilan di index.html tetap jalan
async function fetchESPNNews(forceRefresh = false) {
  const container = document.getElementById('news-container');
  if (!container) return;

  container.classList.remove('hidden');

  if (!document.getElementById('news-category-bar')) {
    renderNewsCategoryFilter(container);
  } else {
    updateCategoryFilterButtons();
  }

  ensureNewsDetailModal();

  const listContainer = document.getElementById('news-list-wrapper');
  if (!listContainer) return;

  if (!forceRefresh && allNewsArticles.length > 0) {
    return;
  }

  listContainer.innerHTML = `<div class="space-y-3">${renderNewsSkeletons(4)}</div>`;
  currentApiPage = 1;

  try {
    const url = `${DETIK_API_BASE}/news?category=${encodeURIComponent(currentNewsCategory)}&page=${currentApiPage}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    allNewsArticles = json.success && Array.isArray(json.data) ? json.data : [];
  } catch (e) {
    console.warn('Gagal fetch berita Detik Sport:', e);
    allNewsArticles = [];
  }

  if (allNewsArticles.length === 0) {
    listContainer.innerHTML = `
      <div class="text-center py-12 text-slate-500 bg-slate-900/50 border border-slate-800 rounded-2xl text-xs space-y-2">
        <i class="fa-solid fa-newspaper text-2xl text-slate-600 block"></i>
        <p>Belum ada berita terbaru untuk kategori ini.</p>
        <button onclick="fetchESPNNews(true)" class="mt-2 px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 rounded-lg border border-slate-700 font-semibold transition">
          Coba Lagi
        </button>
      </div>
    `;
    return;
  }

  listContainer.innerHTML = `
    <div id="news-list" class="space-y-3"></div>
    <div id="news-pagination-container" class="pt-3 text-center"></div>
  `;

  displayedNewsCount = 0;
  renderNewsBatch();
}

// Render Strip Filter Kategori Berita
function renderNewsCategoryFilter(parentContainer) {
  const filterBar = document.createElement('div');
  filterBar.id = 'news-category-bar';
  filterBar.className = 'flex items-center gap-2 overflow-x-auto no-scrollbar py-1 mb-3';

  filterBar.innerHTML = NEWS_CATEGORIES.map(cat => `
    <button id="cat-btn-${cat.id}" onclick="switchNewsCategory('${cat.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
      currentNewsCategory === cat.id
        ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/40 border border-emerald-500/50'
        : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
    }">
      <i class="fa-solid ${cat.icon} text-[10px] ${currentNewsCategory === cat.id ? 'text-white' : 'text-emerald-400'}"></i>
      ${cat.name}
    </button>
  `).join('');

  const listWrapper = document.createElement('div');
  listWrapper.id = 'news-list-wrapper';

  parentContainer.innerHTML = '';
  parentContainer.appendChild(filterBar);
  parentContainer.appendChild(listWrapper);
}

// Update Highlight Tombol Filter
function updateCategoryFilterButtons() {
  NEWS_CATEGORIES.forEach(cat => {
    const btn = document.getElementById(`cat-btn-${cat.id}`);
    if (!btn) return;
    const isActive = currentNewsCategory === cat.id;

    btn.className = `px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
      isActive
        ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/40 border border-emerald-500/50'
        : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
    }`;

    const icon = btn.querySelector('i');
    if (icon) {
      icon.className = `fa-solid ${cat.icon} text-[10px] ${isActive ? 'text-white' : 'text-emerald-400'}`;
    }
  });
}

// Switch Kategori Berita
function switchNewsCategory(catId) {
  if (currentNewsCategory === catId) return;
  currentNewsCategory = catId;
  allNewsArticles = [];
  displayedNewsCount = 0;
  currentApiPage = 1;
  fetchESPNNews(true);
}

// Render Batch 10 Berita
function renderNewsBatch() {
  const listEl = document.getElementById('news-list');
  const pagEl = document.getElementById('news-pagination-container');
  if (!listEl) return;

  const nextBatch = allNewsArticles.slice(displayedNewsCount, displayedNewsCount + NEWS_PER_PAGE);

  nextBatch.forEach((item, batchIdx) => {
    const globalIdx = displayedNewsCount + batchIdx;
    const dateLabel = formatNewsDate(item.date);
    const catLabel = formatCategoryLabel(item.category);

    const card = document.createElement('div');
    card.className = 'bg-slate-900 border border-slate-800 p-3.5 rounded-2xl space-y-3 shadow-md hover:border-slate-700 transition';
    card.innerHTML = `
      ${item.image ? `
        <button type="button" onclick="openNewsDetail(${globalIdx})" class="block w-full text-left overflow-hidden rounded-xl border border-slate-800">
          <img src="${escapeHtml(item.image)}" class="w-full h-44 object-cover hover:scale-[1.02] transition duration-300" loading="lazy" alt="${escapeHtml(item.title)}" onerror="this.parentElement.style.display='none'">
        </button>
      ` : ''}
      <div>
        <div class="flex items-center justify-between gap-2 text-[10px] text-slate-400 mb-1.5">
          <span class="bg-emerald-950/80 border border-emerald-500/30 text-emerald-400 font-bold px-2 py-0.5 rounded-md">
            <i class="fa-solid fa-newspaper text-[9px] mr-1"></i>${escapeHtml(catLabel)}
          </span>
          ${dateLabel ? `<span class="flex items-center gap-1 text-slate-400"><i class="fa-regular fa-clock text-[9px]"></i> ${escapeHtml(dateLabel)}</span>` : ''}
        </div>
        <h3 onclick="openNewsDetail(${globalIdx})" class="text-xs sm:text-sm font-bold text-white leading-snug cursor-pointer hover:text-emerald-400 transition">
          ${escapeHtml(item.title)}
        </h3>
        ${item.description ? `<p class="text-[11px] text-slate-400 mt-1.5 leading-relaxed line-clamp-2">${escapeHtml(item.description)}</p>` : ''}
      </div>
      <div class="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
        <button type="button" onclick="openNewsDetail(${globalIdx})" class="text-emerald-400 font-bold hover:underline flex items-center gap-1.5">
          <i class="fa-solid fa-book-open text-[10px]"></i> Baca Berita
        </button>
        <a href="${escapeHtml(item.url || '#')}" target="_blank" rel="noopener" class="text-slate-400 hover:text-slate-200 font-medium flex items-center gap-1 transition">
          Sumber Detik <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
        </a>
      </div>
    `;
    listEl.appendChild(card);
  });

  displayedNewsCount += nextBatch.length;
  updatePaginationButton(pagEl);
}

function updatePaginationButton(pagEl) {
  if (!pagEl) return;

  if (displayedNewsCount < allNewsArticles.length) {
    pagEl.innerHTML = `
      <button onclick="renderNewsBatch()" class="w-full sm:w-auto px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-emerald-500/40 hover:border-emerald-500 rounded-xl font-bold text-xs transition shadow-lg flex items-center justify-center gap-2 mx-auto active:scale-95">
        <i class="fa-solid fa-arrows-rotate"></i> Muat Berita Lainnya (${allNewsArticles.length - displayedNewsCount} tersisa)
      </button>
    `;
  } else if (currentNewsCategory === 'all') {
    pagEl.innerHTML = `
      <button onclick="loadNextNewsPage()" id="btn-load-more-page" class="w-full sm:w-auto px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-emerald-500/40 hover:border-emerald-500 rounded-xl font-bold text-xs transition shadow-lg flex items-center justify-center gap-2 mx-auto active:scale-95">
        <i class="fa-solid fa-plus"></i> Muat Halaman Berikutnya
      </button>
    `;
  } else {
    pagEl.innerHTML = `
      <p class="text-[11px] text-slate-500 font-medium py-2">Semua berita terbaru telah ditampilkan.</p>
    `;
  }
}

async function loadNextNewsPage() {
  if (isLoadingMore) return;
  isLoadingMore = true;

  const btn = document.getElementById('btn-load-more-page');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Memuat halaman...`;
  }

  try {
    currentApiPage += 1;
    const url = `${DETIK_API_BASE}/news?category=${encodeURIComponent(currentNewsCategory)}&page=${currentApiPage}`;
    const res = await fetch(url);
    const json = await res.json();
    const newItems = json.success && Array.isArray(json.data) ? json.data : [];

    // Filter duplikat berdasarkan URL
    const existingUrls = new Set(allNewsArticles.map(a => a.url));
    const uniqueItems = newItems.filter(a => a.url && !existingUrls.has(a.url));

    if (uniqueItems.length > 0) {
      allNewsArticles = allNewsArticles.concat(uniqueItems);
      renderNewsBatch();
    } else {
      const pagEl = document.getElementById('news-pagination-container');
      if (pagEl) {
        pagEl.innerHTML = `<p class="text-[11px] text-slate-500 font-medium py-2">Semua berita terbaru telah ditampilkan.</p>`;
      }
    }
  } catch (e) {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fa-solid fa-rotate-right"></i> Coba Lagi`;
    }
  } finally {
    isLoadingMore = false;
  }
}

// Format tanggal (mendukung teks relatif dari Detik seperti "15 menit yang lalu")
function formatNewsDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const dateFormatted = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const timeFormatted = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${dateFormatted} • ${timeFormatted} WIB`;
}

// Buat elemen Modal Baca Berita otomatis jika belum ada di HTML
function ensureNewsDetailModal() {
  if (document.getElementById('news-detail-modal')) return;

  const modal = document.createElement('div');
  modal.id = 'news-detail-modal';
  modal.className = 'fixed inset-0 z-50 hidden bg-slate-950/90 backdrop-blur-sm overflow-y-auto';
  modal.innerHTML = `
    <div class="min-h-screen w-full max-w-2xl mx-auto bg-slate-950 sm:my-6 sm:rounded-2xl sm:border sm:border-slate-800 shadow-2xl flex flex-col">
      <div class="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-3 bg-slate-900/95 backdrop-blur border-b border-slate-800 sm:rounded-t-2xl">
        <span class="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
          <i class="fa-solid fa-newspaper"></i> Detail Berita
        </span>
        <button type="button" onclick="closeNewsDetail()" class="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
      <div id="news-detail-body" class="p-4 sm:p-5 space-y-4 flex-1"></div>
    </div>
  `;

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeNewsDetail();
  });

  document.body.appendChild(modal);
}

// Buka Modal & Ambil Isi Artikel dari /api/detail
async function openNewsDetail(idx) {
  const item = allNewsArticles[idx];
  if (!item || !item.url) return;

  ensureNewsDetailModal();
  const modal = document.getElementById('news-detail-modal');
  const body = document.getElementById('news-detail-body');
  if (!modal || !body) return;

  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  // Skeleton saat memuat isi artikel
  body.innerHTML = `
    <div class="space-y-3 animate-pulse">
      <div class="h-4 w-24 bg-slate-800 rounded"></div>
      <div class="h-6 w-full bg-slate-800 rounded"></div>
      <div class="h-6 w-3/4 bg-slate-800 rounded"></div>
      <div class="w-full h-52 bg-slate-800 rounded-xl mt-3"></div>
      <div class="space-y-2 pt-2">
        <div class="h-3.5 w-full bg-slate-800 rounded"></div>
        <div class="h-3.5 w-11/12 bg-slate-800 rounded"></div>
        <div class="h-3.5 w-10/12 bg-slate-800 rounded"></div>
        <div class="h-3.5 w-full bg-slate-800 rounded"></div>
      </div>
    </div>
  `;

  try {
    const res = await fetch(`${DETIK_API_BASE}/detail?url=${encodeURIComponent(item.url)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.success || !json.data) throw new Error('Data artikel kosong');

    const d = json.data;
    const catLabel = formatCategoryLabel(d.category || item.category);
    const displayDate = formatNewsDate(d.date || item.date);
    const paragraphs = Array.isArray(d.content) ? d.content : [];
    const tags = Array.isArray(d.tags) ? d.tags : [];

    body.innerHTML = `
      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
          <span class="bg-emerald-950/80 border border-emerald-500/30 text-emerald-400 font-bold px-2.5 py-0.5 rounded-md">
            ${escapeHtml(catLabel)}
          </span>
          ${displayDate ? `<span><i class="fa-regular fa-clock mr-1"></i>${escapeHtml(displayDate)}</span>` : ''}
        </div>
        <h2 class="text-base sm:text-lg font-extrabold text-white leading-snug">
          ${escapeHtml(d.title || item.title)}
        </h2>
        ${d.author ? `<p class="text-[11px] text-slate-400">Oleh <span class="text-slate-200 font-semibold">${escapeHtml(d.author)}</span></p>` : ''}
      </div>

      ${(d.image || item.image) ? `
        <figure class="space-y-1.5">
          <img src="${escapeHtml(d.image || item.image)}" class="w-full max-h-80 object-cover rounded-xl border border-slate-800" alt="${escapeHtml(d.title || item.title)}" onerror="this.parentElement.style.display='none'">
          ${d.caption ? `<figcaption class="text-[10px] text-slate-500 leading-relaxed">${escapeHtml(d.caption)}</figcaption>` : ''}
        </figure>
      ` : ''}

      <div class="space-y-3 text-[13px] sm:text-sm text-slate-200 leading-relaxed">
        ${paragraphs.length > 0
          ? paragraphs.map(p => `<p>${escapeHtml(p)}</p>`).join('')
          : `<p class="text-slate-400 text-xs">Isi artikel tidak dapat dimuat penuh. Silakan baca langsung di sumber asli.</p>`
        }
      </div>

      ${tags.length > 0 ? `
        <div class="flex flex-wrap gap-1.5 pt-2">
          ${tags.slice(0, 8).map(t => `<span class="text-[10px] bg-slate-900 text-slate-400 border border-slate-800 px-2 py-0.5 rounded-md">#${escapeHtml(t)}</span>`).join('')}
        </div>
      ` : ''}

      <div class="pt-4 mt-2 border-t border-slate-800 flex items-center justify-between gap-2">
        <a href="${escapeHtml(d.url || item.url)}" target="_blank" rel="noopener" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5">
          Baca Sumber Asli <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
        </a>
        <button type="button" onclick="closeNewsDetail()" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition">
          Tutup
        </button>
      </div>
    `;
  } catch (e) {
    body.innerHTML = `
      <div class="text-center py-10 space-y-3">
        <i class="fa-solid fa-circle-exclamation text-2xl text-amber-400"></i>
        <p class="text-xs text-slate-300">Gagal memuat isi artikel lengkap.</p>
        <div class="flex items-center justify-center gap-2">
          <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition">
            Buka di Detik Sport
          </a>
          <button type="button" onclick="closeNewsDetail()" class="px-4 py-2 bg-slate-800 text-slate-200 rounded-xl text-xs font-semibold">
            Tutup
          </button>
        </div>
      </div>
    `;
  }
}

function closeNewsDetail() {
  const modal = document.getElementById('news-detail-modal');
  if (modal) modal.classList.add('hidden');
  document.body.style.overflow = '';
}
