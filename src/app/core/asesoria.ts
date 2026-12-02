import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AvatarUsuario } from './avatar';

/** Escenario 6 (ms12): comisionistas, asociación con monto de libre manejo, planes y chat. */

export type EstiloInversion = 'CONSERVADOR' | 'MODERADO' | 'AGRESIVO';
export type EstadoPlan = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'EXPIRADO' | 'CANCELADO';
export type LadoOrdenAsesoria = 'COMPRA' | 'VENTA';
export type TipoOrdenAsesoria = 'MARKET' | 'LIMIT' | 'STOP_LOSS' | 'TAKE_PROFIT';
/** MANDATO: libre manejo · PLAN: plan aprobado · REVISION: orden del cliente firmada (HU-62). */
export type OrigenOrdenAsesoria = 'MANDATO' | 'PLAN' | 'REVISION';
export type EstadoRevision = 'PENDIENTE' | 'FIRMADA' | 'RECHAZADA' | 'EXPIRADA' | 'CANCELADA';
export type NivelRiesgo = 'CONSERVADOR' | 'MODERADO' | 'AGRESIVO';
export type Horizonte = 'CORTO' | 'MEDIANO' | 'LARGO';

export interface PerfilPublico {
  titular: string;
  biografia: string;
  experienciaAnios: number;
  estilo: EstiloInversion;
  especialidades: string[];
  mercados: string[];
  idiomas: string[];
  aceptaClientes: boolean;
}

export interface Comisionista {
  id: string;
  nombre: string | null;
  apellido: string | null;
  certificacion?: { numero: string; entidad: string; vigenteHasta: string } | null;
  desde?: string | null;
  /** Foto o ícono de color (ms01, AUD-232); sin él se pinta el color calculado del id. */
  avatar?: AvatarUsuario | null;
  perfil: PerfilPublico;
  estadisticas?: {
    clientesVigentes: number;
    ordenesFirmadas: number;
    planesAprobados: number;
    planesRespondidos: number;
  };
}

export interface Asociacion {
  id: string;
  inversionistaId: string;
  comisionistaId: string;
  estado: 'VIGENTE' | 'TERMINADA';
  montoAutorizado: string;
  montoUsado: string;
  montoDisponible: string;
  creadaEn: string;
  terminadaEn: string | null;
  comisionista?: Comisionista;
  clienteNombre?: string | null;
  clienteAvatar?: AvatarUsuario | null;
  mensajesNoLeidos?: number;
  planesPendientes?: number;
  ordenesFirmadas?: number;
}

export interface ItemPlan {
  ticker: string;
  mercadoCodigo: string;
  lado: LadoOrdenAsesoria;
  tipo: TipoOrdenAsesoria;
  cantidad: number;
  precioLimite: string | null;
  totalEstimado: string;
  ordenId: string | null;
}

export interface Plan {
  id: string;
  asociacionId: string;
  inversionistaId: string;
  comisionistaId: string;
  titulo: string;
  justificacion: string;
  estado: EstadoPlan;
  totalEstimado: string;
  creadoEn: string;
  venceEn: string;
  respondidoEn: string | null;
  motivoRechazo: string | null;
  items: ItemPlan[];
}

export interface OrdenFirmada {
  ordenId: string;
  inversionistaId: string;
  comisionistaId: string;
  origen: OrigenOrdenAsesoria;
  planId: string | null;
  ticker: string;
  lado: LadoOrdenAsesoria;
  tipo: TipoOrdenAsesoria;
  cantidad: number;
  totalEstimado: string;
  firmadaEn: string;
  /** Estado en ms04 (null si aún no la registra). */
  estado: string | null;
  motivo: string | null;
  cantidadEjecutada: number | null;
  precioPromedio: number | null;
  /** Comisión real cobrada por ms06 (null mientras no se liquide; ausente en ms12 anteriores). */
  comision?: {
    base: string;
    porcentaje: string;
    total: string;
    parteAccionesUd: string;
    parteComisionista: string;
    /** Lo ya pagado al comisionista y el pago más reciente (HU-66; ausentes en ms12 anteriores). */
    parteLiquidada?: string;
    liquidacionId?: string | null;
  } | null;
}

export interface Mensaje {
  id: number;
  autorId: string;
  autorRol: 'INVERSIONISTA' | 'COMISIONISTA';
  texto: string;
  creadoEn: string;
  leidoEn: string | null;
}

