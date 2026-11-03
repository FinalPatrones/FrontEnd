import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { NivelExperiencia } from './autenticacion';
import { Opcion } from './catalogos-registro';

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
  perfil?: {
    nivelExperiencia: NivelExperiencia;
    premiumHasta?: string;
    /** Estado de la cuenta en Alpaca que informa ms05 (`CuentaBrokerCreada`). */
    cuentaBrokerEstado?: string;
    interesesMercado: string[];
    interesesSector: string[];
  };
}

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

export type CanalNotificacion = 'EMAIL' | 'SMS' | 'WHATSAPP';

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
  { codigo: 'ORDEN_EJECUTADA', nombre: 'Orden ejecutada' },
  { codigo: 'ORDEN_RECHAZADA', nombre: 'Orden rechazada' },
  { codigo: 'ORDEN_CANCELADA', nombre: 'Orden cancelada' },
  { codigo: 'MERCADO_APERTURA', nombre: 'Apertura del mercado' },
  { codigo: 'MERCADO_CIERRE', nombre: 'Cierre del mercado' },
  { codigo: 'SALDO_ACTUALIZADO', nombre: 'Saldo actualizado' },
  { codigo: 'RESUMEN_DIARIO', nombre: 'Resumen diario' },
  { codigo: 'ALERTA_PRECIO', nombre: 'Alerta de precio' },
];

export const CANALES_NOTIFICACION: Opcion<CanalNotificacion>[] = [
  { codigo: 'EMAIL', nombre: 'Correo' },
  { codigo: 'SMS', nombre: 'SMS' },
  { codigo: 'WHATSAPP', nombre: 'WhatsApp' },
];

export const TIPOS_ORDEN: Opcion<TipoOrden>[] = [
  { codigo: 'MERCADO', nombre: 'A mercado' },
  { codigo: 'LIMITE', nombre: 'Límite' },
  { codigo: 'STOP', nombre: 'Stop' },
  { codigo: 'STOP_LIMITE', nombre: 'Stop límite' },
];

export const TIPOS_VISTA: Opcion<TipoVista>[] = [
  { codigo: 'GRAFICO', nombre: 'Gráfico' },
  { codigo: 'LISTA', nombre: 'Lista' },
];

export const ORDENES_PORTAFOLIO: Opcion<OrdenPortafolio>[] = [
  { codigo: 'PESO', nombre: 'Peso en el portafolio' },
  { codigo: 'NOMBRE', nombre: 'Nombre' },
  { codigo: 'RENDIMIENTO', nombre: 'Rendimiento' },
  { codigo: 'VALOR', nombre: 'Valor' },
];

/** Estados de usuario de ms01 para mostrar. */
export const ESTADOS_USUARIO: Opcion[] = [
  { codigo: 'ACTIVO', nombre: 'Activo' },
  { codigo: 'INACTIVO', nombre: 'Inactivo' },
  { codigo: 'OPERACIONES_RESTRINGIDAS', nombre: 'Operaciones restringidas' },
  { codigo: 'PENDIENTE_VERIFICACION', nombre: 'Sin verificar' },
];

/** Roles de ms01 para mostrar. */
export const NOMBRES_ROL: Record<string, string> = {
  INVERSIONISTA: 'Inversionista',
  COMISIONISTA: 'Comisionista',
  ADMINISTRADOR: 'Administrador',
  OFICIAL_CUMPLIMIENTO: 'Oficial de cumplimiento',
  JUNTA_DIRECTIVA: 'Junta directiva',
};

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

  /** PATCH /api/usuarios/me: hoy solo cambia el nivel bursátil (409 si es interno). */
  cambiarNivel(nivelExperiencia: NivelExperiencia): Observable<UsuarioMe> {
    return this.http.patch<UsuarioMe>('/api/usuarios/me', { nivelExperiencia });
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

/** Título y explicación de cada fase de la cuenta en el custodio. */
export const TEXTO_FASE: Record<FaseCustodio, { titulo: string; detalle: string }> = {
  pendiente: {
    titulo: 'Creando tu cuenta en el bróker…',
    detalle: 'Enviamos tus datos al custodio (Alpaca). Suele tardar unos segundos.',
  },
  'en-proceso': {
    titulo: 'El bróker está revisando tus datos',
    detalle: 'Tu cuenta en el custodio está en revisión. Te avisaremos cuando quede lista.',
  },
  lista: {
    titulo: 'Tu cuenta en el bróker está lista',
    detalle: 'Ya puedes depositar fondos y operar.',
  },
  rechazada: {
    titulo: 'El bróker no aceptó tus datos',
    detalle:
      'Revisa que tus datos de identificación sean correctos. La corrección desde la plataforma aún no está disponible: comunícate con soporte.',
  },
  cerrada: {
    titulo: 'Tu cuenta en el bróker está cerrada',
    detalle: 'Comunícate con soporte para reactivarla.',
  },
};
