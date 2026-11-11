import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Registro de auditoría de ms09 (S5-03): cada evento de negocio queda guardado en db06
 * encadenado por hash con el anterior. Solo para OFICIAL_CUMPLIMIENTO; ms09 responde 403
 * a cualquier otro rol.
 */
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
  /** El evento tal como lo publicó el servicio productor. */
  evento: Record<string, unknown>;
  hashAnterior: string;
  hash: string;
}

export interface PaginaAuditoria {
  eventos: RegistroAuditoria[];
  /** Valor de `antes` para pedir la página siguiente (más antigua); null si no hay más. */
  siguiente: number | null;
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
  eventos(limite: number, antes?: number | null): Observable<PaginaAuditoria> {
    let params = new HttpParams().set('limite', limite);
    if (antes != null) {
      params = params.set('antes', antes);
    }
    return this.http.get<PaginaAuditoria>('/api/auditoria/eventos', { params });
  }

  /** Recorre toda la cadena en ms09 y dice si está íntegra o dónde se rompió. */
  verificar(): Observable<VerificacionCadena> {
    return this.http.get<VerificacionCadena>('/api/auditoria/cadena/verificacion');
  }
}