export interface EntradaBitacora {
  id: number;
  asociacionId: string;
  actorId: string;
  accion: string;
  detalle: Record<string, unknown>;
  ocurridoEn: string;
}

export interface SolicitudOrdenAsesoria {
  ticker: string;
  lado: LadoOrdenAsesoria;
  tipo: TipoOrdenAsesoria;
  cantidad: number;
  precioLimite?: string;
  precioStop?: string;
  justificacion?: string;
}

export interface ResultadoOperacion {
  resultado: 'FIRMADA' | 'PLAN';
  orden?: OrdenFirmada;
  plan?: Plan;
  asociacion: Asociacion;
}

/** Orden que el cliente envía a revisión de su comisionista (HU-62, UI-COM-03). */
export interface SolicitudRevision {
  id: string;
  asociacionId: string;
  inversionistaId: string;
  comisionistaId: string;
  ticker: string;
  mercadoCodigo: string;
  lado: LadoOrdenAsesoria;
  tipo: TipoOrdenAsesoria;
  cantidad: number;
  precioLimite: string | null;
  precioStop: string | null;
  totalEstimado: string;
  nota: string | null;
  estado: EstadoRevision;
  creadaEn: string;
  venceEn: string;
  respondidaEn: string | null;
  motivoRechazo: string | null;
  /** Id de la orden en ms04 cuando el comisionista la firma. */
  ordenId: string | null;
  /** Solo en la cola del comisionista. */
  clienteNombre?: string | null;
}

/** Nivel de cada factor del perfil de riesgo ponderado y del resultado. */
export type NivelFactor = 'BAJO' | 'MEDIO' | 'ALTO';

/** Cálculo de ms12: 60 % ingresos (en salarios mínimos) y 40 % dependientes económicos. */
export interface EvaluacionRiesgo {
  salarioMinimoUsd: string;
  ingresoEnSalariosMinimos: string;
  factores: {
    ingresos: { nivel: NivelFactor; peso: number };
    dependientes: { nivel: NivelFactor; peso: number };
  };
  puntaje: string;
  nivel: NivelFactor;
}

/** Perfil de inversión del cliente (HU-65, UI-INV-24): cada cambio es una versión. */
export interface PerfilInversion {
  version: number;
  /** Calculado por ms12 (Bajo = CONSERVADOR, Medio = MODERADO, Alto = AGRESIVO). */
  nivelRiesgo: NivelRiesgo;
  horizonte: Horizonte;
  objetivos: string[];
  toleranciaPerdida: number;
  notas: string | null;
  /** Nulos en las versiones anteriores al modelo ponderado. */
  ingresoMensualUsd: string | null;
  dependientes: number | null;
  /** El comisionista vigente confirmó los dependientes. */
  dependientesConfirmados: { por: string; en: string } | null;
  evaluacion: EvaluacionRiesgo | null;
  creadoEn: string;
}

export interface PerfilInversionConHistorial {
  actual: PerfilInversion | null;
  historial: PerfilInversion[];
  /** Salario mínimo de Colombia en USD con que ms12 calcula hoy. */
  salarioMinimoUsd: string;
}

/** Lo que el cliente envía: el nivel de riesgo lo calcula ms12. */
export interface DatosPerfilInversion {
  ingresoMensualUsd: string;
  dependientes: number;
  horizonte: Horizonte;
  objetivos: string[];
  toleranciaPerdida: number;
  notas: string | null;
}

export interface ResumenComision {
  ordenes: number;
  cobradas: number;
  comisionTotal: string;
  parteComisionista: string;
}

/** Si ms06 ya le pagó al comisionista la parte de la orden (HU-66). */
export type EstadoLiquidacion = 'SIN_COBRO' | 'POR_LIQUIDAR' | 'PARCIAL' | 'LIQUIDADA';

/** GET /api/asesoria/comisiones (UI-COM-06). */
export interface ComisionesComisionista {
  desde: string | null;
  hasta: string | null;
  truncado: boolean;
  total: ResumenComision & { porLiquidar: string; liquidado: string };
  porCliente: (ResumenComision & { clienteId: string; clienteNombre: string | null })[];
  porMes: (ResumenComision & { periodo: string })[];
  ordenes: {
    ordenId: string;
    clienteId: string;
    clienteNombre: string | null;
    ticker: string;
    lado: LadoOrdenAsesoria;
    cantidad: number;
    origen: OrigenOrdenAsesoria;
    firmadaEn: string;
    comision: OrdenFirmada['comision'];
    liquidacion: EstadoLiquidacion;
  }[];
}

