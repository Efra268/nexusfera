# Rotación de secretos y accesos

Ningún secreto se guarda en el repositorio: van en las variables de entorno del alojamiento (Render → servicio → Environment). `tests/secrets.test.ts` falla si aparece uno escrito.

## Webhook de Stripe

1. En Stripe → Developers → Webhooks → tu endpoint → **Roll secret**. Deja el anterior vigente unas horas.
2. En Render pon el valor actual de `STRIPE_WEBHOOK_SECRET` en `STRIPE_WEBHOOK_SECRET_PREVIOUS`, y el nuevo en `STRIPE_WEBHOOK_SECRET`. Guarda.
3. Comprueba en Stripe que los eventos nuevos responden 200.
4. Cuando venza el anterior, borra `STRIPE_WEBHOOK_SECRET_PREVIOUS`.

## Oracle Cloud

La aplicación no usa Oracle ni guarda nada suyo. La rotación se hace en Oracle:

1. Cambia la contraseña (Perfil → Change password) y en cualquier sitio donde la repitas.
2. Activa la verificación en dos pasos.
3. En Perfil → API keys y Auth tokens, borra lo que no reconozcas.
4. Si no vas a usar la cuenta, ciérrala.

## CRON_SECRET

Genera uno (`openssl rand -hex 32`), ponlo en Render y actualiza la dirección del monitor externo.

## Base de datos, R2 y claves de IA

Crea la clave nueva en el proveedor, cámbiala en Render, comprueba la app y solo entonces revoca la anterior.

## Cuentas con permisos

- Revisa quién es administrador o moderador desde el centro de control.
- No des esos roles a cuentas de prueba.
- **2027-01-02:** a la cuenta de prueba usada para verificar producción se le quitó el rol de administrador, se anuló su contraseña y se cerraron sus 75 sesiones. Quedó en el registro de auditoría (`admin.test_account_revoked`). La contraseña antigua figura en el historial de git y ya no abre nada.
