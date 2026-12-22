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

Necesitas un servidor con Docker, un dominio y HTTPS. La instalación se prueba entera, con copia y restauración, en cada cambio (`npm run test:docker`).

1. En `.env`: `APP_URL=https://tu-dominio.com`, `TRUST_PROXY=1`, `POSTGRES_PASSWORD` y una clave de IA.
2. Arranca:

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml up -d --build
```

3. Pon delante un proxy HTTPS hacia el puerto 3000, por ejemplo Caddy, con este `Caddyfile`:

```
tu-dominio.com {
  reverse_proxy localhost:3000
}
```

4. Crea tu cuenta y hazte administrador:

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml exec web npm run make-admin -- tu@correo.com
```

`/healthz` comprueba la aplicación y la base de datos. Varias copias de la aplicación deben compartir `UPLOAD_DIR`.

### Copias de seguridad

El servicio `backup` arranca con lo demás y hace una copia al día de la base de datos y de los archivos subidos, en la carpeta `backups` del proyecto. Guarda las 14 últimas; los archivos que no cambian ocupan una sola vez. Se ajusta en `.env` con `BACKUP_DIR` y `BACKUP_KEEP`. Las copias contienen mensajes privados: solo puede leerlas el administrador del servidor (`root`).

**Llévalas además a otro lugar.** Si se pierde el disco del servidor, se pierden también. Por ejemplo, cada noche desde otra máquina: `rsync -aH root@tu-servidor:/ruta/nexusfera/backups/ copias/`.

En estas órdenes, `dc` abrevia `docker compose --env-file .env -f infrastructure/docker-compose.yml`; para usarla tal cual:

```bash
alias dc='docker compose --env-file .env -f infrastructure/docker-compose.yml'
```

| Quiero… | Orden |
|---|---|
| Saber si las copias van al día | `dc ps`: `backup` sale `unhealthy` si la última tiene más de 26 horas |
| Ver qué ha pasado | `dc logs backup` |
| Ver las copias | `dc run --rm backup list` |
| Hacer una ahora, por ejemplo antes de actualizar | `dc run --rm backup now` |
| Ensayar la recuperación sin tocar nada (hazlo cada mes) | `dc run --rm backup check` |

Restaurar la última copia, o la que indiques detrás de `restore`:

```bash
dc stop web
```
```bash
dc run --rm restore
```
```bash
dc up -d
```

Se pierde lo escrito después de la copia, pero la base sustituida no se borra: queda como `nexusfera_before_<fecha>`. Cuando compruebes que todo está bien, elimínala con `dc exec db dropdb -U nexusfera nexusfera_before_<fecha>`. En un servidor nuevo, instala Docker, trae el proyecto, `.env` y la carpeta `backups`, ejecuta `dc build` y luego `dc run --rm restore` y `dc up -d`.

Nadie recibe un aviso si una copia falla: hay que mirar `dc ps`, o vigilarlo con otra herramienta.

## Antes de abrir al público

- [ ] Revisión legal de condiciones, privacidad y edad mínima en cada país.
- [ ] Personas de moderación y un protocolo para casos de menores, incluida la denuncia a las autoridades.
- [ ] Correo para verificar cuentas y recuperar contraseñas (no está hecho).
- [ ] Auditoría de seguridad externa y prueba de carga.
- [ ] Claves de IA de pago con límite de gasto.
