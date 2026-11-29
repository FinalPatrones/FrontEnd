import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Liquidación de comisionistas (ms06, /api/admin/comisiones/liquidaciones · HU-66 · RF-54 ·
 * CU-31). Solo el administrador. `parteComisionista` es lo que se le paga al comisionista;
 * `comision`, la comisión total que se le cobró al cliente.
 */

export interface OrdenComision {
  ordenId: string | null;
  ticker: string | null;
  tipoMovimiento: string;
  ultimaEjecucion: string;
  ejecuciones: number;
  base: number;
  porcentaje: number;
  comision: number;
  parteComisionista: number;
}

export interface ClienteComision {
  clienteId: string;
  total: number;
  comisiones: number;
  ordenes: OrdenComision[];
}

export interface PendienteComisionista {
  comisionistaId: string;
  total: number;
  comisiones: number;
  primeraComision: string;
  ultimaComision: string;
  clientes: ClienteComision[];
}

export interface CierrePeriodo {
  hasta: string;
  total: number;
  comisiones: number;
  comisionistas: PendienteComisionista[];
}

export interface Liquidacion {
  id: string;
  comisionistaId: string;
  periodoDesde: string;
  periodoHasta: string;
  total: number;
  comisiones: number;
  fechaPago: string;
  referencia: string;
  notas: string | null;
  registradaPor: string;
  liquidadaEn: string;
}

export interface DetalleLiquidacion {
  liquidacion: Liquidacion;
  clientes: ClienteComision[];
}

export interface PaginaLiquidaciones {
  contenido: Liquidacion[];
  pagina: number;
  tamano: number;
  total: number;
}

export interface RegistroPago {
  comisionistaId: string;
  hasta: string;
  fechaPago: string;
  referencia: string;
  notas?: string;
  /** Lo que vio el administrador: si cambió, ms06 no registra nada (409). */
  totalEsperado: number;
}

const RUTA = '/api/admin/comisiones/liquidaciones';

@Injectable({ providedIn: 'root' })
export class LiquidacionesApi {
  private readonly http = inject(HttpClient);

  pendientes(hasta?: string): Observable<CierrePeriodo> {
    return this.http.get<CierrePeriodo>(`${RUTA}/pendientes`, { params: hasta ? { hasta } : {} });
  }

  registrar(pago: RegistroPago): Observable<DetalleLiquidacion> {
    return this.http.post<DetalleLiquidacion>(RUTA, pago);
  }

  historial(pagina = 0, tamano = 20, comisionista?: string): Observable<PaginaLiquidaciones> {
    return this.http.get<PaginaLiquidaciones>(RUTA, {
      params: { pagina, tamano, ...(comisionista ? { comisionista } : {}) },
    });
  }

  detalle(id: string): Observable<DetalleLiquidacion> {
    return this.http.get<DetalleLiquidacion>(`${RUTA}/${encodeURIComponent(id)}`);
  }
}

/** Clave de traducción del error al registrar un pago. */
export function errorDeLiquidacion(e: unknown): string {
  const codigo =
    e instanceof HttpErrorResponse && typeof e.error === 'object' && e.error
      ? (e.error as { codigo?: string }).codigo
      : undefined;
  switch (codigo) {
    case 'TOTAL_DESACTUALIZADO':
      return 'liquidaciones.errTotal';
    case 'REFERENCIA_REPETIDA':
      return 'liquidaciones.errReferencia';
    case 'SIN_COMISIONES_PENDIENTES':
      return 'liquidaciones.errSinPendientes';
    case 'DATOS_INVALIDOS':
      return 'liquidaciones.errDatos';
    default:
      return 'liquidaciones.noDisponible';
  }
}

/**
 * Lo mismo visto por el comisionista (ms06, /api/comisionistas/me/liquidaciones · HU-66):
 * solo lo suyo, sin quién registró el pago.
 */
export interface PendientePropio {
  hasta: string;
  total: number;
  comisiones: number;
  primeraComision: string | null;
  ultimaComision: string | null;
  clientes: ClienteComision[];
}

export type LiquidacionPropia = Omit<Liquidacion, 'comisionistaId' | 'registradaPor'>;

export interface DetalleLiquidacionPropia {
  liquidacion: LiquidacionPropia;
  clientes: ClienteComision[];
}

export interface PaginaLiquidacionesPropias {
  contenido: LiquidacionPropia[];
  pagina: number;
  tamano: number;
  total: number;
}

const MIAS = '/api/comisionistas/me/liquidaciones';

@Injectable({ providedIn: 'root' })
export class MisLiquidacionesApi {
  private readonly http = inject(HttpClient);

  pendiente(): Observable<PendientePropio> {
    return this.http.get<PendientePropio>(`${MIAS}/pendiente`);
  }

  historial(pagina = 0, tamano = 20): Observable<PaginaLiquidacionesPropias> {
    return this.http.get<PaginaLiquidacionesPropias>(MIAS, { params: { pagina, tamano } });
  }

  detalle(id: string): Observable<DetalleLiquidacionPropia> {
    return this.http.get<DetalleLiquidacionPropia>(`${MIAS}/${encodeURIComponent(id)}`);
  }
}
