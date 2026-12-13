/**
 * Service worker: keeps the app files to open fast and work offline.
 * "Network first": online, always takes the new version; offline, uses the saved one. GitHub Pages tells browsers to
 * cache files for 10 min (max-age=600), so requests skip the HTTP cache (cache: 'no-cache' revalidates with the
 * server): otherwise, right after publishing, the phone could mix the new version with old files.
 * Requests to Firebase (other origins) never go through here: Firestore keeps its own copy of the data on the device.
 * The PDF generator (js/vendor/pdfmake*), the viewer (js/vendor/pdfjs) and the PDF fonts are not in the list: they
 * are kept the first time a PDF is generated.
 */
const VERSION = 'mamba-bjj-v1'; // change together with APP_VERSION in js/ui.js
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './fonts/inter.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/actions.js',
  './js/app.js',
  './js/config.js',
  './js/data.js',
  './js/firebase.js',
  './js/keyboard.js',
  './js/model.js',
  './js/numeric-keyboard.js',
  './js/pdf.js',
  './js/pdf-viewer.js',
  './js/rules.js',
  './js/ui.js',
  './js/vendor/firebase.js',
  './js/screens/common.js',
  './js/screens/gyms.js',
  './js/screens/onboarding.js',
  './js/screens/settings.js',
  './js/screens/sign-in.js',
  './js/screens/student-form.js',
  './js/screens/student.js',
  './js/screens/students.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('mamba-bjj-') && n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    // A navigation request does not accept new options: fetch it again by its URL.
    fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});
