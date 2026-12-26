import { formato } from '/legal.js';
const $ = i => document.getElementById(i), V = $('vista'), D = $('d');
const clp = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+$)/g, '.');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const fecha = ms => new Date(ms).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });
const ESTADO = { nuevo: 'Nuevo', confirmado: 'Confirmado', proveedor: 'Pedido al proveedor', enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado', devuelto: 'Devuelto' };
const SECC = { resumen: 'Resumen', pedidos: 'Pedidos', productos: 'Productos', envios: 'Envíos', cupones: 'Cupones', clientes: 'Clientes', resenas: 'Opiniones', equipo: 'Equipo', config: 'Tienda', legales: 'Legales', registro: 'Actividad' };
let yo, dias = 30, reloj, F = { estado: '', q: '' }, turno = 0;

async function api(ruta, method = 'GET', body) {
  const crudo = body instanceof Blob;
  const r = await fetch('/api/' + ruta, { method, headers: body && !crudo ? { 'content-type': 'application/json' } : {}, body: body && !crudo ? JSON.stringify(body) : body });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No pudimos conectar con el servidor.');
  return d;
}
function avisa(t) { const a = $('aviso'); (D.open ? D : document.body).append(a); a.textContent = t; a.hidden = false; clearTimeout(reloj); reloj = setTimeout(() => a.hidden = true, 3000); }
D.addEventListener('close', () => document.body.append($('aviso')));
const abre = h => { document.body.append($('aviso')); D.innerHTML = h; D.showModal(); };
const lee = f => Object.fromEntries([...f.elements].filter(e => e.name).map(e => [e.name, e.type === 'checkbox' ? e.checked : e.type === 'number' ? Number(e.value || 0) : e.value]));
const campo = (n, t, v = '', x = '') => `<label>${t}<input name="${n}" value="${esc(v)}" ${x}></label>`;
const num = (n, t, v = 0, x = '') => campo(n, t, v, `type="number" min="0" step="1" ${x}`);
const ck = (n, t, v) => `<label class="ck"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}>${t}</label>`;
const tope = (t, a = '') => `<div class="top"><h1>${t}</h1><div class="acc">${a}</div></div>`;
const tabla = (c, f, vacio) => f.length ? `<div class="scroll"><table><thead><tr>${c.map(x => `<th class="${x[0] === '>' ? 'n' : ''}">${x.replace('>', '')}</th>`).join('')}</tr></thead><tbody>${f.join('')}</tbody></table></div>` : `<p class="soft">${vacio}</p>`;
// Guarda un formulario, muestra el error en el mismo formulario y refresca la sección.
const guarda = (f, fn, ok = 'Guardado') => f.onsubmit = async e => {
  e.preventDefault(); const b = f.querySelector('[type=submit]'), er = f.querySelector('.err'); b.disabled = true; if (er) er.textContent = '';
  try { await fn(lee(f)); if (D.open) D.close(); await muestra(); avisa(ok); } catch (x) { if (er) er.textContent = x.message; else avisa(x.message); }
  b.disabled = false;
};
const barras = l => { const m = Math.max(1, ...l.map(x => x.v)); return l.map(x => `<div class="r"><div><span>${esc(x.name)}</span><strong>${x.t}</strong></div><i style="width:${x.v / m * 100}%"></i></div>`).join('') || '<p class="soft">Sin datos en este período.</p>'; };

const P = {
  async resumen() {
    const r = await api('admin/resumen?dias=' + dias), a = r.actual, b = r.anterior, m = Math.max(1, ...r.serie.map(x => x.v));
    const dif = (x, y) => `<span class="dif">${y > 0 ? `${x >= y ? '+' : '−'}${Math.abs(Math.round((x - y) / y * 100))}% vs. período anterior` : 'Sin período anterior'}</span>`;
    const corto = d => d.slice(8) + '/' + d.slice(5, 7), tk = x => x.pedidos ? x.ventas / x.pedidos : 0;
    return [tope('Resumen', [7, 30, 90].map(n => `<button class="b s" type="button" data-dias="${n}" aria-pressed="${n === dias}">${n} días</button>`).join('')) +
      `<div class="nums"><div>Ventas<p class="num">${clp(a.ventas)}</p>${dif(a.ventas, b.ventas)}</div><div>Ganancia estimada<p class="num">${clp(a.ganancia)}</p><span class="dif">Sin publicidad ni comisiones</span></div><div>Pedidos<p class="num">${a.pedidos}</p>${dif(a.pedidos, b.pedidos)}</div><div>Compra promedio<p class="num">${clp(tk(a))}</p>${dif(tk(a), tk(b))}</div></div>
      <h2>Ventas por día</h2><div class="barras" role="img" aria-label="Ventas por día, máximo ${clp(m)}">${r.serie.map(x => `<i style="height:${x.v / m * 100}%" title="${corto(x.day)}: ${clp(x.v)}, ${x.n} pedidos"></i>`).join('')}</div><div class="eje"><span>${corto(r.serie[0].day)}</span><span>Mejor día: ${clp(a.ventas ? m : 0)}</span><span>${corto(r.serie.at(-1).day)}</span></div>
      <div class="cols"><section><h2>Productos más vendidos</h2>${barras(r.productos.map(x => ({ ...x, t: `${x.n} u., ${clp(x.v)}` })))}</section><section><h2>Ventas por región</h2>${barras(r.regiones.map(x => ({ ...x, t: clp(x.v) })))}</section>
      <section><h2>Estado de los pedidos</h2>${barras(Object.keys(ESTADO).map(k => ({ name: ESTADO[k], v: r.estados.find(e => e.status === k)?.n || 0 })).filter(x => x.v).map(x => ({ ...x, t: x.v })))}</section><section><h2>Poco stock</h2>${r.stock.map(x => `<div class="r"><div><span>${esc(x.name)}</span><strong>${x.stock ? `Quedan ${x.stock}` : 'Agotado'}</strong></div></div>`).join('') || '<p class="soft">Todo con stock suficiente.</p>'}</section></div>`,
    () => { insignia(r.nuevos); V.querySelectorAll('[data-dias]').forEach(x => x.onclick = () => { dias = +x.dataset.dias; muestra(); }); }];
  },

  async pedidos() {
    const trae = n => api('admin/pedidos', 'POST', { estado: F.estado, q: F.q, desde: n });
    const r = await trae(0); let l = r.pedidos;
    const filas = x => x.map(o => `<tr><td><strong>#${o.id + 1000}</strong><br><span class="soft">${fecha(o.created_at)}</span></td><td>${esc(o.name)}<br><span class="soft">${esc(o.comuna)}, ${esc(o.region)}</span></td><td><span class="e ${o.status}">${ESTADO[o.status]}</span></td><td>${esc(o.payment)}<br><span class="soft">${o.paid ? 'Pagado' : 'Sin pagar'}</span></td><td class="n"><strong>${clp(o.total)}</strong></td><td class="n"><button class="b s" type="button" data-id="${o.id}">Gestionar</button></td></tr>`);
    return [tope('Pedidos', yo.rol === 'operador' ? '' : '<a class="b s" href="/api/admin/exportar">Exportar a Excel (CSV)</a>') +
      `<form id="fil" class="acc" style="margin-bottom:18px"><input id="q" style="width:min(100%,300px)" placeholder="Número, nombre, celular o correo" aria-label="Buscar pedidos" value="${esc(F.q)}"><select id="est" aria-label="Filtrar por estado" style="width:220px"><option value="">Todos los estados</option>${Object.entries(ESTADO).map(([k, t]) => `<option value="${k}" ${k === F.estado ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="b" type="submit">Buscar</button></form>` +
      tabla(['Pedido', 'Cliente', 'Estado', 'Pago', '>Total', '>'], filas(l), F.q || F.estado ? 'Ningún pedido coincide.' : 'Cuando alguien compre, su pedido aparecerá aquí.') + (r.mas ? '<p style="margin-top:16px"><button class="b s" id="mas" type="button">Ver más</button></p>' : ''),
    () => {
      const busca = e => { e?.preventDefault(); F = { estado: $('est').value, q: $('q').value.trim() }; muestra(); };
      $('fil').onsubmit = busca; $('est').onchange = () => busca();
      if (V.querySelector('tbody')) V.querySelector('tbody').onclick = e => { const b = e.target.closest('[data-id]'); if (b) pedido(l.find(o => o.id === +b.dataset.id)); };
      if ($('mas')) $('mas').onclick = async () => { try { const x = await trae(l.length); l = l.concat(x.pedidos); V.querySelector('tbody').insertAdjacentHTML('beforeend', filas(x.pedidos).join('')); $('mas').hidden = !x.mas; } catch (e) { avisa(e.message); } };
    }];
  },

  async productos() {
    const { productos: l } = await api('admin/productos');
    return [tope('Productos', '<button class="b" id="nuevo" type="button">Nuevo producto</button>') +
      tabla(['', 'Producto', '>Precio', '>Costo', '>Margen', '>Stock', '>'], l.map(p => `<tr><td>${p.image ? `<img class="mini" src="${esc(p.image)}" alt="">` : `<span class="mini" style="background:${esc(p.color)}"></span>`}</td><td><strong>${esc(p.name)}</strong><br><span class="soft">${esc(p.category)}${p.supplier ? ', ' + esc(p.supplier) : ''}${p.active ? '' : ', oculto'}</span></td><td class="n">${clp(p.price)}</td><td class="n">${clp(p.cost)}</td><td class="n">${Math.round((p.price - p.cost) / p.price * 100)}%</td><td class="n">${p.stock}</td><td class="n"><button class="b s" type="button" data-id="${p.id}">Editar</button></td></tr>`), 'Aún no tienes productos. Crea el primero.'),
    () => { $('nuevo').onclick = () => producto({ color: '#f3f2f0', active: 1, price: '', cost: 0, stock: 0, position: l.length + 1 }, l); V.querySelectorAll('[data-id]').forEach(b => b.onclick = () => producto(l.find(p => p.id === +b.dataset.id), l)); }];
  },

  async envios() {
    const { regiones: l } = await api('admin/envios');
    return [tope('Envíos') + `<form id="f"><p class="soft" style="margin-bottom:14px">El precio es lo que paga el cliente. El envío gratis se configura en Tienda.</p>` + tabla(['Región', 'Precio', 'Hacemos envíos', 'Contra entrega'], l.map((x, i) => `<tr><td>${esc(x.region)}</td><td><input type="number" min="0" name="p${i}" value="${x.price}" style="width:120px" aria-label="Precio a ${esc(x.region)}"></td><td><input type="checkbox" name="a${i}" ${x.active ? 'checked' : ''} aria-label="Enviar a ${esc(x.region)}"></td><td><input type="checkbox" name="c${i}" ${x.cod ? 'checked' : ''} aria-label="Contra entrega en ${esc(x.region)}"></td></tr>`), '') + '<p class="err" role="alert"></p><button class="b" type="submit" style="margin-top:16px">Guardar envíos</button></form>',
    () => guarda($('f'), v => api('admin/envios', 'PUT', { regiones: l.map((x, i) => ({ region: x.region, price: v['p' + i], active: v['a' + i], cod: v['c' + i] })) }))];
  },

  async cupones() {
    const { cupones: l } = await api('admin/cupones');
    return [tope('Cupones') + `<form id="f"><div class="g">${campo('code', 'Código', '', 'required maxlength="30" placeholder="VERANO10"')}<label>Tipo<select name="type"><option value="porcentaje">Porcentaje</option><option value="monto">Monto fijo</option></select></label>${num('value', 'Descuento', '', 'required')}${num('min', 'Compra mínima')}${num('max_uses', 'Máximo de usos (0 = sin límite)')}${campo('expires', 'Vence (opcional)', '', 'type="date"')}</div><p class="err" role="alert"></p><button class="b" type="submit">Crear cupón</button></form><div style="height:32px"></div>` +
      tabla(['Código', 'Descuento', 'Usos', 'Vence', '>'], l.map(c => `<tr><td><strong>${esc(c.code)}</strong></td><td>${c.type === 'monto' ? clp(c.value) : c.value + '%'}${c.min ? `, desde ${clp(c.min)}` : ''}</td><td>${c.uses}${c.max_uses ? ' de ' + c.max_uses : ''}</td><td>${esc(c.expires.split('-').reverse().join('/')) || 'Nunca'}</td><td class="n"><button class="b s" type="button" data-c="${esc(c.code)}" data-a="${c.active}">${c.active ? 'Pausar' : 'Activar'}</button></td></tr>`), 'Aún no tienes cupones.'),
    () => { guarda($('f'), v => api('admin/cupones', 'POST', v), 'Cupón creado'); V.querySelectorAll('[data-c]').forEach(b => b.onclick = async () => { try { await api('admin/cupones/' + encodeURIComponent(b.dataset.c), 'PUT', { active: b.dataset.a !== '1' }); muestra(); } catch (e) { avisa(e.message); } }); }];
  },

  async clientes() {
    const { clientes: l } = await api('admin/clientes');
    return [tope('Clientes') + tabla(['Cliente', 'Celular', '>Pedidos', '>Devueltos', '>Total comprado'], l.map(c => `<tr><td><strong>${esc(c.name || c.email)}</strong><br><span class="soft">${esc(c.email)}</span></td><td>${c.phone ? '+56 ' + esc(c.phone) : ''}</td><td class="n">${c.pedidos}</td><td class="n">${c.devueltos || 0}</td><td class="n">${clp(c.total)}</td></tr>`), 'Aún no hay cuentas creadas.')];
  },

  async resenas() {
    const { resenas: l } = await api('admin/resenas');
    return [tope('Opiniones') + '<p class="soft" style="max-width:65ch;margin-bottom:18px">Solo opina quien compró y recibió el producto. Oculta únicamente las que tengan insultos o datos personales: borrar las malas engaña a tus clientes.</p>' + tabla(['Cliente', 'Producto', 'Opinión', '>'], l.map(x => `<tr><td><strong>${esc(x.name)}</strong><br><span class="soft">${esc(x.comuna)}</span></td><td>${esc(x.product)}</td><td>${x.stars} de 5<br>${esc(x.text)}</td><td class="n"><button class="b s" type="button" data-r="${x.id}" data-v="${x.visible}">${x.visible ? 'Ocultar' : 'Mostrar'}</button></td></tr>`), 'Aún no hay opiniones. Aparecerán cuando tus clientes reciban sus pedidos.'),
    () => V.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { try { await api('admin/resenas/' + b.dataset.r, 'PUT', { visible: b.dataset.v !== '1' }); muestra(); } catch (e) { avisa(e.message); } })];
  },

  async equipo() {
    const { dueno, equipo: l } = await api('admin/equipo');
    return [tope('Equipo') + `<p class="soft" style="max-width:65ch;margin-bottom:18px">Agrega el correo de Google de cada persona. <strong>Admin</strong> ve ventas y edita la tienda. <strong>Operador</strong> solo gestiona pedidos y no ve costos. Solo tú puedes cambiar permisos.</p><form id="f"><div class="g">${campo('email', 'Correo de Google', '', 'type="email" required')}<label>Permiso<select name="role"><option value="operador">Operador</option><option value="admin">Admin</option></select></label></div><p class="err" role="alert"></p><button class="b" type="submit">Dar acceso</button></form><div style="height:32px"></div>` +
      tabla(['Persona', 'Permiso', '>'], [`<tr><td><strong>${esc(dueno)}</strong></td><td>Dueño</td><td></td></tr>`, ...l.map(x => `<tr><td><strong>${esc(x.email)}</strong><br><span class="soft">${esc(x.name || 'Aún no ha entrado')}</span></td><td>${x.role === 'admin' ? 'Admin' : 'Operador'}</td><td class="n"><button class="b s" type="button" data-e="${esc(x.email)}">Quitar acceso</button></td></tr>`)]),
    () => { guarda($('f'), v => api('admin/equipo', 'POST', v), 'Acceso actualizado'); V.querySelectorAll('[data-e]').forEach(b => b.onclick = async () => { if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Confirmar'; return; } try { await api('admin/equipo/' + encodeURIComponent(b.dataset.e), 'DELETE'); await muestra(); avisa('Acceso quitado'); } catch (e) { avisa(e.message); } }); }];
  },

  async config() {
    const { config: c } = await api('admin/config');
    return [tope('Tienda') + `<form id="f"><h2>Textos</h2><div class="g">${campo('nombre', 'Nombre de la tienda', c.nombre, 'required maxlength="60"')}${campo('whatsapp', 'WhatsApp (ej. 56912345678)', c.whatsapp)}<label class="todo">Título principal<input name="titulo" value="${esc(c.titulo)}" required maxlength="120"></label><label class="todo">Texto de portada<textarea name="texto" maxlength="300">${esc(c.texto)}</textarea></label><label class="todo">Anuncio superior (vacío = oculto)<input name="anuncio" value="${esc(c.anuncio)}" maxlength="160"></label></div>
      <h2>Colores</h2><div class="g">${campo('colorPrincipal', 'Principal', c.colorPrincipal, 'type="color"')}${campo('colorOscuro', 'Oscuro', c.colorOscuro, 'type="color"')}${campo('colorBoton', 'Botones', c.colorBoton, 'type="color"')}</div>
      <h2>Datos del vendedor</h2><p class="soft">Se muestran al pie de la tienda y en las políticas. Mostrar quién vende es de lo que más confianza da.</p><div class="g">${campo('razonSocial', 'Nombre o razón social', c.razonSocial)}${campo('rut', 'RUT', c.rut)}${campo('correo', 'Correo de contacto', c.correo, 'type="email"')}${campo('horario', 'Horario de atención', c.horario)}${campo('representante', 'Representante legal (si es empresa)', c.representante)}${campo('plazo', 'Plazo de entrega (ej. 3 a 7 días hábiles)', c.plazo)}<label class="todo">Dirección comercial<input name="direccion" value="${esc(c.direccion)}" maxlength="200"></label></div>
      <h2>Aviso de cookies</h2><div class="g"><label class="todo">Texto del aviso<textarea name="avisoCookies" maxlength="300">${esc(c.avisoCookies)}</textarea></label>${ck('mostrarAviso', 'Mostrar el aviso', c.mostrarAviso)}</div><p class="soft">La tienda solo usa cookies necesarias. Si algún día agregas el píxel de Meta, TikTok o Google Analytics, primero hay que pedir permiso al visitante.</p>
      <h2 style="margin-top:22px">Ventas y pagos</h2><div class="g">${num('gratisDesde', 'Envío gratis desde (0 = nunca)', c.gratisDesde)}<div>${ck('contraEntrega', 'Contra entrega', c.contraEntrega)}${ck('transferencia', 'Transferencia', c.transferencia)}${ck('abierta', 'Recibir pedidos', c.abierta)}</div><label class="todo">Datos para transferir (solo los ve quien compra con transferencia)<textarea name="datosTransferencia" maxlength="600">${esc(c.datosTransferencia)}</textarea></label></div><p class="err" role="alert"></p><button class="b" type="submit">Guardar cambios</button></form>`,
    () => guarda($('f'), v => api('admin/config', 'PUT', v))];
  },

  async legales() {
    const { documentos: l, valores: v, nombres: n, faltan } = await api('admin/legales');
    return [tope('Legales') + (faltan.length ? `<div class="caja"><strong>Faltan datos para vender</strong><p>Completa en Tienda: ${faltan.map(k => n[k]).join(', ')}. Mientras falten, esas líneas no aparecen en los textos.</p><a class="b s" href="#config" style="margin-top:12px">Completar datos</a></div>` : '') +
      `<p class="soft" style="max-width:65ch;margin-bottom:18px">Estos textos son un punto de partida, no asesoría legal. Cada cambio guarda una versión nueva y cada pedido registra la que aceptó el cliente. El aviso de cookies se edita en Tienda.</p>` +
      tabla(['Documento', '>'], l.map(d => `<tr><td><strong>${esc(d.titulo)}</strong><br><span class="soft">${d.version ? 'Versión ' + d.version : 'Texto inicial'}, ${new Date(d.fecha).toLocaleDateString('es-CL')}</span></td><td class="n"><a class="b s" href="/politicas#${d.id}" target="_blank" rel="noopener">Ver</a> <button class="b s" type="button" data-l="${d.id}">Editar</button></td></tr>`), ''),
    () => V.querySelectorAll('[data-l]').forEach(b => b.onclick = () => legal(l.find(d => d.id === b.dataset.l), v, n))];
  },

  async registro() {
    const { registro: l } = await api('admin/registro');
    return [tope('Actividad') + tabla(['Fecha', 'Quién', 'Qué hizo'], l.map(x => `<tr><td>${fecha(x.created_at)}</td><td>${esc(x.email)}</td><td>${esc(x.action)}</td></tr>`), 'Aquí verás los cambios que haga tu equipo.')];
  }
};

function pedido(o) {
  const ad = yo.rol !== 'operador', cerrado = ['cancelado', 'devuelto'].includes(o.status);
  const datos = [`Nombre: ${o.name}`, `Celular: ${o.phone}`, `Dirección: ${o.address}`, `Comuna: ${o.comuna}`, `Región: ${o.region}`, o.notes && `Referencias: ${o.notes}`, `Productos: ${o.items.map(i => `${i.qty} x ${i.name}`).join(', ')}`, o.payment === 'Contra entrega' ? `Cobrar al entregar: ${clp(o.total)}` : 'Pago por transferencia: no cobrar al entregar'].filter(Boolean).join('\n');
  const msj = `Hola ${o.name.split(' ')[0]}, te escribimos por tu pedido #${o.id + 1000}: ${o.items.map(i => `${i.qty} x ${i.name}`).join(', ')}. Total: ${clp(o.total)}. ¿Confirmas la entrega en ${o.address}, ${o.comuna}?`;
  const u = location.origin + '/politicas', conf = `Hola ${o.name.split(' ')[0]}, esta es la confirmación escrita de tu compra.\n\nPedido #${o.id + 1000}, ${fecha(o.created_at)}\n${o.items.map(i => `${i.qty} x ${i.name}: ${clp(i.price * i.qty)}`).join('\n')}${o.discount ? `\nDescuento: -${clp(o.discount)}` : ''}\nEnvío: ${clp(o.shipping)}\nTotal: ${clp(o.total)}\nPago: ${o.payment.toLowerCase()}\nEntrega: ${o.address}, ${o.comuna}, ${o.region}\n\nTienes 10 días desde que lo recibes para arrepentirte y 6 meses de garantía legal si sale con fallas.\nCondiciones: ${u}#terminos\nCambios y garantía: ${u}#cambios`;
  abre(`<div class="top"><h1>Pedido #${o.id + 1000}</h1><button class="b s" type="button" id="x">Cerrar</button></div>
    <div class="caja" style="white-space:pre-line;overflow-wrap:anywhere">${esc(datos)}</div><div class="acc"><button class="b s" type="button" id="cp">Copiar para Dropi</button><a class="b s" target="_blank" rel="noopener" href="https://wa.me/56${esc(o.phone)}?text=${encodeURIComponent(msj)}">Confirmar por WhatsApp</a><a class="b s" target="_blank" rel="noopener" href="https://wa.me/56${esc(o.phone)}?text=${encodeURIComponent(conf)}">Enviar comprobante</a></div><p class="soft" style="margin-top:8px">Envía siempre el comprobante: sin confirmación escrita, el plazo para arrepentirse sube de 10 a 90 días.</p>
    <div class="caja">${o.items.map(i => `${i.qty} x ${esc(i.name)}: ${clp(i.price * i.qty)}`).join('<br>')}<br>${o.discount ? `Descuento ${esc(o.coupon)}: −${clp(o.discount)}<br>` : ''}Envío: ${clp(o.shipping)}<br><strong>Total: ${clp(o.total)}</strong>${ad ? `<br><span class="soft">Ganancia estimada: ${clp(o.total - o.cost - o.ship_cost)}</span>` : ''}<br><span class="soft">${esc(o.email)}</span></div>
    <form id="fp"><div class="g"><label>Estado<select name="status" ${cerrado ? 'disabled' : ''}>${Object.entries(ESTADO).map(([k, t]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${campo('dropi_order', 'N.º de orden en Dropi', o.dropi_order)}${campo('courier', 'Courier', o.courier, 'list="cs"')}<datalist id="cs"><option>Starken<option>Chilexpress<option>Blue Express<option>Correos de Chile</datalist>${campo('tracking', 'N.º de seguimiento', o.tracking)}${ad ? num('ship_cost', 'Costo real del envío', o.ship_cost) : ''}${ck('paid', 'Pago recibido', o.paid)}<label class="todo">Nota interna<textarea name="internal_note" maxlength="1000">${esc(o.internal_note)}</textarea></label></div><p class="soft">Al cancelar, el stock vuelve al catálogo y el pedido no se puede reabrir.</p><p class="err" role="alert"></p><button class="b" type="submit" style="margin-top:12px">Guardar pedido</button></form>`);
  $('x').onclick = () => D.close();
  $('cp').onclick = async () => { try { await navigator.clipboard.writeText(datos); avisa('Datos copiados'); } catch { avisa('No se pudo copiar. Selecciona el texto.'); } };
  guarda($('fp'), v => api('admin/pedidos/' + o.id, 'PUT', v), 'Pedido actualizado');
}

function legal(d, v, n) {
  abre(`<div class="top"><h1>${esc(d.titulo)}</h1><button class="b s" type="button" id="x">Cerrar</button></div><form id="fp"><label>Título<input name="titulo" value="${esc(d.titulo)}" required maxlength="100"></label>
    <div class="acc" style="margin:14px 0"><button class="b s" type="button" id="vEd" aria-pressed="true">Escribir</button><button class="b s" type="button" id="vVi" aria-pressed="false">Vista previa</button></div>
    <div id="ed"><textarea name="texto" id="lt" aria-label="Texto" style="min-height:46vh" maxlength="30000">${esc(d.texto)}</textarea><p class="soft">Usa ## para títulos, - para listas y **texto** para negrita.</p>
    <p style="margin:12px 0 6px"><strong>Datos automáticos</strong></p><div class="acc">${Object.keys(n).map(k => `<button class="b s" type="button" data-v="${k}" style="min-height:40px;padding:0 12px;font-weight:500">${esc(n[k])}${v[k] ? '' : ' (vacío)'}</button>`).join('')}</div></div>
    <div id="vi" class="caja" hidden></div><p class="err" role="alert"></p><div class="acc" style="margin-top:14px"><button class="b" type="submit">Publicar versión</button><button class="b s" type="button" id="orig">Cargar texto original</button></div></form>`);
  const t = $('lt'), ve = x => { $('ed').hidden = x; $('vi').hidden = !x; $('vEd').setAttribute('aria-pressed', !x); $('vVi').setAttribute('aria-pressed', x); };
  $('x').onclick = () => D.close(); $('vEd').onclick = () => ve(false);
  $('vVi').onclick = () => { $('vi').innerHTML = formato(t.value.split('\n').filter(l => ![...l.matchAll(/\{\{(\w+)\}\}/g)].some(m => !v[m[1]])).map(l => l.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k])).join('\n')); ve(true); };
  $('orig').onclick = () => { t.value = d.base; ve(false); avisa('Texto original cargado. Falta publicarlo.'); };
  D.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { t.setRangeText(`{{${b.dataset.v}}}`, t.selectionStart, t.selectionEnd, 'end'); t.focus(); });
  guarda($('fp'), x => api('admin/legales/' + d.id, 'PUT', x), 'Nueva versión publicada');
}

function producto(p, l) {
  let img = p.image || '';
  abre(`<div class="top"><h1>${p.id ? 'Editar producto' : 'Nuevo producto'}</h1><button class="b s" type="button" id="x">Cerrar</button></div><form id="fp"><div class="g"><label class="todo">Nombre<input name="name" value="${esc(p.name)}" required maxlength="120"></label><label class="todo">Descripción<textarea name="description" maxlength="2000">${esc(p.description)}</textarea></label>${campo('category', 'Categoría', p.category, 'required list="cats"')}<datalist id="cats">${[...new Set(l.map(x => x.category))].map(c => `<option>${esc(c)}`).join('')}</datalist>${num('stock', 'Stock', p.stock)}${num('price', 'Precio de venta', p.price, 'required')}${num('compare_price', 'Precio anterior (opcional)', p.compare_price || 0)}${num('cost', 'Costo del proveedor', p.cost)}${campo('supplier', 'Proveedor', p.supplier)}${campo('dropi_id', 'ID en Dropi', p.dropi_id)}${num('position', 'Posición en la tienda', p.position)}${campo('color', 'Color de fondo', p.color, 'type="color"')}<label class="todo">Foto<input id="foto" type="file" accept="image/jpeg,image/png,image/webp"></label><img class="mini" id="pre" alt="Foto actual" ${img ? `src="${esc(img)}"` : 'hidden'} style="width:120px;height:120px">${ck('active', 'Visible en la tienda', p.active)}</div><p class="soft">Usa el precio anterior solo si de verdad vendiste a ese precio. Un descuento inventado es publicidad engañosa.</p><p id="mar" style="margin-bottom:10px"></p><p class="err" role="alert"></p><button class="b" type="submit">Guardar producto</button></form>`);
  const f = $('fp'), mar = () => { const v = lee(f); $('mar').textContent = v.price ? `Te quedan ${clp(v.price - v.cost)} por unidad (${Math.round((v.price - v.cost) / v.price * 100)}%), antes de envío y publicidad.` : ''; };
  f.oninput = mar; mar(); $('x').onclick = () => D.close();
  $('foto').onchange = async e => {
    const a = e.target.files[0]; if (!a) return; const b = f.querySelector('[type=submit]'); b.disabled = true;
    try { // se achica en el navegador para que la tienda cargue rápido
      const m = await createImageBitmap(a), k = Math.min(1, 1000 / Math.max(m.width, m.height)), c = document.createElement('canvas');
      c.width = Math.round(m.width * k); c.height = Math.round(m.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(m, 0, 0, c.width, c.height);
      img = (await api('admin/img', 'POST', await new Promise(r => c.toBlob(r, 'image/jpeg', .82)))).url;
      $('pre').src = img; $('pre').hidden = false;
    } catch (x) { f.querySelector('.err').textContent = x.message || 'No pudimos leer esa foto.'; }
    b.disabled = false;
  };
  guarda(f, v => api('admin/productos' + (p.id ? '/' + p.id : ''), p.id ? 'PUT' : 'POST', { ...v, image: img }), 'Producto guardado');
}

const permitidas = () => Object.keys(SECC).filter(k => yo.rol === 'dueno' || (yo.rol === 'admin' ? k !== 'equipo' : k === 'pedidos'));
function insignia(n) { const e = $('nuevos'); if (e) { e.textContent = n; e.hidden = !n; } }
async function muestra() {
  const ok = permitidas(), s = ok.includes(location.hash.slice(1)) ? location.hash.slice(1) : ok[0], n = ++turno;
  $('menu').innerHTML ||= ok.map(k => `<a href="#${k}">${SECC[k]}${k === 'pedidos' ? '<span id="nuevos" hidden></span>' : ''}</a>`).join('');
  $('menu').querySelectorAll('a').forEach(a => a.hash.slice(1) === s ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  try { const [h, fn] = await P[s](); if (n !== turno) return; V.innerHTML = h; fn?.(); } catch (e) { if (n === turno) V.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
$('salir').onclick = async () => { try { await api('salir', 'POST', {}); location.href = '/'; } catch (e) { avisa(e.message); } };
addEventListener('hashchange', muestra);
try {
  yo = (await api('yo')).usuario;
  if (!yo || yo.vencido) V.innerHTML = '<h1>Entra al panel</h1><p style="margin:12px 0 20px">Usa la cuenta de Google que tiene permiso. Por seguridad, el acceso dura 24 horas.</p><a class="b" href="/auth/google?volver=/admin">Continuar con Google</a>';
  else if (!yo.rol) V.innerHTML = `<h1>Sin acceso</h1><p style="margin-top:12px">${esc(yo.email)} no tiene permiso para entrar. Pídeselo al dueño de la tienda.</p>`;
  else { await muestra(); if (yo.rol !== 'operador' && location.hash.slice(1) && location.hash !== '#resumen') api('admin/resumen?dias=7').then(r => insignia(r.nuevos)).catch(() => { }); }
} catch (e) { V.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
