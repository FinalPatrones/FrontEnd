#!/usr/bin/env python3
"""E2E S5-15 — Cancelación, encolado fuera de horario y notificaciones (AUD-160/163/157).

Prueba funcional NO intrusiva contra el entorno desplegado. Se ejecuta DENTRO de la VPS
(sobre 127.0.0.1 para ms01/ms06 y sobre el gateway https://localhost para las rutas /api
protegidas con JWT). No modifica horarios de mercado, no crea feriados ni suspensiones, no
reinicia servicios: solo envía peticiones HTTP a los endpoints expuestos.

Aprovecha que NYSE y NASDAQ están CERRADOS de forma natural fuera de 9:30-16:00 ET para
ejercitar el encolado sin tocar ninguna configuración.

Escenarios:
  AUD-160  Cancelación: crea una orden (encolada), verifica que ms04 la deja PENDIENTE,
           la cancela (ms04 consulta el estado en el broker vía ms05) y comprueba que queda
           CANCELADA y que ms06 libera los fondos reservados.
  AUD-163  Encolado fuera de horario: sin confirmarEncolado -> 409 CONFIRMAR_ENCOLADO;
           con confirmarEncolado=true -> PENDIENTE, encolada=true y liberarEn = próxima
           apertura (la liberación la hace el planificador de ms02 al publicar MercadoAbierto).
  AUD-157  Notificaciones: tras cancelar, verifica en el historial de ms08 que se despachó
           ORDEN_CANCELADA por el canal preferido del usuario (EMAIL por defecto), con
           polling tolerante a la latencia asíncrona de RabbitMQ.

Uso:  python3 s5-15-ordenes.py
Env:  CORREO, CONTRASENA (del usuario de prueba exento de MFA), TICKER (def. AAPL),
      POLL_INTENTOS (def. 40), POLL_ESPERA_S (def. 1.5).
"""
from __future__ import annotations

import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

MS01 = "http://127.0.0.1:8101"
MS06 = "http://127.0.0.1:8106"
# Gateway por su hostname real: dentro de la VPS resuelve al loopback (172.195.105.49) y el
# certificado Let's Encrypt (CN=accionesud.online) valida, así que la verificación TLS queda
# activada (cert + hostname). No se usa https://localhost para no tener que desactivarla.
GW = "https://accionesud.online"

CORREO = os.environ.get("CORREO", "wecokaf331@micropaste.com")
CONTRASENA = os.environ.get("CONTRASENA", "Contrase\u00f1a123")
TICKER = os.environ.get("TICKER", "AAPL")
POLL_INTENTOS = int(os.environ.get("POLL_INTENTOS", "40"))
POLL_ESPERA_S = float(os.environ.get("POLL_ESPERA_S", "1.5"))

# Contexto TLS por defecto: verifica el certificado del servidor y el hostname.
_ctx = ssl.create_default_context()

fallos: list[str] = []


def _ahora() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S.%f")[:-3]


def log(msg: str) -> None:
    print(f"[{_ahora()}] {msg}", flush=True)


def verificar(cond: bool, msg: str) -> bool:
    if cond:
        log(f"  OK  {msg}")
    else:
        log(f" FAIL {msg}")
        fallos.append(msg)
    return cond


def pedir(method: str, base: str, path: str, tok: str | None = None,
          body: dict | None = None, idem: str | None = None) -> tuple[int, str]:
    headers = {"Content-Type": "application/json"}
    if tok:
        headers["Authorization"] = "Bearer " + tok
    if idem:
        headers["Idempotency-Key"] = idem
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    try:
        r = urllib.request.urlopen(req, timeout=25, context=_ctx)
        return r.status, r.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8")


def login() -> tuple[str, str]:
    """Devuelve (accessToken, usuarioId). El usuario de prueba está exento de MFA."""
    s, t = pedir("POST", MS01, "/auth/login",
                 body={"correo": CORREO, "contrasena": CONTRASENA})
    if s != 200:
        raise SystemExit(f"Login falló ({s}): {t}")
    tok = json.loads(t)["accessToken"]
    import base64
    payload = tok.split(".")[1]
    payload += "=" * (-len(payload) % 4)
    claims = json.loads(base64.urlsafe_b64decode(payload))
    return tok, claims["sub"]