/** Mensaje de ms12 (`{ error, mensaje, errores? }`) para mostrar en pantalla. */
export function errorAsesoria(e: unknown): {
  codigo: string;
  mensaje: string;
  errores: Record<string, string>;
} {
  if (e instanceof HttpErrorResponse && e.error && typeof e.error === 'object') {
    const cuerpo = e.error as {
      error?: string;
      mensaje?: string;
      errores?: Record<string, string>;
    };
    return {
      codigo: cuerpo.error ?? String(e.status),
      mensaje: cuerpo.mensaje ?? e.message,
      errores: cuerpo.errores ?? {},
    };
  }
  return { codigo: 'DESCONOCIDO', mensaje: '', errores: {} };
}

@Injectable({ providedIn: 'root' })
export class AsesoriaApi {
  private readonly http = inject(HttpClient);

  // Catálogo y perfil público
  comisionistas(): Observable<{ comisionistas: Comisionista[] }> {
    return this.http.get<{ comisionistas: Comisionista[] }>('/api/comisionistas');
  }

  comisionista(id: string): Observable<Comisionista> {
    return this.http.get<Comisionista>(`/api/comisionistas/${encodeURIComponent(id)}`);
  }

  miPerfil(): Observable<PerfilPublico> {
    return this.http.get<PerfilPublico>('/api/comisionistas/me/perfil');
  }

  guardarPerfil(perfil: PerfilPublico): Observable<PerfilPublico> {
    return this.http.put<PerfilPublico>('/api/comisionistas/me/perfil', perfil);
  }

  // Inversionista
  miAsociacion(): Observable<Asociacion> {
    return this.http.get<Asociacion>('/api/asesoria/asociacion');
  }

  elegir(comisionistaId: string, montoAutorizado: string): Observable<Asociacion> {
    return this.http.post<Asociacion>('/api/asesoria/asociaciones', {
      comisionistaId,
      montoAutorizado,
      aceptaTerminos: true,
    });
  }

  cambiarMonto(montoAutorizado: string): Observable<Asociacion> {
    return this.http.patch<Asociacion>('/api/asesoria/asociacion', { montoAutorizado });
  }

  terminar(motivo: string): Observable<Asociacion> {
    return this.http.delete<Asociacion>('/api/asesoria/asociacion', { body: { motivo } });
  }

  // Comisionista
  clientes(): Observable<{ clientes: Asociacion[] }> {
    return this.http.get<{ clientes: Asociacion[] }>('/api/asesoria/clientes');
  }

  cliente(id: string): Observable<Asociacion> {
    return this.http.get<Asociacion>(`/api/asesoria/clientes/${encodeURIComponent(id)}`);
  }

  operar(clienteId: string, orden: SolicitudOrdenAsesoria): Observable<ResultadoOperacion> {
    return this.http.post<ResultadoOperacion>(
      `/api/asesoria/clientes/${encodeURIComponent(clienteId)}/ordenes`,
      orden,
    );
  }

  crearPlan(
    clienteId: string,
    plan: { titulo: string; justificacion: string; items: SolicitudOrdenAsesoria[] },
  ): Observable<Plan> {
    return this.http.post<Plan>(
      `/api/asesoria/clientes/${encodeURIComponent(clienteId)}/planes`,
      plan,
    );
  }

  // Planes, órdenes y bitácora (según el rol)
  planes(filtro: { estado?: EstadoPlan; cliente?: string } = {}): Observable<{ planes: Plan[] }> {
    return this.http.get<{ planes: Plan[] }>('/api/asesoria/planes', { params: { ...filtro } });
  }

  aprobar(planId: string): Observable<Plan> {
    return this.http.post<Plan>(`/api/asesoria/planes/${encodeURIComponent(planId)}/aprobar`, {});
  }

  rechazar(planId: string, motivo: string): Observable<Plan> {
    return this.http.post<Plan>(`/api/asesoria/planes/${encodeURIComponent(planId)}/rechazar`, {
      motivo,
    });
  }

