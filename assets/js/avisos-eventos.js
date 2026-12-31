/* ──────────────────────────────────────────────────────────────────────────
   EVENTOS / NOVEDADES  ·  Centro de avisos de DecFreedom
   ---------------------------------------------------------------------------
   Esta es la seccion perpetua "Eventos": novedades para TODOS los usuarios.
   No hay backend. Los eventos se escriben AQUI a mano.

   PARA ANADIR UN EVENTO (lo dicta Jesus, lo escribe Claude):
     1. Copia un bloque y ponlo ARRIBA del todo del array (el mas nuevo primero).
     2. id    : texto unico que no se repita (ej. "2026-12-31-xrp").
     3. fecha : "AAAA-MM-DD".
     4. cat   : etiqueta corta ("Novedad", "Mercado", "Mantenimiento"...).
     5. es/en : titulo (t) y cuerpo (b) en cada idioma. Sin guiones largos.
     6. Sube el ?v= de este archivo en index.html (cache busting), o el usuario
        seguira viendo la lista vieja.
   El punto rojo de la campanita se enciende solo hasta que el usuario lo ve.
   ────────────────────────────────────────────────────────────────────────── */
window.DF_EVENTOS = [
  {
    id: '2026-12-30-centro-avisos',
    fecha: '2026-12-30',
    cat: 'Novedad',
    es: {
      t: 'Nuevo centro de avisos',
      b: 'Ya tienes un solo lugar para las novedades de DecFreedom y tus alertas de cada servicio. Pulsa la campanita cuando veas el punto rojo.'
    },
    en: {
      t: 'New notification center',
      b: 'You now have one place for DecFreedom news and your per-service alerts. Tap the bell whenever you see the red dot.'
    }
  }
];
