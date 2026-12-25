const CACHE_NAME = 'baby-daily-voice-log-v11';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=11',
  './manifest.webmanifest',
  './icons/icon.svg',
  './js/parser.js?v=11',
  './js/storage.js?v=11',
  './js/sync.js?v=11',
  './js/speech.js?v=11',
  './js/app.js?v=11'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // 优先网络获取最新版本，离线时自动回退到本地缓存
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
