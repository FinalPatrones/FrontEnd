import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

// Contratos de ms10 Reportes y Analítica (AUD-174, AUD-175). Los decimales llegan
// como string (contratos de eventos §1.3): se convierten con `numero()` al mostrar.

/** Reporte del usuario de un periodo (GET /api/reportes/usuario/resumen). */
export interface ResumenUsuario {
  usuarioId: string;
  desde: string;
  hasta: string;
  /** Hasta qué momento llegan los eventos procesados por ms10 (HU-54 CA2). */
  datosHasta: string | null;
  saldo: { disponible: string; reservado: string; moneda: string } | null;
  posiciones: {
    ticker: string;
    mercadoCodigo: string;
    sector: string | null;
    cantidad: string;
    costoPromedio: string;
    costoTotal: string;
  }[];
  transacciones: {
    ordenId: string;
    ejecutadaEn: string;
    ticker: string;
    mercadoCodigo: string;
    lado: string;
    cantidad: string;
    precio: string;
    monto: string;
  }[];
  comisiones: {
    ordenId: string;
    ocurridoEn: string;
    ticker: string;
    base: string;
    porcentaje: string;
    total: string;
  }[];
  movimientos: { ocurridoEn: string; tipo: string; monto: string }[];
  pygRealizada: { ocurridoEn: string; ordenId: string; ticker: string; resultado: string }[];
  totales: {
    compras: string;
    ventas: string;
    comisiones: string;
    pygRealizada: string;
    depositos: string;
    retiros: string;
    numeroTransacciones: number;
  };
}

export interface MetricaMercado {
  mercado: string;
  transacciones: number;
  volumen: string;
  comisiones: string;
  /** Usuarios distintos que operaron (ms10 desde el 18-nov). */
  usuarios?: number;
}

export interface MetricaSector {
  sector: string;
  transacciones: number;
  volumen: string;
  usuarios?: number;
}

/** Niveles bursátiles de ms01 más los usuarios que aún no lo informan. */
export type NivelJunta = 'PRINCIPIANTE' | 'INTERMEDIO' | 'AVANZADO' | 'SIN_DATO';
export const NIVELES_JUNTA: readonly NivelJunta[] = [
  'PRINCIPIANTE',
  'INTERMEDIO',
  'AVANZADO',
  'SIN_DATO',
];
export type GrupoJunta = NivelJunta | 'CON_COMISIONISTA' | 'SIN_COMISIONISTA';

export interface InteresJunta {
  codigo: string;
  usuarios: number;
}

export interface Trimestre {
  trimestre: string;
  desde: string;
  hasta: string;
  usuariosRegistrados: number;
  usuariosNuevos: number;
  usuariosActivos: number;
  transacciones: number;
  volumen: string;
  ingresos: {
    comisiones: string;
    suscripciones: string;
    total: string;
    /** Escenario 9: comisiones de usuarios solos frente a operaciones con comisionista. */
    porFuente?: {
      usuarios: string;
      conComisionista: string;
      suscripciones: string;
      /** Parte del comisionista (no es ingreso de la plataforma). */
      pagadoComisionistas: string;
    };
  };
  porMercado: MetricaMercado[];
  porSector: MetricaSector[];
  tiposUsuario: {
    premium: number;
    basico: number;
    porRol: Record<string, number>;
    porNivel?: Record<NivelJunta, number>;
    /** Usuarios con alguna ejecución del trimestre firmada por un comisionista. */
    conComisionista?: number;
    transaccionesPorGrupo?: { grupo: GrupoJunta; mercado: string; transacciones: number }[];
  };
  intereses: { mercados: InteresJunta[]; sectores: InteresJunta[] };
  /** Intereses de los usuarios registrados en el trimestre. */
  nuevosPorInteres?: { mercados: InteresJunta[]; sectores: InteresJunta[] };
  variacionVolumenPct: number | null;
  variacionActivosPct: number | null;
}

/** Dashboard de la junta (GET /api/reportes/junta/dashboard), del trimestre más viejo al más nuevo. */
export interface DashboardJunta {
  datosHasta: string | null;
  incluyeSembrados: boolean;
  trimestres: Trimestre[];
}

/** Reporte mensual automático (HU-57): GET/PUT /api/reportes/usuario/suscripcion-mensual. */
export interface SuscripcionMensual {
  activo: boolean;
  /** Último mes enviado (AAAA-MM), o null si aún no se ha enviado ninguno. */
  ultimoPeriodo: string | null;
}

/** Decimal del contrato → número para mostrar (0 si falta o no es válido). */
export function numero(valor: string | number | null | undefined): number {
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? n : 0;
}

/** Nombre del archivo en `Content-Disposition`, o el respaldo. */
export function nombreArchivo(disposicion: string | null, respaldo: string): string {
  const coincidencia = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposicion ?? '');
  return coincidencia ? decodeURIComponent(coincidencia[1]) : respaldo;
}

/** Guarda un Blob como archivo (enlace temporal). */
export function guardarArchivo(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

@Injectable({ providedIn: 'root' })
export class ReportesApi {
  private readonly http = inject(HttpClient);

  resumen(desde: string, hasta: string): Observable<ResumenUsuario> {
    return this.http.get<ResumenUsuario>('/api/reportes/usuario/resumen', {
      params: { desde, hasta },
    });
  }

  /** El mismo reporte en CSV (UTF-8 con BOM, `;`): se pide como Blob para descargarlo. */
  csv(desde: string, hasta: string): Observable<HttpResponse<Blob>> {
    return this.http.get('/api/reportes/usuario/resumen', {
      params: { desde, hasta, formato: 'csv' },
      responseType: 'blob',
      observe: 'response',
    });
  }

  dashboard(trimestres = 3, sembrados?: boolean): Observable<DashboardJunta> {
    return this.http.get<DashboardJunta>('/api/reportes/junta/dashboard', {
      params: { trimestres, ...(sembrados === undefined ? {} : { sembrados }) },
    });
  }

  /** Exportación del dashboard en CSV para Excel (UI-JUN-02, ms10 `formato=csv`). */
  dashboardCsv(trimestres = 3, sembrados = true): Observable<HttpResponse<Blob>> {
    return this.http.get('/api/reportes/junta/dashboard', {
      params: { trimestres, sembrados, formato: 'csv' },
      responseType: 'blob',
      observe: 'response',
    });
  }

  /** Estado del reporte mensual automático del usuario (HU-57). */
  suscripcionMensual(): Observable<SuscripcionMensual> {
    return this.http.get<SuscripcionMensual>('/api/reportes/usuario/suscripcion-mensual');
  }

  /** Activa o desactiva el envío mensual del reporte por correo (HU-57). */
  guardarSuscripcionMensual(activo: boolean): Observable<SuscripcionMensual> {
    return this.http.put<SuscripcionMensual>('/api/reportes/usuario/suscripcion-mensual', {
      activo,
    });
  }
}
