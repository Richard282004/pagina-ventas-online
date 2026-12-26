const $ = i => document.getElementById(i), CLAVE = 'tienda-carrito';
const clp = n => '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '.');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const ESTADO = { nuevo: 'Recibido', confirmado: 'Confirmado', proveedor: 'En preparación', enviado: 'En camino', entregado: 'Entregado', cancelado: 'Cancelado', devuelto: 'Devuelto' };
let T = { productos: [], regiones: [], config: {} }, yo = null, ultimo = null, carro = {}, cat = 'Todos', cupon = '', cot = null, codigo = crypto.randomUUID(), reloj, vuelta = 0;

async function api(ruta, body) {
  const r = await fetch('/api/' + ruta, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No pudimos conectar con la tienda.');
  return d;
}
const prod = id => T.productos.find(p => p.id === +id);
const items = () => Object.entries(carro).map(([id, qty]) => ({ id: +id, qty }));
const arte = p => p.image
  ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" style="background:${esc(p.color)}">`
  : `<svg viewBox="0 0 200 200" role="img" aria-label="${esc(p.name)}" style="background:${esc(p.color)}"><use href="#${esc(p.drawing || 'caja')}"/></svg>`;
const boton = (p, extra = '') => p.stock ? `<button class="btn" type="button" data-mas="${p.id}" ${extra}>Agregar</button>` : '<button class="btn" type="button" disabled>Agotado</button>';

function filtros() {
  $('filtros').innerHTML = ['Todos', ...new Set(T.productos.map(p => p.category))].map(c => `<button type="button" data-cat="${esc(c)}" aria-pressed="${c === cat}">${esc(c)}</button>`).join('');
}
function grilla() {
  const q = norm($('buscar').value.trim()), o = $('orden').value;
  const l = T.productos.filter(p => (cat === 'Todos' || p.category === cat) && norm(p.name + ' ' + p.category + ' ' + p.description).includes(q));
  if (o) l.sort((a, b) => o === 'menor' ? a.price - b.price : b.price - a.price);
  $('grilla').innerHTML = l.map(p => `<article><button class="foto" type="button" data-ver="${p.id}" style="background:${esc(p.color)}" aria-label="Ver ${esc(p.name)}">${arte(p)}</button><h3>${esc(p.name)}</h3><p class="precio">${clp(p.price)}</p>${boton(p)}</article>`).join('') || `<p>${T.productos.length ? 'No encontramos productos con esa búsqueda.' : 'Pronto tendremos productos disponibles.'}</p>`;
}
function pagos() {
  const r = T.regiones.find(x => x.region === $('region').value), sel = document.querySelector('[name=pago]:checked')?.value;
  const l = [T.config.contraEntrega && (!r || r.cod) && 'Contra entrega', T.config.transferencia && 'Transferencia'].filter(Boolean);
  $('pagos').innerHTML = l.map((x, i) => `<label class="op"><input type="radio" name="pago" value="${x}" ${x === sel || (!l.includes(sel) && !i) ? 'checked' : ''}>${x}</label>`).join('') || 'No hay formas de pago para tu región.';
}
async function pinta() {
  const l = items(), n = ++vuelta;
  $('cuenta').textContent = l.reduce((s, i) => s + i.qty, 0);
  $('items').innerHTML = l.map(({ id, qty }) => { const p = prod(id); return `<div class="item">${arte(p)}<div><strong>${esc(p.name)}</strong><br>${clp(p.price * qty)}</div><div class="cant"><button type="button" data-menos="${id}" aria-label="Quitar uno de ${esc(p.name)}">−</button><span>${qty}</span><button type="button" data-mas="${id}" data-callado aria-label="Sumar uno de ${esc(p.name)}">+</button></div></div>`; }).join('') || '<p style="padding:24px 0">Tu carrito está vacío. Agrega un producto para continuar.</p>';
  $('entrar').hidden = !l.length || !!yo; $('pedido').hidden = !l.length || !yo; $('totales').hidden = !l.length;
  try { localStorage.setItem(CLAVE, JSON.stringify(carro)); } catch { }
  if (!l.length) return;
  cot = null; $('comprar').disabled = true;
  try {
    const c = await api('cotizar', { items: l, cupon, region: $('region').value });
    if (n !== vuelta) return;
    cot = c; $('avisoCarro').textContent = ''; $('comprar').disabled = false;
    $('sub').textContent = clp(c.subtotal); $('filaDes').hidden = !c.descuento; $('des').textContent = '−' + clp(c.descuento);
    $('env').textContent = c.envio === null ? 'Según región' : c.envio ? clp(c.envio) : 'Gratis'; $('total').textContent = clp(c.total);
  } catch (e) {
    if (n !== vuelta) return;
    if (cupon) { cupon = ''; $('errorCupon').textContent = e.message; return pinta(); }
    $('avisoCarro').textContent = e.message;
  }
}
function cambia(id, d) {
  const p = prod(id), n = Math.min(20, p.stock, (carro[id] || 0) + d);
  if (d > 0 && n === carro[id]) return avisa(`Solo puedes llevar ${n} de este producto`);
  if (n > 0) carro[id] = n; else delete carro[id];
  $('listo').hidden = true; pinta(); return true;
}
function avisa(t) { const a = $('aviso'); a.textContent = t; a.hidden = false; clearTimeout(reloj); reloj = setTimeout(() => a.hidden = true, 2600); }
function ver(id) {
  const p = prod(id);
  $('ficha').innerHTML = `<div class="det">${arte(p)}<div><h2>${esc(p.name)}</h2><p class="precio">${clp(p.price)}</p><p style="white-space:pre-line">${esc(p.description)}</p>${p.stock && p.stock <= 5 ? `<p>Quedan ${p.stock} unidades.</p>` : ''}${boton(p, 'data-cerrar')}<button class="btn alt" type="button" data-cerrar>Seguir mirando</button></div></div>`;
  $('ficha').showModal();
}
async function cuenta() {
  if (!yo) { location.href = '/auth/google'; return; }
  $('quien').textContent = yo.email; $('irPanel').hidden = !yo.rol; $('mios').textContent = 'Cargando tus pedidos…';
  if (!$('perfil').open) $('perfil').showModal();
  try {
    const { pedidos } = await api('pedidos');
    $('mios').innerHTML = pedidos.map(o => `<section class="mio"><div class="fila"><strong>Pedido #${o.id + 1000}</strong><span class="est">${ESTADO[o.status]}</span></div><p>${o.items.map(i => `${i.qty} x ${esc(i.name)}`).join(', ')}</p><p>${new Date(o.created_at).toLocaleDateString('es-CL')}, ${clp(o.total)}, ${esc(o.payment.toLowerCase())}${o.paid ? ', pagado' : ''}</p>${o.tracking ? `<p><strong>Seguimiento:</strong> ${esc(o.courier)} ${esc(o.tracking)}</p>` : ''}</section>`).join('') || '<p>Todavía no tienes pedidos.</p>';
  } catch (e) { $('mios').textContent = e.message; }
}

document.addEventListener('click', e => {
  if (e.target.tagName === 'DIALOG') { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); return; }
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.ver) ver(d.ver);
  if (d.mas && cambia(d.mas, 1) && !('callado' in d)) avisa('Agregado al carrito');
  if (d.menos) cambia(d.menos, -1);
  if (d.cat) { cat = d.cat; filtros(); grilla(); document.querySelector('#filtros [aria-pressed=true]').focus(); }
  if ('cerrar' in d) b.closest('dialog').close();
});
$('abrir').onclick = () => { $('listo').hidden = true; pinta(); $('carro').showModal(); };
$('cuentaBtn').onclick = cuenta;
$('salir').onclick = async () => { try { await api('salir', {}); location.reload(); } catch (e) { avisa(e.message); } };
$('buscar').oninput = grilla; $('orden').onchange = grilla;
$('region').onchange = () => { pagos(); pinta(); };
$('aplicar').onclick = () => { $('errorCupon').textContent = ''; cupon = $('cupon').value.trim(); pinta(); };
$('cupon').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('aplicar').click(); } };

