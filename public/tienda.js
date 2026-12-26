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

const estrellas = (n, c) => `<p class="est5"><b role="img" aria-label="${n.toFixed(1)} de 5 estrellas">${'★'.repeat(Math.round(n))}${'☆'.repeat(5 - Math.round(n))}</b>${c ? ` ${n.toFixed(1).replace('.', ',')} (${c})` : ''}</p>`;
const precio = p => `<p class="precio">${clp(p.price)}${p.compare_price > p.price ? `<s>${clp(p.compare_price)}</s>` : ''}</p>`;
const tarjeta = p => `<article><button class="foto" type="button" data-ver="${p.id}" style="background:${esc(p.color)}" aria-label="Ver ${esc(p.name)}">${p.compare_price > p.price ? `<span class="des">−${Math.round((1 - p.price / p.compare_price) * 100)}%</span>` : ''}${arte(p)}</button><h3>${esc(p.name)}</h3>${p.reviews ? estrellas(p.stars, p.reviews) : ''}${precio(p)}${boton(p, `aria-label="Agregar ${esc(p.name)} al carrito"`)}</article>`;
const ICO = { casa: 'M3 11l9-8 9 8M5 10v11h14V10M9 21v-6h6v6', camion: 'M2 6h12v11H2zM14 10h4l4 4v3h-8zM5 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0M16 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0', escudo: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5', vuelta: 'M4 9h11a5 5 0 0 1 0 10H8M8 5L4 9l4 4' };
// Beneficios: salen de tu configuración y de la ley, nunca de datos inventados.
function beneficios() {
  const c = T.config, n = T.regiones.length;
  return [c.contraEntrega ? ['casa', 'Pagas al recibir', T.regiones.every(r => r.cod) ? 'Sin pagar por adelantado' : 'En regiones disponibles'] : ['casa', 'Pago por transferencia', 'Los datos llegan al confirmar'],
    c.gratisDesde ? ['camion', 'Envío gratis', `${n >= 16 ? 'A todo Chile desde' : 'En compras desde'} ${clp(c.gratisDesde)}`] : ['camion', 'Envío a domicilio', 'Ves el costo antes de comprar'],
    ['escudo', 'Garantía de 6 meses', 'Si el producto trae fallas'], ['vuelta', '10 días para arrepentirte', 'Desde que lo recibes']];
}
function portada() {
  $('benef').innerHTML = beneficios().map(([i, a, b]) => `<div><svg class="ic" viewBox="0 0 24 24"><path d="${ICO[i]}"/></svg><p><strong>${a}</strong><span>${b}</span></p></div>`).join('');
  const cs = [...new Set(T.productos.map(p => p.category))];
  $('cats').hidden = cs.length < 2;
  $('catsL').innerHTML = cs.map(c => { const p = T.productos.find(x => x.category === c); return `<button type="button" data-cat="${esc(c)}" data-ir style="background:${esc(p.color)}">${arte(p)}<span>${esc(c)}</span></button>`; }).join('');
  const v = T.productos.filter(p => p.top && p.stock).sort((a, b) => a.top - b.top);
  $('vend').hidden = v.length < 3; $('vendL').innerHTML = v.map(tarjeta).join('');
  $('ops').hidden = !T.resenas.length;
  $('opsL').innerHTML = T.resenas.slice(0, 12).map(opinion).join('');
}
const opinion = o => `<article>${estrellas(o.stars)}<p>${esc(o.text)}</p><strong>${esc(o.name)}, ${esc(o.comuna)}</strong><small>Compra verificada: ${esc(o.product)}</small></article>`;
const claro = h => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b > .3; };
function filtros() {
  $('filtros').innerHTML = ['Todos', ...new Set(T.productos.map(p => p.category))].map(c => `<button type="button" data-cat="${esc(c)}" aria-pressed="${c === cat}">${esc(c)}</button>`).join('');
}
function grilla() {
  const q = norm($('buscar').value.trim()), o = $('orden').value;
  const l = T.productos.filter(p => (cat === 'Todos' || p.category === cat) && norm(p.name + ' ' + p.category + ' ' + p.description).includes(q));
  if (o) l.sort((a, b) => o === 'menor' ? a.price - b.price : b.price - a.price);
  $('grilla').innerHTML = l.map(tarjeta).join('') || `<p>${T.productos.length ? 'No encontramos productos con esa búsqueda.' : 'Pronto tendremos productos disponibles.'}</p>`;
}
function pagos() {
  const r = T.regiones.find(x => x.region === $('region').value), sel = document.querySelector('[name=pago]:checked')?.value;
  const l = [T.config.contraEntrega && (!r || r.cod) && 'Contra entrega', T.config.transferencia && 'Transferencia'].filter(Boolean);
  $('pagos').innerHTML = l.map((x, i) => `<label class="op"><input type="radio" name="pago" value="${x}" ${x === sel || (!l.includes(sel) && !i) ? 'checked' : ''}>${x}</label>`).join('') || 'No hay formas de pago para tu región.';
}
async function pinta() {
  const l = items(), n = ++vuelta;
  $('cuenta').textContent = l.reduce((s, i) => s + i.qty, 0);
  $('barra').hidden = !l.length; $('wsp').classList.toggle('sube', !!l.length); $('gratis').hidden = !l.length || !T.config.gratisDesde;
  $('barraT').textContent = clp(l.reduce((s, i) => s + prod(i.id).price * i.qty, 0));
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
    const g = T.config.gratisDesde, va = c.subtotal - c.descuento;
    if (g) { $('gratisT').textContent = va >= g ? 'Tienes envío gratis' : `Te faltan ${clp(g - va)} para el envío gratis`; $('gratisB').style.width = Math.min(100, va / g * 100) + '%'; }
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
  $('ficha').innerHTML = `<div class="det">${arte(p)}<div><h2>${esc(p.name)}</h2>${p.reviews ? estrellas(p.stars, p.reviews) : ''}${precio(p)}<p style="white-space:pre-line">${esc(p.description)}</p>${p.stock && p.stock <= 5 ? `<p>Quedan ${p.stock} unidades.</p>` : ''}${boton(p, 'data-cerrar')}<button class="btn alt" type="button" data-cerrar>Seguir mirando</button><ul class="confia">${beneficios().map(x => `<li>${x[1]}: ${x[2][0].toLowerCase() + x[2].slice(1)}</li>`).join('')}</ul></div></div>${p.reviews ? `<div class="ops" style="padding:0 24px 24px"><h3 style="margin-top:28px">Opiniones de compras reales</h3><div class="riel">${T.resenas.filter(o => o.product_id === p.id).map(opinion).join('')}</div></div>` : ''}`;
  $('ficha').showModal();
}
async function cuenta() {
  if (!yo) { location.href = '/auth/google'; return; }
  $('quien').textContent = yo.email; $('irPanel').hidden = !yo.rol && !yo.vencido; $('mios').textContent = 'Cargando tus pedidos…';
  if (!$('perfil').open) $('perfil').showModal();
  try {
    const { pedidos, opinados } = await api('pedidos'), ya = new Set(opinados);
    $('mios').innerHTML = pedidos.map(o => `<section class="mio"><div class="fila"><strong>Pedido #${o.id + 1000}</strong><span class="est">${ESTADO[o.status]}</span></div><p>${o.items.map(i => `${i.qty} x ${esc(i.name)}`).join(', ')}</p><p>${new Date(o.created_at).toLocaleDateString('es-CL')}, ${clp(o.total)}, ${esc(o.payment.toLowerCase())}${o.paid ? ', pagado' : ''}</p>${o.tracking ? `<p><strong>Seguimiento:</strong> ${esc(o.courier)} ${esc(o.tracking)}</p>` : ''}${o.status === 'entregado' ? o.items.filter(i => !ya.has(i.id) && ya.add(i.id)).map(i => `<details><summary style="font-size:16px;padding:12px 0">Opinar sobre ${esc(i.name)}</summary><form data-op="${i.id}" style="margin:0 0 16px"><label>Calificación<select name="estrellas"><option value="5">5, excelente</option><option value="4">4, bueno</option><option value="3">3, normal</option><option value="2">2, malo</option><option value="1">1, muy malo</option></select></label><label>Tu opinión<textarea name="texto" required minlength="5" maxlength="600"></textarea></label><p class="est5">Se publicará con tu nombre, la inicial de tu apellido y tu comuna.</p><p class="err" role="alert"></p><button class="btn" type="submit">Publicar opinión</button></form></details>`).join('') : ''}</section>`).join('') || '<p>Todavía no tienes pedidos.</p>';
  } catch (e) { $('mios').textContent = e.message; }
}

