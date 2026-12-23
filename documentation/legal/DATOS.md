# Declaración de datos (App Store y Google Play)

Borrador ajustado a lo que la app hace de verdad. **Revísalo con un abogado antes de publicar.** Rellena con esto la ficha "Privacidad de la app" (Apple) y "Seguridad de los datos" (Google Play). La política completa está en `/privacidad`.

## Qué se recopila, para qué, cuánto tiempo y con quién se comparte

| Dato | ¿Se recopila? | Para qué | Cuánto se guarda | ¿Se comparte? |
|---|---|---|---|---|
| Correo electrónico | Sí | Iniciar sesión, proteger la cuenta | Mientras exista la cuenta | No (solo el proveedor que aloja los datos, por cuenta nuestra) |
| Contraseña | Sí, **cifrada** (scrypt) | Autenticación | Mientras exista la cuenta | No |
| Fecha de nacimiento | Sí | Comprobar edad mínima y proteger a menores; no se muestra | Mientras exista la cuenta | No |
| Nombre y nombre de usuario | Sí | Tu perfil público | Mientras exista la cuenta | Visible al público del lugar donde publicas |
| Bio, país, intereses | Sí (opcionales) | Perfil y recomendaciones | Mientras exista la cuenta | País/bio son públicos si los rellenas |
| Fotos y vídeos que subes | Sí | Mostrar tu contenido; se les quita la ubicación GPS | Hasta que los borres o borres la cuenta | Visibles según dónde los publiques |
| Publicaciones, comentarios, mensajes | Sí | Hacer funcionar la red social | Hasta que los borres o borres la cuenta | Públicos o privados según dónde |
| Reacciones, guardados, tiempo de lectura | Sí | Ordenar tus recomendaciones (desactivable) | Mientras exista la cuenta | No |
| Última conexión, confirmaciones de lectura | Sí (desactivable) | Funciones sociales | Se actualiza; desactivable | Solo a quien chateas, si lo activas |
| Dirección IP | Sí, de forma momentánea | Seguridad y límites de uso (antiabuso) | Registros breves, se limpian | No |
| Texto que envías a la IA (Nexus, traducción, ejercicios) | Al usar esas funciones | Generar la respuesta | Según el proveedor de IA | **Sí, al proveedor de IA** configurado |

## Qué NO se recopila (decláralo también)
- **Número de teléfono** — no se pide.
- **Ubicación** (GPS o precisa) — no se usa; además quitamos la ubicación de las fotos.
- **Datos de pago** — no hay pagos.
- **Publicidad y rastreo** — sin analítica de terceros, sin rastreadores, sin píxeles. **Los datos NO se usan para seguirte entre apps o webs.**
- **Datos de salud, contactos, calendario, micrófono, cámara en segundo plano** — no se usan.

## Para las fichas de las tiendas
- **Apple – App Privacy:** "Datos NO usados para rastrearte". "Datos vinculados a ti": correo, contenido de usuario (fotos, publicaciones, mensajes), identificadores (usuario), uso. Marca cifrado en tránsito.
- **Google Play – Seguridad de los datos:** datos recogidos y vinculados a la identidad; **cifrados en tránsito (HTTPS)**; el usuario **puede pedir que se eliminen** (desde Ajustes → Eliminar cuenta, o contactando). Enlaza la política `/privacidad`.
- **URL de la política de privacidad:** la página `/privacidad` de tu dominio (ambas tiendas la exigen).

## Marca y propiedad intelectual
- El **software** de NEXUSFERA es propietario: todos los derechos reservados (ver `LICENSE`). No se puede usar, copiar ni redistribuir sin permiso escrito del titular.
- El **nombre "NEXUSFERA", el logotipo y la imagen de marca** pertenecen al titular (Efra268) y no pueden usarse sin autorización. Para una protección legal fuerte, registra la marca en tu país (p. ej. la oficina de marcas correspondiente); este documento no es un registro.
- **El contenido que suben los usuarios sigue siendo suyo**; solo autorizan a la app a almacenarlo y mostrarlo donde lo publican.
- Los titulares y resúmenes de noticias pertenecen a sus medios; la app los cita y enlaza, no los reclama como propios.
