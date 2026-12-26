import esquema from '../schema.sql';
import confianza from '../migraciones/2-confianza.sql';
import legales from '../migraciones/3-legales.sql';
import { FECHA, LEGALES, OBLIGATORIAS, VARIABLES } from './legales.js';

// Cambios de base de datos, en orden. Para modificarla, agrega un texto SQL al final: nunca edites uno ya publicado.
const MIGRACIONES = [esquema, confianza, legales];
let lista;
async function prepara(env) {
  const version = () => env.DB.prepare("SELECT value FROM settings WHERE key='version'").first().then(r => +(r?.value || 0), () => 0);
  for (let i = await version(); i < MIGRACIONES.length; i++) {
    try {
      await env.DB.batch([
        ...MIGRACIONES[i].split(/;\s*\n/).map(q => q.trim()).filter(Boolean).map(q => env.DB.prepare(q)),
        env.DB.prepare("INSERT INTO settings VALUES('version',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(String(i + 1))]);
    } catch (e) { if (await version() <= i) throw e; } // otra solicitud ya la aplicó
  }
}

const ESTADOS = ['nuevo', 'confirmado', 'proveedor', 'enviado', 'entregado', 'cancelado', 'devuelto'];
const PAGOS = ['Contra entrega', 'Transferencia'];
const DIAS_SESION = 30, HORAS_PANEL = 24; // el equipo vuelve a entrar cada día
const CONFIG = {
  nombre: 'Lúcuma', titulo: 'Todo para tu casa, y pagas al recibir',
  texto: 'Elige tus productos, confirma tu dirección y sigue el pedido hasta tu puerta.',
  anuncio: '', whatsapp: '', gratisDesde: 45000, contraEntrega: true, transferencia: true, datosTransferencia: '',
  colorPrincipal: '#1f4bd8', colorOscuro: '#0e1a3a', colorBoton: '#1f4bd8', abierta: true,
  razonSocial: '', rut: '', direccion: '', correo: '', horario: '', representante: '', plazo: '',
  avisoCookies: 'Usamos solo las cookies necesarias para que la tienda funcione.', mostrarAviso: true
};

class Fallo extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const falla = (code, msg) => { throw new Fallo(code, msg); };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
// Una sola línea y sin caracteres invisibles: evita que un cliente falsifique líneas en los datos de despacho.
const texto = (v, max, min = 0, campo = 'dato', lineas = false) => {
  const s = typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').replace(/[\t\n]+/g, x => lineas ? x : ' ').trim() : '';
  if (s.length < min || s.length > max) falla(400, `Revisa el campo ${campo}.`);
  return s;
};
const entero = (v, min, max, campo) => { if (!Number.isInteger(v) || v < min || v > max) falla(400, `Revisa el campo ${campo}.`); return v; };
const dia = (ms = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(ms);
const restaDias = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const azar = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const sha = async s => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const cookies = req => Object.fromEntries((req.headers.get('cookie') || '').split(/; */).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const nombreCookie = (url, n) => (url.protocol === 'https:' ? '__Host-' : '') + n; // atada a este sitio exacto
const cookie = (url, n, v, seg) => `${nombreCookie(url, n)}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seg}${url.protocol === 'https:' ? '; Secure' : ''}`;
const correo = v => { const e = texto(v, 200, 5, 'correo').toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) falla(400, 'Escribe un correo válido.'); return e; };
// Lee el cuerpo por partes y corta al pasar el límite, aunque no declare su tamaño.
async function bytes(req, max) {
  if (+req.headers.get('content-length') > max) falla(413, 'La solicitud es muy pesada.');
  const partes = []; let n = 0;
  if (req.body) for await (const p of req.body) { n += p.byteLength; if (n > max) falla(413, 'La solicitud es muy pesada.'); partes.push(p); }
  const a = new Uint8Array(n); let i = 0; for (const p of partes) { a.set(p, i); i += p.byteLength; }
  return a;
}
const cuerpo = async req => {
  const a = await bytes(req, 131072);
  try { const b = JSON.parse(new TextDecoder().decode(a)); if (b && typeof b === 'object' && !Array.isArray(b)) return b; } catch { }
  falla(400, 'Solicitud inválida.');
};
const enLocal = (env, url) => env.DEV_LOGIN === '1' && ['localhost', '127.0.0.1'].includes(url.hostname);
async function limita(env, req, url, cual, clave) { // por dirección IP; Cloudflare lleva la cuenta
  if (!env[cual] || (enLocal(env, url) && !req.headers.has('x-probar-limite'))) return;
  const { success } = await env[cual].limit({ key: `${clave}:${req.headers.get('cf-connecting-ip') || 'local'}` });
  if (!success) falla(429, 'Demasiados intentos. Espera un minuto y vuelve a probar.');
}

async function config(env) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key='config'").first();
  return { ...CONFIG, ...(r ? JSON.parse(r.value) : {}) };
}
// El rol se consulta en cada solicitud: si quitas a alguien, pierde el acceso al instante.
async function rol(env, email) {
  if (env.OWNER_EMAIL && email === env.OWNER_EMAIL.trim().toLowerCase()) return 'dueno';
  return (await env.DB.prepare('SELECT role FROM team WHERE email=?').bind(email).first())?.role || null;
}
async function usuario(req, env, url) {
  const t = cookies(req)[nombreCookie(url, 'sesion')];
  if (!t) return null;
  const u = await env.DB.prepare('SELECT u.id,u.email,u.name,s.expires FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>?').bind(await sha(t), Date.now()).first();
  if (!u) return null;
  const x = await rol(env, u.email), vencido = !!x && u.expires - DIAS_SESION * 864e5 + HORAS_PANEL * 36e5 < Date.now();
  return { id: u.id, email: u.email, name: u.name, rol: vencido ? null : x, vencido };
}
const anota = (env, u, a) => env.DB.prepare('INSERT INTO log(email,action,created_at) VALUES(?,?,?)').bind(u.email, a, Date.now());

/* ---------- Documentos legales ---------- */
const pesos = n => '$' + n.toString().replace(/\B(?=(\d{3})+$)/g, '.');
async function documentos(env) {
  const { results } = await env.DB.prepare('SELECT d.* FROM documents d JOIN (SELECT id,max(version) v FROM documents GROUP BY id) m ON m.id=d.id AND m.v=d.version').all();
  return Object.entries(LEGALES).map(([id, x]) => { const d = results.find(y => y.id === id); return { id, version: d?.version || 0, titulo: d?.title || x.titulo, texto: d?.body || x.texto, fecha: d?.created_at || Date.parse(FECHA + 'T12:00:00Z'), original: !d || d.body === x.texto }; });
}
async function variables(env, c) {
  const { results: r } = await env.DB.prepare('SELECT region,price FROM shipping WHERE active=1 ORDER BY position').all(), p = r.map(x => x.price), a = Math.min(...p), z = Math.max(...p);
  return { tienda: c.nombre, vendedor: c.razonSocial, rut: c.rut, representante: c.representante, direccion: c.direccion, correo: c.correo, whatsapp: c.whatsapp && '+' + c.whatsapp, horario: c.horario, plazo: c.plazo,
    regiones: r.length >= 16 ? 'todo Chile' : r.map(x => x.region).join(', '), costo_envio: !r.length ? '' : a === z ? pesos(a) : `entre ${pesos(a)} y ${pesos(z)}`, envio_gratis: c.gratisDesde ? pesos(c.gratisDesde) : '',
    pagos: [c.contraEntrega && 'pago contra entrega', c.transferencia && 'transferencia'].filter(Boolean).join(' y ') };
}
const completa = (t, v) => t.split('\n').filter(l => ![...l.matchAll(/\{\{(\w+)\}\}/g)].some(m => !v[m[1]])).map(l => l.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k])).join('\n');

/* ---------- Inicio de sesión ---------- */
async function abreSesion(env, url, p, volver) {
  const mail = p.email.toLowerCase();
  // Si un correo pasó a otra cuenta de Google, la cuenta anterior lo pierde junto con sus sesiones.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE user_id IN(SELECT id FROM users WHERE email=?1 AND id<>?2)').bind(mail, p.sub),
    env.DB.prepare("UPDATE users SET email=id||'@anterior' WHERE email=?1 AND id<>?2").bind(mail, p.sub)]);
  await env.DB.prepare('INSERT INTO users(id,email,name,created_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name').bind(p.sub, mail, String(p.name || '').slice(0, 100), Date.now()).run();
  const t = azar();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(Date.now()),
    env.DB.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await sha(t), p.sub, Date.now() + DIAS_SESION * 864e5)
  ]);
  if (await rol(env, mail)) await anota(env, { email: mail }, 'Inició sesión').run();
  const h = new Headers({ location: volver === '/admin' ? '/admin' : '/' });
  h.append('set-cookie', cookie(url, 'sesion', t, DIAS_SESION * 86400));
  h.append('set-cookie', cookie(url, 'oauth', '', 0));
  return new Response(null, { status: 302, headers: h });
}
async function auth(req, env, url) {
  const p = url.pathname, volver = url.searchParams.get('volver');
  await limita(env, req, url, 'LIMITE_SENSIBLE', 'entrar');
  // Solo para probar en tu computador. No funciona en un dominio publicado.
  if (p === '/auth/dev' && enLocal(env, url)) {
    const e = correo(url.searchParams.get('email'));
    return abreSesion(env, url, { sub: 'dev-' + e, email: e, name: e.split('@')[0] }, volver);
  }
  if (p === '/auth/google') {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) falla(503, 'Falta configurar el inicio de sesión con Google.');
    const state = azar(), verifier = azar(), nonce = azar();
    const g = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    g.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + '/auth/callback', response_type: 'code', scope: 'openid email profile', state, nonce, code_challenge: await sha(verifier), code_challenge_method: 'S256', prompt: 'select_account' });
    return new Response(null, { status: 302, headers: { location: g.href, 'set-cookie': cookie(url, 'oauth', [state, verifier, nonce, volver === '/admin' ? 'a' : 't'].join('.'), 600) } });
  }
  if (p === '/auth/callback') {
    const [state, verifier, nonce, v] = (cookies(req)[nombreCookie(url, 'oauth')] || '').split('.');
    const code = url.searchParams.get('code');
    if (!code || !state || state !== url.searchParams.get('state')) return Response.redirect(url.origin + '/#ingreso-fallido', 302);
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + '/auth/callback', grant_type: 'authorization_code', code_verifier: verifier }) });
    if (!r.ok) return Response.redirect(url.origin + '/#ingreso-fallido', 302);
    // El token llega directo desde Google por HTTPS; igual se validan sus datos.
    const { id_token } = await r.json();
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
    if (d.aud !== env.GOOGLE_CLIENT_ID || !['https://accounts.google.com', 'accounts.google.com'].includes(d.iss) || d.exp * 1000 < Date.now() || d.nonce !== nonce || d.email_verified !== true) falla(401, 'No pudimos validar tu cuenta de Google.');
    return abreSesion(env, url, d, v === 'a' ? '/admin' : '/');
  }
  falla(404, 'No encontrado.');
}

