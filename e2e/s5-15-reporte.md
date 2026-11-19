# Reporte de QA E2E — S5-15

**Tarea:** S5-15 — Cancelación de órdenes, encolado fuera de horario y notificaciones
**Casos cubiertos:** AUD-160 (cancelación), AUD-163 (encolado fuera de horario), AUD-157 (notificaciones)
**Entorno:** Producción desplegada — `acciones-ud-vps` (172.195.105.49)
**Fecha/hora de ejecución:** 2026-11-18, 03:18 UTC (martes 17-nov 22:18 ET)
**Ejecutor:** QA (automatizado, no intrusivo)
**Resultado global:** ✅ **5/5 corridas PASS — 12/12 aserciones por corrida — sin fallos intermitentes**

---

## 0. Alcance y decisión de seguridad

El enunciado pedía "simular mercado cerrado/abierto y verificar la liberación del encolado".
Durante la investigación se determinó que **el sistema no expone reloj simulado ni endpoint
para forzar abierto/cerrado**: ms02 calcula el estado comparando la hora real UTC contra el
horario + feriados + suspensiones almacenados. La única vía de "simular" sería crear un
feriado/suspensión sobre NYSE/NASDAQ, lo que **publica `HorarioMercadoCambiado` y provoca
efectos irreversibles en el entorno compartido** (notificaciones reales a terceros, órdenes
de otros usuarios a _En Revisión_, entradas en la auditoría inmutable de ms09).

Por la regla estricta "no alterar el entorno", **no se manipuló ningún horario de mercado**.
Se aprovechó que **NYSE y NASDAQ estaban cerrados de forma natural** (fuera de 9:30–16:00 ET)
para ejercitar el encolado de forma puramente funcional. La _liberación_ por `MercadoAbierto`
se verifica por diseño (campo `liberarEn` + mecanismo del planificador de ms02), no se fuerza.

Todas las pruebas fueron **interacción funcional vía HTTP** contra el gateway (inf01) y los
microservicios; no se modificó configuración, código, variables de entorno ni
`docker-compose.yml`, y no se reinició ni se tumbó ningún servicio ni base de datos.

---

## 1. Evidencia de conexión y estado de contenedores

**Conexión SSH:** `ssh ubuntu@172.195.105.49` con la llave `./Servidor/carlos`. OK.
Host: `acciones-ud-vps` (Ubuntu, kernel Azure). Usuario: `ubuntu`.

**Estado de los servicios clave (inicio del ciclo, `docker ps`):**

| Servicio            | Contenedor                                         | Estado              | Puerto (loopback)      |
| ------------------- | -------------------------------------------------- | ------------------- | ---------------------- |
| ms02 Mercados       | `acciones-ud-ms02` (+ publicador, planificador ×2) | Up 2 días           | 127.0.0.1:8102         |
| ms04 Órdenes        | `acciones-ud-ms04`                                 | Up 2 días (UP)      | 127.0.0.1:8104         |
| ms05 Ejecución      | `acciones-ud-ms05` (+ consumidor, trabajador)      | Up 2 días           | 127.0.0.1:8105         |
| ms08 Notificaciones | `acciones-ud-ms08`                                 | Up 3 días           | 127.0.0.1:8108         |
| inf02 RabbitMQ      | `acciones-ud-inf02`                                | Up 4 días (healthy) | 127.0.0.1:5672 / 15672 |
| db01 Postgres       | `acciones-ud-db01`                                 | Up 4 días (healthy) | 127.0.0.1:5432         |

**Estado de los servicios clave (cierre del ciclo):** todos `Up`, sin reinicios durante la prueba.

```
acciones-ud-ms02|Up 2 days
acciones-ud-ms04|Up 2 days
acciones-ud-ms05-consumidor|Up 2 days
acciones-ud-ms05-trabajador|Up 2 days
acciones-ud-ms05|Up 2 days
acciones-ud-ms08|Up 3 days
acciones-ud-ms02-publicador|Up 4 days
```

