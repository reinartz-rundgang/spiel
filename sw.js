// Entschlüsselt die Spieldateien unter app/ (AES-256-GCM, Schlüssel aus IndexedDB)
const TYPEN = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', bin: 'application/octet-stream', gltf: 'model/gltf+json', glb: 'model/gltf-binary', md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8' };
let schluessel = null;
const holen = () => schluessel ? Promise.resolve(schluessel) : new Promise((ok) => {
  const r = indexedDB.open('spiel-zugang', 1); r.onupgradeneeded = () => r.result.createObjectStore('k');
  r.onsuccess = () => { const g = r.result.transaction('k').objectStore('k').get('schluessel'); g.onsuccess = () => { schluessel = g.result || null; ok(schluessel); }; g.onerror = () => ok(null); };
  r.onerror = () => ok(null);
});
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url), basis = new URL('app/', self.registration.scope);
  if (url.origin !== basis.origin || !url.pathname.startsWith(basis.pathname)) return;
  e.respondWith((async () => {
    let rel = decodeURIComponent(url.pathname.slice(basis.pathname.length));
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const k = await holen();
    if (!k) return Response.redirect(new URL('../', basis).href, 302);
    const name = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rel))), (b) => b.toString(16).padStart(2, '0')).join('');
    const r = await fetch(new URL('../d/' + name + '.bin', basis).href);
    if (!r.ok) return new Response('nicht gefunden', { status: 404 });
    const d = new Uint8Array(await r.arrayBuffer());
    try {
      const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, k, d.slice(12));
      const endung = rel.split('.').pop().toLowerCase();
      return new Response(klar, { headers: { 'Content-Type': TYPEN[endung] || 'application/octet-stream', 'Cache-Control': 'no-store' } });
    } catch (err) { return Response.redirect(new URL('../', basis).href, 302); }
  })());
});