  retirar(planId: string): Observable<Plan> {
    return this.http.post<Plan>(`/api/asesoria/planes/${encodeURIComponent(planId)}/retirar`, {});
  }

  ordenes(cliente?: string): Observable<{ ordenes: OrdenFirmada[] }> {
    return this.http.get<{ ordenes: OrdenFirmada[] }>('/api/asesoria/ordenes', {
      params: cliente ? { cliente } : {},
    });
  }

  bitacora(cliente?: string): Observable<{ bitacora: EntradaBitacora[] }> {
    return this.http.get<{ bitacora: EntradaBitacora[] }>('/api/asesoria/bitacora', {
      params: cliente ? { cliente } : {},
    });
  }

  // Órdenes enviadas a revisión (HU-62): el cliente envía y cancela; el comisionista firma o rechaza.
  solicitudes(
    filtro: { estado?: EstadoRevision; cliente?: string } = {},
  ): Observable<{ solicitudes: SolicitudRevision[] }> {
    return this.http.get<{ solicitudes: SolicitudRevision[] }>('/api/asesoria/solicitudes', {
      params: { ...filtro },
    });
  }

  enviarARevision(
    orden: SolicitudOrdenAsesoria & { nota?: string },
  ): Observable<SolicitudRevision> {
    return this.http.post<SolicitudRevision>('/api/asesoria/solicitudes', orden);
  }

  firmarSolicitud(id: string): Observable<SolicitudRevision> {
    return this.http.post<SolicitudRevision>(
      `/api/asesoria/solicitudes/${encodeURIComponent(id)}/firmar`,
      {},
    );
  }

  rechazarSolicitud(id: string, motivo: string): Observable<SolicitudRevision> {
    return this.http.post<SolicitudRevision>(
      `/api/asesoria/solicitudes/${encodeURIComponent(id)}/rechazar`,
      { motivo },
    );
  }

  cancelarSolicitud(id: string): Observable<SolicitudRevision> {
    return this.http.post<SolicitudRevision>(
      `/api/asesoria/solicitudes/${encodeURIComponent(id)}/cancelar`,
      {},
    );
  }

  // Perfil de inversión (HU-65)
  perfilInversion(): Observable<PerfilInversionConHistorial> {
    return this.http.get<PerfilInversionConHistorial>('/api/asesoria/perfil-inversion');
  }

  guardarPerfilInversion(perfil: DatosPerfilInversion): Observable<PerfilInversionConHistorial> {
    return this.http.put<PerfilInversionConHistorial>('/api/asesoria/perfil-inversion', perfil);
  }

  perfilInversionCliente(clienteId: string): Observable<PerfilInversionConHistorial> {
    return this.http.get<PerfilInversionConHistorial>(
      `/api/asesoria/clientes/${encodeURIComponent(clienteId)}/perfil-inversion`,
    );
  }

  /** El comisionista asociado confirma los dependientes económicos del cliente. */
  confirmarDependientes(clienteId: string): Observable<PerfilInversionConHistorial> {
    return this.http.post<PerfilInversionConHistorial>(
      `/api/asesoria/clientes/${encodeURIComponent(clienteId)}/perfil-inversion/confirmar-dependientes`,
      {},
    );
  }

  // Comisiones del comisionista (HU-56, UI-COM-06)
  comisiones(filtro: { desde?: string; hasta?: string } = {}): Observable<ComisionesComisionista> {
    const params: Record<string, string> = {};
    if (filtro.desde) {
      params['desde'] = filtro.desde;
    }
    if (filtro.hasta) {
      params['hasta'] = filtro.hasta;
    }
    return this.http.get<ComisionesComisionista>('/api/asesoria/comisiones', { params });
  }

  // Chat: sin cliente es el del inversionista; con cliente, el del comisionista.
  mensajes(cliente: string | null, desde?: number): Observable<{ mensajes: Mensaje[] }> {
    const params: Record<string, string> = desde ? { desde: String(desde) } : {};
    return this.http.get<{ mensajes: Mensaje[] }>(this.rutaChat(cliente), { params });
  }

  enviar(cliente: string | null, texto: string): Observable<Mensaje> {
    return this.http.post<Mensaje>(this.rutaChat(cliente), { texto });
  }

  private rutaChat(cliente: string | null): string {
    return cliente
      ? `/api/asesoria/clientes/${encodeURIComponent(cliente)}/chat`
      : '/api/asesoria/chat';
  }
}
