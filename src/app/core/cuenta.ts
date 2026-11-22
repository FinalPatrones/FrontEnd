import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { NivelExperiencia } from './autenticacion';
import { Opcion } from './catalogos-registro';
import { AvatarUsuario } from './avatar';

/** Respuesta de GET/PATCH /api/usuarios/me (ms01). `perfil` solo en inversionistas. */
export interface UsuarioMe {
  id: string;
  correo: string;
  nombre: string;
  apellido: string;
  telefono: string;
  roles: string[];
  estado: string;
  creadoEn: string;
  premium: boolean;
  sincronizacionBroker?: SincronizacionIdentificacion;
  /** Avatar de ms01 (AUD-232); mientras ms01 no lo envíe, el color se calcula del id. */
  avatar?: AvatarUsuario;
  perfil?: {
    nivelExperiencia: NivelExperiencia;
    premiumHasta?: string;
    /** Estado de la cuenta en Alpaca que informa ms05 (`CuentaBrokerCreada`), o `CORRECCION_ENVIADA`. */
    cuentaBrokerEstado?: string;
    /** Solo si Alpaca rechazó la cuenta: qué corregir en /app/perfil/datos-broker. */
    cuentaBrokerRechazo?: RechazoCuenta;
    interesesMercado: string[];
    interesesSector: string[];
  };
}

/** S6-36: HU-08 CA3 del backlog / HU-05 CA3 de la especificación (CU-34, RF-57). */
export interface SincronizacionIdentificacion {
  versionDatos: number;
  estado: 'PENDIENTE' | 'SINCRONIZADO' | 'RECHAZADO';
  motivo?: string;
  fecha?: string;
}

/** PATCH parcial: solo identificación modificada; nunca se envía el documento enmascarado. */
export interface CambiosIdentificacion {
  nombre?: string;
  apellido?: string;
  identificacion?: Partial<DatosBrokerEditables['identificacion']>;
  direccion?: Partial<DatosBrokerEditables['direccion']>;
}

/** Rechazo de la cuenta en Alpaca (ms05 → ms01). `interno`: lo corrige el equipo, no el usuario. */
export interface RechazoCuenta {
  motivo?: string;
  campos: string[];
  interno: boolean;
}

