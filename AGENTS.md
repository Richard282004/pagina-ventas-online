# Tienda online

Tienda con panel de administración. Cloudflare Workers + D1, JavaScript sin framework ni compilación. Textos en español de Chile, precios en pesos enteros.

- `src/worker.js`: login con Google, permisos, API de la tienda y del panel.
- `schema.sql`: base de datos inicial. Se aplica sola en la primera visita.
- `public/index.html` y `public/tienda.js`: tienda. `public/admin.html` y `public/admin.js`: panel.
- `migraciones/`: cambios posteriores a la base, en orden.
- `src/legales.js`: textos legales iniciales. Los publicados se editan en el panel y se guardan por versión.
- `public/politicas.html`, `politicas.js` y `legal.js`: página legal y su formato.
- `pruebas/api.py`: pruebas de compra, stock y permisos.

## Reglas
- Cada cambio en `main` se publica solo. Para cambios grandes usa una rama y un pull request.
- No edites `schema.sql` una vez publicado. Para cambiar la base, crea un archivo en `migraciones/` y súmalo al final de `MIGRACIONES` en `worker.js`, sin borrar datos.
- Precios, envío, descuentos, stock y permisos se validan siempre en el servidor.
- Todo dato que se muestre en HTML pasa por `esc()`. Las consultas usan `bind()`.
- La seguridad del contenido (`public/_headers`) no permite scripts en línea.
- Nunca subas claves ni `.dev.vars`. Los secretos viven en Cloudflare.
- Nada inventado en la tienda: sin reseñas, cantidad de clientes, stock ni descuentos falsos. Las opiniones salen solo de pedidos entregados.
- Solo hay cookies necesarias. No agregues analítica, píxeles ni recursos de otros sitios sin pedir consentimiento antes de cargarlos y sin actualizar los textos legales.
- En celular respeta `env(safe-area-inset-*)`, campos de 16px y botones de 44px.
- Texto de clientes siempre por `texto()`, cuerpos por `cuerpo()` o `bytes()`, y rutas que se puedan adivinar por `limita()`.
- Nada de datos personales en direcciones ni en `console`.
- Antes de unir un cambio corre `npm test` y `npm run seguridad`.
- Roles: `dueno` (variable OWNER_EMAIL), `admin`, `operador` (solo pedidos, sin ver costos).

## Probar
1. Copia `.dev.vars.example` a `.dev.vars` y pon `OWNER_EMAIL=duena@ejemplo.cl`.
2. `npm install`, `npm run dev`, abre `http://localhost:8787` y luego `npm run ejemplo`.
3. Entra sin Google en `/auth/dev?email=duena@ejemplo.cl&volver=/admin` (solo funciona en localhost).
4. `npm test` con una base local nueva (borra `.wrangler` para reiniciarla).