**Pre-condición de mercado (sin alterar):** `GET /mercados/NASDAQ/estado` →
`estado: cerrado`, `abierto: false`, `proximaApertura: 2026-11-18T14:30:00Z`. NYSE idéntico.

---

## 2. Datos de la prueba

- **Usuario de prueba:** `wecokaf331@micropaste.com` (rol `INVERSIONISTA`, exento de MFA,
  `usuarioId = a08ab7e9-cb80-4d7b-ae4f-2a312e4ea0ab`). Login directo entrega `accessToken`
  sin código, confirmando la exención.
- **Saldo inicial:** 30.152,00 USD disponible, 0,00 reservado.
- **Orden usada:** COMPRA LIMIT de 1 × AAPL @ 50,00 USD (monto estimado 50,00 + comisión ≈ 51,00
  reservado), con `Idempotency-Key` único por petición.
- **Canal preferido del usuario (ms01):** `ORDEN_CANCELADA → [EMAIL]` (`personalizadas:false`,
  predeterminado todo por EMAIL → canal `correo` en ms08).

---

## 3. Resultados detallados por escenario

### AUD-163 — Encolado fuera de horario ✅

| Verificación                                                       | Resultado                          |
| ------------------------------------------------------------------ | ---------------------------------- |
| Pre-condición: mercado cerrado de forma natural (sin tocar config) | ✅ `NASDAQ cerrado`                |
| Sin `confirmarEncolado` → `409 CONFIRMAR_ENCOLADO`                 | ✅ 409                             |
| Con `confirmarEncolado=true` → orden creada `201`                  | ✅ 201                             |
| La orden queda `PENDIENTE` y `encolada=true`                       | ✅ estado=PENDIENTE, encolada=true |
| `liberarEn` apunta a la próxima apertura (`2026-11-18T14:30:00Z`)  | ✅                                 |

**Liberación por `MercadoAbierto`:** verificada por diseño. ms04 deja la orden encolada con
`liberarEn` = próxima apertura calculada por ms02; cuando el planificador de ms02 (líder único
vía lock en db05) publica `MercadoAbierto` en la apertura real, ms04 la consume de su inbox y
libera las órdenes en cola. No se forzó el evento para no emitir notificaciones ni auditoría
falsas sobre NYSE/NASDAQ reales.

### AUD-160 — Cancelación antes de la ejecución ✅

| Verificación                                                                         | Resultado                     |
| ------------------------------------------------------------------------------------ | ----------------------------- |
| La orden aparece `PENDIENTE` antes de cancelar (`GET /ordenes/{id}`)                 | ✅                            |
| `POST /ordenes/{id}/cancelar` → `200`; ms04 consulta el estado en el broker vía ms05 | ✅ 200                        |
| Estado final `CANCELADA` (confirmado por polling)                                    | ✅                            |
| ms06 libera los fondos reservados                                                    | ✅ reservado 51,00 → 0,00 USD |

El flujo ejercita la cadena real ms04 → ms05 (`/interno/ordenes/{id}/estado-externo` y
`/interno/ordenes/{id}/cancelar`): ms04 valida contra el broker que la orden aún no se procesó
antes de cancelarla, y ms06 revierte la reserva de saldo.

### AUD-157 — Notificaciones ✅

| Verificación                                                            | Resultado                         |
| ----------------------------------------------------------------------- | --------------------------------- |
| ms08 despacha la notificación `ORDEN_CANCELADA` (historial del usuario) | ✅                                |
| Sale por el canal preferido (EMAIL → `correo`)                          | ✅ `entregas=[(correo, enviado)]` |
| La entrega queda en estado `enviado`                                    | ✅                                |

Texto despachado:
`Acciones UD: Su orden de compra de AAPL se canceló a su solicitud. El saldo apartado que
quedaba volvió a su saldo disponible.`

Verificado vía `GET /api/notificaciones` por el gateway con JWT (flujo E2E real, no buzón
interno). El canal preferido se obtuvo de
`GET /api/usuarios/me/preferencias/notificaciones`.

