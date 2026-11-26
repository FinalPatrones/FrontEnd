import { Injectable, InjectionToken, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subject, debounceTime, filter, map } from 'rxjs';
import { EstadoOrden } from './modelos';
import { Sesion } from './sesion';

/** Mensaje de ms13 por /ws: `{ tipo, datos }` (contratos.md de ms13). */
export interface MensajeTiempoReal {
  tipo: string;
  datos: unknown;
}

/**
 * Lo que trae cada tipo de mensaje. ms13 reenvía el evento tal como lo publicó
 * su servicio (sobre plano: `eventId`, `tipo`, `ocurridoEn` y los campos), con
 * los montos como texto decimal.
 */
export interface DatosTiempoReal {
  /** OrdenEstadoCambiado (ms04). */
  'orden.estado': {
    ordenId: string;
    estadoAnterior: EstadoOrden;
    estadoNuevo: EstadoOrden;
    motivo: string;
    ocurridoEn: string;
  };
  /** SaldoActualizado o PortafolioActualizado (ms06); `tipo` dice cuál. */
  saldo: {
    tipo: 'SaldoActualizado' | 'PortafolioActualizado';
    ordenId: string | null;
    disponible?: string;
    reservado?: string;
    ticker?: string;
    cantidad?: string;
    ocurridoEn: string;
  };
  /**
   * Mensaje nuevo del chat del escenario 6: ms12 lo publica en usuario.{id} del
   * inversionista y del comisionista, y ms13 lo reenvía (no pasa por RabbitMQ).
   */
  'chat.mensaje': {
    id: number;
    autorId: string;
    autorRol: 'INVERSIONISTA' | 'COMISIONISTA';
    texto: string;
    creadoEn: string;
    leidoEn: string | null;
    asociacionId: string;
    inversionistaId: string;
    comisionistaId: string;
  };
  /** Orden enviada a revisión: nueva, firmada, rechazada o cancelada (ms12, HU-62). */
  'asesoria.revision': {
    solicitudId: string;
    asociacionId: string;
    inversionistaId: string;
    comisionistaId: string;
    ticker: string;
    lado: 'COMPRA' | 'VENTA';
    estado: string;
  };
  /** El cliente actualizó su perfil de inversión (ms12, HU-65). */
  'asesoria.perfilInversion': {
    inversionistaId: string;
    versionPerfil: number;
    nivelRiesgo: string;
    horizonte: string;
  };
  /** AlertaDisparada (ms07). */
  alerta: {
    reglaId: string;
    ticker: string;
    direccion: string;
    umbral: string;
    precio: string;
    recurrente: boolean;
    ocurridoEn: string;
  };
}

/** Subprotocolo que ms13 acepta; el segundo es el access token (no va en la URL). */
export const SUBPROTOCOLO = 'acciones-ud';

/** ms13 cierra con 4403 si el token se revocó (logout, cambio de estado o de roles). */
export const CIERRE_SESION_REVOCADA = 4403;

/** Cómo se abre el socket (las pruebas lo reemplazan). */
export const FABRICA_SOCKET = new InjectionToken<(url: string, protocolos: string[]) => WebSocket>(
  'FABRICA_SOCKET',
  { providedIn: 'root', factory: () => (url, protocolos) => new WebSocket(url, protocolos) },
);

const ESPERA_MAXIMA_MS = 30_000;
/** Ventana para agrupar mensajes seguidos antes de recargar una pantalla. */
export const AGRUPAR_MS = 200;

export function urlSocket(ubicacion: Pick<Location, 'protocol' | 'host'> = location): string {
  return `${ubicacion.protocol === 'https:' ? 'wss' : 'ws'}://${ubicacion.host}/ws`;
}

/**
 * Conexión con ms13 (/ws a través de inf01). Se abre con la sesión, se vuelve a
 * abrir con cada token renovado (ms13 cierra el socket cuando vence el anterior) y
 * se reconecta con espera creciente si se cae. Si ms13 cierra con 4403 (token
 * revocado) no reintenta con el mismo token: pide uno nuevo una vez y, si ms01 lo
 * da, la renovación vuelve a abrir el socket. Sin token (acceso de demostración)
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

  /** Mensajes de un tipo, con sus datos ya tipados. */
  de<T extends keyof DatosTiempoReal>(tipo: T): Observable<DatosTiempoReal[T]> {
    return this.mensajes.pipe(
      filter((m) => m.tipo === tipo && typeof m.datos === 'object' && m.datos !== null),
      map((m) => m.datos as DatosTiempoReal[T]),
    );
  }

  /**
   * Avisa cuando llega alguno de esos tipos, agrupando los que llegan juntos (una
   * liquidación trae SaldoActualizado y PortafolioActualizado) para recargar una vez.
   */
  cambios(...tipos: (keyof DatosTiempoReal)[]): Observable<void> {
    return this.mensajes.pipe(
      filter((m) => (tipos as string[]).includes(m.tipo)),
      debounceTime(AGRUPAR_MS),
      map(() => undefined),
    );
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
    socket.onclose = (evento?: CloseEvent) => {
      if (this.socket !== socket) {
        return; // se cerró a propósito para abrir otro
      }
      this.socket = null;
      this.conectado.set(false);
      if (evento?.code === CIERRE_SESION_REVOCADA) {
        // Con un token nuevo, el efecto de la sesión vuelve a conectar.
        void this.sesion.renovarAhora();
        return;
      }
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
