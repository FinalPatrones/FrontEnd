import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Anomalia } from './anomalias';
import { Restriccion } from './cumplimiento';

/** Estados de un caso de fraude (S7-08, AUD-312). */
export type EstadoCaso = 'ABIERTO' | 'EN_INVESTIGACION' | 'CONFIRMADO' | 'DESCARTADO';
export const ESTADOS_CASO: readonly EstadoCaso[] = [
  'ABIERTO',
  'EN_INVESTIGACION',
  'CONFIRMADO',
  'DESCARTADO',
];

export type TipoAccionCaso = 'APERTURA' | 'NOTA' | 'CAMBIO_ESTADO' | 'ANOMALIA_VINCULADA';

export interface AccionCaso {
  id: string;
  tipo: TipoAccionCaso;
  actorId: string | null;
  actorRoles: string[];
  /** true si la acción la hizo el sistema (apertura automática, anomalía vinculada). */
  sistema: boolean;
  estadoAnterior: EstadoCaso | null;
  estadoNuevo: EstadoCaso | null;
  detalle: string | null;
  anomaliaId: string | null;
  eventoId: string;
  creadaEn: string;
}

export interface CasoFraude {
  id: string;
  numero: number;
  usuarioId: string;
  /** Único dato personal visible (S7-06). */
  numeroDocumento: string | null;
  origen: 'AUTOMATICO' | 'MANUAL';
  resumen: string;
  estado: EstadoCaso;
  /** El usuario quedó marcado como fraudulento (caso confirmado). */
  fraudulento: boolean;
  abiertoPor: string | null;
  abiertoEn: string;
  actualizadoEn: string;
  cerradoEn: string | null;
  totalAnomalias: number | null;
  restriccion: Restriccion | null;
  /** Estados a los que se puede pasar desde el actual. */
  transiciones: EstadoCaso[];
  anomalias?: Anomalia[];
  historial?: AccionCaso[];
  puedeGestionar?: boolean;
}

export interface PaginaCasos {
  casos: CasoFraude[];
  total: number;
  pagina: number;
  paginas: number;
  porEstado: Record<EstadoCaso, number>;
  /** Oficial y administrador gestionan; la junta directiva solo consulta. */
  puedeGestionar: boolean;
}

export interface FiltrosCasos {
  estado?: EstadoCaso | '';
  usuario?: string;
  /** Cédula del usuario (único dato personal visible, S7-06). */
  cedula?: string;
  fraudulentos?: boolean;
}

export type AccionNueva =
  | { tipo: 'NOTA'; nota: string }
  | { tipo: 'CAMBIO_ESTADO'; estado: EstadoCaso; nota?: string }
  | { tipo: 'VINCULAR_ANOMALIA'; anomaliaId: string };

/**
 * Casos de fraude de ms09 (S7-08, AUD-312): /api/cumplimiento/casos-fraude. El oficial de
 * cumplimiento y el administrador abren, anotan y deciden; la junta directiva consulta.
 */
@Injectable({ providedIn: 'root' })
export class CasosFraudeApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/cumplimiento/casos-fraude';

  listar(filtros: FiltrosCasos, pagina = 1, limite = 20): Observable<PaginaCasos> {
    let params = new HttpParams().set('pagina', pagina).set('limite', limite);
    if (filtros.estado) params = params.set('estado', filtros.estado);
    const usuario = filtros.usuario?.trim();
    if (usuario) params = params.set('usuario', usuario);
    const cedula = filtros.cedula?.trim();
    if (cedula) params = params.set('cedula', cedula);
    if (filtros.fraudulentos) params = params.set('fraudulentos', 'true');
    return this.http.get<PaginaCasos>(this.base, { params });
  }

  obtener(id: string): Observable<CasoFraude> {
    return this.http.get<CasoFraude>(`${this.base}/${encodeURIComponent(id)}`);
  }

  abrir(usuarioId: string, resumen: string, anomalias: string[] = []): Observable<CasoFraude> {
    return this.http.post<CasoFraude>(this.base, { usuarioId, resumen, anomalias });
  }

  actuar(id: string, accion: AccionNueva): Observable<CasoFraude> {
    return this.http.post<CasoFraude>(`${this.base}/${encodeURIComponent(id)}/acciones`, accion);
  }
}
