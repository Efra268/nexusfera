# Despliegue

## Netlify

Usa la base de datos, el almacén de archivos y la IA del propio Netlify: no hacen falta claves. Variables del sitio:

| Variable | Valor |
|---|---|
| `APP_URL` (solo producción) | la dirección pública de tu sitio |
| `MEDIA_STORAGE` | `netlify` |
| `TRUST_PROXY` | `x-nf-client-connection-ip` |
| `AI_ECONOMY` | `1`: solo modelos baratos |
| `AI_SITE_DAILY` | `40`: consultas de IA al día entre todas las personas |
| `ADMIN_USER_ID` | el identificador de tu cuenta: la hace administradora al arrancar |
| `OPENAI_EMBEDDING_MODEL` | `off`: comparación de textos local, sin coste |

El plan gratuito da 300 créditos al mes. La base de datos despierta gasta unos 10 por hora y cada publicación en producción, 15: alcanza para probar, no para un público grande. Al agotarse, Netlify detiene **todos** los sitios de la cuenta hasta el mes siguiente. Por eso la aplicación deja de consultar al servidor cuando nadie toca la pestaña durante dos minutos.

## Oracle Cloud "Always Free" + Docker (independiente, recomendado)

Una máquina siempre encendida y gratis, con todo dentro (app, base de datos con pgvector, archivos en disco, tareas programadas y HTTPS automático). Sin créditos por despliegue. La gestionas tú.

1. Crea una cuenta en [Oracle Cloud Free](https://www.oracle.com/cloud/free/) (pide tarjeta, no cobra en Always Free).
2. Crea una instancia **Always Free – Ampere A1 (ARM)** con Ubuntu (hasta 2 CPU / 12 GB). En la red de la instancia (Security List) y en el cortafuegos de Ubuntu, **abre los puertos 80 y 443**.
3. Apunta tu dominio: un registro DNS tipo **A** hacia la **IP pública** de la instancia.
4. Conéctate por SSH e instala Docker:

```bash
curl -fsSL https://get.docker.com | sh
```
```bash
git clone https://github.com/Efra268/nexusfera && cd nexusfera
```
```bash
cp .env.example .env
```

5. Edita `.env`: `DOMAIN=tudominio.com`, `APP_URL=https://tudominio.com`, `TRUST_PROXY=1`, `POSTGRES_PASSWORD=` (inventa una), y al menos una clave de IA (`OPENROUTER_API_KEY` o `GROQ_API_KEY`). Deja `MEDIA_STORAGE` vacío (archivos en disco).
6. Arranca (Caddy saca el certificado HTTPS solo):

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml up -d --build
```

7. Hazte administrador:

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml exec web npm run make-admin -- tu@correo.com
```

Copias de seguridad: `pg_dump` de la base y el volumen `uploads`, a diario y guardadas fuera del servidor.

## Render + Neon (rápido de montar)

Gestionado y sin tarjeta, pero el servicio gratis se duerme a los ~15 min sin visitas (despierta en ~1 min) y su disco es temporal.

1. **Base de datos:** crea un Postgres en [Neon](https://neon.com) y activa pgvector (`CREATE EXTENSION IF NOT EXISTS vector;`). Copia la cadena de conexión.
2. **App:** en [Render](https://render.com) → **New → Blueprint** → elige este repo. Usa el `render.yaml` incluido (construye con el Dockerfile).
3. En las variables del servicio: `DATABASE_URL` (la de Neon), una clave de IA, y `APP_URL` con la URL de Render (tras el primer despliegue, y vuelve a desplegar).
4. `/healthz` en verde = listo. Para ser administrador, en la Shell de Render: `npm run make-admin -- tu@correo.com`.
5. **Fotos y vídeos permanentes:** el disco gratis de Render se borra al reiniciar; cuando quieras, añadimos [Cloudflare R2](https://www.cloudflare.com/developer-platform/products/r2/) (10 GB gratis) con un pequeño conector de almacenamiento.

`/healthz` comprueba la aplicación y la base de datos en cualquier despliegue.

## Antes de abrir al público

- [ ] Revisión legal de condiciones, privacidad y edad mínima en cada país.
- [ ] Personas de moderación y un protocolo para casos de menores, incluida la denuncia a las autoridades.
- [ ] Correo para verificar cuentas y recuperar contraseñas (no está hecho).
- [ ] Auditoría de seguridad externa y prueba de carga.
- [ ] Claves de IA de pago con límite de gasto.