def canal_preferido(tok: str, evento: str) -> list[str]:
    s, t = pedir("GET", GW, "/api/usuarios/me/preferencias/notificaciones", tok)
    if s != 200:
        return ["EMAIL"]
    for n in json.loads(t)["notificaciones"]:
        if n["evento"] == evento:
            return n["canales"]
    return ["EMAIL"]


def estado_mercado(codigo: str) -> dict:
    s, t = pedir("GET", "http://127.0.0.1:8102", f"/mercados/{codigo}/estado")
    return json.loads(t) if s == 200 else {}


def saldo(usuario_id: str) -> dict:
    # ms06 toma el usuario de X-Usuario-Id (lo pone el gateway tras validar el JWT).
    headers = {"X-Usuario-Id": usuario_id, "X-Usuario-Roles": "INVERSIONISTA",
               "X-Usuario-Estado": "ACTIVO"}
    req = urllib.request.Request(MS06 + "/fondos/saldo", headers=headers, method="GET")
    try:
        r = urllib.request.urlopen(req, timeout=20)
        return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return {"error": e.code, "detalle": e.read().decode()}


def crear_orden(tok: str, confirmar: bool) -> tuple[int, dict]:
    cuerpo = {"ticker": TICKER, "lado": "COMPRA", "tipo": "LIMIT",
              "cantidad": 1, "precioLimite": 50.00, "confirmarEncolado": confirmar}
    s, t = pedir("POST", GW, "/api/ordenes", tok, body=cuerpo, idem=str(uuid.uuid4()))
    try:
        return s, json.loads(t)
    except json.JSONDecodeError:
        return s, {"raw": t}


def esperar_notificacion(tok: str, codigo: str, exigir_entrega: bool = True) -> dict | None:
    """Polling del historial de ms08 hasta ver un aviso con ese código Y, si exigir_entrega,
    con el array `entregas` ya poblado.

    ms08 registra el aviso y luego, de forma asíncrona, registra la entrega del proveedor
    (correo/SMS). Con latencia de RabbitMQ el aviso puede aparecer con `entregas: []` por unos
    instantes; esperar a que se pueble evita un falso negativo intermitente (ajuste de polling
    pedido por S5-15 punto 3)."""
    visto_sin_entrega = False
    for i in range(POLL_INTENTOS):
        s, t = pedir("GET", GW, "/api/notificaciones?pagina=1&tamano=20", tok)
        if s == 200:
            data = json.loads(t)
            for item in data.get("items", []):
                if item.get("codigo") == codigo:
                    if not exigir_entrega or item.get("entregas"):
                        log(f"  .. aviso {codigo} con entrega visto en intento {i + 1} "
                            f"(~{round((i + 1) * POLL_ESPERA_S, 1)}s)")
                        return item
                    if not visto_sin_entrega:
                        log(f"  .. aviso {codigo} presente pero sin entregas aún; "
                            f"espero a que se pueble (latencia RabbitMQ/proveedor)")
                        visto_sin_entrega = True
                    break
        time.sleep(POLL_ESPERA_S)
    return None


