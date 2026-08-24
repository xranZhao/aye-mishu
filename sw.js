const CACHE = 'weijin-v2-v1';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './src/main.js',
  './src/ui/router.js',
  './src/ui/util.js',
  './src/ui/pages/today.js',
  './src/ui/pages/week.js',
  './src/ui/pages/backlog.js',
  './src/ui/pages/secretary.js',
  './src/ui/pages/settings.js',
  './src/domain/task.js',
  './src/storage/db.js',
  './src/storage/repo.js',
  './src/ai/provider.js',
  './src/ai/prompts.js',
  './src/ai/understand.js',
  './src/ai/plan.js',
  './src/application/quick-path.js',
  './src/application/secretary-session.js',
  './src/application/timer-service.js',
  './src/util/id.js',
  './src/util/date.js',
  './fonts/weijin-brand.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

function offlineCoreAsset(pathname) {
  if (pathname.endsWith('/') || pathname.endsWith('/index.html')) return './index.html';
  return './index.html';
}

self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
));

self.addEventListener('activate', event => event.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (sameOrigin) {
    event.respondWith(
      fetch(event.request).then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, copy));
        return response;
      }).catch(() => caches.match(event.request).then(hit => hit || caches.match('./index.html')))
    );
    return;
  }

  // 跨域（如 DeepSeek API）不缓存，直接放行。
  event.respondWith(fetch(event.request));
});
