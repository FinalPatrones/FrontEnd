import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, finalize, firstValueFrom, from, map, shareReplay } from 'rxjs';
import { Usuario } from './modelos';
import { Sesion } from './sesion';

/** Respuesta 200 de /api/auth/mfa/verificar y /api/auth/token/refrescar. */
export interface TokenAcceso {
  accessToken: string;
  tokenType: string;
  expiraEn: number;
}

export const URL_REFRESCO = '/api/auth/token/refrescar';
/** Nombre del candado que serializa el refresco entre pestañas (Web Locks API). */
const CANDADO = 'acciones-ud-refresco';

/**
 * Renovación del access token con el refresh token rotativo de ms01 (cookie
 * HttpOnly `ud_refresh`, `Path=/api/auth`). Cada refresco invalida el refresh
 * anterior y ms01 trata el reuso de uno ya rotado como robo (cierra todas las
 * sesiones), así que:
 *
 * - dentro de la pestaña hay un solo refresco en curso (los 401 simultáneos lo comparten);
 * - entre pestañas se serializa con `navigator.locks`: la segunda espera a la primera
 *   y sale con la cookie ya rotada.
 *
 * Usa `HttpBackend` para no pasar por los interceptores (no lleva Authorization y
 * su 401 no debe disparar otro refresco).
 */
@Injectable({ providedIn: 'root' })
export class Renovacion {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly sesion = inject(Sesion);
  private enCurso: Observable<Usuario> | null = null;

  /** Pide un access token nuevo y lo deja en la sesión. Falla con el error de ms01. */
  refrescar(): Observable<Usuario> {
    this.enCurso ??= defer(() =>
      from(
        conCandado(() =>
          firstValueFrom(
            this.http.post<TokenAcceso>(URL_REFRESCO, null, { withCredentials: true }),
          ),
        ),
      ),
    ).pipe(
      map((respuesta) => this.sesion.iniciarConToken(respuesta.accessToken)),
      finalize(() => (this.enCurso = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.enCurso;
  }

  /** Igual que `refrescar`, pero resuelve true/false (temporizador de la sesión). */
  intentar(): Promise<boolean> {
    return firstValueFrom(this.refrescar()).then(
      () => true,
      () => false,
    );
  }

  /**
   * Al cargar la app: si la cookie sigue vigente, la sesión vuelve sin pedir la
   * contraseña. Sin cookie ms01 responde 401 y se sigue sin sesión.
   */
  restaurar(): Promise<boolean> {
    return this.sesion.activa() ? Promise.resolve(true) : this.intentar();
  }
}

function conCandado<T>(tarea: () => Promise<T>): Promise<T> {
  const candados = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return candados ? candados.request(CANDADO, tarea) : tarea();
}
