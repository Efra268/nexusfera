# Despliegue

Necesitas un servidor con Docker, un dominio y HTTPS. Los archivos se guardan en disco, así que un alojamiento sin disco persistente (Vercel, Netlify) no sirve todavía. La imagen Docker aún no se ha construido en un entorno real.

1. En `.env`: `APP_URL=https://tu-dominio.com`, `TRUST_PROXY=1`, `POSTGRES_PASSWORD` y una clave de IA.
2. Arranca:

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml up -d --build
```

3. Pon delante un proxy HTTPS hacia el puerto 3000, por ejemplo Caddy: `tu-dominio.com { reverse_proxy localhost:3000 }`.
4. Crea tu cuenta y hazte administrador:

```bash
docker compose --env-file .env -f infrastructure/docker-compose.yml exec web npm run make-admin -- tu@correo.com
```

`/healthz` comprueba la aplicación y la base de datos. Copia a diario la base (`pg_dump`) y el volumen `uploads`, y ensaya la recuperación: no está automatizado. Varias copias de la aplicación deben compartir `UPLOAD_DIR`.

## Antes de abrir al público

- [ ] Revisión legal de condiciones, privacidad y edad mínima en cada país.
- [ ] Personas de moderación y un protocolo para casos de menores, incluida la denuncia a las autoridades.
- [ ] Correo para verificar cuentas y recuperar contraseñas (no está hecho).
- [ ] Auditoría de seguridad externa y prueba de carga.
- [ ] Claves de IA de pago con límite de gasto.
