import { Injectable, OnDestroy, computed, signal } from '@angular/core';
import { leerClaims, usuarioDesdeClaims } from './jwt';
import { Rol, Usuario } from './modelos';

/** Ruta inicial de cada rol al iniciar sesión (CU-01 paso 6). */
export const RUTA_INICIAL: Record<Rol, string> = {
  inversionista: '/app/inicio',
  comisionista: '/asesor/clientes',
  administrador: '/admin/inicio',
  oficial: '/cumplimiento/alertas',
  junta: '/junta/dashboard',
};

/**
 * Sesión del usuario (RNF-04: token en memoria). El access token de ms01 vive solo
 * en memoria: nunca en localStorage, sessionStorage ni cookies legibles por JS
 * (RNF-10). Recargar la página cierra la sesión hasta que ms01 tenga refresh token
 * en cookie HttpOnly.
 */
@Injectable({ providedIn: 'root' })
export class Sesion implements OnDestroy {
  private readonly actual = signal<Usuario | null>(null);
  private readonly vence = signal<number | null>(null);
  private token: string | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private alVencer: (() => void) | undefined;

  readonly usuario = this.actual.asReadonly();
  readonly activa = computed(() => this.actual() !== null);
  /** Instante (ms) en que vence el token; null en el acceso de demostración. */
  readonly venceEn = this.vence.asReadonly();

  /** Sesión a partir del access token de POST /api/auth/mfa/verificar. */
  iniciarConToken(token: string): Usuario {
    const claims = leerClaims(token);
    const usuario = usuarioDesdeClaims(claims);
    const vence = claims.exp * 1000;
    if (vence <= Date.now()) {
      throw new Error('El token ya venció');
    }
    this.token = token;
    this.actual.set(usuario);
    this.vence.set(vence);
    this.programarVencimiento(vence);
    return usuario;
  }

  /** Sesión sin token: solo el acceso de demostración de `ng serve` y las pruebas. */
  iniciar(usuario: Usuario): void {
    this.cerrar();
    this.actual.set(usuario);
  }

  cerrar(): void {
    clearTimeout(this.temporizador);
    this.token = null;
    this.actual.set(null);
    this.vence.set(null);
  }

  /** Valor de la cabecera Authorization, o null sin token. */
  autorizacion(): string | null {
    return this.token ? `Bearer ${this.token}` : null;
  }

  /** Qué hacer cuando el token vence (lo registra la app para ir a UI-SIS-03). */
  cuandoVenza(accion: () => void): void {
    this.alVencer = accion;
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  private programarVencimiento(vence: number): void {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.cerrar();
      this.alVencer?.();
    }, vence - Date.now());
  }
}

/**
 * Ruta a la que se entra después de iniciar sesión: el destino pedido solo si es
 * de la división del rol (nunca una URL externa); si no, la inicial del rol.
 */
export function rutaTrasIniciar(rol: Rol, destino?: string | null): string {
  const division = RUTA_INICIAL[rol].split('/').slice(0, 2).join('/') + '/';
  return destino?.startsWith(division) ? destino : RUTA_INICIAL[rol];
}
