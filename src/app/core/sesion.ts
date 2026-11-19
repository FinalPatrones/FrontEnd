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

/** Se renueva el access token este tiempo antes de que venza. */
export const ANTICIPO_RENOVACION_MS = 60_000;

/**
 * Sesión del usuario (RNF-04: token en memoria). El access token de ms01 vive solo
 * en memoria: nunca en localStorage, sessionStorage ni cookies legibles por JS
 * (RNF-10). El refresh token va en la cookie HttpOnly `ud_refresh`, que el
 * JavaScript no lee; con ella se renueva el access token antes de que venza y se
 * recupera la sesión al recargar (ver `Renovacion`).
 */
@Injectable({ providedIn: 'root' })
export class Sesion implements OnDestroy {
  private readonly actual = signal<Usuario | null>(null);
  private readonly vence = signal<number | null>(null);
  private token: string | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private alVencer: (() => void) | undefined;
  private renovador: (() => Promise<boolean>) | undefined;

  readonly usuario = this.actual.asReadonly();
  readonly activa = computed(() => this.actual() !== null);
  /** Instante (ms) en que vence el token; null en el acceso de demostración. */
  readonly venceEn = this.vence.asReadonly();

  /** Sesión a partir del access token de /api/auth/mfa/verificar o /token/refrescar. */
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
    this.programar(vence);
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

  /** Qué hacer cuando la sesión termina sin poder renovarse (UI-SIS-03). */
  cuandoVenza(accion: () => void): void {
    this.alVencer = accion;
  }

  /**
   * Cómo renovar el token antes de que venza (lo registra la app con `Renovacion`).
   * Resuelve true si se renovó; si no, la sesión dura hasta el `exp` del token.
   */
  renovarCon(renovar: () => Promise<boolean>): void {
    this.renovador = renovar;
  }

  /**
   * Renueva el token ya, por ejemplo cuando ms13 avisa que el actual se revocó.
   * Resuelve false sin renovador registrado o si ms01 no da un token nuevo.
   */
  renovarAhora(): Promise<boolean> {
    return this.renovador ? this.renovador().catch(() => false) : Promise.resolve(false);
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  private programar(vence: number): void {
    clearTimeout(this.temporizador);
    const renovar = this.renovador;
    const ahora = Date.now();
    if (!renovar || vence - ahora <= ANTICIPO_RENOVACION_MS) {
      this.temporizador = setTimeout(() => this.terminar(), vence - ahora);
      return;
    }
    this.temporizador = setTimeout(
      () => {
        // Si se renueva, iniciarConToken reprograma; si no (o si falla), se espera al
        // vencimiento del token actual.
        const esperarVencimiento = () => {
          if (this.token) {
            this.temporizador = setTimeout(() => this.terminar(), vence - Date.now());
          }
        };
        renovar().then((renovado) => {
          if (!renovado) {
            esperarVencimiento();
          }
        }, esperarVencimiento);
      },
      vence - ahora - ANTICIPO_RENOVACION_MS,
    );
  }

  private terminar(): void {
    this.cerrar();
    this.alVencer?.();
  }
}

/** Rutas fuera de la división del rol a las que se puede volver tras iniciar sesión. */
const DESTINOS_EXTRA: Partial<Record<Rol, string[]>> = {
  inversionista: ['/registro/estado'],
};

/** Prefijo de la división de un rol, p. ej. '/app/'. */
export function divisionDe(rol: Rol): string {
  return RUTA_INICIAL[rol].split('/').slice(0, 2).join('/') + '/';
}

/**
 * Ruta a la que se entra después de iniciar sesión: el destino pedido solo si es de la
 * división de alguno de sus roles (nunca una URL externa); si no, la inicial del rol.
 */
export function rutaTrasIniciar(rol: Rol, destino?: string | null, roles: Rol[] = [rol]): string {
  if (!destino) {
    return RUTA_INICIAL[rol];
  }
  const todos = roles.includes(rol) ? roles : [rol, ...roles];
  if (todos.some((r) => DESTINOS_EXTRA[r]?.includes(destino.split('?')[0]))) {
    return destino;
  }
  return todos.some((r) => destino.startsWith(divisionDe(r))) ? destino : RUTA_INICIAL[rol];
}
