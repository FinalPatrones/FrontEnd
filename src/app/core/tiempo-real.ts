import { Injectable, InjectionToken, effect, inject, signal, untracked } from '@angular/core';
import { Subject } from 'rxjs';
import { Sesion } from './sesion';

/** Mensaje de ms13 por /ws: `{ tipo, datos }` (contratos.md de ms13). */
export interface MensajeTiempoReal {
  tipo: string;
  datos: unknown;
}

/** Subprotocolo que ms13 acepta; el segundo es el access token (no va en la URL). */
export const SUBPROTOCOLO = 'acciones-ud';

/** Cómo se abre el socket (las pruebas lo reemplazan). */
export const FABRICA_SOCKET = new InjectionToken<(url: string, protocolos: string[]) => WebSocket>(
  'FABRICA_SOCKET',
  { providedIn: 'root', factory: () => (url, protocolos) => new WebSocket(url, protocolos) },
);

const ESPERA_MAXIMA_MS = 30_000;

export function urlSocket(ubicacion: Pick<Location, 'protocol' | 'host'> = location): string {
  return `${ubicacion.protocol === 'https:' ? 'wss' : 'ws'}://${ubicacion.host}/ws`;
}

/**
 * Conexión con ms13 (/ws a través de inf01). Se abre con la sesión, se vuelve a
 * abrir con cada token renovado (ms13 cierra el socket cuando vence el anterior) y
 * se reconecta con espera creciente si se cae. Sin token (acceso de demostración)
 * no se conecta.
 */
@Injectable({ providedIn: 'root' })
export class TiempoReal {
  private readonly sesion = inject(Sesion);
  private readonly fabrica = inject(FABRICA_SOCKET);
  private socket: WebSocket | null = null;
  private intentos = 0;
  private reconexion: ReturnType<typeof setTimeout> | undefined;

  readonly mensajes = new Subject<MensajeTiempoReal>();
  readonly conectado = signal(false);

  constructor() {
    effect(() => {
      // Cambia al iniciar sesión y con cada renovación del token.
      const vence = this.sesion.venceEn();
      untracked(() => (vence === null ? this.desconectar() : this.conectar()));
    });
  }

  private conectar(): void {
    this.desconectar();
    const token = this.sesion.autorizacion()?.replace(/^Bearer /, '');
    if (!token) {
      return;
    }
    const socket = this.fabrica(urlSocket(), [SUBPROTOCOLO, token]);
    this.socket = socket;
    socket.onopen = () => {
      this.intentos = 0;
      this.conectado.set(true);
    };
    socket.onmessage = (evento: MessageEvent) => {
      try {
        const m = JSON.parse(String(evento.data)) as MensajeTiempoReal;
        if (m && typeof m.tipo === 'string') {
          this.mensajes.next(m);
        }
      } catch {
        // Un mensaje ilegible se ignora.
      }
    };
    socket.onclose = () => {
      if (this.socket !== socket) {
        return; // se cerró a propósito para abrir otro
      }
      this.socket = null;
      this.conectado.set(false);
      this.programarReconexion();
    };
  }

  private programarReconexion(): void {
    if (!this.sesion.autorizacion()) {
      return;
    }
    const espera = Math.min(ESPERA_MAXIMA_MS, 1000 * 2 ** this.intentos++);
    this.reconexion = setTimeout(() => this.conectar(), espera);
  }

  private desconectar(): void {
    clearTimeout(this.reconexion);
    const socket = this.socket;
    this.socket = null;
    this.conectado.set(false);
    socket?.close(1000, 'cierre');
  }
}
