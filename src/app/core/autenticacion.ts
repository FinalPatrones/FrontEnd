import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { getTranslocoActiveLang, translate } from '../i18n/traducir';
import { Observable, catchError, finalize, map, of } from 'rxjs';
import { CanalCodigo } from './canales';
import { Usuario } from './modelos';
import { TokenAcceso } from './renovacion';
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
  autorizaTratamientoDatos: true;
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

/** Resultado del paso 1: hay que escribir el código o, sin verificación en dos pasos, ya hay sesión. */
export type ResultadoLogin =
  { tipo: 'codigo'; desafio: DesafioMfa } | { tipo: 'sesion'; usuario: Usuario };

/** Desafío en curso: a quién y hasta cuándo. Nunca guarda la contraseña ni el código. */
export interface DesafioPendiente extends DesafioMfa {
  correo: string;
  venceEn: number;
}

/** Error de ms01 (RFC 9457) traducido para mostrar en pantalla. */
export interface ErrorAutenticacion {
  estado: number;
  mensaje: string;
  /** Errores por campo del 400 de validación. */
  campos: Record<string, string>;
  intentosRestantes?: number;
  /** Segundos de espera de un 429 (`reintentarEn` o la cabecera Retry-After). */
  reintentarEn?: number;
}

/** Canal entre pestañas: al cerrar sesión en una, las demás también salen. */
const CANAL_SESION = 'acciones-ud-sesion';

/**
 * Registro, inicio de sesión en dos pasos (contraseña → código MFA) y cierre de
 * sesión contra ms01 a través de inf01 (UI-PUB-02, UI-PUB-05, UI-PUB-06).
 */
@Injectable({ providedIn: 'root' })
export class Autenticacion implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);
  private readonly pendiente = signal<DesafioPendiente | null>(null);
  private readonly canal =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CANAL_SESION);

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

  /**
   * Paso 1. Normalmente ms01 responde 202 con el desafío y el código va en camino. A un
   * usuario de prueba al que el administrador le apagó la verificación en dos pasos le
   * responde 200 con la sesión (y la cookie ud_refresh), así que se entra de una vez.
   */
  iniciarSesion(correo: string, contrasena: string): Observable<ResultadoLogin> {
    const limpio = correo.trim().toLowerCase();
    return this.http
      .post<DesafioMfa | TokenAcceso>(
        '/api/auth/login',
        { correo: limpio, contrasena },
        { withCredentials: true },
      )
      .pipe(
        map((respuesta): ResultadoLogin => {
          if ('accessToken' in respuesta) {
            this.pendiente.set(null);
            return { tipo: 'sesion', usuario: this.sesion.iniciarConToken(respuesta.accessToken) };
          }
          this.pendiente.set({
            ...respuesta,
            correo: limpio,
            venceEn: Date.now() + respuesta.expiraEn * 1000,
          });
          return { tipo: 'codigo', desafio: respuesta };
        }),
      );
  }

  verificarCodigo(codigo: string): Observable<Usuario> {
    const desafio = this.pendiente();
    if (!desafio) {
      throw new Error('No hay un inicio de sesión en curso');
    }
    // withCredentials: la respuesta trae la cookie ud_refresh (Set-Cookie).
    return this.http
      .post<TokenAcceso>(
        '/api/auth/mfa/verificar',
        { correo: desafio.correo, codigo },
        { withCredentials: true },
      )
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

  /**
   * POST /api/auth/mfa/reenviar: código nuevo para el login en curso (60 s entre
   * envíos). El código anterior deja de valer y el reloj vuelve a empezar.
   */
  reenviarCodigoMfa(): Observable<void> {
    const desafio = this.pendiente();
    if (!desafio) {
      throw new Error('No hay un inicio de sesión en curso');
    }
    return this.http.post<unknown>('/api/auth/mfa/reenviar', { correo: desafio.correo }).pipe(
      map(() => {
        this.pendiente.set({ ...desafio, venceEn: Date.now() + desafio.expiraEn * 1000 });
        return undefined;
      }),
    );
  }

  /**
   * POST /api/auth/logout: revoca el access token (jti) y el refresh de la cookie.
   * La sesión local se cierra aunque ms01 no responda; las demás pestañas también.
   */
  cerrarSesion(): Observable<void> {
    const conToken = this.sesion.autorizacion() !== null;
    const local = () => {
      this.sesion.cerrar();
      this.canal?.postMessage('cerrada');
    };
    if (!conToken) {
      local();
      return of(undefined);
    }
    return this.http.post<unknown>('/api/auth/logout', null, { withCredentials: true }).pipe(
      map(() => undefined),
      catchError(() => of(undefined)),
      finalize(local),
    );
  }

  /** La sesión se cerró en otra pestaña (logout o cambio de contraseña). */
  alCerrarEnOtraPestana(accion: () => void): void {
    if (this.canal) {
      this.canal.onmessage = (evento: MessageEvent) => {
        if (evento.data === 'cerrada' && this.sesion.activa()) {
          this.sesion.cerrar();
          accion();
        }
      };
    }
  }

  /** Avisa a las demás pestañas que esta sesión terminó (cambio de contraseña). */
  avisarCierre(): void {
    this.sesion.cerrar();
    this.canal?.postMessage('cerrada');
  }

  /** POST /api/auth/contrasena/recuperar: 202 exista o no el correo (UI-PUB-07). */
  recuperarContrasena(correo: string): Observable<void> {
    return this.http
      .post<unknown>('/api/auth/contrasena/recuperar', { correo: correo.trim().toLowerCase() })
      .pipe(map(() => undefined));
  }

  /** POST /api/auth/contrasena/restablecer: cambia la contraseña y cierra todas las sesiones. */
  restablecerContrasena(correo: string, codigo: string, contrasenaNueva: string): Observable<void> {
    return this.http
      .post<unknown>('/api/auth/contrasena/restablecer', {
        correo: correo.trim().toLowerCase(),
        codigo,
        contrasenaNueva,
      })
      .pipe(map(() => undefined));
  }

  ngOnDestroy(): void {
    this.canal?.close();
  }
}

