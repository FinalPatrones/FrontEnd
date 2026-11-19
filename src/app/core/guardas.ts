import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Rol, rolesDe } from './modelos';
import { Sesion } from './sesion';

/**
 * Deja entrar a quien tenga el rol indicado entre sus roles (RNF-04 / RNF-13). Es una ayuda de navegación:
 * la autorización real la hace el backend.
 * Sin sesión → /login conservando el destino; con otro rol → 403 (UI-SIS-02).
 */
export function requiereRol(rol: Rol): CanActivateFn {
  return (_ruta, estado) => {
    const usuario = inject(Sesion).usuario();
    const router = inject(Router);
    if (!usuario) {
      return router.createUrlTree(['/login'], { queryParams: { destino: estado.url } });
    }
    return rolesDe(usuario).includes(rol) ? true : router.createUrlTree(['/403']);
  };
}
