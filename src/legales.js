// Textos iniciales. Se editan desde el panel (Legales). Las variables {{...}} salen de la configuración
// y toda línea con una variable vacía se omite, para no publicar datos inventados ni espacios en blanco.
export const FECHA = '2026-12-26';
export const VARIABLES = { tienda: 'Nombre de la tienda', vendedor: 'Nombre o razón social', rut: 'RUT', representante: 'Representante legal', direccion: 'Dirección comercial', correo: 'Correo de contacto', whatsapp: 'WhatsApp', horario: 'Horario de atención', plazo: 'Plazo de entrega', regiones: 'Regiones con envío', costo_envio: 'Rango de costo de envío', envio_gratis: 'Monto para envío gratis', pagos: 'Formas de pago' };
export const OBLIGATORIAS = ['vendedor', 'rut', 'direccion', 'correo', 'plazo'];
export const LEGALES = {
  envios: { titulo: 'Envíos', texto: `## Dónde enviamos
Enviamos a {{regiones}}.

## Cuánto cuesta
El envío cuesta {{costo_envio}}, según tu región. Lo ves por separado antes de confirmar la compra.
El envío es gratis en compras desde {{envio_gratis}}.

## Cuánto demora
El plazo de entrega es de {{plazo}}, desde que confirmamos el pedido.

## Seguimiento
Cuando el pedido sale a despacho, el número de seguimiento aparece en tu cuenta y en [Rastrear pedido](/#rastreo).

## Si algo sale mal
Si el pedido se atrasa, llega abierto, dañado o incompleto, escríbenos con tu número de pedido y fotos. Lo revisamos con el transporte y te damos una solución.` },
  cambios: { titulo: 'Cambios, devoluciones y garantía', texto: `## Si te arrepientes de la compra
Tienes 10 días desde que recibes el producto para arrepentirte, sin dar motivos. Si no te enviamos la confirmación escrita de tu compra, el plazo es de 90 días.
- Avísanos por alguno de nuestros canales de contacto con tu número de pedido.
- Devuelve el producto en buen estado, con su embalaje original, manuales y accesorios.
- Te devolvemos lo pagado lo antes posible y a más tardar 45 días después de tu aviso.
Si la ley excluye un producto de este derecho, lo indicamos en su ficha antes de que compres.

## Si el producto falla
Los productos nuevos tienen garantía legal de 6 meses desde que los recibes. Si salen defectuosos, tú eliges entre:
- cambio del producto,
- reparación gratuita, o
- devolución de lo pagado.

## Cómo pedirlo
Escríbenos con tu número de pedido, qué ocurrió y fotos si hay una falla. Te diremos cómo devolver el producto.
Correo: {{correo}}
WhatsApp: {{whatsapp}}

Estos derechos no reemplazan otros que te dé la Ley del Consumidor. También puedes reclamar en [SERNAC](https://www.sernac.cl).` },
  terminos: { titulo: 'Términos y condiciones', texto: `Estas condiciones se aplican a las compras en {{tienda}}. Las aceptas al confirmar un pedido.

## Quién vende
Vendedor: {{vendedor}}
RUT: {{rut}}
Representante legal: {{representante}}
Dirección: {{direccion}}
Correo: {{correo}}
WhatsApp: {{whatsapp}}
Horario de atención: {{horario}}

## Productos y precios
Los precios están en pesos chilenos. Antes de confirmar ves por separado los productos, el envío, los descuentos y el total.
Mostramos si un producto está agotado. Si después de tu compra no podemos cumplir, te avisamos y te devolvemos todo lo que hayas pagado.

## Cómo se hace la compra
- Agregas productos al carrito y entras con tu cuenta de Google.
- Indicas tus datos de entrega y la forma de pago.
- Revisas el total, aceptas estas condiciones y confirmas.
- Te enviamos una confirmación escrita con el detalle de la compra.

## Formas de pago
Aceptamos {{pagos}}. El pago contra entrega depende de tu región.

## Entrega y devoluciones
Las condiciones están en [Envíos](/politicas#envios) y [Cambios, devoluciones y garantía](/politicas#cambios).

## Opiniones
Solo opina quien compró y recibió el producto. Ocultamos únicamente las opiniones con insultos, datos personales o contenido ilegal.

## Uso de la tienda
Te pedimos entregar datos verdaderos para el despacho. Podemos anular pedidos con datos falsos, avisándote y devolviendo lo que hayas pagado.

## Cambios a estas condiciones
Si las modificamos, los pedidos ya hechos se rigen por la versión que aceptaste.

## Ley aplicable
Se aplica la ley chilena. Nada de lo escrito aquí limita tus derechos como consumidor.` },
  privacidad: { titulo: 'Política de privacidad', texto: `## Quién es responsable de tus datos
Responsable: {{vendedor}}
RUT: {{rut}}
Dirección: {{direccion}}
Correo: {{correo}}
WhatsApp: {{whatsapp}}

## Qué datos usamos y para qué
- **Cuenta:** nombre, correo e identificador de tu cuenta de Google, para que entres y veas tus pedidos. No recibimos tu contraseña.
- **Pedido:** nombre, celular, dirección, comuna, región, referencias y productos, para vender, entregar y atender cambios o garantías.
- **Opiniones:** tu calificación y comentario, que publicamos con tu nombre, la inicial de tu apellido y tu comuna.
- **Registros técnicos:** dirección IP y datos de conexión, para proteger la tienda de abusos y corregir errores.
No usamos tus datos para publicidad ni los vendemos.

## Por qué podemos usarlos
Los necesitamos para cumplir la compra que nos pides y nuestras obligaciones legales. Las opiniones se publican solo si tú decides enviarlas.

## Con quién los compartimos
- El proveedor que prepara tu pedido y el transporte que lo entrega, solo con los datos necesarios.
- Cloudflare, que aloja la tienda y su base de datos.
- Google, si inicias sesión con tu cuenta.
Cloudflare y Google pueden procesar datos fuera de Chile.

## Cuánto tiempo los guardamos
Guardamos tu cuenta y tus pedidos mientras uses la tienda y durante el tiempo necesario para garantías, reclamos y obligaciones legales. Tu sesión dura 30 días.

## Tus derechos
Puedes pedir acceso a tus datos, corregirlos, eliminarlos u oponerte a su uso.
- En **Mi cuenta** puedes descargar tus datos o eliminar tu cuenta.
- También puedes escribirnos por los canales de esta página.
Si eliminas tu cuenta, borramos tus datos personales y tus opiniones. Conservamos los montos y productos vendidos, sin tu nombre, contacto ni dirección.

## Seguridad
La conexión va cifrada y el acceso a los pedidos está limitado al equipo autorizado. Ningún sistema es infalible: si hay un incidente que te afecte, te avisaremos.

## Cookies
Las explicamos en [Cookies](/politicas#cookies).` },
  cookies: { titulo: 'Cookies', texto: `Usamos solo lo necesario para que la tienda funcione. No usamos cookies de publicidad ni de estadísticas.

## Qué guardamos en tu navegador
- **Sesión:** mantiene tu cuenta abierta. Dura 30 días o hasta que cierres sesión.
- **Ingreso con Google:** protege el ingreso con Google. Dura 10 minutos.
- **Carrito:** recuerda los productos que elegiste. Queda en tu navegador hasta que lo vacíes.
- **Aviso de cookies:** recuerda que ya leíste el aviso.

Al iniciar sesión, Google puede usar sus propias cookies en su página.

## Cómo borrarlas
Puedes borrarlas desde la configuración de tu navegador. Si lo haces, se cerrará tu sesión y se vaciará el carrito.

Si más adelante agregamos cookies que no sean necesarias, te pediremos permiso antes de usarlas.` }
};