/* ---------- Tienda ---------- */
async function cotiza(env, b, cfg) {
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) falla(400, 'Tu carrito está vacío.');
  const cant = new Map();
  for (const i of b.items) cant.set(entero(i?.id, 1, 1e9, 'producto'), entero(i?.qty, 1, 20, 'cantidad'));
  const ids = [...cant.keys()];
  const { results } = await env.DB.prepare(`SELECT id,name,price,cost,stock FROM products WHERE active=1 AND id IN(${ids.map(() => '?')})`).bind(...ids).all();
  if (results.length !== ids.length) falla(409, 'Un producto de tu carrito ya no está disponible.');
  const items = results.map(p => ({ ...p, qty: cant.get(p.id) }));
  const corto = items.find(i => i.stock < i.qty);
  if (corto) falla(409, `Quedan ${corto.stock} unidades de ${corto.name}.`);
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0), costo = items.reduce((s, i) => s + i.cost * i.qty, 0);
  let descuento = 0, cupon = '';
  if (b.cupon) {
    const c = await env.DB.prepare('SELECT * FROM coupons WHERE code=? AND active=1').bind(String(b.cupon).trim().toUpperCase()).first();
    if (!c || (c.expires && c.expires < dia()) || (c.max_uses && c.uses >= c.max_uses)) falla(400, 'Ese cupón no está vigente.');
    if (subtotal < c.min) falla(400, `Ese cupón es para compras desde $${c.min.toLocaleString('es-CL')}.`);
    cupon = c.code; descuento = Math.min(subtotal, c.type === 'monto' ? c.value : Math.round(subtotal * c.value / 100));
  }
  let envio = null, region = null;
  if (b.region) {
    region = await env.DB.prepare('SELECT * FROM shipping WHERE region=? AND active=1').bind(String(b.region)).first();
    if (!region) falla(400, 'No hacemos envíos a esa región.');
    envio = cfg.gratisDesde && subtotal - descuento >= cfg.gratisDesde ? 0 : region.price;
  }
  return { items, subtotal, costo, descuento, cupon, envio, region, total: subtotal - descuento + (envio || 0) };
}
async function conItems(env, pedidos) {
  if (!pedidos.length) return pedidos;
  const ids = pedidos.map(p => p.id);
  const { results } = await env.DB.prepare(`SELECT * FROM order_items WHERE order_id IN(${ids.map(() => '?')})`).bind(...ids).all();
  return pedidos.map(p => ({ ...p, items: results.filter(i => i.order_id === p.id) }));
}
const publico = p => ({ id: p.id, status: p.status, total: p.total, shipping: p.shipping, discount: p.discount, payment: p.payment, paid: p.paid, courier: p.courier, tracking: p.tracking, created_at: p.created_at, items: p.items.map(i => ({ id: i.product_id, name: i.name, qty: i.qty, price: i.price })) });

