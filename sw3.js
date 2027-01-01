/* Service Worker NETWORK-ONLY — sin cache propia + REVALIDACION de los archivos de la app.
   No cachea NADA. Ademas fuerza que el HTML (navegacion) y los archivos PROPIOS (js/mjs/css/json
   del mismo origen) se revaliden SIEMPRE contra la red con cache:'no-cache': si el archivo no
   cambio, el servidor responde 304 (diminuto, rapido) y se usa el del navegador; si cambio, baja
   el nuevo. Asi el navegador NUNCA sirve codigo viejo aunque se haya olvidado subir un ?v= (esa
   era la causa del "se revierte": un JS cambiaba pero su ?v= no, y la cache HTTP servia el viejo).
   Las imagenes, librerias externas y APIs (Binance, RPC, Firestore) NO se tocan: las resuelve el
   navegador con normalidad. Defensivo: si la red falla, cae al fetch normal y, en ultimo caso, a
   un error de red (igual que sin service worker). Se mantiene registrado para que la PWA siga
   siendo instalable ("Install app"). Al ACTIVARSE borra TODAS las caches viejas. */
const VERSION = 'netonly-4';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const ns = await caches.keys();
    await Promise.all(ns.map((n) => caches.delete(n)));   // borra TODO el cache viejo
    await self.clients.claim();                            // toma control de inmediato
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;                        // solo GET; POST/otros sin tocar
  // HTML (navegacion): REVALIDADO (no-cache). El servidor responde 304 si no cambio (diminuto, rapido) y se
  // usa el del navegador; si cambio, baja el nuevo. Igual de fresco que 'reload' pero sin re-descargar el HTML
  // entero en cada navegacion (signals.html pesa ~317 KB): eso era la causa de que cambiar de seccion fuera lento.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try { return await fetch(req, { cache: 'no-cache' }); }
      catch (_) { try { return await fetch(req); } catch (_2) { return Response.error(); } }
    })());
    return;
  }
  // Archivos PROPIOS de la app (mismo origen: js/mjs/css/json): revalidar SIEMPRE (no-cache).
  let propio = false;
  try { const u = new URL(req.url); propio = (u.origin === self.location.origin) && /\.(m?js|css|json)$/i.test(u.pathname); } catch (_) {}
  if (!propio) return;                                     // imagenes, libs externas y APIs: navegador normal
  e.respondWith((async () => {
    try { return await fetch(req, { cache: 'no-cache' }); }  // 304 si no cambio, nuevo si cambio
    catch (_) { try { return await fetch(req); } catch (_2) { return Response.error(); } }
  })());
});
