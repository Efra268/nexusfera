# Despliegue

## Netlify

Usa la base de datos, el almacén de archivos y la IA del propio Netlify: no hacen falta claves. Variables del sitio:

| Variable | Valor |
|---|---|
| `APP_URL` (solo producción) | `https://nexusfera.netlify.app` |
| `MEDIA_STORAGE` | `netlify` |
| `TRUST_PROXY` | `x-nf-client-connection-ip` |
| `AI_ECONOMY` | `1`: solo modelos baratos |
| `AI_SITE_DAILY` | `40`: consultas de IA al día entre todas las personas |
| `ADMIN_USER_ID` | el identificador de tu cuenta: la hace administradora al arrancar |
| `OPENAI_EMBEDDING_MODEL` | `off`: comparación de textos local, sin coste |

El plan gratuito da 300 créditos al mes. La base de datos despierta gasta unos 10 por hora y cada publicación en producción, 15: alcanza para probar, no para un público grande. Al agotarse, Netlify detiene **todos** los sitios de la cuenta hasta el mes siguiente. Por eso la aplicación deja de consultar al servidor cuando nadie toca la pestaña durante dos minutos.

## Servidor propio

Necesitas un servidor con Docker, un dominio y HTTPS. La imagen Docker aún no se ha construido en un entorno real.

1. En `.env`: `APP_URL=https://tu-dominio.com`, `TRUST_PROXY=1`, `POSTGRES_PASSWORD` y una clave de IA.
2. Arranca:

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml up -d --build
```

3. Pon delante un proxy HTTPS hacia el puerto 3000, por ejemplo Caddy: `tu-dominio.com { reverse_proxy localhost:3000 }`.
4. Crea tu cuenta y hazte administrador:

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml exec web npm run make-admin -- tu@correo.com
```

`/healthz` comprueba la aplicación y la base de datos. Copia a diario la base (`pg_dump`) y el volumen `uploads`, y ensaya la recuperación: no está automatizado. Varias copias de la aplicación deben compartir `UPLOAD_DIR`.

## Antes de abrir al público

- [ ] Revisión legal de condiciones, privacidad y edad mínima en cada país.
- [ ] Personas de moderación y un protocolo para casos de menores, incluida la denuncia a las autoridades.
- [ ] Correo para verificar cuentas y recuperar contraseñas (no está hecho).
- [ ] Auditoría de seguridad externa y prueba de carga.
- [ ] Claves de IA de pago con límite de gasto.
