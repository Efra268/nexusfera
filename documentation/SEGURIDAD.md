# Seguridad

Revisión hecha durante el desarrollo, con una batería de 24 ataques automáticos que se repite en cada cambio (`tests/security.test.ts`). **No sustituye a una auditoría externa** y no permite afirmar que la plataforma sea segura en producción.

| Riesgo | Medida | Comprobado con |
|---|---|---|
| Acceso a datos ajenos | Permisos en cada consulta, incluidos archivos y chats de IA | Pruebas |
| Contraseñas | scrypt con coste alto; el tiempo de respuesta no revela qué correos existen | Pruebas |
| Sesiones | Cookie HttpOnly, SameSite, Secure con HTTPS; solo se guarda su huella | Pruebas |
| Inyección SQL | Valores siempre como parámetros | Revisión |
| Código inyectado (XSS) | El texto nunca se interpreta como HTML; CSP con clave por página | Prueba en navegador |
| Peticiones desde otros sitios (CSRF) | Toda escritura exige el origen propio | Pruebas |
| Abuso | Límites por cuenta, correo e IP | Pruebas |
| Archivos | Tipo según el contenido; tamaño máximo; las fotos JPG, PNG y WebP se recomprimen en el navegador, lo que quita la ubicación | Pruebas |
| Cifrado extremo a extremo (adulto-adulto) | ECDH P-256 + AES-GCM en el navegador; el servidor solo guarda la clave pública y el texto cifrado | Prueba en navegador: el texto nunca llega al servidor |
| Instrucciones ocultas para la IA | Contenido ajeno delimitado; la IA no puede ejecutar acciones | Mitiga, no elimina |

## Menores

Edad mínima de 13 años. Adultos y menores no pueden abrir chats privados ni grupos juntos. Los menores no envían fotos por mensaje ni abren canales. Unas reglas detectan señales de captación y amenazas y abren un caso para una persona; no clasifican opiniones políticas, religiosas ni científicas.

Límites: la edad es la declarada; las reglas son sencillas y dejarán escapar casos; en un grupo la edad se comprueba al crearlo, no cuando alguien cumple 18.

## Insignias de verificación

Seis tipos: CEO o fundador (dorada), especialista en un tema, creación de contenido, medio de comunicación, cargo público o diplomático y candidatura. Solo las concede quien administra, tras revisar los enlaces aportados; cada decisión queda en el registro. Las pruebas no se publican. Cambiar de nombre retira la insignia. Una candidatura usa otra forma y otro texto que un cargo. La comprobación es manual: conviene contrastar siempre con la web oficial del organismo o medio.

## Cifrado de extremo a extremo

Los chats privados entre dos adultos se cifran de extremo a extremo: el navegador genera un par de claves (ECDH P-256), publica solo la pública y cada mensaje se cifra con AES-GCM. El servidor guarda únicamente texto cifrado y no puede leerlo. Grupos, canales y cualquier chat donde haya un menor **no** se cifran así, a propósito, para que siga funcionando la detección de captación y amenazas a menores.

Límites honestos, avisados en la app: funciona **en un solo dispositivo** (en otro no se ven esos mensajes, no hay historial compartido); borrar el navegador los pierde; aún no hay verificación de clave (confianza en la primera vista) ni secreto hacia adelante. No sustituye a una auditoría criptográfica externa.

## Archivos subidos

El tipo se decide por los bytes. Hay límite de tamaño por clase, de descompresión, de entradas y de páginas. `UPLOAD_SCAN_URL` (opcional) envía cada archivo a un antivirus o filtro de contenido que responde `{"ok": true|false}`; `UPLOAD_SCAN_REQUIRED=1` rechaza las subidas si no responde. **Sin esa variable no hay análisis.** Las fotos y escaneos de estudio se envían a Gemini para transcribirlos.

## Lo que falta

1. Verificar el correo y recuperar la contraseña.
2. Doble factor, sobre todo para administración.
3. Contratar o montar el servicio de análisis de virus e imágenes ilegales (el gancho ya existe).
4. Cifrado de extremo a extremo en grupos y canales (los chats privados entre adultos ya lo tienen).
5. Recomprimir en el servidor las fotos enviadas sin pasar por la interfaz.
6. Fallando a propósito se puede bloquear 15 minutos el acceso a un correo ajeno.
7. Prueba de intrusión, prueba de carga y revisión legal.
