/* Chấm Phiếu VTL · service worker · bản 2026.12.19-1904
   Giúp app mở và chấm được khi mất mạng:
   - trang chính: lấy bản mới trên mạng trước, mất mạng (hoặc mạng quá chậm) thì dùng bản đã lưu trong máy;
   - thư viện đọc PDF, Excel, Word, xuất PDF, nén zip, mã QR: tải sẵn một lần, sau đó dùng trong máy;
   - phông chữ, biểu tượng, phiếu mẫu: lưu lại sau lần dùng đầu. */
const SHELL = 'vtl-shell-v1', LIB = 'vtl-lib-v1', FONT = 'vtl-font-v1';
const SHELL_FILES = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/favicon.svg', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'
];
const okRes = r => r && (r.ok || r.type === 'opaque');
async function keep(cache, key, req) { try { const r = await fetch(req); if (okRes(r)) await cache.put(key, r); } catch (e) {} }

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const s = await caches.open(SHELL);
    await Promise.all(SHELL_FILES.map(u => keep(s, u, new Request(u, { cache: 'reload' }))));
    const l = await caches.open(LIB);
    await Promise.all(LIBS.map(async u => { if (!(await l.match(u))) await keep(l, u, new Request(u, { mode: 'cors', credentials: 'omit' })); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const want = [SHELL, LIB, FONT];
    for (const k of await caches.keys()) if (!want.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// trang chính: mạng trước, chờ tối đa 6 giây rồi dùng bản trong máy (bản mạng về sau vẫn được lưu cho lần mở tới)
async function page(req) {
  const c = await caches.open(SHELL);
  const net = fetch(req).then(r => { if (r && r.ok) c.put('./', r.clone()); return r; });
  try {
    return await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('chậm')), 6000); net.then(r => { clearTimeout(t); res(r); }, err => { clearTimeout(t); rej(err); }); });
  } catch (e) {
    const hit = await c.match('./') || await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    return net.catch(() => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chấm Phiếu VTL</title><p style="font:16px system-ui;padding:24px">Chưa có bản lưu trong máy. Thầy mở app một lần khi có mạng, sau đó dùng được cả khi mất mạng.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  }
}
// dùng bản trong máy ngay, đồng thời lấy bản mới để lần sau dùng
async function swr(req, name) {
  const c = await caches.open(name), hit = await c.match(req);
  const net = fetch(req).then(r => { if (okRes(r)) c.put(req, r.clone()); return r; }).catch(() => null);
  return hit || (await net) || Response.error();
}
// thư viện có số phiên bản trong đường dẫn: có trong máy thì dùng luôn
async function lib(req, name) {
  const c = await caches.open(name), hit = await c.match(req.url);
  if (hit) return hit;
  try { const r = await fetch(new Request(req.url, { mode: 'cors', credentials: 'omit' })); if (okRes(r)) c.put(req.url, r.clone()); return r; }
  catch (e) { return fetch(req); }
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === self.location.origin) {
    if (/\/(version\.json|sw\.js)$/.test(u.pathname)) return;   // luôn hỏi mạng để biết có bản mới
    if (req.mode === 'navigate') { e.respondWith(page(req)); return; }
    e.respondWith(swr(req, SHELL)); return;
  }
  if (/^(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com)$/.test(u.hostname)) { e.respondWith(lib(req, LIB)); return; }
  if (u.hostname === 'fonts.googleapis.com') { e.respondWith(swr(req, FONT)); return; }
  if (u.hostname === 'fonts.gstatic.com') { e.respondWith(lib(req, FONT)); return; }
});
