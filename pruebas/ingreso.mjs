// Prueba el ingreso con Google sobre HTTPS con un Google simulado: respuestas válidas y falsificadas.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
registerHooks({ load: (u, c, sig) => u.endsWith('.sql') ? { format: 'module', shortCircuit: true, source: 'export default ' + JSON.stringify(readFileSync(fileURLToPath(u), 'utf8')) } : sig(u, u.endsWith('.js') ? { ...c, format: 'module' } : c) });
// Base en memoria con la misma interfaz que D1.
const q3 = new DatabaseSync(':memory:');
const db = {
  prepare(sql, v = []) {
    const st = () => q3.prepare(sql.replace(/\?(\d+)/g, ':p$1')), arg = () => /\?\d/.test(sql) ? [Object.fromEntries(v.map((x, i) => ['p' + (i + 1), x]).filter(([k]) => new RegExp('\\?' + k.slice(1) + '(?!\\d)').test(sql)))] : v;
    return { bind: (...x) => db.prepare(sql, x), first: async () => st().get(...arg()) ?? null, all: async () => ({ results: st().all(...arg()) }), run: async () => ({ meta: st().run(...arg()) }) };
  },
  async batch(l) { q3.exec('BEGIN'); try { const r = []; for (const x of l) r.push(await x.all()); q3.exec('COMMIT'); return r; } catch (e) { q3.exec('ROLLBACK'); throw e; } }
};
let datos, pedido, fallas = 0;
const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), H = 'https://tienda.ejemplo.cl';
globalThis.fetch = async (u, o) => { if (u !== 'https://oauth2.googleapis.com/token') throw Error('destino inesperado ' + u); pedido = o.body; return new Response(JSON.stringify({ id_token: `x.${b(datos)}.y` })); };
const { default: tienda } = await import('../src/worker.js');
const env = { DB: db, OWNER_EMAIL: 'Duena@ejemplo.cl', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', DEV_LOGIN: '1' };
const ok = (n, c, x) => { console.log(c ? 'OK   ' : 'FALLA', n, c ? '' : x); if (!c) fallas++; };
const va = (p, h = {}, o = {}) => tienda.fetch(new Request(H + p, { headers: h, ...o }), env);
async function entra(cambio = {}, op = {}) {
  const r = await va('/auth/google' + (op.volver || '')), q = new URL(r.headers.get('location')).searchParams, c = r.headers.get('set-cookie').split(';')[0];
  datos = { aud: 'cid', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 600, nonce: q.get('nonce'), email_verified: true, sub: '1', email: 'duena@ejemplo.cl', name: 'Dueña', ...cambio };
  const x = await va(`/auth/callback?code=abc&state=${op.state || q.get('state')}`, { cookie: op.sinCookie ? '' : c });
  return { x, q, ses: x.headers.getSetCookie().find(k => k.startsWith('__Host-sesion='))?.split(';')[0], todo: x.headers.getSetCookie().join(' | ') };
}
const yo = async c => (await (await va('/api/yo', { cookie: c || '' })).json()).usuario;
let r = await entra({}, { volver: '?volver=/admin' });
ok('dueño entra y vuelve al panel', r.x.status === 302 && r.x.headers.get('location') === '/admin' && (await yo(r.ses))?.rol === 'dueno', r.todo);
ok('cookie segura', /__Host-sesion=[^|]*HttpOnly; SameSite=Lax[^|]*Secure/.test(r.todo), r.todo);
ok('usa PKCE', r.q.get('code_challenge_method') === 'S256' && pedido.get('code_verifier')?.length > 40);
ok('la base no guarda la sesión en claro', !(await db.prepare('SELECT hash FROM sessions').all()).results.some(x => r.ses.includes(x.hash)));
for (const [n, c] of Object.entries({ 'otra app': { aud: 'otra' }, 'otro emisor': { iss: 'https://malo.cl' }, vencido: { exp: 1 }, 'otro nonce': { nonce: 'z' }, 'correo sin verificar': { email_verified: false }, 'correo verificado como texto': { email_verified: 'true' } })) ok('rechaza token: ' + n, !(await entra(c)).ses);
ok('rechaza estado ajeno', !(await entra({}, { state: 'malo' })).ses); ok('rechaza sin cookie previa', !(await entra({}, { sinCookie: true })).ses);
ok('no redirige afuera', (await entra({}, { volver: '?volver=https://malo.cl' })).x.headers.get('location') === '/');
const cl = await entra({ sub: '2', email: 'ana@ejemplo.cl' }); ok('cliente sin rol', (await yo(cl.ses)).rol === null);
const nu = await entra({ sub: '3', email: 'ana@ejemplo.cl' }); ok('correo reasignado: entra la nueva y sale la anterior', !!(await yo(nu.ses)) && !(await yo(cl.ses)));
ok('ingreso de prueba cerrado en dominio público', (await va('/auth/dev?email=duena@ejemplo.cl')).status === 404);
await db.prepare('UPDATE sessions SET expires=expires-? WHERE user_id=?').bind(25 * 36e5, '1').run();
const v = await yo(r.ses); ok('panel vence a las 24 horas, la compra no', v?.vencido && !v.rol && (await va('/api/admin/resumen', { cookie: r.ses })).status === 401 && (await va('/api/pedidos', { cookie: r.ses })).status === 200, v);
console.log(fallas, 'fallas'); process.exit(fallas ? 1 : 0);
