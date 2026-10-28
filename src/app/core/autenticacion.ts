import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { CanalCodigo } from './canales';
import { Usuario } from './modelos';
import { Sesion } from './sesion';

/** Catálogos de ms01 (contratos.md): viajan como su código. */
export type TipoDocumento = 'CC' | 'CE' | 'PASAPORTE';
export type OrigenFondos =
  'EMPLEO' | 'AHORROS' | 'INVERSIONES' | 'HERENCIA' | 'NEGOCIO' | 'FAMILIA';
export type NivelExperiencia = 'PRINCIPIANTE' | 'INTERMEDIO' | 'AVANZADO';

/**
 * Cuerpo de POST /api/auth/registro (contratos de ms01, 27-oct): datos personales,
 * los que exige el bróker para abrir la cuenta y el perfil con intereses. Países en
 * ISO 3166-1 alfa-3. La fecha y la IP de la firma del acuerdo las pone el servidor.
 */
export interface DatosRegistro {
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string;
  contrasena: string;
  identificacion: {
    tipoDocumento: TipoDocumento;
    numeroDocumento: string;
    fechaNacimiento: string;
    paisCiudadania: string;
    paisNacimiento: string;
    paisResidenciaFiscal: string;
  };
  direccion: {
    linea: string;
    ciudad: string;
    departamento: string;
    codigoPostal: string;
    pais: string;
  };
  origenFondos: OrigenFondos[];
  declaraciones: {
    personaControl: boolean;
    afiliadoBolsaFinra: boolean;
    politicamenteExpuesto: boolean;
    familiarExpuesto: boolean;
  };
  perfil: {
    nivelExperiencia: NivelExperiencia;
    interesesMercado: string[];
    interesesSector: string[];
  };
  aceptaAcuerdoCliente: true;
}

/** `verificacion` de la respuesta 201 del registro: a dónde se envió el código. */
interface VerificacionEnviada {
  canal: CanalCodigo;
  destino: string;
  expiraEn: number;
  enviado: boolean;
}

/**
 * Verificación del contacto (correo o teléfono) en curso (UI-PUB-03). `destino` y `venceEn` faltan si
 * se llega sin registro previo (recarga o login con la cuenta sin verificar).
 */
export interface VerificacionPendiente {
  correo: string;
  canal?: CanalCodigo;
  destino?: string;
  venceEn?: number;
  /** false: ms08 no pudo enviar el código al registrarse; hay que pedir otro. */
  enviado: boolean;
}

/** Respuesta 202 de POST /api/auth/login. */
export interface DesafioMfa {
  canal: CanalCodigo;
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

  private readonly verificacionPendiente = signal<VerificacionPendiente | null>(null);

  /** Desafío MFA del paso 1, mientras no venza ni se use. */
  readonly desafio = this.pendiente.asReadonly();
  /** Cuenta recién creada que falta verificar. Solo en memoria, sin datos del bróker. */
  readonly verificacion = this.verificacionPendiente.asReadonly();

  /** Crea la cuenta PENDIENTE_VERIFICACION; ms01 envía el código al teléfono. */
  registrar(datos: DatosRegistro): Observable<VerificacionPendiente> {
    return this.http.post<{ verificacion?: VerificacionEnviada }>('/api/auth/registro', datos).pipe(
      map((respuesta) => {
        const v = respuesta.verificacion;
        const pendiente: VerificacionPendiente = {
          correo: datos.correo,
          canal: v?.canal,
          destino: v?.destino,
          venceEn: v ? Date.now() + v.expiraEn * 1000 : undefined,
          enviado: v?.enviado ?? false,
        };
        this.verificacionPendiente.set(pendiente);
        return pendiente;
      }),
    );
  }

  /** Verificación sin registro previo en esta pestaña (recarga, o login con 403). */
  prepararVerificacion(correo: string): void {
    this.verificacionPendiente.set({ correo: correo.trim().toLowerCase(), enviado: false });
  }

  /** POST /api/auth/registro/verificar: la cuenta pasa a ACTIVO. */
  verificarRegistro(codigo: string): Observable<void> {
    const pendiente = this.verificacionPendiente();
    if (!pendiente) {
      throw new Error('No hay una verificación en curso');
    }
    return this.http
      .post<unknown>('/api/auth/registro/verificar', { correo: pendiente.correo, codigo })
      .pipe(
        map(() => {
          this.verificacionPendiente.set(null);
          return undefined;
        }),
      );
  }

  /**
   * POST /api/auth/registro/reenviar. ms01 responde 202 exista o no la cuenta, así que
   * aquí solo se reinicia el reloj con la vigencia habitual del código.
   */
  reenviarCodigoRegistro(): Observable<void> {
    const pendiente = this.verificacionPendiente();
    if (!pendiente) {
      throw new Error('No hay una verificación en curso');
    }
    return this.http
      .post<unknown>('/api/auth/registro/reenviar', { correo: pendiente.correo })
      .pipe(
        map(() => {
          this.verificacionPendiente.set({
            ...pendiente,
            enviado: true,
            venceEn: Date.now() + VIGENCIA_CODIGO_MS,
          });
          return undefined;
        }),
      );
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

/** Vigencia del código en ms01 (MS01_MFA_VIGENCIA, 5 min); el 202 del reenvío no la informa. */
const VIGENCIA_CODIGO_MS = 5 * 60 * 1000;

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
