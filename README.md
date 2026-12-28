<p align="center"><img src="apps/web/public/brand/logo.png" width="420" alt="NEXUSFERA"></p>

# NEXUSFERA

**En línea:** https://nexusfera.netlify.app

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
| Que Nexus lea los enlaces que le pegues | `python nexusfera.py navegador` |
| Añadir contenido de demostración | `python nexusfera.py demo` |
| Hacer administradora una cuenta ya creada | `python nexusfera.py admin tu@correo.com` |

La ventana propia usa Chrome, Edge o Brave; si no hay ninguno, se abre en tu navegador. Tus datos quedan en la carpeta `.data`: no la borres. Para que la usen otras personas por Internet, mira [Despliegue](documentation/DESPLIEGUE.md). Allí, con HTTPS, también se instala como app en el móvil desde el navegador.

Para programar: `npm install` y `npm run dev`.

## Documentación

- [Arquitectura y agentes](documentation/ARQUITECTURA.md)
- [Inteligencia artificial: proveedores, costes, privacidad](documentation/IA.md)
- [API](documentation/API.md)
- [Despliegue](documentation/DESPLIEGUE.md)
- [Seguridad: qué hay y qué falta](documentation/SEGURIDAD.md)
- [Pruebas](documentation/PRUEBAS.md)
- [Lista de comprobación de diseño](documentation/DISENO_CHECKLIST.md)
- [Hoja de ruta](documentation/HOJA_DE_RUTA.md)

## Carpetas

```
apps/web          la aplicación (Next.js)
nexusfera.py      instalador y lanzador
core              orquestador, contexto, elección de modelo, eventos
agents            ciencias, humanidades, debate, noticias, creación, traducción, web
integrations      OpenAI, Anthropic, Google Gemini, xAI, OpenRouter, modelos propios, lector web (browser-use)
database          migraciones y órdenes de administración
modules           cuentas, red social, mensajes, comunidades, aprendizaje, noticias, moderación, API
security          contraseñas, límites, auditoría, control de archivos
infrastructure    Docker
tests             servidor (Vitest) y navegador (Playwright)
```