document.addEventListener('click', e => {
  if (e.target.tagName === 'DIALOG') { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); return; }
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.ver) ver(d.ver);
  if (d.mas && cambia(d.mas, 1) && !('callado' in d)) avisa('Agregado al carrito');
  if (d.menos) cambia(d.menos, -1);
  if (d.cat) { cat = d.cat; filtros(); grilla(); if ('ir' in d) $('productos').scrollIntoView(); else document.querySelector('#filtros [aria-pressed=true]').focus(); }
  if ('cerrar' in d) b.closest('dialog').close();
});
$('abrir').onclick = () => { $('listo').hidden = true; pinta(); $('carro').showModal(); };
$('barra').onclick = () => $('abrir').click();
$('cuentaBtn').onclick = cuenta;
$('borrar').onsubmit = async e => {
  e.preventDefault(); $('bErr').textContent = '';
  try { await api('eliminar-cuenta', { confirmo: $('bTxt').value.trim().toUpperCase() }); location.href = '/'; } catch (x) { $('bErr').textContent = x.message; }
};
$('okCookies').onclick = () => { $('cookies').hidden = true; try { localStorage.setItem('aviso-cookies', '1'); } catch { } };
$('salir').onclick = async () => { try { await api('salir', {}); location.reload(); } catch (e) { avisa(e.message); } };
$('salirTodas').onclick = async () => { try { await api('salir', { todas: true }); location.reload(); } catch (e) { avisa(e.message); } };
$('buscar').oninput = () => { if (cat !== 'Todos') { cat = 'Todos'; filtros(); } grilla(); };
$('buscar').onkeydown = e => { if (e.key === 'Enter') $('productos').scrollIntoView(); }; $('orden').onchange = grilla;
$('region').onchange = () => { pagos(); pinta(); };
$('aplicar').onclick = () => { $('errorCupon').textContent = ''; cupon = $('cupon').value.trim(); pinta(); };
$('cupon').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('aplicar').click(); } };

