# Guía de claves (variables de entorno) — NEXUSFERA

Dónde ponerlas: **Render → tu servicio → Environment → Environment Variables**.
Tras guardar, Render vuelve a desplegar solo. La base de datos (Neon) persiste; el
contenedor es efímero, así que **todo secreto vive aquí, nunca en el repositorio**.

Leyenda: **[obligatoria]** sin ella la app no funciona · **[recomendada]** · **[opcional]**.

---

## 1) Esenciales (ya las tienes puestas)

| Clave | Para qué | Ejemplo / nota |
|---|---|---|
| `DATABASE_URL` | **[obligatoria]** Conexión a Postgres (Neon). Aplica las migraciones sola. | `postgres://…` de Neon |
| `APP_URL` | **[recomendada]** URL pública. Activa cookies `secure` cuando empieza por `https://`. | `https://nexusfera.onrender.com` |

> En Render también sirve `RENDER_EXTERNAL_URL` como URL de respaldo.

---

## 2) Inteligencia artificial (hace falta **al menos una**)

El router prueba los proveedores en orden y salta al siguiente si uno falla. Gemini
va primero por su cuota gratuita.

| Clave | Para qué | Cómo obtenerla |
|---|---|---|
| `GEMINI_API_KEY` | **[recomendada]** Modelo principal (NexusIA y Aprender). | aistudio.google.com → API key (gratis) |
| `GROQ_API_KEY` | **[recomendada]** Proveedor IA **y** subtítulos de voz (Whisper). | console.groq.com → API Keys (gratis) |
| `OPENROUTER_API_KEY` | [opcional] Más modelos de respaldo gratuitos. | openrouter.ai |
| `OPENAI_API_KEY` | [opcional] Respaldo IA **y** mejora la búsqueda semántica (embeddings). | platform.openai.com (de pago) |
| `XAI_API_KEY`, `NVIDIA_API_KEY`, `LLM7_API_KEY`, `ANTHROPIC_API_KEY` | [opcional] Respaldos adicionales. | Cada proveedor |

Ajustes opcionales del router: `GEMINI_MODEL`, `GEMINI_DEEP_MODEL`, `AI_ECONOMY`,
`AI_SITE_DAILY` (tope global diario), `AI_MAX_UPLOAD_MB` (tamaño máx. de material, 50 por defecto).

---

## 3) Novedades de estas fases

### Notas de voz con subtítulos (Fase 3B)
| Clave | Para qué |
|---|---|
| `GROQ_API_KEY` | **Activa los subtítulos** (Whisper `whisper-large-v3` vía Groq). Sin ella, la nota de voz se **graba y se reproduce igual**, pero sin subtítulo. |
| `WHISPER_MODEL` | [opcional] Cambia el modelo, o `off` para desactivar transcripción. |

### Búsqueda semántica (Fase 3A)
| Clave | Para qué |
|---|---|
| `OPENAI_API_KEY` + `OPENAI_EMBEDDING_MODEL` | [opcional] Embeddings reales (entiende sinónimos). **Sin ella funciona igual** con un método local por palabras; solo mejora la relevancia. `OPENAI_EMBEDDING_MODEL=off` lo desactiva. |

### Web Push / notificaciones (Fase 2A)
| Clave | Para qué |
|---|---|
| `VAPID_PUBLIC_KEY` | **[para push]** Clave pública VAPID. |
| `VAPID_PRIVATE_KEY` | **[para push]** Clave privada VAPID. |
| `VAPID_SUBJECT` | [opcional] Contacto. Por defecto `mailto:hola@nexusfera.app`. |

Genera el par de claves una sola vez (en tu PC, con el proyecto):

```bash
npx web-push generate-vapid-keys
```

Copia `Public Key` → `VAPID_PUBLIC_KEY` y `Private Key` → `VAPID_PRIVATE_KEY`.
Sin estas claves, los botones de notificaciones simplemente no hacen nada (no rompe nada).

### Caché distribuida (Fase 1) — opcional
| Clave | Para qué |
|---|---|
| `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | [opcional] Caché compartida entre instancias. Sin ellas se usa caché en memoria, que ya funciona. |

---

## 4) Almacenamiento de archivos (imágenes, vídeo, voz)

| Clave | Para qué |
|---|---|
| `MEDIA_STORAGE` | `db` (por defecto): guarda los bytes en Postgres, **sobrevive a reinicios**. `disk`: carpeta local (se borra en Render). Pon R2 (abajo) si crece el uso. |
| `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | [opcional] Cloudflare R2 (S3). Si defines `MEDIA_STORAGE` para R2, los archivos viven fuera de la base. |

> Nota: con `MEDIA_STORAGE=db` las notas de voz y fotos ya persisten sin configurar R2.

---

## 5) Correo (verificación, avisos) — opcional

| Clave | Para qué |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Envío de correos. Sin esto, la app funciona pero no manda emails. |

---

## 6) Otras (normalmente no hacen falta)

| Clave | Para qué |
|---|---|
| `SENTRY_DSN` | [opcional] Reporte de errores a Sentry (si instalas `@sentry/node`). |
| `ADMIN_USER_ID` | [opcional] Marca un usuario como administrador por id. |
| `TRUST_PROXY` | [opcional] Si hay un proxy delante, para leer bien la IP real. |
| `CORS_ORIGINS` | [opcional] Orígenes permitidos, separados por comas. |

---

## Qué pasa si no pones las opcionales

Todo sigue funcionando con degradación elegante:

- Sin `GROQ_API_KEY` → notas de voz **sin subtítulos**.
- Sin `OPENAI_API_KEY` → búsqueda semántica con **método local** (por palabras).
- Sin claves `VAPID_*` → los botones de notificaciones **no hacen nada**.
- Sin `UPSTASH_*` → caché **en memoria**.
- Sin `R2_*` → archivos **en Postgres** (`MEDIA_STORAGE=db`).

## Prioridad recomendada para ti

1. `GEMINI_API_KEY` (si no la tienes ya) — IA principal.
2. `GROQ_API_KEY` — subtítulos de voz + respaldo de IA. **Gratis.**
3. `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` — notificaciones push.
4. (Opcional) `OPENAI_API_KEY` — búsqueda semántica de mayor calidad.
