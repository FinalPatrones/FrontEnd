import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Restriccion } from './cumplimiento';

/**
 * Actividad del usuario investigado (UI-OFC-03) y reportes de auditoría (UI-OFC-05) de
 * ms09. Los montos y promedios llegan como texto con 2 decimales.
 */

export type ClaveMetrica =
  | 'ordenes'
  | 'ejecuciones'
  | 'montoEjecutado'
  | 'cancelaciones'
  | 'depositos'
  | 'montoDepositado'
  | 'retiros'
  | 'montoRetirado'
  | 'tickers'
  | 'diasActivos';

export const METRICAS: readonly ClaveMetrica[] = [
  'ordenes',
  'ejecuciones',
  'montoEjecutado',
  'cancelaciones',
  'depositos',
  'montoDepositado',
  'retiros',
  'montoRetirado',
  'tickers',
  'diasActivos',
];

export type Metricas = Record<ClaveMetrica, number | string>;

export interface PeriodoReporte {
  desde: string;
  hasta: string;
  dias: number;
}

export interface OrdenActividad {
  ordenId: string;
  ticker: string | null;
  estado: string | null;
  ultimoEvento: string;
  actualizadaEn: string;
  eventos: number;
  abierta: boolean;
}

export interface AnomaliaResumen {
  id: string;
  regla: string;
  nombreRegla: string;
  estado: string;
  detectadaEn: string;
  explicacion: string;
}

export interface ActividadUsuario {
  usuarioId: string;
  numeroDocumento: string | null;
  periodo: PeriodoReporte;
  usuario: Metricas;
  promedioPlataforma: Record<ClaveMetrica, string>;
  factores: Record<ClaveMetrica, number | null>;
  usuariosActivos: number;
  serie: {
    dia: string;
    ordenes: number;
    ejecuciones: number;
    montoEjecutado: string;
    promedioOrdenesPlataforma: string;
  }[];
  tickers: { ticker: string; operaciones: number }[];
  /** null si la cadena de auditoría (db06) no respondió. */
  ordenes: OrdenActividad[] | null;
  ordenesAbiertas: number | null;
  trazaParcial: boolean;
  anomalias: { total: number; porEstado: Record<string, number>; recientes: AnomaliaResumen[] };
  restriccion: Restriccion | null;
  casoFraude: {
    id: string;
    numero: number;
    estado: string;
    activo: boolean;
    abiertoEn: string;
  } | null;
}

export interface ContenidoReporte {
  periodo: PeriodoReporte;
  usuario: { usuarioId: string; numeroDocumento: string | null } | null;
  resumen: Metricas & { usuariosActivos: number };
  comparacion: {
    usuario: Metricas | null;
    promedio: Record<ClaveMetrica, string>;
    factores: Record<ClaveMetrica, number | null> | null;
    destacados: {
      usuarioId: string;
      ordenes: number;
      ejecuciones: number;
      montoEjecutado: string;
      vecesElPromedio: number | null;
    }[];
  };
  anomalias: {
    total: number;
    porEstado: Record<string, number>;
    porRegla: { regla: string; nombre: string; total: number; confirmadas: number }[];
    detalle: (AnomaliaResumen & { usuarioId: string })[];
  };
  casosFraude: { total: number; porEstado: Record<string, number> };
  restricciones: { total: number; porOrigen: Record<string, number> };
}

export interface ResumenReporte {
  id: string;
  numero: number;
  generadoPor: string;
  generadoRoles: string[];
  generadoEn: string;
  periodo: PeriodoReporte;
  usuario: { usuarioId: string; numeroDocumento: string | null } | null;
  ordenes: number;
  montoEjecutado: string;
  anomalias: number;
  huella: string;
}

export interface Reporte extends ResumenReporte {
  contenido: ContenidoReporte;
}

export interface PaginaReportes {
  reportes: ResumenReporte[];
  total: number;
  pagina: number;
  limite: number;
}

export interface SolicitudReporte {
  desde?: string;
  hasta?: string;
  /** Cédula del usuario: ms09 la resuelve al usuario que la tiene. */
  cedula?: string;
  usuarioId?: string;
}

export type FormatoDescarga = 'csv' | 'pdf';

@Injectable({ providedIn: 'root' })
export class ReportesAuditoriaApi {
  private readonly http = inject(HttpClient);

  actividad(usuarioId: string, dias = 30): Observable<ActividadUsuario> {
    return this.http.get<ActividadUsuario>(
      `/api/auditoria/usuarios/${encodeURIComponent(usuarioId)}/actividad`,
      { params: { dias } },
    );
  }

  historial(pagina = 1, limite = 20): Observable<PaginaReportes> {
    return this.http.get<PaginaReportes>('/api/auditoria/reportes', { params: { pagina, limite } });
  }

  generar(solicitud: SolicitudReporte): Observable<Reporte> {
    const cuerpo = Object.fromEntries(Object.entries(solicitud).filter(([, v]) => !!v));
    return this.http.post<Reporte>('/api/auditoria/reportes', cuerpo);
  }

  detalle(id: string): Observable<Reporte> {
    return this.http.get<Reporte>(`/api/auditoria/reportes/${encodeURIComponent(id)}`);
  }

  /** CSV o PDF con el JWT (un enlace directo no lo enviaría). */
  descargar(id: string, formato: FormatoDescarga): Observable<Blob> {
    return this.http.get(`/api/auditoria/reportes/${encodeURIComponent(id)}`, {
      params: { formato },
      responseType: 'blob',
    });
  }
}

/** Guarda un Blob con ese nombre (descarga del navegador). */
export function guardarArchivo(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}
