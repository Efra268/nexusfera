<p align="center"><img src="apps/web/public/brand/logo.png" width="420" alt="NEXUSFERA"></p>

# NEXUSFERA

**En línea:** https://nexusfera.onrender.com

Ecosistema social con inteligencia artificial: red social, aprendizaje, mensajes, comunidades y noticias.

## Instalarla

Solo necesitas [Python](https://www.python.org/downloads/) 3.8 o superior. [Descarga el ZIP](https://github.com/Efra268/nexusfera/archive/refs/heads/main.zip), descomprímelo, abre una terminal en la carpeta y ejecuta (en Mac y Linux, `python3`):

```bash
python nexusfera.py instalar
```

Instala lo que falte, incluido Node.js, y crea el icono de NEXUSFERA en el escritorio (en Mac, en Aplicaciones de tu usuario). La primera vez tarda unos minutos.

| Quiero… | Orden |
|---|---|
| Abrirla como aplicación, en su ventana | el icono, o `python nexusfera.py` |
| Abrirla como página web | `python nexusfera.py web` |
| Verla también en el móvil, por mi wifi | `python nexusfera.py web --red` |
| Activar la IA con mi clave ([cómo conseguirla](documentation/IA.md)) | `python nexusfera.py clave` |
| Añadir contenido de demostración | `python nexusfera.py demo` |
| Hacer administradora una cuenta ya creada | `python nexusfera.py admin tu@correo.com` |

La ventana propia usa Chrome, Edge o Brave; si no hay ninguno, se abre en tu navegador. Tus datos quedan en la carpeta `.data`: no la borres. Para que la usen otras personas por Internet, mira [Despliegue](documentation/DESPLIEGUE.md). Allí, con HTTPS, también se instala como app en el móvil desde el navegador.

Para programar: `npm install` y `npm run dev`. Antes de subir cambios: `npm run typecheck`, `npm test` y `npm run build`. Otras órdenes: `npm run db:migrate`, `npm run db:demo` (solo en local; la contraseña se genera y se muestra, o se fija con `DEMO_PASSWORD`), `npm run make-admin -- tu@correo.com` y `npm run docs:api`.

## En producción (Render + Neon)

Cada cambio en `main` se publica solo. Las variables se ponen en Render, nunca en el repositorio; la lista completa está en [.env.example](.env.example). Las principales:

| Variable | Para qué |
|---|---|
| `APP_URL` | `https://nexusfera.onrender.com` |
| `DATABASE_URL` | PostgreSQL de Neon |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` | IA (basta una; Gemini además lee fotos y escaneos) |
| `MEDIA_STORAGE=r2` y `R2_*` | fotos y videos en Cloudflare R2 |
| `CRON_SECRET` | protege la dirección de tareas programadas |
| `STRIPE_*` | suscripción (opcional) |

### Monitor externo

La app no se visita a sí misma. El plan gratis de Render se duerme tras unos 15 minutos sin visitas; para evitarlo, y para que salgan las publicaciones programadas y los avisos, configura un monitor externo (cron-job.org, UptimeRobot…) cada 10 minutos:

- `https://nexusfera.onrender.com/healthz`
- `https://nexusfera.onrender.com/api/cron/refresh?key=TU_CRON_SECRET`

## Documentación

- [Arquitectura y agentes](documentation/ARQUITECTURA.md)
- [Inteligencia artificial: proveedores, costes, privacidad](documentation/IA.md)
- [API](documentation/API.md)
- [Despliegue](documentation/DESPLIEGUE.md)
- [Seguridad: qué hay y qué falta](documentation/SEGURIDAD.md)
- [Rotación de secretos y accesos](documentation/ROTACION.md)
- [Pruebas](documentation/PRUEBAS.md)
- [Lista de comprobación de diseño](documentation/DISENO_CHECKLIST.md)
- [Hoja de ruta](documentation/HOJA_DE_RUTA.md)

## Carpetas

```
apps/web          la aplicación (Next.js)
nexusfera.py      instalador y lanzador
core              orquestador, contexto, elección de modelo, eventos
agents            ciencias, humanidades, debate, noticias, creación, traducción
integrations      OpenAI, Anthropic, Google Gemini, xAI, OpenRouter, modelos propios
database          migraciones y órdenes de administración
modules           cuentas, red social, mensajes, comunidades, aprendizaje, noticias, moderación, API
security          contraseñas, límites, auditoría, control de archivos
infrastructure    Docker
tests             servidor (Vitest) y navegador (Playwright)
```
