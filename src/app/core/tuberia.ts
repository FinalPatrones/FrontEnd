import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type Severidad = 'CRITICA' | 'ALTA' | 'MEDIA';

/** Alarma técnica detectada por ms14 sobre un día de logs (S6-22, AUD-211). */
export interface AlarmaTecnica {
  tipo: 'ERRORES_ALTOS' | 'LINEAS_ILEGIBLES';
  severidad: Severidad;
  servicio: string;
  fecha: string;
  valor: number;
  umbral: number;
  mensaje: string;
  detectada_en: string;
}

export interface ResumenServicio {
  lineas: number;
  ok: number;
  /** Líneas sin hora que siguen a un registro (stack traces, banners); ms14 ≥ 14-nov. */
  continuaciones?: number;
  descartadas: number;
  niveles: Record<string, number>;
}

export interface ResumenEjecucion {
  ejecucion_id: string;
  fecha: string;
  estado: 'completada' | 'fallida';
  iniciada_en: string;
  finalizada_en: string;
  lineas_procesadas: number;
  documentos_indexados: number;
  /** Líneas que no se pudieron leer (descartadas). */
  errores: number;
  /** Líneas que pertenecen al registro anterior; no son ilegibles (ms14 ≥ 14-nov). */
  continuaciones?: number;
  solicitada_por?: string;
  alarmas: number;
}

/** GET /admin/tuberia/estado de ms14: la última ejecución completa y lo reciente. */
export interface EstadoTuberia extends Omit<ResumenEjecucion, 'alarmas'> {
  servicios: Record<string, ResumenServicio>;
  niveles: Record<string, number>;
  alarmas: AlarmaTecnica[];
  mensaje_error?: string;
  historial: ResumenEjecucion[];
  alarmas_recientes: AlarmaTecnica[];
  umbrales: { errores: number; descartadas: number; minimo_lineas: number };
}

/**
 * Tubería de logs de ms14 (patrón tubería y filtro). Solo el administrador: ms14 responde
 * 403 a otro rol y 404 `sin_ejecucion` si todavía no se ha ejecutado.
 */
@Injectable({ providedIn: 'root' })
export class TuberiaApi {
  private readonly http = inject(HttpClient);

  estado(): Observable<EstadoTuberia> {
    return this.http.get<EstadoTuberia>('/api/admin/tuberia/estado');
  }

  /** Procesa (o reprocesa) un día AAAA-MM-DD de db15. */
  ejecutar(
    fecha: string,
  ): Observable<{ ejecucion_id: string; fecha: string; estado: string; alarmas: number }> {
    return this.http.post<{ ejecucion_id: string; fecha: string; estado: string; alarmas: number }>(
      '/api/admin/tuberia/ejecutar',
      null,
      { params: new HttpParams().set('fecha', fecha) },
    );
  }
}