$('pedido').onsubmit = async e => {
  e.preventDefault();
  const v = i => $(i).value.trim(), mal = (i, t) => { $('error').textContent = t; $(i).focus(); };
  if (v('nombre').length < 3) return mal('nombre', 'Escribe tu nombre y apellido.');
  if (!/^(56)?9\d{8}$/.test(v('fono').replace(/\D/g, ''))) return mal('fono', 'Escribe un celular de 9 dígitos que empiece con 9.');
  if (!v('region')) return mal('region', 'Elige tu región.');
  if (v('comuna').length < 2) return mal('comuna', 'Escribe tu comuna.');
  if (v('direccion').length < 5) return mal('direccion', 'Escribe la dirección con número.');
  if (!cot) return;
  $('error').textContent = ''; $('comprar').disabled = true; $('comprar').textContent = 'Creando pedido…';
  try {
    const { pedido, datosTransferencia } = await api('pedidos', { codigo, items: items(), cupon, total: cot.total, nombre: v('nombre'), fono: v('fono'), region: v('region'), comuna: v('comuna'), direccion: v('direccion'), notas: v('notas'), pago: document.querySelector('[name=pago]:checked')?.value });
    codigo = crypto.randomUUID(); carro = {}; cupon = ''; $('cupon').value = '';
    $('nPedido').textContent = `Pedido #${pedido.id + 1000} recibido`;
    $('tPedido').textContent = pedido.payment === 'Transferencia' ? `Transfiere ${clp(pedido.total)} para que podamos prepararlo.` : `Pagas ${clp(pedido.total)} cuando lo recibas. Te contactaremos para confirmar la entrega.`;
    $('banco').textContent = datosTransferencia; $('banco').hidden = !datosTransferencia;
    $('wa').hidden = !T.config.whatsapp;
    $('wa').href = `https://wa.me/${T.config.whatsapp}?text=${encodeURIComponent(`Hola, hice el pedido #${pedido.id + 1000} en ${T.config.nombre}.`)}`;
    pinta(); $('items').innerHTML = ''; $('listo').hidden = false;
    T = await api('tienda'); grilla();
  } catch (x) { $('error').textContent = x.message; pinta(); }
  $('comprar').textContent = 'Confirmar pedido';
};

