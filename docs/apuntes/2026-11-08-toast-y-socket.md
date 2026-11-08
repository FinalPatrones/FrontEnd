# Avisos en vivo: toast, panel de la barra y socket

8-nov-2026 · rama `feat/frontend/notificaciones/toast-y-socket`

## Qué se hizo

- **`core/tiempo-real.ts`**: conexión a `/ws` (ms13) con el token en el subprotocolo (`['acciones-ud', token]`, nunca en la URL).
  - Se abre al iniciar sesión y se vuelve a abrir con cada token renovado (ms13 cierra con 4401 al vencer el anterior).
  - Se reconecta con espera de 1, 2, 4… hasta 30 s y se cierra con la sesión.
  - Sin token (acceso de demostración) no se conecta.
- **Sin sondeo**: se quitó la consulta cada minuto del contador. Ahora hay una sola consulta al entrar; después el contador sube con los avisos del socket.
- **Toast** (`compartido/toasts-avisos.ts`, en el layout): se muestra cuando llega un aviso nuevo. Se ven hasta 3 a la vez y cada uno dura 6 s. Un clic lleva a donde corresponde y lo marca como leído; la ✕ lo cierra.
- **Panel de la barra** (`compartido/panel-avisos.ts`): el botón "Avisos" abre un panel pequeño con los 6 últimos.
  - **Al abrirlo se marcan todos como leídos.** Los que estaban sin leer se resaltan mientras el panel siga abierto.
  - Cada aviso redirige; "Ver todas" abre el centro de notificaciones.
  - Se cierra con Escape, con un clic afuera o con el mismo botón.
- **Destino de cada aviso** (`destinoAviso`), igual en el toast, el panel y el centro de notificaciones:
  - órdenes y alertas → la acción (`/app/acciones/{ticker}`, con el gráfico);
  - depósitos y retiros → `/app/fondos`;
  - mercados y horarios → `/app/mercados`;
  - bienvenida → `/app/perfil`.
  - Los avisos viejos con enlace a `/app/ordenes/{id}` se redirigen a la acción, que sale del título.
- **Centro de notificaciones**: toda la tarjeta lleva al destino; "Marcar como leída" no navega.
- `proxy.conf.json`: `/ws` con `ws: true` hacia el gateway local.

## Cómo se verificó

- tsc (app y specs), ESLint, Prettier y `ng build`.
- 300 pruebas en 43 archivos, con 89,6 % de líneas. Pruebas nuevas:
  - `tiempo-real.spec.ts` con un WebSocket falso: token en el subprotocolo, mensajes, reconexión con espera, cierre con la sesión, reconexión al renovar y modo de demostración.
  - `avisos-en-vivo.spec.ts`: destinos por tipo, toast (clic, ✕, vencimiento) y panel (marca todo al abrir, redirige, se cierra, error de ms08).
- El flujo ms08 → db04 → ms13 `/ws` → cliente se probó con servicios reales (apunte de ms13). Falta verlo en el navegador con todo desplegado.
