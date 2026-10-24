import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Sesion } from './sesion';

/**
 * Un 401 del backend cierra la sesión y lleva a UI-SIS-03 conservando la ruta.
 * El 403 lo resuelve cada pantalla (UI-SIS-02 o el muro Premium CMP-06) y los 5xx
 * también, porque no todos merecen sacar al usuario de lo que está haciendo.
 */
export const erroresHttp: HttpInterceptorFn = (peticion, siguiente) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  return siguiente(peticion).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && sesion.activa()) {
        sesion.cerrar();
        router.navigate(['/sesion-expirada'], { queryParams: { destino: router.url } });
      }
      return throwError(() => error);
    }),
  );
};
