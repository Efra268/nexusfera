# Informe de pruebas

22 de diciembre de 2026.

| Qué | Resultado |
|---|---|
| Servidor, base integrada | 57 de 57 |
| Servidor, PostgreSQL 16 con pgvector | 57 de 57 (GitHub Actions) |
| Navegador, versión de producción sobre PostgreSQL 16 | 33 de 33 pasos, sin errores en consola ni servidor |
| IA real por OpenRouter, modelos gratuitos | Tres especialistas: plan en 2,7 s, respuesta en 32 s |
| Batería de ataques (servidor) | 24 intentos de intrusión bloqueados: sesiones, roles, acceso a datos ajenos, CSRF, inyección SQL, subida de archivos, protección de menores | 
| Instalador en Linux, sin Node.js previo | Instalación, icono, uso como web y como app, cierre y datos conservados |
| Instalador en Windows (GitHub Actions) | Instalación, icono, uso como web y como app, cierre y datos conservados |
| App instalable, según Chromium | Sin errores de instalación; pantalla propia sin conexión |
| En vivo, en el alojamiento anterior | Dos personas (ordenador y tamaño de móvil): registro, foto, vídeo de 7 MB, reacción, Nexus en 3,5 s, ejercicios, chat y noticias |
| Noticias reales | Titulares recibidos y comparación abierta |

La prueba de navegador recorre, en ordenador y tamaño de móvil: registro, foto, vídeo, encuesta, reacciones, citas, traducción, comentarios, Nexus, ejercicios, chats, grupos, canales, comunidades privadas, temas, noticias, búsqueda de personas, mensajes y publicaciones fijados, verificación, ajustes, denuncia, suspensión, apelación, administración, inyección de código y borrado de cuenta. En ella las respuestas de IA están simuladas.

**Sin comprobar:** claves propias de OpenAI, Anthropic, Gemini y xAI; construcción de la imagen Docker; Safari y Firefox; lectores de pantalla; muchas personas a la vez.

El instalador se prueba además en Windows, macOS y Linux con cada cambio: pestaña *Actions* de GitHub.

## Repetirlas

```bash
python tests/launcher.py
```

```bash
npm test
```
```bash
npm run build
```
```bash
npm run test:e2e
```

La última necesita Playwright con Chromium. Con `TEST_DATABASE_URL` ambas usan un PostgreSQL vacío.

También se instaló desde cero a partir del ZIP: instalar, cargar la demostración, arrancar en modo desarrollo e iniciar sesión.