/** Datos con que se pidió la cuenta en Alpaca (GET/PUT /api/usuarios/me/datos-broker, ms01). */
export interface DatosBrokerEditables {
  nombre: string;
  apellido: string;
  identificacion: {
    tipoDocumento: string;
    /** En la respuesta va enmascarado (`*******756`); en el PUT, vacío = no cambia. */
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
}

export interface MisDatosBroker extends DatosBrokerEditables {
  cuentaBrokerEstado?: string;
  rechazo?: RechazoCuenta;
  /** false si Alpaca ya abrió la cuenta (el PUT respondería 409). */
  corregible: boolean;
}

/** Campo del formulario (como lo nombra ms05 en `campos`) → clave de traducción. */
export const NOMBRES_CAMPO_BROKER: Record<string, string> = {
  nombre: 'registro.nombre',
  apellido: 'registro.apellido',
  fechaNacimiento: 'registro.fechaNacimiento',
  numeroDocumento: 'registro.numeroDocumento',
  paisCiudadania: 'registro.paisCiudadania',
  paisNacimiento: 'registro.paisNacimiento',
  paisResidenciaFiscal: 'registro.residenciaFiscal',
  correo: 'perfil.correo',
  telefono: 'perfil.telefono',
  'direccion.linea': 'registro.direccion',
  'direccion.ciudad': 'registro.ciudad',
  'direccion.departamento': 'registro.departamento',
  'direccion.codigoPostal': 'registro.codigoPostal',
  'direccion.pais': 'registro.paisResidencia',
};

export interface Intereses {
  interesesMercado: string[];
  interesesSector: string[];
}

export type EventoNotificable =
  | 'ORDEN_EJECUTADA'
  | 'ORDEN_RECHAZADA'
  | 'ORDEN_CANCELADA'
  | 'MERCADO_APERTURA'
  | 'MERCADO_CIERRE'
  | 'SALDO_ACTUALIZADO'
  | 'RESUMEN_DIARIO'
  | 'ALERTA_PRECIO';

export type CanalNotificacion = 'EMAIL' | 'SMS' | 'WHATSAPP' | 'TELEGRAM';

/** Vinculación con Telegram; `activo` es falso si el canal está apagado en ms01. */
export interface EstadoTelegram {
  activo: boolean;
  vinculado: boolean;
}

/** Enlace de un solo uso que abre el bot. */
export interface EnlaceTelegram {
  enlace: string;
  expiraEnSegundos: number;
}

export interface PreferenciasNotificacion {
  /** false mientras rigen las predeterminadas (todo por EMAIL). */
  personalizadas?: boolean;
  notificaciones: { evento: EventoNotificable; canales: CanalNotificacion[] }[];
}

export type TipoOrden = 'MERCADO' | 'LIMITE' | 'STOP' | 'STOP_LIMITE';

export interface PreferenciasOperacion {
  tipoOrdenDefecto: TipoOrden;
  limiteDiarioUsd: number | null;
  dobleAutorizacion: boolean;
  umbralDobleAutUsd: number | null;
}

export type TipoVista = 'GRAFICO' | 'LISTA';
export type OrdenPortafolio = 'PESO' | 'NOMBRE' | 'RENDIMIENTO' | 'VALOR';

export interface PreferenciasVisualizacion {
  tipoVista: TipoVista;
  orden: OrdenPortafolio;
  ocultarMenorPeso: boolean;
  umbralPesoPct: number | null;
}

/** Los ocho eventos de ms01 en el orden de la matriz de UI-INV-23. */
export const EVENTOS_NOTIFICACION: Opcion<EventoNotificable>[] = [
  { codigo: 'ORDEN_EJECUTADA', nombre: 'cat.evento.ORDEN_EJECUTADA' },
  { codigo: 'ORDEN_RECHAZADA', nombre: 'cat.evento.ORDEN_RECHAZADA' },
  { codigo: 'ORDEN_CANCELADA', nombre: 'cat.evento.ORDEN_CANCELADA' },
  { codigo: 'MERCADO_APERTURA', nombre: 'cat.evento.MERCADO_APERTURA' },
  { codigo: 'MERCADO_CIERRE', nombre: 'cat.evento.MERCADO_CIERRE' },
  { codigo: 'SALDO_ACTUALIZADO', nombre: 'cat.evento.SALDO_ACTUALIZADO' },
  { codigo: 'RESUMEN_DIARIO', nombre: 'cat.evento.RESUMEN_DIARIO' },
  { codigo: 'ALERTA_PRECIO', nombre: 'cat.evento.ALERTA_PRECIO' },
];

export const CANALES_NOTIFICACION: Opcion<CanalNotificacion>[] = [
  { codigo: 'EMAIL', nombre: 'cat.canal.EMAIL' },
  { codigo: 'SMS', nombre: 'cat.canal.SMS' },
  { codigo: 'WHATSAPP', nombre: 'cat.canal.WHATSAPP' },
  { codigo: 'TELEGRAM', nombre: 'cat.canal.TELEGRAM' },
];

export const TIPOS_ORDEN: Opcion<TipoOrden>[] = [
  { codigo: 'MERCADO', nombre: 'cat.tipoOrden.MERCADO' },
  { codigo: 'LIMITE', nombre: 'cat.tipoOrden.LIMITE' },
  { codigo: 'STOP', nombre: 'cat.tipoOrden.STOP' },
  { codigo: 'STOP_LIMITE', nombre: 'cat.tipoOrden.STOP_LIMITE' },
];

export const TIPOS_VISTA: Opcion<TipoVista>[] = [
  { codigo: 'GRAFICO', nombre: 'cat.vista.GRAFICO' },
  { codigo: 'LISTA', nombre: 'cat.vista.LISTA' },
];

export const ORDENES_PORTAFOLIO: Opcion<OrdenPortafolio>[] = [
  { codigo: 'PESO', nombre: 'cat.ordenPortafolio.PESO' },
  { codigo: 'NOMBRE', nombre: 'cat.ordenPortafolio.NOMBRE' },
  { codigo: 'RENDIMIENTO', nombre: 'cat.ordenPortafolio.RENDIMIENTO' },
  { codigo: 'VALOR', nombre: 'cat.ordenPortafolio.VALOR' },
];

/** Estados de usuario de ms01 para mostrar. */
export const ESTADOS_USUARIO: Opcion[] = [
  { codigo: 'ACTIVO', nombre: 'cat.estadoUsuario.ACTIVO' },
  { codigo: 'INACTIVO', nombre: 'cat.estadoUsuario.INACTIVO' },
  { codigo: 'OPERACIONES_RESTRINGIDAS', nombre: 'cat.estadoUsuario.OPERACIONES_RESTRINGIDAS' },
  { codigo: 'PENDIENTE_VERIFICACION', nombre: 'cat.estadoUsuario.PENDIENTE_VERIFICACION' },
];

/** Roles de ms01 para mostrar (claves de traducción). */
export const NOMBRES_ROL: Record<string, string> = {
  INVERSIONISTA: 'cat.rol.INVERSIONISTA',
  COMISIONISTA: 'cat.rol.COMISIONISTA',
  ADMINISTRADOR: 'cat.rol.ADMINISTRADOR',
  OFICIAL_CUMPLIMIENTO: 'cat.rol.OFICIAL_CUMPLIMIENTO',
  JUNTA_DIRECTIVA: 'cat.rol.JUNTA_DIRECTIVA',
};

/** La clave de traducción de un código (o el código mismo si no está en el catálogo). */
export function nombreDe(opciones: Opcion[], codigo: string | null | undefined): string {
  return opciones.find((o) => o.codigo === codigo)?.nombre ?? codigo ?? '—';
}

/** Lo que significa para el usuario el estado de su cuenta en Alpaca (UI-PUB-04). */
export type FaseCustodio = 'pendiente' | 'en-proceso' | 'lista' | 'rechazada' | 'cerrada';

export function faseCustodio(estado: string | undefined | null): FaseCustodio {
  switch (estado) {
    case undefined:
    case null:
    case '':
      return 'pendiente';
    case 'ACTIVE':
    case 'APPROVED':
      return 'lista';
    case 'REJECTED':
    case 'ACTION_REQUIRED':
      return 'rechazada';
    case 'ACCOUNT_CLOSED':
    case 'DISABLED':
      return 'cerrada';
    default:
      return 'en-proceso';
  }
}

/**
 * Perfil y preferencias del usuario con sesión (ms01). El usuario sale del `sub`
 * del token, nunca de la URL (UI-INV-22, UI-INV-23, UI-INV-25).
 */
@Injectable({ providedIn: 'root' })
export class Cuenta {
  private readonly http = inject(HttpClient);