$('mios').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  try { await api('resenas', { producto: +f.dataset.op, estrellas: +f.elements.estrellas.value, texto: f.elements.texto.value }); T = await api('tienda'); grilla(); portada(); await cuenta(); } catch (x) { f.querySelector('.err').textContent = x.message; }
});
$('fRas').onsubmit = async e => {
  e.preventDefault(); $('rErr').textContent = ''; $('ruta').innerHTML = '';
  try {
    const o = await api('seguimiento', { numero: $('rNum').value, fono: $('rFono').value }), P = ['nuevo', 'confirmado', 'proveedor', 'enviado', 'entregado'], n = P.indexOf(o.status);
    $('ruta').innerHTML = (n < 0 ? `<p><strong>Pedido ${ESTADO[o.status].toLowerCase()}</strong></p>` : `<ol>${[['Recibido', 0], ['En preparación', 1], ['En camino', 3], ['Entregado', 4]].map(([t, k]) => `<li class="${n >= k ? 'ok' : ''}">${t}</li>`).join('')}</ol>`) + (o.tracking ? `<p>${esc(o.courier)}, seguimiento <strong>${esc(o.tracking)}</strong></p>` : '');
  } catch (x) { $('rErr').textContent = x.message; }
};
$('pedido').onsubmit = async e => {
  e.preventDefault();
  const v = i => $(i).value.trim(), mal = (i, t) => { $('error').textContent = t; $(i).focus(); };
  if (v('nombre').length < 3) return mal('nombre', 'Escribe tu nombre y apellido.');
  if (!/^(56)?9\d{8}$/.test(v('fono').replace(/\D/g, ''))) return mal('fono', 'Escribe un celular de 9 dígitos que empiece con 9.');
  if (!v('region')) return mal('region', 'Elige tu región.');
  if (v('comuna').length < 2) return mal('comuna', 'Escribe tu comuna.');
  if (v('direccion').length < 5) return mal('direccion', 'Escribe la dirección con número.');
  if (!$('acepta').checked) return mal('acepta', 'Acepta los términos y condiciones para comprar.');
  if (!cot) return;
  $('error').textContent = ''; $('comprar').disabled = true; $('comprar').textContent = 'Creando pedido…';
  try {
    const { pedido, datosTransferencia } = await api('pedidos', { codigo, items: items(), cupon, total: cot.total, nombre: v('nombre'), fono: v('fono'), region: v('region'), comuna: v('comuna'), direccion: v('direccion'), notas: v('notas'), pago: document.querySelector('[name=pago]:checked')?.value, acepta: $('acepta').checked });
    codigo = crypto.randomUUID(); carro = {}; cupon = ''; $('cupon').value = ''; $('acepta').checked = false;
    $('nPedido').textContent = `Pedido #${pedido.id + 1000} recibido`;
    $('tPedido').textContent = pedido.payment === 'Transferencia' ? `Transfiere ${clp(pedido.total)} para que podamos prepararlo.` : `Pagas ${clp(pedido.total)} cuando lo recibas. Te contactaremos para confirmar la entrega.`;
    $('banco').textContent = datosTransferencia; $('banco').hidden = !datosTransferencia;
    $('wa').hidden = !T.config.whatsapp;
    $('wa').href = `https://wa.me/${T.config.whatsapp}?text=${encodeURIComponent(`Hola, hice el pedido #${pedido.id + 1000} en ${T.config.nombre}.`)}`;
    pinta(); $('items').innerHTML = ''; $('listo').hidden = false;
    T = await api('tienda'); grilla(); portada();
  } catch (x) { $('error').textContent = x.message; pinta(); }
  $('comprar').textContent = 'Confirmar pedido';
};