/** Vigencia del código en ms01 (MS01_MFA_VIGENCIA, 5 min); el 202 del reenvío no la informa. */
const VIGENCIA_CODIGO_MS = 5 * 60 * 1000;

/** Mensaje propio por estado HTTP (claves de i18n → errores). */
const MENSAJES: Record<number, string> = {
  0: 'errores.conexion',
  429: 'errores.demasiados',
  500: 'errores.servidor',
  502: 'errores.noDisponible',
  503: 'errores.codigoNoEnviado',
};

/**
 * Traduce un error HTTP de ms01 o de inf01 a lo que ve el usuario. El `detail` de
 * ms01 llega en español: en otro idioma se prefiere el mensaje propio del estado.
 */
export function errorDeAutenticacion(error: unknown): ErrorAutenticacion {
  if (!(error instanceof HttpErrorResponse)) {
    return { estado: -1, mensaje: translate('errores.inesperado'), campos: {} };
  }
  const cuerpo = (typeof error.error === 'object' && error.error) || {};
  const detalle = typeof cuerpo.detail === 'string' ? cuerpo.detail : undefined;
  const cabecera = Number(error.headers?.get('Retry-After'));
  const reintentarEn =
    typeof cuerpo.reintentarEn === 'number'
      ? cuerpo.reintentarEn
      : Number.isFinite(cabecera) && cabecera > 0
        ? cabecera
        : undefined;
  return {
    estado: error.status,
    mensaje: mensajeDeError(error.status, detalle),
    campos: typeof cuerpo.errores === 'object' && cuerpo.errores ? cuerpo.errores : {},
    intentosRestantes:
      typeof cuerpo.intentosRestantes === 'number' ? cuerpo.intentosRestantes : undefined,
    reintentarEn,
  };
}

function mensajeDeError(estado: number, detalle: string | undefined): string {
  const propio = MENSAJES[estado] ? translate(MENSAJES[estado]) : undefined;
  // 429 lo responde Nginx (límite por IP) sin cuerpo de ms01; en inglés el
  // detail en español de ms01 cede ante el mensaje propio, si lo hay.
  const preferido = estado === 429 || getTranslocoActiveLang() !== 'es' ? propio : undefined;
  return preferido || detalle || propio || translate('errores.solicitud');
}

/** "45 s", "2 min", "15 min": espera de un 429 para mostrar. */
export function duracionEspera(segundos: number): string {
  return segundos < 60 ? `${segundos} s` : `${Math.ceil(segundos / 60)} min`;
}

/** La contraseña que acepta ms01: 10–72 caracteres, con letras y números. */
export function contrasenaValida(valor: string): boolean {
  return /^(?=.*[A-Za-z])(?=.*\d).{10,72}$/.test(valor);
}
