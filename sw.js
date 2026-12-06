/* ============================================================
   ストーリーボードシート　サービスワーカー
   アプリを更新したら VERSION を書き換えること。
   書き換えないと、利用者の端末に古いファイルが残り続けます。
   ============================================================ */
const VERSION = 'v2.4';
const PREFIX  = 'storyboard-';          /* 同じ github.io の kouban・gantchart と混ざらないための名札 */
const CACHE   = PREFIX + VERSION;

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  /* すぐには切り替えない。画面の「更新する」を押したときに切り替える */
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    /* 自分の名札がついた古いものだけを消す。他のアプリのキャッシュには触れない */
    await Promise.all(keys
      .filter(k => k.startsWith(PREFIX) && k !== CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  /* ページ本体：ネットにつながっていれば最新を、つながらなければ保存分を出す */
  /* ブラウザ側に古い版が残っていても、毎回サーバーに新しい版がないか確かめる。
     6秒待っても返事がなければ、保存してある版で起動する */
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        let res = await Promise.race([
          fetch(new Request(req.url, {cache:'no-cache', credentials:'same-origin'})),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000))
        ]);
        if (res.redirected) res = await fetch(req);
        else if (res.ok) await c.put('./index.html', res.clone());
        return res;
      } catch (err) {
        return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  /* アイコンなど：保存分を優先し、無ければ取りに行って保存する */
  e.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
    return res;
  })());
});
