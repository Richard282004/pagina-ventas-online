import { formato } from '/legal.js';
const $ = i => document.getElementById(i);
let D = [];
function muestra() {
  const d = D.find(x => '#' + x.id === location.hash) || D[0];
  $('menu').querySelectorAll('a').forEach(a => a.hash === '#' + d.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('menu').querySelector('[aria-current]').scrollIntoView({ inline: 'center', block: 'nearest' });
  document.title = `${d.titulo}, ${document.body.dataset.tienda}`;
  $('titulo').textContent = d.titulo;
  $('fecha').textContent = 'Actualizado el ' + new Date(d.fecha).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Santiago' });
  $('texto').innerHTML = formato(d.texto); scrollTo(0, 0);
}
try {
  const r = await fetch('/api/legales'); if (!r.ok) throw 0;
  const x = await r.json(); D = x.documentos; document.body.dataset.tienda = x.tienda;
  for (const d of D) { const a = document.createElement('a'); a.href = '#' + d.id; a.textContent = d.titulo; $('menu').append(a); }
  addEventListener('hashchange', muestra); muestra();
} catch { $('titulo').textContent = 'No pudimos cargar esta página'; $('texto').textContent = 'Revisa tu conexión e intenta de nuevo.'; }
