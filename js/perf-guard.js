// ==========================================
// BGS PERFORMANCE GUARD (BATTERY, CPU & IMAGE OPTIMIZER)
// ==========================================
(function () {
  // 1. Daftarkan Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // 2. Pantau visibilitas layar (pause animasi & tandai status background)
  window.isBGSAppVisible = !document.hidden;

  document.addEventListener('visibilitychange', () => {
    window.isBGSAppVisible = !document.hidden;
    if (document.hidden) {
      document.body.classList.add('bgs-paused-bg');
    } else {
      document.body.classList.remove('bgs-paused-bg');
      // Langsung segarkan data saat pengguna membuka kembali aplikasi
      if (typeof fetchAllScores === 'function') {
        fetchAllScores(true);
      }
    }
  });

  // 3. Cache URL Gambar Gagal (404) agar browser tidak mengulang request error
  const brokenImageUrls = new Set();
  window.isBrokenImageUrl = (url) => brokenImageUrls.has(url);
  window.markImageUrlBroken = (url) => {
    if (url) brokenImageUrls.add(url);
  };

  // 4. Helper Debounce untuk input pencarian agar ketikan di HP mulus
  window.bgsDebounce = function (fn, delay = 250) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  };

  // 5. Batasi jumlah node DOM yang dirender sekaligus (Batch Render Helper)
  window.renderInChunks = function (container, htmlArray, chunkSize = 18) {
    if (!container) return;
    container.innerHTML = '';
    if (!Array.isArray(htmlArray) || htmlArray.length === 0) return;

    let index = 0;
    function nextChunk() {
      const slice = htmlArray.slice(index, index + chunkSize).join('');
      container.insertAdjacentHTML('beforeend', slice);
      index += chunkSize;
      if (index < htmlArray.length) {
        requestAnimationFrame(nextChunk);
      }
    }
    nextChunk();
  };
})();
