# Lista de comprobación de diseño

Traducción al español, resumida, de [Front-End Design Checklist](https://github.com/thedaviddias/Front-End-Design-Checklist), de David Dias (licencia CC0 1.0), versión `7731755` del 10 de diciembre de 2024. Conserva los 35 puntos; las imágenes, los ejemplos y los recursos adicionales están en el original.

Es una plantilla para revisar cada diseño antes de programarlo: las casillas vacías no indican el estado actual de Nexusfera. Algunos puntos hablan de Photoshop o Sketch; si se usa otra herramienta, vale el equivalente.

## 1. Requisitos de diseño

### 1.1 Rejilla

- [ ] El diseño incluye una **rejilla** explícita y la especificación técnica la detalla (ancho, separación, número de columnas).
- [ ] Se **conoce el sistema de rejilla** elegido (alineación, desplazamiento, anidado) y no se sustituye por márgenes manuales innecesarios.
- [ ] Antes de los componentes, se **construyen todas las plantillas** solo con la rejilla.

### 1.2 Colores

- [ ] **Todos los colores tienen nombre**, por tono o por uso, y se comparten con desarrollo.
- [ ] Están definidos los **estados de color** de botones, enlaces y campos, sobre fondo claro y oscuro y con texto claro y oscuro.
- [ ] Todos los colores, o al menos los principales, son **accesibles** (contraste suficiente).

### 1.3 Fuentes y textos

- [ ] Se entregan las fuentes de escritorio (TTF u OTF) y las web (**WOFF, WOFF2 y TTF**), con licencia adecuada.
- [ ] Están especificadas las **fuentes de reserva**.
- [ ] El **peso total** de las fuentes web, con todas sus variantes, no supera 1-2 MB.
- [ ] En lo posible, **los textos están en su idioma real**, no en texto de relleno. Si hay varios idiomas, el diseño admite textos más largos.

### 1.4 Enlaces y navegación

- [ ] Todos los **enlaces tienen definidos sus estados**: normal, hover, foco, activo y visitado.
- [ ] Hay vistas de todos los estados de la navegación (hover, activo/página actual).

### 1.5 Imágenes e iconos

- [ ] Hay un **favicon** en PNG de al menos 512 × 512 px.
- [ ] Todos los iconos están en **SVG**, con las mismas dimensiones cuadradas, en negro y en una carpeta aparte.
- [ ] El **nombre de cada icono** empieza por `icon-`, en minúsculas y con guiones.

### 1.6 Formularios y botones

- [ ] Todos los formularios tienen un título que sirve de leyenda.
- [ ] Hay ejemplos de los **estados de todos los campos** (al menos foco e inactivo).
- [ ] Están **todos los mensajes de error**, con texto, posición y color claros y coherentes, y distintos según el error.
- [ ] Se indica qué campos son **obligatorios u opcionales**.
- [ ] Los **botones primarios y secundarios** se distinguen con claridad y siguen las prácticas habituales.
- [ ] Hay ejemplos de los **estados de los botones**: normal, hover, foco, pulsado e inactivo.
- [ ] Hay botones con **indicador de carga**, aplicable a cualquier botón.

### 1.7 Diseño adaptable

- [ ] La **versión móvil** se entrega antes o a la vez que la de escritorio.
- [ ] Se entrega la **versión de tableta** cuando hace falta.

### 1.8 Guía de estilo y componentes

- [ ] El diseño de cada página está **basado en componentes** (diseño atómico).
- [ ] Hay una **guía de estilo** con todos los elementos, componentes, estilos y dimensiones.

### 1.9 Archivos de entrega

- [ ] Se entregan al menos **2 PSD** (móvil y escritorio; tableta si procede) o **1 archivo de Sketch**.
- [ ] Los **archivos están limpios**, sin capas vacías ni innecesarias.
- [ ] Está diseñada la página de **error 404** (y, si procede, la 500).
- [ ] Están diseñadas todas las **ventanas emergentes y alertas**.
- [ ] En PSD con varias vistas, se usan **composiciones de capas** para mostrar cada página.

## 2. Análisis y preparación

Antes de empezar, conviene revisar:

- La versión de la herramienta de diseño y el ancho real de cada mesa de trabajo.
- El exceso de sombras y degradados, que puede afectar al rendimiento.
- Si hay mapa del sitio o rutas de navegación, y si hacen falta imágenes retina.
- La estructura de cada página y sus encabezados: el `H1` no está en el logotipo y el orden es lógico.
- Los componentes parecidos, para agruparlos y nombrarlos por su función.
- Lo que puede hacerse con CSS en lugar de imágenes, y las incoherencias del diseño.

- [ ] Los **complementos necesarios** se han definido desde el principio.

## 3. Validación

Desarrollo comprueba la calidad de la entrega antes de programar, aunque el cliente ya haya aprobado el diseño.

## 4. Desarrollo

- [ ] Todos los **recursos gráficos pueden exportarse** antes de empezar.
- [ ] La **carpeta de imágenes tiene una estructura clara** (por ejemplo: `background`, `banners`, `icons`, `layout`).
- [ ] Se usa una **convención de nombres** con prefijos (`bg-`, `icon-`, `hero-`, `banner-`).

## 5. Antes de publicar

Revisar todas las páginas con la [Front-End Checklist](https://frontendchecklist.io).
