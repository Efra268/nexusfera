# Inteligencia artificial

Hace falta una **clave de API**, distinta de las suscripciones ChatGPT Plus, Claude Pro, Gemini o SuperGrok: esas no sirven para conectar aplicaciones. Las claves van en `.env`, solo las lee el servidor y nunca llegan al navegador.

| Proveedor | Variable | Dónde se obtiene | Estado |
|---|---|---|---|
| OpenRouter (muchos modelos, algunos gratis) | `OPENROUTER_API_KEY` | openrouter.ai | **Probado con respuestas reales** |
| OpenAI | `OPENAI_API_KEY` | platform.openai.com | Programado, sin probar con clave |
| Pasarela de IA de Netlify | ninguna: la pone Netlify | incluida en el plan | **Probada en vivo** |
| Anthropic | `ANTHROPIC_API_KEY` | platform.claude.com | Programado, sin probar con clave |
| Google Gemini | `GEMINI_API_KEY` | aistudio.google.com | Programado, sin probar con clave |
| xAI Grok | `XAI_API_KEY` | console.x.ai | Programado, sin probar con clave |
| Modelos propios (Ollama, vLLM, LM Studio) | `OPEN_MODELS_BASE_URL`, `OPEN_MODELS_MODEL` | tu servidor | Probado con un servidor simulado |

Al poner la primera clave de un proveedor sin probar, haz una pregunta y mira **Administración, IA y costes**: si el nombre de un modelo no es correcto, ahí aparece el error y ahí se corrige, sin tocar código.

- **Elección de modelo.** Dos listas ordenadas: tareas rápidas y razonamiento. Se usa el primero disponible y, si falla, el siguiente.
- **Modelos gratuitos.** Sirven para probar, no para abrir al público: cupo diario pequeño y saturación frecuente. Una pregunta con tres especialistas tardó 32 segundos.
- **Costes.** Se registran tokens, coste, tiempo y fallos. Contrasta los precios de `core/model-router/config.ts` con cada proveedor. Hay un límite diario por persona.
- **Privacidad.** Se envía la pregunta, el historial de esa conversación y la publicación o noticia abierta. No se envían los mensajes privados. Algunos modelos gratuitos pueden entrenar con lo enviado: revisa sus condiciones.
- **Búsqueda por significado.** Con `OPENAI_API_KEY` usa embeddings de OpenAI. Sin ella, un método local que compara palabras y no entiende sinónimos.
- **Noticias.** El agente trabaja con titulares guardados y cita la fuente; no navega. Revisa las condiciones de cada RSS antes de un uso comercial.
