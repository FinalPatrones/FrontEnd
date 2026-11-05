import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Sesion } from './sesion';

/** Rutas previas al token: nunca llevan Authorization. */
const PUBLICAS = [
  '/api/auth/registro',
  '/api/auth/registro/verificar',
  '/api/auth/registro/reenviar',
  '/api/auth/login',
  '/api/auth/mfa/verificar',
  '/api/auth/mfa/reenviar',
  '/api/auth/token/refrescar',
  '/api/auth/contrasena/recuperar',
  '/api/auth/contrasena/restablecer',
];

/**
 * Agrega el access token a las peticiones a /api del mismo origen. inf01 lo valida
 * con auth_request contra ms01 antes de llegar al servicio. Todas las peticiones a
 * /api llevan Accept-Language con el idioma elegido, para que los servicios puedan
 * responder sus mensajes en ese idioma.
 */
export const autorizacion: HttpInterceptorFn = (peticion, siguiente) => {
  const valor = inject(Sesion).autorizacion();
  const ruta = peticion.url.split('?')[0];
  if (!ruta.startsWith('/api/')) {
    return siguiente(peticion);
  }
  const cabeceras: Record<string, string> = {
    'Accept-Language': inject(TranslocoService).getActiveLang(),
  };
  if (valor && !PUBLICAS.includes(ruta)) {
    cabeceras['Authorization'] = valor;
  }
  return siguiente(peticion.clone({ setHeaders: cabeceras }));
};
