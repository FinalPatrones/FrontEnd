import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';

/** Duración permitida de una restricción (acta de la reunión 3, 5-nov). */
export const HORAS_RESTRICCION = { minimo: 2, maximo: 24 } as const;

/**
 * Restricción de operaciones de ms09 (S5-16). Al vencer no se levanta sola: queda
 * `vencida` (y `vigente`) hasta que el administrador la levanta.
 */
export interface Restriccion {
  id: string;
  usuarioId: string;
  /** FRAUDE (S7-08): caso de fraude confirmado; no vence (horas y venceEn en null). */
  origen: 'MANUAL' | 'AUTOMATICA' | 'FRAUDE';
  motivo: string;
  horas: number | null;
  restringidaPor: string | null;
  restringidaEn: string;
  venceEn: string | null;
  vencida: boolean;
  vigente: boolean;
  eventoRestriccion: string;
  levantadaEn: string | null;
  levantadaPor: string | null;
  motivoLevantamiento: string | null;
  eventoLevantamiento: string | null;
}

export interface Levantamiento {
  usuarioId: string;
  eventId: string;
  levantadaEn: string;
  /** La restricción que se cerró; null si ms09 no tenía una vigente. */
  restriccion: Restriccion | null;
}

/**
 * Restricción manual y su levantamiento contra /api/cumplimiento de ms09 (S5-16, RF-20,
 * RF-33, CU-21). Solo para ADMINISTRADOR u OFICIAL_CUMPLIMIENTO. ms09 publica el evento
 * en /critico y ms01 cambia el estado del usuario un momento después: la respuesta no
 * trae el estado nuevo de ms01.
 */
@Injectable({ providedIn: 'root' })
export class CumplimientoApi {
  private readonly http = inject(HttpClient);

  /** La restricción vigente del usuario, o null si ms09 no tiene una (404). */
  restriccion(usuarioId: string): Observable<Restriccion | null> {
    return this.http
      .get<Restriccion>(`${ruta(usuarioId)}/restriccion`)
      .pipe(
        catchError((e: unknown) =>
          e instanceof HttpErrorResponse && e.status === 404 ? of(null) : throwError(() => e),
        ),
      );
  }

  /** 409 `YA_RESTRINGIDO` si ya tiene una vigente. */
  restringir(usuarioId: string, motivo: string, horas: number): Observable<Restriccion> {
    return this.http.post<Restriccion>(`${ruta(usuarioId)}/restringir`, { motivo, horas });
  }

  levantar(usuarioId: string, motivo: string): Observable<Levantamiento> {
    return this.http.post<Levantamiento>(
      `${ruta(usuarioId)}/levantar-restriccion`,
      motivo ? { motivo } : {},
    );
  }
}

function ruta(usuarioId: string): string {
  return `/api/cumplimiento/usuarios/${encodeURIComponent(usuarioId)}`;
}

/** Clave de traducción para un error de ms09 (o null para usar el mensaje genérico). */
export function errorDeCumplimiento(e: unknown): string | null {
  if (!(e instanceof HttpErrorResponse)) {
    return null;
  }
  const codigo = typeof e.error === 'object' && e.error ? e.error.error : undefined;
  if (codigo === 'YA_RESTRINGIDO') {
    return 'usuarios.errYaRestringido';
  }
  if (e.status === 403) {
    return 'usuarios.errSinPermisoRestriccion';
  }
  if (e.status === 0 || e.status >= 500) {
    return 'usuarios.errCumplimiento';
  }
  return null;
}
