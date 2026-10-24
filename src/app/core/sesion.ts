import { Injectable, computed, signal } from '@angular/core';
import { Rol, Usuario } from './modelos';

/** Ruta inicial de cada rol al iniciar sesión (CU-01 paso 6). */
export const RUTA_INICIAL: Record<Rol, string> = {
  inversionista: '/app/inicio',
  comisionista: '/asesor/clientes',
  administrador: '/admin/inicio',
  oficial: '/cumplimiento/alertas',
  junta: '/junta/dashboard',
};

// Provisional: guarda el usuario en sessionStorage hasta decidir RNF-04 (cookie
// HttpOnly o token en memoria) y que ms01 exponga /api/auth. Nunca guardar aquí
// contraseñas, códigos OTP ni tokens (RNF-10).
const CLAVE = 'acciones-ud.sesion';

@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly actual = signal<Usuario | null>(leer());

  readonly usuario = this.actual.asReadonly();
  readonly activa = computed(() => this.actual() !== null);

  iniciar(usuario: Usuario): void {
    this.actual.set(usuario);
    guardar(usuario);
  }

  cerrar(): void {
    this.actual.set(null);
    guardar(null);
  }
}

function leer(): Usuario | null {
  try {
    const valor = sessionStorage.getItem(CLAVE);
    return valor ? (JSON.parse(valor) as Usuario) : null;
  } catch {
    return null;
  }
}

function guardar(usuario: Usuario | null): void {
  try {
    if (usuario) {
      sessionStorage.setItem(CLAVE, JSON.stringify(usuario));
    } else {
      sessionStorage.removeItem(CLAVE);
    }
  } catch {
    // Sin almacenamiento (modo privado): la sesión vive solo en memoria.
  }
}
