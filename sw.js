const CACHE_NAME = 'tasbih-app-v218';
const FONT_CACHE = 'tasbih-fonts-v1';
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg'];
const OPTIONAL_ASSETS = ['./icon-192.png', './icon-512.png',
  './fonts/amiri-arabic-400-normal.woff2', './fonts/amiri-arabic-700-normal.woff2', './fonts/amiri-latin-400-normal.woff2', './fonts/amiri-latin-700-normal.woff2',
  './fonts/tajawal-arabic-400-normal.woff2', './fonts/tajawal-arabic-500-normal.woff2', './fonts/tajawal-arabic-700-normal.woff2', './fonts/tajawal-arabic-800-normal.woff2',
  './fonts/tajawal-latin-400-normal.woff2', './fonts/tajawal-latin-500-normal.woff2', './fonts/tajawal-latin-700-normal.woff2', './fonts/tajawal-latin-800-normal.woff2'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' }))).then(() =>
    Promise.all(OPTIONAL_ASSETS.map((u) => cache.add(u).catch(() => {})))
  )));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('tasbih-app-') && key !== CACHE_NAME).map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('firebaseio.com')) return;

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then((cache) =>
        cache.match(req).then((hit) =>
          hit || fetch(req).then((res) => { cache.put(req, res.clone()); return res; }).catch(() => Response.error())
        )
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // فحص الإصدار الجديد (?u=...) يروح للشبكة دائماً
  if (url.searchParams.has('u')) return;

  if (req.mode === 'navigate') {
    // no-cache: يتجاوز نسخة المتصفح (GitHub يحفظها 10 دقائق) ليصل التحديث مباشرة
    const network = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy)); }
      return res;
    });
    event.waitUntil(network.catch(() => {}));
    event.respondWith(new Promise((resolve) => {
      let settled = false;
      const finish = (r) => { if (!settled && r) { settled = true; resolve(r); } };
      const timer = setTimeout(() => { caches.match('./index.html').then((c) => { if (c) finish(c); }); }, 3000);
      network.then((res) => { clearTimeout(timer); finish(res); })
        .catch(() => { clearTimeout(timer); caches.match('./index.html').then((c) => finish(c || Response.error())); });
    }));
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
