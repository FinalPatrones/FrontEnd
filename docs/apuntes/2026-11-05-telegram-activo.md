# 2026-11-05 · TELEGRAM_ACTIVO y vinculación en preferencias

- **Interruptor:** los estáticos no leen variables de entorno. `nginx.conf` pasa a ser plantilla (`/etc/nginx/templates/`) y responde `/config.json` con `TELEGRAM_ACTIVO`. `NGINX_ENVSUBST_FILTER=^TELEGRAM_` evita tocar otras variables y deja `$uri` intacto.
- **Seguro por defecto:** sin variable, sin archivo o con cualquier valor distinto de `true`, queda apagado. `ConfiguracionPublica` usa `fetch` para no pasar por los interceptores.
- **Pantalla:** UI-INV-23 muestra la tarjeta y la columna solo si el contenedor **y** ms01 dicen que está activo. Telegram no avisa a la página, por eso existe el botón "Ya lo pulsé".
- **Enlace:** se muestra como `<a>` y no con `window.open`, que los navegadores bloquean después de una llamada asíncrona.
- **Local:** `public/config.json`.
