import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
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
 * con auth_request contra ms01 antes de llegar al servicio.
 */
export const autorizacion: HttpInterceptorFn = (peticion, siguiente) => {
  const valor = inject(Sesion).autorizacion();
  const ruta = peticion.url.split('?')[0];
  if (!valor || !ruta.startsWith('/api/') || PUBLICAS.includes(ruta)) {
    return siguiente(peticion);
  }
  return siguiente(peticion.clone({ setHeaders: { Authorization: valor } }));
};
