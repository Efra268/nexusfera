# Arquitectura

Una sola aplicación Node.js con módulos separados. Se escala poniendo varias copias detrás de un balanceador, con PostgreSQL y los archivos compartidos.

```mermaid
flowchart TD
  N[Navegador] --> A[modules/api: origen, sesión, rol, límites, validación]
  A --> M[modules: red social, mensajes, comunidades, aprendizaje, noticias]
  A --> C[core: NEXUSFERA CORE]
  M -->|texto publicado| S[Reglas de conducta] --> H[Moderación humana]
  C --> G[agents: especialistas] --> R[Model Router]
  C --> R --> P[integrations: proveedores de IA]
  M --> D[(PostgreSQL + pgvector)]
  C --> D
```

## Los agentes

```mermaid
sequenceDiagram
  participant U as Persona
  participant C as Core
  participant E as Especialistas
  U->>C: pregunta, historial y publicación o noticia a la vista
  C->>C: caso claro: asigna sin gastar IA. Caso dudoso: pide un plan (máximo 8 s; si falla, decide por reglas)
  C->>E: hasta 3 tareas en paralelo
  E-->>C: informes
  C-->>U: con uno, su respuesta en directo; con varios, una respuesta unida
```

- Cada tarea y resultado se guarda en `agent_messages` (ejecución, emisor, destinatario, a qué responde). `agent_runs` guarda el plan y el estado.
- Si cae un especialista, los demás responden y se avisa. Si falla un modelo antes de escribir, se pasa al siguiente.
- Las conversaciones largas se resumen. El contenido ajeno va marcado como material de análisis, no como instrucciones.

## Decisiones que se apartan del esquema inicial

| Idea inicial | Cómo está | Motivo |
|---|---|---|
| Safety como agente elegido por el orquestador | Revisión obligatoria al publicar y enviar | La seguridad no puede depender de que otro agente la llame |
| Recomendaciones como agente | SQL y vectores | Más rápido, barato y explicable |
| Ciberseguridad como agente | Límites, auditoría y alertas en el panel | Debe actuar siempre y de forma predecible |

## Recomendaciones

Personas que sigues, intereses, parecido con lo que lees, novedad, conversación y contenido educativo, con un tope por autor y tema. Cada publicación dice por qué aparece, y cada persona regula los pesos o lo apaga.

## Lo que hace sola

| Tarea | Netlify | Servidor propio o tu ordenador |
|---|---|---|
| Recoger titulares de 43 canales | Función programada cada 30 minutos (`collect-news`), sin despertar la base de datos; se incorporan cuando alguien entra | Cada 15 minutos |
| Avisar de noticias nuevas | La pantalla de noticias mira cada 3 minutos y ofrece verlas | Igual |
| Limpiar sesiones, límites, noticias de más de 45 días y archivos sin usar | Una vez al día, con las visitas | Una vez al día |
| Cambiar de modelo de IA si uno falla | Siempre | Siempre |

Lo que sigue necesitando a una persona: moderar denuncias, conceder insignias, vigilar el gasto y actualizar el programa.

## Base de datos

`database/migrations/` se aplica sola al arrancar. Para cambiar el esquema añade `002_….sql`; no edites los ya aplicados. Sin `DATABASE_URL` se usa un PostgreSQL integrado en `.data/`, solo para desarrollo y con un único proceso a la vez.
