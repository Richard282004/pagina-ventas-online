# Tienda online

## Publicar por primera vez (todo desde el navegador)

1. **GitHub:** sube este proyecto a un repositorio privado llamado `pagina-ventas-online`.
2. **Cloudflare:** en Workers & Pages, crea una aplicación importando ese repositorio. Nombre: `pagina-ventas-online`. Comando de despliegue: `npx wrangler deploy`. La base de datos se crea sola.
3. **Google Cloud:** en Google Auth Platform, configura la pantalla de consentimiento como externa y crea un cliente OAuth de tipo "Aplicación web". En URI de redireccionamiento pon `https://TU-DIRECCION/auth/callback`, con la dirección que te dio Cloudflare. Publica la app para que cualquiera pueda entrar.
4. **Cloudflare, Settings, Variables and Secrets del Worker:** agrega como secretos:
   - `OWNER_EMAIL`: tu correo de Google. Es la cuenta dueña del panel.
   - `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`: los que te dio Google.
5. Entra a `https://TU-DIRECCION/admin`, crea tus productos y revisa Envíos y Tienda.

No configures `DEV_LOGIN` en Cloudflare. Si luego usas un dominio propio, agrega también su `/auth/callback` en Google.

Para cargar los productos de ejemplo, abre la tienda una vez y pega `ejemplo.sql` en la consola de la base D1.

## Modificarla después

- **Productos, precios, envíos, cupones, textos, colores y permisos:** desde `/admin`, en cualquier dispositivo.
- **Código:** desde Claude o ChatGPT conectados a este repositorio. Al llegar un cambio a `main`, Cloudflare lo publica.
