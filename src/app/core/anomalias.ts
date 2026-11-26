import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Restriccion } from './cumplimiento';

/** Estados de la investigación de una anomalía (S6-07, AUD-173). */
export type EstadoAnomalia = 'NUEVA' | 'EN_INVESTIGACION' | 'DESCARTADA' | 'CONFIRMADA';
export const ESTADOS_ANOMALIA: readonly EstadoAnomalia[] = [
  'NUEVA',
  'EN_INVESTIGACION',
  'DESCARTADA',
  'CONFIRMADA',
];
/** A los que el oficial puede pasar una anomalía. */
export const ESTADOS_REVISION: readonly EstadoAnomalia[] = [
  'EN_INVESTIGACION',
  'DESCARTADA',
  'CONFIRMADA',
];

export interface Anomalia {
  id: string;
  usuarioId: string;
  /** Cédula del usuario (único dato personal visible, S7-06); null si no se resolvió. */
  numeroDocumento: string | null;
  regla: string;
  nombreRegla: string;
  detectadaEn: string;
  ventanaDesde: string;
  ventanaHasta: string;
  /** Por qué se marcó al usuario, en lenguaje claro. */
  explicacion: string;
  metricas: Record<string, unknown>;
  parametros: Record<string, unknown>;
  eventoOrigen: string;
  eventoAnomalia: string;
  estado: EstadoAnomalia;
  notas: string | null;
  revisadaPor: string | null;
  revisadaEn: string | null;
  restriccion: Restriccion | null;
}

export interface PaginaAnomalias {
  alertas: Anomalia[];
  total: number;
  pagina: number;
  paginas: number;
  /** Anomalías en estado NUEVA (todas, no solo las de la página). */
  nuevas: number;
}

export interface FiltrosAnomalias {
  estado?: EstadoAnomalia | '';
  usuario?: string;
  /** Cédula del usuario; ms09 la traduce a los usuarios que la tienen (S7-06). */
  cedula?: string;
  regla?: string;
}

export interface EsquemaParametro {
  defecto: number | boolean;
  minimo: number | null;
  maximo: number | null;
  descripcion: string;
}

export interface ReglaAnomalia {
  codigo: string;
  nombre: string;
  descripcion: string;
  eventos: string[];
  activa: boolean;
  parametros: Record<string, number | boolean>;
  esquema: Record<string, EsquemaParametro>;
  actualizadaEn: string | null;
  actualizadaPor: string | null;
}

/**
 * Anomalías y reglas de ms09 (S6-07, AUD-173). El oficial de cumplimiento consulta e
 * investiga (/api/cumplimiento/alertas); el administrador consulta y configura las reglas
 * (/api/admin/reglas-anomalia). ms09 responde 403 a cualquier otro rol.
 */
@Injectable({ providedIn: 'root' })
export class AnomaliasApi {
  private readonly http = inject(HttpClient);

  alertas(filtros: FiltrosAnomalias, pagina = 1, limite = 20): Observable<PaginaAnomalias> {
    let params = new HttpParams().set('pagina', pagina).set('limite', limite);
    for (const [clave, valor] of Object.entries(filtros)) {
      const limpio = typeof valor === 'string' ? valor.trim() : '';
      if (limpio) {
        params = params.set(clave, limpio);
      }
    }
    return this.http.get<PaginaAnomalias>('/api/cumplimiento/alertas', { params });
  }

  revisar(id: string, cambios: { estado?: EstadoAnomalia; notas?: string }): Observable<Anomalia> {
    return this.http.patch<Anomalia>(
      `/api/cumplimiento/alertas/${encodeURIComponent(id)}`,
      cambios,
    );
  }

  reglas(): Observable<{ reglas: ReglaAnomalia[] }> {
    return this.http.get<{ reglas: ReglaAnomalia[] }>('/api/admin/reglas-anomalia');
  }

  configurar(
    codigo: string,
    cambios: { activa?: boolean; parametros?: Record<string, number | boolean> },
  ): Observable<ReglaAnomalia> {
    return this.http.put<ReglaAnomalia>(
      `/api/admin/reglas-anomalia/${encodeURIComponent(codigo)}`,
      cambios,
    );
  }
}

/** Errores de campo que devuelve ms09 (400 con `campos`), o null si no los hay. */
export function camposConError(e: unknown): Record<string, string> | null {
  if (e instanceof HttpErrorResponse && e.status === 400) {
    const campos = (e.error as { campos?: Record<string, string> } | null)?.campos;
    return campos && typeof campos === 'object' ? campos : null;
  }
  return null;
}