(async () => {
  try {
    const [t, s] = await Promise.all([api('tienda'), api('yo')]);
    T = t; yo = s.usuario; ultimo = s.ultimo;
  } catch (e) { $('grilla').textContent = e.message; return; }
  const c = T.config, r = document.documentElement.style;
  r.setProperty('--luc', c.colorPrincipal); r.setProperty('--plum', c.colorOscuro); r.setProperty('--red', c.colorBoton);
  document.title = c.nombre; document.querySelectorAll('[data-nombre]').forEach(e => e.textContent = c.nombre);
  $('titulo').textContent = c.titulo; $('bajada').textContent = c.texto;
  const an = c.abierta ? c.anuncio : 'Por ahora no estamos recibiendo pedidos.'; $('anuncio').textContent = an; $('anuncio').hidden = !an;
  $('cuentaBtn').textContent = yo ? 'Mi cuenta' : 'Entrar';
  $('region').insertAdjacentHTML('beforeend', T.regiones.map(x => `<option>${esc(x.region)}</option>`).join(''));
  $('nombre').value = ultimo?.name || yo?.name || '';
  if (ultimo) { $('fono').value = ultimo.phone; $('region').value = ultimo.region; $('comuna').value = ultimo.comuna; $('direccion').value = ultimo.address; }
  if (T.regiones.length) { const p = T.regiones.map(x => x.price); $('txtEnvio').textContent = `Entre ${clp(Math.min(...p))} y ${clp(Math.max(...p))} según tu región. Verás el valor exacto antes de comprar.` + (c.gratisDesde ? ` Es gratis en compras desde ${clp(c.gratisDesde)}.` : ''); }
  try { const g = JSON.parse(localStorage.getItem(CLAVE) || '{}'); for (const k in g) { const p = prod(k), n = Math.min(20, p?.stock || 0, g[k] | 0); if (n > 0) carro[k] = n; } } catch { }
  filtros(); grilla(); pagos(); pinta();
  if (location.hash === '#ingreso-fallido') { avisa('No se completó el ingreso con Google. Intenta de nuevo.'); history.replaceState(null, '', '/'); }
})();
