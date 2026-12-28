# Inteligencia artificial

Hace falta una **clave de API**, distinta de las suscripciones ChatGPT Plus, Claude Pro, Gemini o SuperGrok: esas no sirven para conectar aplicaciones. Las claves van en `.env`, solo las lee el servidor y nunca llegan al navegador.

| Proveedor | Variable | Dónde se obtiene | Estado |
|---|---|---|---|
| OpenRouter (muchos modelos, algunos gratis) | `OPENROUTER_API_KEY` | openrouter.ai | **Probado con respuestas reales** |
| Groq (gratis, muy rápido) | `GROQ_API_KEY` | console.groq.com/keys | Adaptador probado; clave gratuita |
| NVIDIA NIM (gratis, modelos grandes) | `NVIDIA_API_KEY` | build.nvidia.com | Adaptador probado; clave gratuita |
| Cloudflare Workers AI (10.000 neuronas/día gratis) | `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_AI_TOKEN` | api.cloudflare.com | Cupo propio, independiente de los demás |
| LLM7 (sin clave, de reserva) | `LLM7_ENABLED=1` | api.llm7.io | Compartido y de mejor esfuerzo: puede dejar de funcionar |
| OpenAI | `OPENAI_API_KEY` | platform.openai.com | Programado, sin probar con clave |
| Pasarela de IA de Netlify | ninguna: la pone Netlify | incluida en el plan | **Probada en vivo** |
| Anthropic | `ANTHROPIC_API_KEY` | platform.claude.com | Programado, sin probar con clave |
| Google Gemini | `GEMINI_API_KEY` | aistudio.google.com | Programado, sin probar con clave |
| xAI Grok | `XAI_API_KEY` | console.x.ai | Programado, sin probar con clave |
| Modelos propios (Ollama, vLLM, LM Studio) | `OPEN_MODELS_BASE_URL`, `OPEN_MODELS_MODEL` | tu servidor | Probado con un servidor simulado |

Al poner la primera clave de un proveedor sin probar, haz una pregunta y mira **Administración, IA y costes**: si el nombre de un modelo no es correcto, ahí aparece el error y ahí se corrige, sin tocar código.

- **Elección de modelo.** Dos listas ordenadas: tareas rápidas y razonamiento. Se usa el primero disponible y, si falla, el siguiente. Si pones una clave gratuita de Groq o NVIDIA, Nexus las usa automáticamente como alternativas.
- **Mejoras de Nexus.** Cada respuesta indica qué modelo la generó; si se corta por longitud puedes pulsar «Continuar», y «Regenerar» rehace la última respuesta.
- **Modelos gratuitos.** Sirven para probar, no para abrir al público: cupo diario pequeño y saturación frecuente. Una pregunta con tres especialistas tardó 32 segundos.
- **Costes.** Se registran tokens, coste, tiempo y fallos. Contrasta los precios de `core/model-router/config.ts` con cada proveedor. Hay un límite diario por persona.
- **Privacidad.** Se envía la pregunta, el historial de esa conversación y la publicación o noticia abierta. No se envían los mensajes privados. Algunos modelos gratuitos pueden entrenar con lo enviado: revisa sus condiciones.
- **Búsqueda por significado.** Con `OPENAI_API_KEY` usa embeddings de OpenAI. Sin ella, un método local que compara palabras y no entiende sinónimos.
- **Noticias.** El agente trabaja con titulares guardados y cita la fuente; no navega. Revisa las condiciones de cada RSS antes de un uso comercial.

## Leer páginas web

Al pegar un enlace en Nexus, el especialista «Web» abre la página con [browser-use](https://github.com/browser-use/browser-use) y responde con su texto, también si la página se dibuja con JavaScript. Es opcional:

```bash
python nexusfera.py navegador
```

Necesita Python 3.11 o superior y Chrome, Edge, Brave o Chromium. Sin instalarlo, Nexus sigue como siempre.

- **Dónde funciona.** En tu ordenador o en un servidor propio. **No en Netlify**, que no puede ejecutar Python ni un navegador; allí el especialista no aparece. En un servidor propio, instala `browser-use==1.0.12` en un entorno virtual y pon la ruta de su Python en `NEXUS_WEB_PYTHON`. La imagen de Docker no lo incluye.
- **Qué hace.** Abre hasta dos enlaces por pregunta, solo los que escribió la persona, y lee su texto. En la consulta privada desde un chat cifrado no abre ninguno. No inicia sesión, no pulsa, no rellena formularios ni sigue enlaces. Cada página usa un navegador nuevo que se borra al terminar, y hay dos abiertos como máximo.
- **Qué no usa.** El agente autónomo de browser-use, que ejecuta código escrito por el modelo: en una red social, una página con instrucciones ocultas podría controlar el servidor. Tampoco su nube ni su telemetría, que va desactivada.
- **Límites.** Algunas webs rechazan los navegadores automáticos o piden iniciar sesión; Nexus dirá que no pudo leerlas. No atraviesa un proxy de empresa. El servidor visita la página con su propia dirección IP.
- **Pruebas.** `.runtime/browser-use/bin/python tests/reader.py`
