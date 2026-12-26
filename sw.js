const BUILD = 'cdf9141d318c';
const LOCK_CACHE = 'sg-lock-' + BUILD;
const DEC_CACHE = 'sg-dec-' + BUILD;
const SCOPE = self.registration.scope;
const LOADER_URL = new URL('./index.html', SCOPE).href;
const PAYLOAD_URL = new URL('./app.dat', SCOPE).href;
const PUBLIC_URLS = ['manifest.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'].map(function (rel) {
  return new URL('./' + rel, SCOPE).href;
});

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(LOCK_CACHE).then(function (cache) {
      return cache.addAll([
        new Request(LOADER_URL, { cache: 'reload' })
      ]).then(function () {
        return Promise.all(PUBLIC_URLS.map(function (url) {
          return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
        }));
      });
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== LOCK_CACHE && (key.indexOf('sg-lock-') === 0 || key.indexOf('sg-dec-') === 0);
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    }).then(function () {
      return self.clients.matchAll({ type: 'window' });
    }).then(function (list) {
      list.forEach(function (client) {
        client.postMessage({ type: 'build', build: BUILD });
      });
    })
  );
});

self.addEventListener('message', function (event) {
  var data = event.data;
  var port = event.ports && event.ports[0];
  if (!data || data.type !== 'build' || !port) return;
  port.postMessage({ type: 'build', build: BUILD });
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.href.indexOf(SCOPE) !== 0) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(LOCK_CACHE).then(function (cache) {
        return cache.match(LOADER_URL);
      }).then(function (hit) {
        return hit || fetch(req);
      })
    );
    return;
  }

  const key = url.origin + url.pathname;
  if (key === PAYLOAD_URL) {
    event.respondWith(
      caches.open(LOCK_CACHE).then(function (cache) {
        return cache.match(PAYLOAD_URL).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res.ok) cache.put(PAYLOAD_URL, res.clone()).catch(function () {});
            return res;
          });
        });
      })
    );
    return;
  }

  if (PUBLIC_URLS.indexOf(key) !== -1) {
    event.respondWith(
      caches.open(LOCK_CACHE).then(function (cache) {
        return cache.match(key);
      }).then(function (hit) {
        return hit || fetch(req);
      })
    );
    return;
  }

  event.respondWith(
    caches.open(DEC_CACHE).then(function (cache) {
      return cache.match(key);
    }).then(function (hit) {
      return hit || fetch(req);
    })
  );
});