---

## 4. Ajuste de timeouts/polling por latencia asíncrona (RabbitMQ)

Las pruebas repetidas **detectaron un falso negativo intermitente** en la verificación de
notificaciones (requisito 3 del enunciado). Causa raíz: ms08 crea el registro del aviso y,
de forma asíncrona, registra la entrega del proveedor; con poca latencia el aviso aparecía en
el historial con `entregas: []` y el test comprobaba el canal antes de que se poblara.

**Corrección aplicada:** el polling del historial ahora espera a que el aviso exista **y** su
array `entregas` esté poblado, antes de verificar el canal/estado (ver `esperar_notificacion`
en `s5-15-ordenes.py`). Parámetros: `POLL_INTENTOS=40`, `POLL_ESPERA_S=1,5s` (hasta ~60s de
margen). Tras el ajuste, 5/5 corridas pasan de forma estable; la corrida 3 (2,2s) muestra el
polling absorbiendo la latencia real.

---

## 5. Logs y tiempos de las 5 ejecuciones consecutivas (para Jira)

```
Corrida 1 | inicio 2026-11-18T03:18:21.208Z | duracion 1.3s | exit 0 | PASS | OK=12 FAIL=0
Corrida 2 | inicio 2026-11-18T03:18:22.486Z | duracion 0.7s | exit 0 | PASS | OK=12 FAIL=0
Corrida 3 | inicio 2026-11-18T03:18:23.225Z | duracion 2.2s | exit 0 | PASS | OK=12 FAIL=0
Corrida 4 | inicio 2026-11-18T03:18:25.465Z | duracion 0.6s | exit 0 | PASS | OK=12 FAIL=0
Corrida 5 | inicio 2026-11-18T03:18:26.098Z | duracion 0.6s | exit 0 | PASS | OK=12 FAIL=0
-----
TOTAL PASADAS: 5/5
```

Logs completos por corrida: `e2e/s5-15-evidencia/corrida-1.log` … `corrida-5.log`.
Resumen: `e2e/s5-15-evidencia/resumen.txt`. Estado de contenedores al cierre:
`e2e/s5-15-evidencia/docker-ps-cierre.txt`.

---

## 6. Artefactos entregados

| Archivo                                    | Contenido                                                |
| ------------------------------------------ | -------------------------------------------------------- |
| `e2e/s5-15-ordenes.py`                     | Runner E2E de los 3 escenarios (funcional, no intrusivo) |
| `e2e/s5-15-runner.sh`                      | Orquestador de las 5 corridas consecutivas               |
| `e2e/s5-15-evidencia/corrida-{1..5}.log`   | Log detallado de cada corrida                            |
| `e2e/s5-15-evidencia/resumen.txt`          | Resumen de las 5 corridas                                |
| `e2e/s5-15-evidencia/docker-ps-cierre.txt` | Estado de ms02/04/05/08 al cierre                        |

---

## 7. Observaciones y pendientes

- **Liberación real del encolado (AUD-163):** no verificada en vivo por la restricción de no
  alterar el mercado. Para probarla sin riesgo se recomienda un **mercado de pruebas dedicado**
  (`POST /admin/mercados` con un código tipo `QA01`) sobre el que QA pueda abrir/cerrar sin
  afectar a usuarios reales, o ejecutar en la ventana de la apertura natural (14:30 UTC).
  Requiere credenciales con rol `ADMINISTRADOR`.
- **Datos de prueba:** cada corrida deja una orden `CANCELADA` en el historial del usuario de
  prueba (efecto esperado y no destructivo). El saldo vuelve siempre a 30.152,00 USD / 0,00
  reservado.
- **Canal SMS/WhatsApp:** no verificado; el usuario de prueba tiene todo por EMAIL. Para cubrir
  otros canales habría que ajustar sus preferencias (`PUT /usuarios/me/preferencias/notificaciones`).
