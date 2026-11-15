import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type Severidad = 'CRITICA' | 'ALTA' | 'MEDIA';

/** Alarma técnica detectada por ms14 sobre un día de logs (S6-22, AUD-211). */
export interface AlarmaTecnica {
  tipo: 'RAFAGA_ERRORES' | 'ERRORES_ALTOS' | 'LINEAS_ILEGIBLES';
  severidad: Severidad;
  servicio: string;
  fecha: string;
  valor: number;
  umbral: number;
  mensaje: string;
  detectada_en: string;
  /** Desde S6-10b (AUD-207): id de la AlarmaTecnica y si va (y ya fue) hacia ms08. */
  evento_id?: string;
  publicable?: boolean;
  publicada?: boolean;
  /** Solo RAFAGA_ERRORES. */
  desde?: string;
  hasta?: string;
  ventana_segundos?: number;
}

/** Indexación de la ejecución en db06 (logs-AAAA.MM.DD). */
export interface Indexacion {
  activa: boolean;
  nuevos: number;
  repetidos: number;
  fallidos: number;
  indices: string[];
  error?: string;
}

/** Envío de AlarmaTecnica a inf02 (outbox de ms14). */
export interface Publicacion {
  activa: boolean;
  encoladas: number;
  publicadas: number;
  pendientes: number;
  error?: string;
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
  /** manual (panel) o programada (ms14 cada 15 min). */
  origen?: 'manual' | 'programada';
  /** Documentos nuevos en db06. */
  indexados?: number;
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
  umbrales: {
    errores: number;
    descartadas: number;
    minimo_lineas: number;
    rafaga?: number;
    ventana_rafaga?: number;
  };
  fuente?: string;
  indexacion?: Indexacion;
  publicacion?: Publicacion;
  salida?: { pendientes: number; publicadas: number };
  programacion?: { cada_segundos: number; ultima_programada?: string | null };
}

/** Respuesta de POST /admin/tuberia/ejecutar. */
export interface ResultadoEjecucion {
  ejecucion_id: string;
  fecha: string;
  estado: string;
  alarmas: number;
  indexados?: number;
  publicadas?: number;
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
  ejecutar(fecha: string): Observable<ResultadoEjecucion> {
    return this.http.post<ResultadoEjecucion>('/api/admin/tuberia/ejecutar', null, {
      params: new HttpParams().set('fecha', fecha),
    });
  }
}
