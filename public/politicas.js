const $ = i => document.getElementById(i), clp = n => '$' + n.toString().replace(/\B(?=(\d{3})+$)/g, '.');
const { config: c, regiones: r } = await (await fetch('/api/tienda')).json();
document.title = `Envíos, cambios y privacidad, ${c.nombre}`;
if (r.length) { const p = r.map(x => x.price); $('tEnvio').textContent = `Enviamos a ${r.length >= 16 ? 'todo Chile' : r.map(x => x.region).join(', ')}. El costo va de ${clp(Math.min(...p))} a ${clp(Math.max(...p))} según tu región y lo ves antes de confirmar.${c.gratisDesde ? ` Es gratis en compras desde ${clp(c.gratisDesde)}.` : ''}`; }
$('quien').textContent = ['Vendedor: ' + (c.razonSocial || c.nombre), c.rut && 'RUT: ' + c.rut, c.direccion && 'Dirección: ' + c.direccion].filter(Boolean).join('\n');
const m = [c.correo, c.whatsapp && 'WhatsApp +' + c.whatsapp].filter(Boolean).join(' o ');
$('contacto').textContent = m ? `Contacto: ${m}.` : ''; $('contacto').hidden = !m;
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
