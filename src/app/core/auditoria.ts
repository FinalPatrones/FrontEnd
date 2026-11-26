import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Registro de auditoría de ms09 (S5-03): cada evento de negocio queda guardado en db06
 * encadenado por hash con el anterior. Lo consultan OFICIAL_CUMPLIMIENTO y ADMINISTRADOR
 * (ms09 responde 403 a cualquier otro rol). Desde S7-06 el contrato solo expone la cédula
 * como dato personal del usuario; el resto de PII y los secretos llegan ya ocultos ("***")
 * desde el backend, también dentro de `evento`.
 */
/**
 * Cédula del usuario resuelta por ms09 contra ms01 (S7-06). No viaja por los eventos: la
 * resuelve el backend por `usuarioId` y la agrega aquí. Puede faltar si ms01 no respondió.
 */
export interface Cedula {
  numeroDocumento: string;
  tipoDocumento?: string;
}

export interface RegistroAuditoria {
  secuencia: number;
  eventId: string;
  tipo: string;
  productor?: string;
  version?: number;
  ocurridoEn: string;
  registradoEn: string;
  usuarioId?: string;
  ordenId?: string;
  ticker?: string;
  /** Cédula del usuario del registro (S7-06); ausente si ms01 no la entregó. */
  cedula?: Cedula;
  /** El evento tal como lo publicó el servicio productor. */
  evento: Record<string, unknown>;
  hashAnterior: string;
  hash: string;
}

export interface PaginaAuditoria {
  eventos: RegistroAuditoria[];
  /** Valor de `antes` para pedir la página siguiente (más antigua); null si no hay más. */
  siguiente: number | null;
  /**
   * Desde S7-06 es `false` para todos los roles: los datos personales llegan restringidos
   * (solo la cédula) y el resto como "***". Se conserva por compatibilidad del contrato.
   */
  datosCompletos?: boolean;
  /** Único dato personal del usuario que la API expone (S7-06): `"cedula"`. */
  datoPersonalVisible?: string;
}

/**
 * Filtros de GET /auditoria/eventos (S6-06, AUD-172). Todos opcionales y combinables.
 * `cedula` NO se envía a ms09 (no hay índice cédula→usuarioId): filtra en el cliente
 * sobre los registros ya cargados (ver `BusquedaAuditoria`).
 */
export interface FiltrosAuditoria {
  usuario?: string;
  orden?: string;
  ticker?: string;
  /** Uno o varios tipos de evento separados por coma (OrdenCreada,OrdenEjecutada). */
  tipo?: string;
  /** Estado de la orden que deja el evento (EJECUTADA, EN_REVISION…). */
  estado?: string;
  /** AAAA-MM-DD; `hasta` incluye todo ese día. */
  desde?: string;
  hasta?: string;
}

export type EtapaOrden =
  | 'CREACION'
  | 'VALIDACION'
  | 'ENVIO'
  | 'EJECUCION'
  | 'REVISION'
  | 'RECHAZO'
  | 'CANCELACION'
  | 'OTRO';

export interface EtapaTraza {
  etapa: EtapaOrden;
  tipo: string;
  ocurridoEn: string;
  secuencia: number;
  eventId: string;
  productor?: string | null;
  estado: string | null;
  hash?: string | null;
  /** Transición, actor y motivo. */
  detalle: Record<string, unknown>;
  /** Condiciones de mercado del paso: encolada, precios límite/stop, precio de ejecución… */
  mercado: Record<string, unknown>;
}

/** GET /auditoria/ordenes/{id}/traza (S6-06): qué pasó con una orden y en qué condiciones. */
export interface TrazaOrden {
  orden: Record<string, unknown> & { ordenId: string; cedula?: Cedula };
  estadoActual: string | null;
  finalizada: boolean;
  hitos: { creacion: boolean; validacion: boolean; envio: boolean; ejecucion: boolean };
  desde: string | null;
  hasta: string | null;
  etapas: EtapaTraza[];
  condicionesMercado: {
    tipo: string;
    ocurridoEn: string;
    secuencia: number;
    detalle: Record<string, unknown>;
  }[];
  eventos: RegistroAuditoria[];
  /** Desde S7-06 es `false`: la traza también viene restringida a la cédula. */
  datosCompletos: boolean;
  /** Único dato personal del usuario que la API expone (S7-06): `"cedula"`. */
  datoPersonalVisible?: string;
}

export type MotivoRuptura =
  | 'SECUENCIA_FALTANTE'
  | 'SECUENCIA_REPETIDA'
  | 'ENLACE_ROTO'
  | 'HASH_ALTERADO'
  | 'REGISTRO_INVALIDO';

export interface VerificacionCadena {
  integra: boolean;
  revisados: number;
  ultimaSecuencia: number | null;
  ultimoHash: string | null;
  ruptura: { secuencia: number | null; eventId: string | null; motivo: MotivoRuptura } | null;
  verificadoEn: string;
}

/** Campos del sobre común; el resto del evento son sus datos. */
export const CAMPOS_SOBRE = ['eventId', 'tipo', 'version', 'ocurridoEn', 'productor'];

/** Los datos del evento sin el sobre (o `datos` si viene anidado, formato viejo). */
export function datosDelEvento(evento: Record<string, unknown>): Record<string, unknown> {
  const anidados = evento['datos'];
  if (anidados && typeof anidados === 'object' && !Array.isArray(anidados)) {
    return anidados as Record<string, unknown>;
  }
  return Object.fromEntries(Object.entries(evento).filter(([k]) => !CAMPOS_SOBRE.includes(k)));
}

@Injectable({ providedIn: 'root' })
export class AuditoriaApi {
  private readonly http = inject(HttpClient);

  /** Registros más recientes primero; con `antes`, los anteriores a esa secuencia. */
  eventos(
    limite: number,
    antes?: number | null,
    filtros: FiltrosAuditoria = {},
  ): Observable<PaginaAuditoria> {
    let params = new HttpParams().set('limite', limite);
    if (antes != null) {
      params = params.set('antes', antes);
    }
    for (const [clave, valor] of Object.entries(filtros)) {
      const limpio = typeof valor === 'string' ? valor.trim() : '';
      if (limpio) {
        params = params.set(clave, limpio);
      }
    }
    return this.http.get<PaginaAuditoria>('/api/auditoria/eventos', { params });
  }

  /** Trazabilidad completa de una orden; 404 `ORDEN_SIN_EVENTOS` si no hay registros. */
  traza(ordenId: string): Observable<TrazaOrden> {
    return this.http.get<TrazaOrden>(`/api/auditoria/ordenes/${encodeURIComponent(ordenId)}/traza`);
  }

  /** Recorre toda la cadena en ms09 y dice si está íntegra o dónde se rompió. */
  verificar(): Observable<VerificacionCadena> {
    return this.http.get<VerificacionCadena>('/api/auditoria/cadena/verificacion');
  }
}
