import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Alertas de precio de ms07 (/api/alertas). Los montos llegan como texto decimal.
 * Hoy cualquier usuario puede usarlas; si ms07 pasa a SoloPremium responde 403
 * `premium_requerido` y la pantalla muestra el muro Premium (CMP-06).
 */

export type DireccionAlerta = 'SOBRE' | 'BAJO';
export type EstadoAlerta = 'ACTIVA' | 'PAUSADA' | 'DISPARADA';

export interface ReglaAlerta {
  id: string;
  ticker: string;
  direccion: DireccionAlerta;
  umbral: string;
  recurrente: boolean;
  estado: EstadoAlerta;
  creadaEn: string;
  actualizadaEn: string;
  ultimoDisparoEn: string | null;
  disparos: number;
}

export interface ListaAlertas {
  reglas: ReglaAlerta[];
  maximoActivas: number;
  enfriamientoSegundos: number;
}

export interface NuevaAlerta {
  ticker: string;
  direccion: DireccionAlerta;
  umbral: string;
  recurrente: boolean;
}

export interface CambiosAlerta {
  direccion?: DireccionAlerta;
  umbral?: string;
  recurrente?: boolean;
  estado?: 'ACTIVA' | 'PAUSADA';
}

export interface DisparoAlerta {
  id: string;
  precio: string;
  ocurridoEn: string;
}

export interface HistorialAlerta {
  reglaId: string;
  disparos: DisparoAlerta[];
}

/** Código estable de un error de ms07 (`premium_requerido`, `limite_reglas`…). */
export function errorAlertas(error: unknown): { codigo: string | null; mensaje: string | null } {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    const cuerpo = error.error as { error?: unknown; mensaje?: unknown };
    return {
      codigo: typeof cuerpo.error === 'string' ? cuerpo.error : null,
      mensaje: typeof cuerpo.mensaje === 'string' ? cuerpo.mensaje : null,
    };
  }
  return { codigo: null, mensaje: null };
}

@Injectable({ providedIn: 'root' })
export class AlertasApi {
  private readonly http = inject(HttpClient);

  listar(): Observable<ListaAlertas> {
    return this.http.get<ListaAlertas>('/api/alertas');
  }

  crear(alerta: NuevaAlerta): Observable<ReglaAlerta> {
    return this.http.post<ReglaAlerta>('/api/alertas', alerta);
  }

  actualizar(id: string, cambios: CambiosAlerta): Observable<ReglaAlerta> {
    return this.http.patch<ReglaAlerta>(`/api/alertas/${encodeURIComponent(id)}`, cambios);
  }

  eliminar(id: string): Observable<void> {
    return this.http.delete<void>(`/api/alertas/${encodeURIComponent(id)}`);
  }

  historial(id: string): Observable<HistorialAlerta> {
    return this.http.get<HistorialAlerta>(`/api/alertas/${encodeURIComponent(id)}/historial`);
  }
}
