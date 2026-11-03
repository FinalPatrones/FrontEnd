import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { Renovacion } from './renovacion';
import { Sesion } from './sesion';

/**
 * Un 401 del backend con sesión activa: el access token venció o fue revocado
 * (cambio de roles, estado o premium; ms01 sube la versión de sesión). Se refresca
 * una vez con la cookie y se repite la petición con el token nuevo, que trae los
 * claims actuales. Si el refresco falla (cookie vencida, revocada o reusada) la
 * sesión terminó: se cierra y se va a UI-SIS-03 conservando la ruta.
 *
 * Las rutas de /api/auth/ no se reintentan: su 401 es una respuesta del flujo
 * (contraseña o código incorrecto). El 403 lo resuelve cada pantalla (UI-SIS-02 o el
 * muro Premium CMP-06) y los 5xx también.
 */
export const erroresHttp: HttpInterceptorFn = (peticion, siguiente) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  const renovacion = inject(Renovacion);

  const expirar = () => {
    sesion.cerrar();
    router.navigate(['/sesion-expirada'], { queryParams: { destino: router.url } });
  };

  return siguiente(peticion).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !sesion.activa()) {
        return throwError(() => error);
      }
      if (peticion.url.startsWith('/api/auth/')) {
        return throwError(() => error);
      }
      // Acceso de demostración (sin token): no hay con qué refrescar.
      if (!sesion.autorizacion()) {
        expirar();
        return throwError(() => error);
      }
      return renovacion.refrescar().pipe(
        catchError(() => {
          expirar();
          return throwError(() => error);
        }),
        switchMap(() =>
          siguiente(peticion.clone({ setHeaders: { Authorization: sesion.autorizacion() ?? '' } })),
        ),
      );
    }),
  );
};
