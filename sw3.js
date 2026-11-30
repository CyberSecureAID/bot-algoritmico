/* Service Worker NETWORK-ONLY — sin cache.
   No cachea NADA: cada peticion va directa a la red, siempre la version fresca
   (respetando el ?v= y el cache HTTP normal del navegador). Se acabo el problema
   de archivos viejos servidos por el Service Worker.
   Se mantiene registrado solo para que la PWA siga siendo instalable
   ("Install app"). Al ACTIVARSE borra TODAS las caches viejas que quedaron de
   las versiones cache-first anteriores. */
const VERSION = 'netonly-2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const ns = await caches.keys();
    await Promise.all(ns.map((n) => caches.delete(n)));   // borra TODO el cache viejo
    await self.clients.claim();                            // toma control de inmediato
  })());
});

/* Las peticiones de ARCHIVO (JS/CSS/datos) las resuelve el navegador con su
   cache HTTP y el ?v=, que ya funciona bien. Pero la cache HTTP del navegador
   (y sobre todo la del navegador de la wallet) servia el HTML viejo: como el
   HTML lleva los ?v= de toda la cadena, una pagina vieja fijaba versiones
   viejas de TODO, y el usuario seguia viendo codigo antiguo aunque el deploy
   estuviera al dia. Por eso el HTML (navegacion) se pide SIEMPRE fresco, saltando
   la cache HTTP. Defensivo: si la red falla, cae al fetch normal y, en ultimo
   caso, a un error de red (igual que sin service worker). */
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.mode !== 'navigate') return;                       // archivos: navegador + ?v= (sin tocar)
  e.respondWith((async () => {
    try { return await fetch(req, { cache: 'reload' }); }     // HTML siempre fresco de la red
    catch (_) { try { return await fetch(req); } catch (_2) { return Response.error(); } }
  })());
});