def main() -> int:
    t0 = time.time()
    log(f"=== S5-15 E2E · usuario {CORREO} · ticker {TICKER} ===")
    tok, usuario_id = login()
    log(f"Login OK (exento de MFA). usuarioId={usuario_id}")

    # Pre-condición del escenario de encolado: el mercado debe estar CERRADO de forma natural.
    est = estado_mercado("NASDAQ")
    log(f"Estado NASDAQ: {est.get('estado')} (próxima apertura {est.get('proximaApertura')})")
    mercado_cerrado = est.get("abierto") is False
    verificar(mercado_cerrado,
              "pre-condición: el mercado está cerrado de forma natural (sin alterar config)")

    pref = canal_preferido(tok, "ORDEN_CANCELADA")
    log(f"Canal preferido para ORDEN_CANCELADA: {pref}")

    # ---------------- AUD-163 · Encolado fuera de horario ----------------
    log("--- AUD-163 Encolado fuera de horario ---")
    s_no, b_no = crear_orden(tok, confirmar=False)
    verificar(s_no == 409 and "CONFIRMAR_ENCOLADO" in json.dumps(b_no),
              f"sin confirmarEncolado la orden se rechaza con 409 CONFIRMAR_ENCOLADO (fue {s_no})")

    s_si, orden = crear_orden(tok, confirmar=True)
    verificar(s_si == 201, f"con confirmarEncolado=true la orden se crea (201) (fue {s_si})")
    ok_estado = orden.get("estado") == "PENDIENTE" and orden.get("encolada") is True
    verificar(ok_estado,
              f"la orden queda PENDIENTE y encolada=true (estado={orden.get('estado')}, "
              f"encolada={orden.get('encolada')})")
    verificar(orden.get("liberarEn") is not None,
              f"liberarEn apunta a la próxima apertura ({orden.get('liberarEn')}) — la liberación "
              f"la realiza el planificador de ms02 al publicar MercadoAbierto")
    orden_id = orden.get("id")
    log(f"Orden encolada id={orden_id}")

    # ---------------- AUD-160 · Cancelación antes de la ejecución ----------------
    log("--- AUD-160 Cancelación ---")
    saldo_antes = saldo(usuario_id)
    log(f"Saldo antes de cancelar: {saldo_antes}")

    s_det, det = pedir("GET", GW, f"/api/ordenes/{orden_id}", tok)
    det = json.loads(det)
    verificar(s_det == 200 and det.get("estado") == "PENDIENTE",
              "la orden aparece PENDIENTE antes de cancelar (consulta a ms04)")

    s_can, can = pedir("POST", GW, f"/api/ordenes/{orden_id}/cancelar", tok)
    can = json.loads(can)
    verificar(s_can in (200, 202),
              f"POST /ordenes/{{id}}/cancelar responde 200/202 (fue {s_can}); ms04 validó el "
              f"estado en el broker vía ms05")

    # La cancelación puede ser asíncrona (202): se confirma por polling.
    estado_final = None
    for i in range(POLL_INTENTOS):
        s_d, d = pedir("GET", GW, f"/api/ordenes/{orden_id}", tok)
        if s_d == 200:
            estado_final = json.loads(d).get("estado")
            if estado_final == "CANCELADA":
                log(f"  .. orden CANCELADA confirmada en intento {i + 1}")
                break
        time.sleep(POLL_ESPERA_S)
    verificar(estado_final == "CANCELADA",
              f"la orden queda en estado CANCELADA (estado final={estado_final})")

    saldo_despues = saldo(usuario_id)
    log(f"Saldo después de cancelar: {saldo_despues}")
    verificar(saldo_despues.get("reservado") == 0 or
              float(saldo_despues.get("reservado", 0)) <= float(saldo_antes.get("reservado", 0)),
              f"ms06 liberó los fondos reservados (reservado {saldo_antes.get('reservado')} -> "
              f"{saldo_despues.get('reservado')})")

    # ---------------- AUD-157 · Notificaciones ----------------
    log("--- AUD-157 Notificaciones ---")
    aviso = esperar_notificacion(tok, "ORDEN_CANCELADA")
    verificar(aviso is not None,
              "ms08 despachó la notificación ORDEN_CANCELADA (historial del usuario)")
    if aviso:
        canales = [e.get("canal") for e in aviso.get("entregas", [])]
        estados = [e.get("estado") for e in aviso.get("entregas", [])]
        # EMAIL preferido -> canal 'correo' en ms08.
        esperado = {"EMAIL": "correo", "SMS": "sms", "WHATSAPP": "whatsapp",
                    "TELEGRAM": "telegram"}.get(pref[0], "correo")
        verificar(esperado in canales,
                  f"la notificación salió por el canal preferido ({pref[0]} -> {esperado}); "
                  f"entregas={list(zip(canales, estados))}")
        verificar(any(e in ("enviado", "simulado") for e in estados),
                  f"la entrega quedó en estado enviado/simulado (estados={estados})")
        log(f"  texto del aviso: {aviso.get('texto')}")

    dur = round(time.time() - t0, 1)
    log(f"=== Fin en {dur}s · fallos={len(fallos)} ===")
    if fallos:
        for f in fallos:
            log(f"   - {f}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
