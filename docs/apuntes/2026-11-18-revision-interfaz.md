# Revisión de la interfaz del inversionista y del comisionista

18-nov-2026 · rama `feat/frontend/interfaz/revision-usuario-accionista-comisionista`

Cambios pedidos en la revisión del frontend ("Apuntes de frontend"). Solo frontend: lo que requiere backend quedó en `ProyectoFinal/backlog.md` (18-nov).

## Generales

| Pedido | Qué se hizo |
|---|---|
| Barra lateral contraíble | Botón "‹" en el menú y ☰ en la barra superior (también en escritorio) para contraer/desplegar. La preferencia se guarda en `localStorage` (`aud.menu.plegado`), con `try/catch`. |
| Listas de fecha y selección tapadas por el bloque de abajo | Causa: la lista emergente era `position: absolute` dentro de tarjetas con `backdrop-filter` (cada una es un contexto de apilamiento), así que la tarjeta siguiente la tapaba. Nueva directiva `Flotante` (`compartido/formulario/flotante.ts`): pone la lista en la capa superior con la API Popover y la ubica con `position: fixed` (se abre hacia arriba si no cabe). Aplica a `aud-selector`, `aud-fecha` y `aud-hora`. |
| Lenguaje más formal | Pasada sobre `es.ts`: sin tuteo ("Revise", "su watchlist"), sin primera persona plural ("Se envió un código", "Se le notificará") y sin emojis en botones (🔔, ★, ☆). |
| Chat por WebSocket | `aud-chat-asesoria` escucha `chat.mensaje` de ms13 y solo agrega los de su conversación; al llegar uno ajeno lo marca como leído en ms12. Respaldo: consulta `?desde=` cada 15 s (antes 5 s) y al reconectar. Falta que ms12 publique el mensaje (backlog global). |
| Varios roles | El token trae todos los roles (`Usuario.roles`). El menú lateral muestra una sección por rol (la de la división actual abierta, las demás plegables) y el guard deja entrar a la división de cualquiera de sus roles. Entre inversionista y comisionista se entra como inversionista. La administración de usuarios permite quitar el rol inversionista (al menos un rol); ms01 todavía lo rechaza (backlog global). |

## Inversionista

- **Inicio:** bloques "Mi portafolio" (patrimonio, G/P, saldo y hasta 5 posiciones con su variación) y "Mi watchlist" (hasta 6 acciones con precio y variación; vacía → botón Agregar; sin Premium → invitación).
- **Botón flotante (esquina inferior derecha)** en toda la división: abre el chat con el comisionista en un panel; sin comisionista invita a elegir uno. Encima, si el usuario también es comisionista, el acceso a esa interfaz (y viceversa). Los toasts pasaron a la esquina superior derecha.
- **Operar:** el gráfico de tendencia era **inventado** (números pseudoaleatorios); ahora es el histórico real de ms03 (`aud-panel-historico`: rango 1D–1A, línea con promedio o velas, promedio/mínimo/máximo). Tooltips y una línea de explicación para Market, Limit, Stop loss y Take profit. Selector de acción con búsqueda y precio.
- **Órdenes, Reportes, PyG** (y Búsqueda de cumplimiento y Alarmas): fechas con `aud-fecha` en lugar de `<input type="date">`; los filtros de Órdenes con `aud-selector`.
- **Portafolio:** estado vacío centrado con botón; columnas Precio de compra (promedio), Precio actual y Variación; "Desglose" lista cada compra (movimientos `COMPRA` de ms06) con su precio y su variación.
- **Fondos:** la tabla de movimientos va en tarjeta, con tipo en pastilla de color (entrada/salida), monto con signo, fila seleccionable con teclado y desglose de la comisión en cuadrícula.
- **Watchlist:** selector de acción con búsqueda (CMP-28, `aud-selector-accion`) en lugar del `datalist` nativo; vacía → mensaje centrado con botón que enfoca el selector.

## Comisionista

- Acción con `aud-selector-accion` (catálogo de ms02 con precio de ms03), no texto libre; al elegir muestra precio actual y promedio de 1 mes, y "Ver gráfico" abre un panel lateral (`aud-modal lateral`) con la línea con promedio y las velas. También en las filas del plan de varias órdenes.
- Órdenes firmadas: columnas "Para usted" y "Para el cliente" (`repartoOrden`): 2 % de comisión, 40 % para el comisionista; en venta el cliente recibe valor − comisión, en compra invierte valor + comisión. Con ≈ si la orden aún no se ejecutó. Calculado en el frontend con las mismas constantes de Confirmar orden; el valor real por mercado queda en el backlog global.
- Botón flotante: lista de clientes con los mensajes sin leer primero; al elegir uno se abre su chat con enlace a la ficha.

## Componentes nuevos

`compartido/formulario/flotante.ts`, `compartido/formulario/selector-accion.ts`, `compartido/panel-historico.ts`, `compartido/chat-flotante.ts`; `aud-modal` con `lateral`.

## Verificación

- `npm run typecheck`, `eslint .`, `prettier --check .`: sin errores.
- Pruebas (Node 24 en Docker, como indica el Makefile): 72 archivos, 515 pruebas, cobertura 90,95 % de sentencias / 91,28 % de líneas. Línea base de `main` antes del cambio: 503/503.
- `ng build` en Node 24: sin errores ni advertencias.
- Ojo: en local con Node 22.22.2 `ng build` y `ng test` salen con el aviso de versión sin compilar; hay que usar el contenedor.
