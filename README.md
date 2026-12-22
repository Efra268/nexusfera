<p align="center"><img src="apps/web/public/brand/logo.png" width="420" alt="NEXUSFERA"></p>

# NEXUSFERA

Ecosistema social con inteligencia artificial: red social, aprendizaje, mensajes, comunidades y noticias.

## Ponerlo en marcha

Necesitas Node.js 22 o superior. No hace falta instalar base de datos para probar.

```bash
npm install
```
```bash
cp .env.example .env
```

Pon una clave de IA en `.env` ([cómo conseguirla](documentation/IA.md)). Sin clave funciona todo menos Nexus, y la aplicación lo dice. Si quieres contenido de demostración, claramente etiquetado:

```bash
npm run db:demo
```
```bash
npm run dev
```

Abre http://localhost:3000. Para ser administrador, crea tu cuenta, para la aplicación y ejecuta:

```bash
npm run make-admin -- tu@correo.com
```

## Documentación

- [Arquitectura y agentes](documentation/ARQUITECTURA.md)
- [Inteligencia artificial: proveedores, costes, privacidad](documentation/IA.md)
- [API](documentation/API.md)
- [Despliegue](documentation/DESPLIEGUE.md)
- [Seguridad: qué hay y qué falta](documentation/SEGURIDAD.md)
- [Pruebas](documentation/PRUEBAS.md)
- [Hoja de ruta](documentation/HOJA_DE_RUTA.md)

## Carpetas

```
apps/web          la aplicación (Next.js)
core              orquestador, contexto, elección de modelo, eventos
agents            ciencias, humanidades, debate, noticias, creación, traducción
integrations      OpenAI, Anthropic, Google Gemini, xAI, OpenRouter, modelos propios
database          migraciones y órdenes de administración
modules           cuentas, red social, mensajes, comunidades, aprendizaje, noticias, moderación, API
security          contraseñas, límites, auditoría, control de archivos
infrastructure    Docker
tests             servidor (Vitest) y navegador (Playwright)
```
