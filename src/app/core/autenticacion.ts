import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { Usuario } from './modelos';
import { Sesion } from './sesion';

/** Cuerpo de POST /api/auth/registro (contratos de ms01). */
export interface DatosRegistro {
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string;
  contrasena: string;
}

/** Respuesta 202 de POST /api/auth/login. */
export interface DesafioMfa {
  canal: 'sms' | 'whatsapp';
  destino: string;
  expiraEn: number;
}

/** Desafío en curso: a quién y hasta cuándo. Nunca guarda la contraseña ni el código. */
export interface DesafioPendiente extends DesafioMfa {
  correo: string;
  venceEn: number;
}

interface TokenAcceso {
  accessToken: string;
  tokenType: string;
  expiraEn: number;
}

/** Error de ms01 (RFC 9457) traducido para mostrar en pantalla. */
export interface ErrorAutenticacion {
  estado: number;
  mensaje: string;
  /** Errores por campo del 400 de validación. */
  campos: Record<string, string>;
  intentosRestantes?: number;
}

/**
 * Registro, inicio de sesión en dos pasos (contraseña → código MFA) y cierre de
 * sesión contra ms01 a través de inf01 (UI-PUB-02, UI-PUB-05, UI-PUB-06).
 */
@Injectable({ providedIn: 'root' })
export class Autenticacion {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);
  private readonly pendiente = signal<DesafioPendiente | null>(null);

  /** Desafío MFA del paso 1, mientras no venza ni se use. */
  readonly desafio = this.pendiente.asReadonly();

  registrar(datos: DatosRegistro): Observable<void> {
    return this.http.post<unknown>('/api/auth/registro', datos).pipe(map(() => undefined));
  }

  iniciarSesion(correo: string, contrasena: string): Observable<DesafioMfa> {
    const limpio = correo.trim().toLowerCase();
    return this.http.post<DesafioMfa>('/api/auth/login', { correo: limpio, contrasena }).pipe(
      tap((desafio) =>
        this.pendiente.set({
          ...desafio,
          correo: limpio,
          venceEn: Date.now() + desafio.expiraEn * 1000,
        }),
      ),
    );
  }

  verificarCodigo(codigo: string): Observable<Usuario> {
    const desafio = this.pendiente();
    if (!desafio) {
      throw new Error('No hay un inicio de sesión en curso');
    }
    return this.http
      .post<TokenAcceso>('/api/auth/mfa/verificar', { correo: desafio.correo, codigo })
      .pipe(
        map((respuesta) => {
          const usuario = this.sesion.iniciarConToken(respuesta.accessToken);
          this.pendiente.set(null);
          return usuario;
        }),
      );
  }

  /** El código venció o se agotaron los intentos: hay que volver al paso 1. */
  descartarDesafio(): void {
    this.pendiente.set(null);
  }

  // TODO(ms01): POST /api/auth/logout cuando exista, para revocar el jti.
  cerrarSesion(): void {
    this.sesion.cerrar();
  }
}

const MENSAJES: Record<number, string> = {
  0: 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.',
  429: 'Demasiados intentos. Espera un momento antes de volver a intentarlo.',
  500: 'Ocurrió un error en el servidor. Inténtalo de nuevo.',
  502: 'El servicio no está disponible en este momento.',
  503: 'No pudimos enviar el código de verificación. Inténtalo de nuevo en unos minutos.',
};

/** Traduce un error HTTP de ms01 o de inf01 a lo que ve el usuario. */
export function errorDeAutenticacion(error: unknown): ErrorAutenticacion {
  if (!(error instanceof HttpErrorResponse)) {
    return { estado: -1, mensaje: 'Ocurrió un error inesperado.', campos: {} };
  }
  const cuerpo = (typeof error.error === 'object' && error.error) || {};
  const detalle = typeof cuerpo.detail === 'string' ? cuerpo.detail : undefined;
  return {
    estado: error.status,
    // 429 lo responde Nginx (límite por IP) sin cuerpo de ms01.
    mensaje:
      (error.status !== 429 && detalle) ||
      MENSAJES[error.status] ||
      detalle ||
      'No se pudo completar la solicitud.',
    campos: typeof cuerpo.errores === 'object' && cuerpo.errores ? cuerpo.errores : {},
    intentosRestantes:
      typeof cuerpo.intentosRestantes === 'number' ? cuerpo.intentosRestantes : undefined,
  };
}