  yo(): Observable<UsuarioMe> {
    return this.http.get<UsuarioMe>('/api/usuarios/me');
  }

  /** PATCH /api/usuarios/me para el nivel bursátil (409 si es interno). */
  cambiarNivel(nivelExperiencia: NivelExperiencia): Observable<UsuarioMe> {
    return this.http.patch<UsuarioMe>('/api/usuarios/me', { nivelExperiencia });
  }

  /** Datos enviados al bróker, estado de la cuenta y rechazo (409 si es un usuario interno). */
  datosBroker(): Observable<MisDatosBroker> {
    return this.http.get<MisDatosBroker>('/api/usuarios/me/datos-broker');
  }

  actualizarIdentificacion(cambios: CambiosIdentificacion): Observable<UsuarioMe> {
    return this.http.patch<UsuarioMe>('/api/usuarios/me', cambios);
  }

  /** PUT: guarda la corrección y ms05 vuelve a pedir la cuenta (`DatosBrokerActualizados`). */
  corregirDatosBroker(datos: DatosBrokerEditables): Observable<MisDatosBroker> {
    return this.http.put<MisDatosBroker>('/api/usuarios/me/datos-broker', datos);
  }

  intereses(): Observable<Intereses> {
    return this.http.get<Intereses>('/api/usuarios/me/intereses');
  }

  /** PUT: publica `PreferenciasActualizadas` (ms08, ms09, ms10). */
  guardarIntereses(intereses: Intereses): Observable<Intereses> {
    return this.http.put<Intereses>('/api/usuarios/me/intereses', intereses);
  }

  /** 204: ms01 revoca todas las sesiones, incluida esta, y borra la cookie. */
  cambiarContrasena(contrasenaActual: string, contrasenaNueva: string): Observable<void> {
    return this.http
      .put<unknown>(
        '/api/usuarios/me/contrasena',
        { contrasenaActual, contrasenaNueva },
        { withCredentials: true },
      )
      .pipe(map(() => undefined));
  }

  notificaciones(): Observable<PreferenciasNotificacion> {
    return this.http.get<PreferenciasNotificacion>('/api/usuarios/me/preferencias/notificaciones');
  }

  guardarNotificaciones(
    notificaciones: PreferenciasNotificacion['notificaciones'],
  ): Observable<PreferenciasNotificacion> {
    return this.http.put<PreferenciasNotificacion>('/api/usuarios/me/preferencias/notificaciones', {
      notificaciones,
    });
  }

  telegram(): Observable<EstadoTelegram> {
    return this.http.get<EstadoTelegram>('/api/usuarios/me/telegram');
  }

  enlaceTelegram(): Observable<EnlaceTelegram> {
    return this.http.post<EnlaceTelegram>('/api/usuarios/me/telegram/enlace', {});
  }

  desvincularTelegram(): Observable<void> {
    return this.http.delete<void>('/api/usuarios/me/telegram');
  }

  operaciones(): Observable<PreferenciasOperacion> {
    return this.http.get<PreferenciasOperacion>('/api/usuarios/me/preferencias/operaciones');
  }

  guardarOperaciones(valores: PreferenciasOperacion): Observable<PreferenciasOperacion> {
    return this.http.put<PreferenciasOperacion>(
      '/api/usuarios/me/preferencias/operaciones',
      valores,
    );
  }

  visualizacion(): Observable<PreferenciasVisualizacion> {
    return this.http.get<PreferenciasVisualizacion>('/api/usuarios/me/preferencias/visualizacion');
  }

  guardarVisualizacion(valores: PreferenciasVisualizacion): Observable<PreferenciasVisualizacion> {
    return this.http.put<PreferenciasVisualizacion>(
      '/api/usuarios/me/preferencias/visualizacion',
      valores,
    );
  }
}

/** Título y explicación de cada fase de la cuenta en el custodio (claves de traducción). */
export const TEXTO_FASE = Object.fromEntries(
  (['pendiente', 'en-proceso', 'lista', 'rechazada', 'cerrada'] as const).map((fase) => [
    fase,
    { titulo: `cat.fase.${fase}.titulo`, detalle: `cat.fase.${fase}.detalle` },
  ]),
) as Record<FaseCustodio, { titulo: string; detalle: string }>;