(async () => {
  try {
    const [t, s] = await Promise.all([api('tienda'), api('yo')]);
    T = t; yo = s.usuario; ultimo = s.ultimo;
  } catch (e) { $('grilla').textContent = e.message; return; }
  const c = T.config, r = document.documentElement.style;
  r.setProperty('--onluc', claro(c.colorPrincipal) ? '#0e1a3a' : '#fff'); r.setProperty('--onred', claro(c.colorBoton) ? '#0e1a3a' : '#fff');
  r.setProperty('--luc', c.colorPrincipal); r.setProperty('--plum', c.colorOscuro); r.setProperty('--red', c.colorBoton);
  document.title = c.nombre; document.querySelectorAll('[data-nombre]').forEach(e => e.textContent = c.nombre);
  $('titulo').textContent = c.titulo; $('bajada').textContent = c.texto;
  const an = c.abierta ? c.anuncio : 'Por ahora no estamos recibiendo pedidos.'; $('anuncio').textContent = an; $('anuncio').hidden = !an;
  $('tPago').textContent = c.contraEntrega ? 'Pagas cuando lo recibes' : 'Comprar es simple';
  if (!c.contraEntrega) $('pPago').textContent = 'Pagas por transferencia y sigues el despacho con tu número de pedido.';
  $('vendedor').textContent = [c.razonSocial, c.rut && 'RUT ' + c.rut, c.direccion, c.correo, c.horario].filter(Boolean).join('\n');
  let visto = false; try { visto = localStorage.getItem('aviso-cookies') === '1'; } catch { }
  $('tCookies').textContent = c.avisoCookies; $('cookies').hidden = visto || !c.mostrarAviso || !c.avisoCookies;
  $('plazo').textContent = c.plazo ? `Entrega en ${c.plazo} desde que confirmamos el pedido.` : ''; $('plazo').hidden = !c.plazo;
  $('wsp').hidden = !c.whatsapp; $('wsp').href = 'https://wa.me/' + c.whatsapp;
  $('cuentaTxt').textContent = yo ? 'Mi cuenta' : 'Entrar';
  $('region').insertAdjacentHTML('beforeend', T.regiones.map(x => `<option>${esc(x.region)}</option>`).join(''));
  $('nombre').value = ultimo?.name || yo?.name || '';
  if (ultimo) { $('fono').value = ultimo.phone; $('region').value = ultimo.region; $('comuna').value = ultimo.comuna; $('direccion').value = ultimo.address; }
  if (T.regiones.length) { const p = T.regiones.map(x => x.price); $('txtEnvio').textContent = `Entre ${clp(Math.min(...p))} y ${clp(Math.max(...p))} según tu región. Verás el valor exacto antes de comprar.` + (c.gratisDesde ? ` Es gratis en compras desde ${clp(c.gratisDesde)}.` : ''); }
  try { const g = JSON.parse(localStorage.getItem(CLAVE) || '{}'); for (const k in g) { const p = prod(k), n = Math.min(20, p?.stock || 0, g[k] | 0); if (n > 0) carro[k] = n; } } catch { }
  filtros(); grilla(); portada(); pagos(); pinta();
  if (location.hash === '#ingreso-fallido') { avisa('No se completó el ingreso con Google. Intenta de nuevo.'); history.replaceState(null, '', '/'); }
})();