async function api(req, env, url) {
  const p = url.pathname, m = req.method, r = `${m} ${p}`;
  if (m !== 'GET' && req.headers.get('origin') !== url.origin) falla(403, 'Origen no permitido.');

  if (m === 'GET' && p.startsWith('/api/img/')) {
    const i = await env.DB.prepare('SELECT type,data FROM images WHERE id=?').bind(p.slice(9)).first();
    if (!i) falla(404, 'Imagen no encontrada.');
    return new Response(new Uint8Array(i.data), { headers: { 'content-type': i.type, 'cache-control': 'public, max-age=31536000, immutable', 'content-security-policy': "default-src 'none'; sandbox", 'x-content-type-options': 'nosniff' } });
  }
  if (req.headers.get('sec-fetch-site') === 'cross-site') falla(403, 'Origen no permitido.');
  await limita(env, req, url, 'LIMITE_GENERAL', 'api');
  if (r === 'GET /api/tienda') {
    const { datosTransferencia, ...cfg } = await config(env);
    const [a, b, o] = await env.DB.batch([
      env.DB.prepare(`SELECT id,name,description,category,price,compare_price,stock,image,drawing,color,
        (SELECT coalesce(sum(i.qty),0) FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.product_id=products.id AND o.status NOT IN('cancelado','devuelto')) sold,
        (SELECT count(*) FROM reviews WHERE product_id=products.id AND visible=1) reviews,
        (SELECT avg(stars) FROM reviews WHERE product_id=products.id AND visible=1) stars
        FROM products WHERE active=1 ORDER BY position,id`),
      env.DB.prepare('SELECT region,price,cod FROM shipping WHERE active=1 ORDER BY position'),
      env.DB.prepare('SELECT r.product_id,r.name,r.comuna,r.stars,r.text,r.created_at,p.name product FROM reviews r JOIN products p ON p.id=r.product_id WHERE r.visible=1 AND p.active=1 ORDER BY r.id DESC LIMIT 60')]);
    // No se publica cuánto vendes ni tu stock exacto: solo el orden y lo máximo que se puede llevar.
    const orden = a.results.filter(x => x.sold).sort((x, y) => y.sold - x.sold).slice(0, 8).map(x => x.id);
    return json({ config: cfg, productos: a.results.map(({ sold, ...x }) => ({ ...x, stock: Math.min(20, x.stock), top: orden.indexOf(x.id) + 1 })), regiones: b.results, resenas: o.results });
  }
  if (r === 'GET /api/legales') {
    const c = await config(env), v = await variables(env, c);
    return json({ tienda: c.nombre, documentos: (await documentos(env)).map(d => ({ id: d.id, titulo: d.titulo, version: d.version, fecha: d.fecha, texto: completa(d.texto, v) })) });
  }
  // Rastreo sin cuenta: exige número y celular, y no muestra datos personales.
  if (r === 'POST /api/seguimiento') {
    await limita(env, req, url, 'LIMITE_SENSIBLE', 'rastreo');
    const b = await cuerpo(req), n = parseInt(String(b.numero || '').replace(/\D/g, '')) - 1000, f = String(b.fono || '').replace(/\D/g, '').replace(/^56/, '');
    const o = n > 0 && f && await env.DB.prepare('SELECT status,courier,tracking,created_at FROM orders WHERE id=? AND phone=?').bind(n, f).first();
    return o ? json(o) : falla(404, 'No encontramos un pedido con esos datos. Revisa el número y el celular.');
  }
  const u = await usuario(req, env, url);
  if (r === 'GET /api/yo') {
    if (!u) return json({ usuario: null });
    const ult = await env.DB.prepare('SELECT name,phone,region,comuna,address FROM orders WHERE user_id=? ORDER BY id DESC').bind(u.id).first();
    return json({ usuario: { email: u.email, name: u.name, rol: u.rol, vencido: u.vencido }, ultimo: ult });
  }
  if (r === 'POST /api/cotizar') {
    const b = await cuerpo(req);
    if (b.cupon) await limita(env, req, url, 'LIMITE_SENSIBLE', 'cupon');
    const q = await cotiza(env, b, await config(env));
    return json({ subtotal: q.subtotal, descuento: q.descuento, cupon: q.cupon, envio: q.envio, total: q.total });
  }
  if (r === 'POST /api/salir') {
    const t = cookies(req)[nombreCookie(url, 'sesion')];
    const todas = (await cuerpo(req)).todas === true && await usuario(req, env, url);
    if (todas) await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(todas.id).run();
    else if (t) await env.DB.prepare('DELETE FROM sessions WHERE hash=?').bind(await sha(t)).run();
    const x = json({ ok: true }); x.headers.append('set-cookie', cookie(url, 'sesion', '', 0)); return x;
  }
  if (!u) falla(401, 'Entra con tu cuenta de Google para continuar.');
  if (r === 'GET /api/pedidos') {
    const { results } = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC LIMIT 50').bind(u.id).all();
    const op = await env.DB.prepare('SELECT product_id FROM reviews WHERE user_id=?').bind(u.id).all();
    return json({ pedidos: (await conItems(env, results)).map(publico), opinados: op.results.map(x => x.product_id) });
  }
  if (r === 'POST /api/resenas') { // solo quien recibió el producto puede opinar
    const b = await cuerpo(req), id = entero(b.producto, 1, 1e9, 'producto'), t = texto(b.texto, 600, 5, 'opinión', true);
    const o = await env.DB.prepare("SELECT o.name,o.comuna FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.user_id=? AND i.product_id=? AND o.status='entregado' ORDER BY o.id DESC").bind(u.id, id).first();
    if (!o) falla(403, 'Podrás opinar cuando recibas el producto.');
    const [a, z] = o.name.split(/\s+/), k = await env.DB.prepare('INSERT OR IGNORE INTO reviews(user_id,product_id,name,comuna,stars,text,created_at) VALUES(?,?,?,?,?,?,?)').bind(u.id, id, z ? `${a} ${z[0]}.` : a, o.comuna, entero(b.estrellas, 1, 5, 'calificación'), t, Date.now()).run();
    if (!k.meta.changes) falla(409, 'Ya dejaste tu opinión de este producto.');
    return json({ ok: true });
  }
  if (r === 'GET /api/mis-datos') {
    const [a, b, c] = await env.DB.batch([env.DB.prepare('SELECT email,name,created_at FROM users WHERE id=?').bind(u.id), env.DB.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id').bind(u.id), env.DB.prepare('SELECT product_id,name,comuna,stars,text,created_at FROM reviews WHERE user_id=?').bind(u.id)]);
    const pedidos = [];
    for (let i = 0; i < b.results.length; i += 50) for (const o of await conItems(env, b.results.slice(i, i + 50))) pedidos.push({ ...publico(o), nombre: o.name, celular: o.phone, region: o.region, comuna: o.comuna, direccion: o.address, referencias: o.notes });
    return new Response(JSON.stringify({ cuenta: a.results[0], pedidos, opiniones: c.results }, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="mis-datos.json"', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  }
  if (r === 'POST /api/eliminar-cuenta') { // borra la identidad y conserva la venta sin datos personales
    if ((await cuerpo(req)).confirmo !== 'ELIMINAR') falla(400, 'Escribe ELIMINAR para confirmar.');
    const activo = "SELECT 1 FROM orders WHERE user_id=? AND status IN('nuevo','confirmado','proveedor','enviado')", enCurso = () => falla(409, 'Tienes un pedido en curso. Podrás eliminar tu cuenta cuando termine.');
    if (await env.DB.prepare(activo).bind(u.id).first()) enCurso();
    const n = 'eliminada-' + crypto.randomUUID();
    try { await env.DB.batch([ // si justo entra un pedido, el usuario anónimo no se crea y todo se revierte
      env.DB.prepare(`INSERT INTO users(id,email,name,created_at) SELECT ?,?,'',? WHERE NOT EXISTS(${activo})`).bind(n, n + '@eliminado', Date.now(), u.id),
      env.DB.prepare("UPDATE orders SET user_id=?,name='Cuenta eliminada',phone='',comuna='',address='',notes='',internal_note='' WHERE user_id=?").bind(n, u.id),
      env.DB.prepare('DELETE FROM reviews WHERE user_id=?').bind(u.id), env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id), env.DB.prepare('DELETE FROM users WHERE id=?').bind(u.id)]);
    } catch (e) { if (/FOREIGN KEY/i.test(e.message)) enCurso(); throw e; }
    const x = json({ ok: true }); x.headers.append('set-cookie', cookie(url, 'sesion', '', 0)); return x;
  }
  if (r === 'POST /api/pedidos') return compra(env, u, await cuerpo(req));
  if (p.startsWith('/api/admin/')) return admin(req, env, url, u);
  falla(404, 'No encontrado.');
}

async function compra(env, u, b) {
  const cfg = await config(env);
  if (!cfg.abierta) falla(409, 'La tienda no está recibiendo pedidos por ahora.');
  if (typeof b.codigo !== 'string' || !/^[0-9a-f-]{36}$/.test(b.codigo)) falla(400, 'Solicitud inválida.');
  const listo = async () => {
    const o = await env.DB.prepare('SELECT * FROM orders WHERE code=? AND user_id=?').bind(b.codigo, u.id).first();
    return o && json({ pedido: publico((await conItems(env, [o]))[0]), datosTransferencia: o.payment === 'Transferencia' ? cfg.datosTransferencia : '' });
  };
  const previo = await listo(); if (previo) return previo; // doble clic: no duplica el pedido
  const n = await env.DB.prepare('SELECT count(*) n FROM orders WHERE user_id=? AND created_at>?').bind(u.id, Date.now() - 36e5).first();
  if (n.n >= 10) falla(429, 'Hiciste muchos pedidos seguidos. Intenta más tarde.');
  const sin = await env.DB.prepare("SELECT count(*) n FROM orders WHERE user_id=? AND status='nuevo'").bind(u.id).first();
  if (sin.n >= 5) falla(429, 'Tienes varios pedidos por confirmar. Espera a que los revisemos antes de hacer otro.');
  const nombre = texto(b.nombre, 100, 3, 'nombre'), fono = String(b.fono || '').replace(/\D/g, '').replace(/^56/, '');
  if (!/^9\d{8}$/.test(fono)) falla(400, 'Escribe un celular de 9 dígitos que empiece con 9.');
  const comuna = texto(b.comuna, 80, 2, 'comuna'), dir = texto(b.direccion, 200, 5, 'dirección'), notas = texto(b.notas || '', 300, 0, 'referencias');
  if (!PAGOS.includes(b.pago) || !(b.pago === 'Transferencia' ? cfg.transferencia : cfg.contraEntrega)) falla(400, 'Elige una forma de pago disponible.');
  if (!b.region) falla(400, 'Elige tu región.');
  if (b.acepta !== true) falla(400, 'Acepta los términos y condiciones para comprar.');
  const version = (await documentos(env)).map(d => `${d.id}:${d.version}`).join(','); // qué textos aceptó
  const q = await cotiza(env, b, cfg); // precios y envío siempre se calculan en el servidor
  if (b.pago === 'Contra entrega' && !q.region.cod) falla(400, 'En tu región no hay pago contra entrega. Elige transferencia.');
  if (Number.isInteger(b.total) && b.total !== q.total) falla(409, 'Cambió un precio o el envío. Revisa el nuevo total antes de comprar.');
  const D = env.DB, lote = [
    D.prepare('INSERT INTO orders(code,user_id,name,phone,region,comuna,address,notes,payment,subtotal,discount,shipping,total,cost,coupon,day,created_at,terms) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(b.codigo, u.id, nombre, fono, q.region.region, comuna, dir, notas, b.pago, q.subtotal, q.descuento, q.envio, q.total, q.costo, q.cupon, dia(), Date.now(), version),
    ...q.items.flatMap(i => [
      D.prepare('INSERT INTO order_items SELECT id,?,?,?,?,? FROM orders WHERE code=?').bind(i.id, i.name, i.price, i.cost, i.qty, b.codigo),
      D.prepare('UPDATE products SET stock=stock-? WHERE id=?').bind(i.qty, i.id)])];
  if (q.cupon) lote.push(D.prepare('UPDATE coupons SET uses=uses+1 WHERE code=?').bind(q.cupon));
  // El lote es una transacción: si el stock o el cupón se agotan justo ahora, no se guarda nada.
  try { await D.batch(lote); } catch (e) {
    const o = await listo(); if (o) return o;
    if (/CHECK/i.test(e.message)) falla(409, 'Se agotó un producto o el cupón mientras comprabas. Revisa tu carrito.');
    if (/UNIQUE/i.test(e.message)) falla(409, 'No pudimos crear el pedido. Recarga la página e intenta de nuevo.');
    throw e;
  }
  return listo();
}

/* ---------- Panel ---------- */
async function admin(req, env, url, u) {
  const D = env.DB, m = req.method, [seccion, id] = url.pathname.slice(11).split('/').map(x => { try { return decodeURIComponent(x); } catch { falla(400, 'Dirección inválida.'); } }), r = `${m} ${seccion}`;
  if (u.vencido) falla(401, 'Tu acceso al panel venció. Vuelve a entrar con Google.');
  if (!u.rol) falla(403, 'Tu cuenta no tiene acceso al panel.');
  const esAdmin = u.rol !== 'operador';

  // La búsqueda va en el cuerpo: así nombres, correos y celulares no quedan en direcciones ni registros.
  if (r === 'GET pedidos' || r === 'POST pedidos') {
    const b = m === 'POST' ? await cuerpo(req) : {}, e = texto(b.estado || '', 20), q = texto(b.q || '', 100, 0, 'búsqueda').replace(/^#/, ''), desde = entero(b.desde || 0, 0, 1e7, 'página');
    const { results } = await D.prepare(`SELECT o.*,u.email FROM orders o JOIN users u ON u.id=o.user_id WHERE (?1='' OR o.status=?1) AND (?2='' OR instr(lower(o.name),lower(?2)) OR instr(o.phone,?2) OR instr(lower(u.email),lower(?2)) OR CAST(o.id+1000 AS TEXT)=?2) ORDER BY o.id DESC LIMIT 51 OFFSET ?3`).bind(e, q, desde).all();
    let l = await conItems(env, results.slice(0, 50));
    if (!esAdmin) l = l.map(({ cost, ship_cost, ...o }) => ({ ...o, items: o.items.map(({ cost, ...i }) => i) }));
    return json({ pedidos: l, mas: results.length > 50 });
  }
  if (r === 'PUT pedidos') {
    const b = await cuerpo(req), n = Number(id), o = await D.prepare('SELECT * FROM orders WHERE id=?').bind(n).first();
    if (!o) falla(404, 'Pedido no encontrado.');
    if (!ESTADOS.includes(b.status)) falla(400, 'Estado inválido.');
    if (['cancelado', 'devuelto'].includes(o.status) && b.status !== o.status) falla(409, 'Un pedido cancelado o devuelto no se puede reabrir.');
    // Todo se aplica solo si el pedido sigue como lo leímos: dos personas a la vez no se pisan.
    const igual = '(SELECT status FROM orders WHERE id=?1)=?2', lote = [];
    if (b.status === 'cancelado' && o.status !== 'cancelado') {
      lote.push(D.prepare(`UPDATE products SET stock=stock+(SELECT qty FROM order_items WHERE order_id=?1 AND product_id=products.id) WHERE id IN(SELECT product_id FROM order_items WHERE order_id=?1) AND ${igual}`).bind(n, o.status));
      if (o.coupon) lote.push(D.prepare(`UPDATE coupons SET uses=max(0,uses-1) WHERE code=?3 AND ${igual}`).bind(n, o.status, o.coupon));
    }
    lote.push(D.prepare('UPDATE orders SET status=?,paid=?,courier=?,tracking=?,dropi_order=?,internal_note=?,ship_cost=? WHERE id=? AND status=?').bind(b.status, b.paid ? 1 : 0, texto(b.courier || '', 60), texto(b.tracking || '', 100), texto(b.dropi_order || '', 60), texto(b.internal_note || '', 1000, 0, 'nota', true), esAdmin ? entero(b.ship_cost, 0, 1e7, 'costo de envío') : o.ship_cost, n, o.status));
    const hecho = await D.batch(lote);
    if (!hecho.at(-1).meta.changes) falla(409, 'Otra persona cambió este pedido. Ciérralo y ábrelo de nuevo.');
    await anota(env, u, `Pedido #${n + 1000}: ${o.status} → ${b.status}${!!b.paid !== !!o.paid ? (b.paid ? ', marcado pagado' : ', marcado sin pagar') : ''}`).run();
    return json({ ok: true });
  }
  if (!esAdmin) falla(403, 'Tu permiso solo permite gestionar pedidos.');

  if (r === 'GET resumen') {
    const dias = [7, 30, 90].includes(+url.searchParams.get('dias')) ? +url.searchParams.get('dias') : 30, hoy = dia(), ini = restaDias(hoy, dias - 1), antes = restaDias(ini, dias);
    const ok = "status NOT IN('cancelado','devuelto')";
    const suma = `count(*) pedidos,coalesce(sum(total),0) ventas,coalesce(sum(total-cost-ship_cost),0) ganancia FROM orders WHERE ${ok} AND day>=? AND day<?`;
    const x = await D.batch([
      D.prepare(`SELECT ${suma}`).bind(ini, '9999'), D.prepare(`SELECT ${suma}`).bind(antes, ini),
      D.prepare(`SELECT day,sum(total) v,count(*) n FROM orders WHERE ${ok} AND day>=? GROUP BY day`).bind(ini),
      D.prepare(`SELECT i.name,sum(i.qty) n,sum(i.qty*i.price) v FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.${ok} AND o.day>=? GROUP BY i.product_id ORDER BY v DESC LIMIT 6`).bind(ini),
      D.prepare('SELECT status,count(*) n FROM orders WHERE day>=? GROUP BY status').bind(ini),
      D.prepare(`SELECT region name,count(*) n,sum(total) v FROM orders WHERE ${ok} AND day>=? GROUP BY region ORDER BY v DESC LIMIT 6`).bind(ini),
      D.prepare('SELECT id,name,stock FROM products WHERE active=1 AND stock<=5 ORDER BY stock LIMIT 10'),
      D.prepare("SELECT count(*) n FROM orders WHERE status='nuevo'")]);
    const mapa = Object.fromEntries(x[2].results.map(d => [d.day, d]));
    const serie = Array.from({ length: dias }, (_, i) => { const d = restaDias(hoy, dias - 1 - i); return { day: d, v: mapa[d]?.v || 0, n: mapa[d]?.n || 0 }; });
    return json({ actual: x[0].results[0], anterior: x[1].results[0], serie, productos: x[3].results, estados: x[4].results, regiones: x[5].results, stock: x[6].results, nuevos: x[7].results[0].n });
  }
  if (r === 'GET exportar') {
    const { results } = await D.prepare('SELECT o.*,u.email,(SELECT group_concat(qty||\' x \'||name,\' | \') FROM order_items WHERE order_id=o.id) productos FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC').all();
    const cols = ['numero', 'day', 'status', 'paid', 'name', 'email', 'phone', 'region', 'comuna', 'address', 'productos', 'payment', 'subtotal', 'discount', 'shipping', 'total', 'cost', 'ship_cost', 'courier', 'tracking', 'dropi_order'];
    const celda = v => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    await anota(env, u, 'Exportó los pedidos').run();
    return new Response('\ufeff' + [cols.join(';'), ...results.map(o => cols.map(c => celda(c === 'numero' ? o.id + 1000 : o[c])).join(';'))].join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="pedidos.csv"', 'cache-control': 'no-store' } });
  }
  if (r === 'GET productos') return json({ productos: (await D.prepare('SELECT * FROM products ORDER BY active DESC,position,id').all()).results });
  if (r === 'POST productos' || r === 'PUT productos') {
    const b = await cuerpo(req), img = texto(b.image || '', 60);
    if (img && !/^\/api\/img\/[0-9a-f-]{36}$/.test(img)) falla(400, 'Imagen inválida.');
    if (!/^#[0-9a-f]{6}$/i.test(b.color || '')) falla(400, 'Color inválido.');
    const v = [texto(b.name, 120, 2, 'nombre'), texto(b.description || '', 2000, 0, 'descripción', true), texto(b.category, 60, 2, 'categoría'), entero(b.price, 1, 1e8, 'precio'), entero(b.cost, 0, 1e8, 'costo'), entero(b.stock, 0, 1e6, 'stock'), img, b.color, texto(b.supplier || '', 100), texto(b.dropi_id || '', 60), b.active ? 1 : 0, entero(b.position, 0, 1e6, 'posición'), entero(b.compare_price || 0, 0, 1e8, 'precio anterior')];
    if (b.compare_price && b.compare_price <= b.price) falla(400, 'El precio anterior debe ser mayor que el precio de venta.');
    const o = m === 'PUT' ? await D.prepare('SELECT * FROM products WHERE id=?').bind(Number(id) || 0).first() : null;
    if (m === 'PUT' && !o) falla(404, 'Producto no encontrado.');
    const cambios = o ? [['precio', o.price, b.price], ['costo', o.cost, b.cost], ['stock', o.stock, b.stock]].filter(x => x[1] !== x[2]).map(x => `${x[0]} ${x[1]} → ${x[2]}`).join(', ') : '';
    const s = m === 'POST'
      ? D.prepare('INSERT INTO products(name,description,category,price,cost,stock,image,color,supplier,dropi_id,active,position,compare_price) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(...v)
      : D.prepare('UPDATE products SET name=?,description=?,category=?,price=?,cost=?,stock=?,image=?,color=?,supplier=?,dropi_id=?,active=?,position=?,compare_price=? WHERE id=?').bind(...v, Number(id));
    await D.batch([s, anota(env, u, `${m === 'POST' ? 'Creó' : 'Editó'} el producto ${v[0]}${cambios && ': ' + cambios}`)]);
    return json({ ok: true });
  }
  if (r === 'POST img') {
    const a = await bytes(req, 9e5);
    const f = String.fromCharCode(...a.slice(0, 12));
    const tipo = f.startsWith('\xff\xd8\xff') ? 'image/jpeg' : f.startsWith('\x89PNG') ? 'image/png' : f.startsWith('RIFF') && f.endsWith('WEBP') ? 'image/webp' : falla(400, 'Usa una imagen JPG, PNG o WebP.');
    const n = crypto.randomUUID();
    await D.prepare('INSERT INTO images VALUES(?,?,?)').bind(n, tipo, a.buffer).run();
    return json({ url: '/api/img/' + n });
  }
  if (r === 'GET envios') return json({ regiones: (await D.prepare('SELECT * FROM shipping ORDER BY position').all()).results });
  if (r === 'PUT envios') {
    const b = await cuerpo(req);
    if (!Array.isArray(b.regiones) || !b.regiones.length || b.regiones.length > 20) falla(400, 'Solicitud inválida.');
    await D.batch([...b.regiones.map(x => D.prepare('UPDATE shipping SET price=?,active=?,cod=? WHERE region=?').bind(entero(x.price, 0, 1e6, 'precio de envío'), x.active ? 1 : 0, x.cod ? 1 : 0, texto(x.region, 60, 2))), anota(env, u, 'Actualizó las tarifas de envío')]);
    return json({ ok: true });
  }
  if (r === 'GET cupones') return json({ cupones: (await D.prepare('SELECT * FROM coupons ORDER BY active DESC,code').all()).results });
  if (r === 'POST cupones') {
    const b = await cuerpo(req), c = texto(b.code, 30, 3, 'código').toUpperCase();
    if (!/^[A-Z0-9-]+$/.test(c)) falla(400, 'El código solo puede tener letras, números y guiones.');
    if (!['porcentaje', 'monto'].includes(b.type)) falla(400, 'Tipo inválido.');
    if (b.expires && !/^\d{4}-\d\d-\d\d$/.test(b.expires)) falla(400, 'Fecha inválida.');
    if (await D.prepare('SELECT 1 FROM coupons WHERE code=?').bind(c).first()) falla(409, 'Ya existe un cupón con ese código.');
    await D.batch([D.prepare('INSERT INTO coupons(code,type,value,min,max_uses,expires) VALUES(?,?,?,?,?,?)').bind(c, b.type, entero(b.value, 1, b.type === 'monto' ? 1e7 : 100, 'descuento'), entero(b.min, 0, 1e8, 'compra mínima'), entero(b.max_uses, 0, 1e6, 'usos'), b.expires || ''), anota(env, u, `Creó el cupón ${c}`)]);
    return json({ ok: true });
  }
  if (r === 'PUT cupones') {
    const b = await cuerpo(req);
    await D.batch([D.prepare('UPDATE coupons SET active=? WHERE code=?').bind(b.active ? 1 : 0, id), anota(env, u, `${b.active ? 'Activó' : 'Pausó'} el cupón ${id}`)]);
    return json({ ok: true });
  }
  if (r === 'GET clientes') return json({ clientes: (await D.prepare("SELECT u.email,u.name,u.created_at,count(o.id) pedidos,coalesce(sum(CASE WHEN o.status NOT IN('cancelado','devuelto') THEN o.total END),0) total,max(o.phone) phone,sum(o.status='devuelto') devueltos FROM users u LEFT JOIN orders o ON o.user_id=u.id WHERE u.email NOT LIKE '%@eliminado' GROUP BY u.id ORDER BY total DESC,u.created_at DESC LIMIT 500").all()).results });
  if (r === 'GET config') return json({ config: await config(env) });
  if (r === 'PUT config') {
    const b = await cuerpo(req), c = {}, L = { nombre: 60, titulo: 120, texto: 300, anuncio: 160, datosTransferencia: 600, razonSocial: 120, rut: 20, direccion: 200, correo: 120, horario: 120, representante: 120, plazo: 80, avisoCookies: 300 };
    for (const k in L) c[k] = texto(b[k] || '', L[k], k === 'nombre' || k === 'titulo' ? 2 : 0, k, k === 'datosTransferencia');
    c.whatsapp = String(b.whatsapp || '').replace(/\D/g, '').slice(0, 15);
    c.gratisDesde = entero(b.gratisDesde, 0, 1e8, 'envío gratis');
    for (const k of ['colorPrincipal', 'colorOscuro', 'colorBoton']) { if (!/^#[0-9a-f]{6}$/i.test(b[k] || '')) falla(400, 'Color inválido.'); c[k] = b[k]; }
    for (const k of ['contraEntrega', 'transferencia', 'abierta', 'mostrarAviso']) c[k] = !!b[k];
    const antes = await config(env);
    if (u.rol !== 'dueno' && c.datosTransferencia !== antes.datosTransferencia) falla(403, 'Solo el dueño puede cambiar los datos para transferir.');
    if (!c.contraEntrega && !c.transferencia) falla(400, 'Deja al menos una forma de pago activa.');
    await D.batch([D.prepare("INSERT INTO settings VALUES('config',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(c)), anota(env, u, `Cambió la tienda: ${Object.keys(c).filter(k => c[k] !== antes[k]).join(', ') || 'sin cambios'}`)]);
    return json({ ok: true });
  }
  if (r === 'GET legales') {
    const v = await variables(env, await config(env));
    return json({ documentos: (await documentos(env)).map(d => ({ ...d, base: LEGALES[d.id].texto })), valores: v, nombres: VARIABLES, faltan: OBLIGATORIAS.filter(k => !v[k]) });
  }
  if (r === 'PUT legales') {
    if (!Object.hasOwn(LEGALES, id)) falla(404, 'Documento no encontrado.');
    const b = await cuerpo(req), t = texto(b.titulo, 100, 3, 'título'), x = texto(b.texto, 30000, 50, 'texto', true);
    const mala = [...x.matchAll(/\{\{(.*?)\}\}/g)].find(k => !Object.hasOwn(VARIABLES, k[1]));
    if (mala) falla(400, `La variable ${mala[0]} no existe.`);
    // Cada cambio es una versión nueva: así queda registro de lo que aceptó cada cliente.
    await D.batch([D.prepare('INSERT INTO documents SELECT ?1,coalesce(max(version),0)+1,?2,?3,?4,?5 FROM documents WHERE id=?1').bind(id, t, x, u.email, Date.now()), anota(env, u, `Publicó una nueva versión de ${t}`)]);
    return json({ ok: true });
  }
  if (r === 'GET resenas') return json({ resenas: (await D.prepare('SELECT r.*,p.name product FROM reviews r JOIN products p ON p.id=r.product_id ORDER BY r.id DESC LIMIT 300').all()).results });
  if (r === 'PUT resenas') {
    const b = await cuerpo(req);
    await D.batch([D.prepare('UPDATE reviews SET visible=? WHERE id=?').bind(b.visible ? 1 : 0, Number(id)), anota(env, u, `${b.visible ? 'Mostró' : 'Ocultó'} la opinión ${Number(id)}`)]);
    return json({ ok: true });
  }
  if (r === 'GET registro') return json({ registro: (await D.prepare('SELECT * FROM log ORDER BY id DESC LIMIT 200').all()).results });

  if (seccion === 'equipo') {
    if (u.rol !== 'dueno') falla(403, 'Solo el dueño puede gestionar permisos.');
    if (m === 'GET') return json({ dueno: u.email, equipo: (await D.prepare('SELECT t.*,(SELECT name FROM users WHERE email=t.email) name FROM team t ORDER BY created_at').all()).results });
    if (m === 'POST') {
      const b = await cuerpo(req), e = correo(b.email);
      if (!['admin', 'operador'].includes(b.role)) falla(400, 'Permiso inválido.');
      if (e === u.email) falla(400, 'Tú ya eres el dueño.');
      await D.batch([D.prepare('INSERT INTO team VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role').bind(e, b.role, Date.now()), anota(env, u, `Dio permiso de ${b.role} a ${e}`)]);
      return json({ ok: true });
    }
    if (m === 'DELETE') { await D.batch([D.prepare('DELETE FROM team WHERE email=?').bind(id), anota(env, u, `Quitó el acceso a ${id}`)]); return json({ ok: true }); }
  }
  falla(404, 'No encontrado.');
}

async function atiende(req, env, url) {
  try {
    await (lista ||= prepara(env).catch(e => { lista = null; throw e; }));
    return await (url.pathname.startsWith('/auth/') ? auth(req, env, url) : api(req, env, url));
  } catch (e) {
    if (e instanceof Fallo) return json({ error: e.message }, e.code);
    console.error(req.method, url.pathname, e); // sin parámetros ni datos del cliente
    return json({ error: 'Tuvimos un problema. Intenta de nuevo.' }, 500);
  }
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!/^\/(auth|api)\//.test(url.pathname)) return env.ASSETS.fetch(req);
    const x = await atiende(req, env, url), r = new Response(x.body, x);
    for (const [k, v] of Object.entries({ 'strict-transport-security': 'max-age=31536000; includeSubDomains', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" })) if (!r.headers.has(k)) r.headers.set(k, v);
    return r;
  }
};
