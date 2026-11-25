import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { EstadoOrden } from './modelos';

/**
 * Trading del Sprint 4: órdenes (ms04, /api/ordenes), fondos y portafolio (ms06,
 * /api/fondos, /api/portafolio, /api/pyg). Los montos llegan como números JSON.
 */

export type Lado = 'COMPRA' | 'VENTA';
export type TipoOrden = 'market' | 'limit' | 'stopLoss' | 'takeProfit';
export type TipoOrdenApi = 'MARKET' | 'LIMIT' | 'STOP_LOSS' | 'TAKE_PROFIT';
/** Tipos que puede tener una orden ya registrada en ms04. */
export type TipoOrdenRegistrada = TipoOrdenApi | 'STOP_LOSS' | 'TAKE_PROFIT';
export type ActorOrden = 'USUARIO' | 'SISTEMA' | 'MS01' | 'MS02' | 'MS05' | 'MS06' | 'MS12';

export interface SolicitudOrden {
  ticker: string;
  lado: Lado;
  tipo: TipoOrdenApi;
  cantidad: number;
  precioLimite?: number | null;
  precioStop?: number | null;
  confirmarEncolado?: boolean;
}

/** POST /api/ordenes/previsualizar (ms04). */
export interface Previsualizacion {
  ticker: string;
  empresa: string;
  mercadoCodigo: string;
  lado: Lado;
  tipo: TipoOrdenApi;
  cantidad: number;
  precioReferencia: number | null;
  precioLimite: number | null;
  precioStop: number | null;
  valorEstimado: number;
  porcentajeComision: number;
  comision: number;
  totalEstimado: number;
  montoAReservar: number | null;
  suficiente: boolean;
  disponible: number;
  mercadoAbierto: boolean;
  proximaApertura: string | null;
  requiereConfirmarEncolado: boolean;
  avisos: string[];
}

/**
 * GET /api/ordenes/capacidad (ms04): acciones enteras que alcanza a comprar con el saldo
 * disponible (comisión vigente y margen a mercado incluidos) y acciones libres para vender.
 */
export interface Capacidad {
  ticker: string;
  mercadoCodigo: string;
  tipo: TipoOrdenApi;
  precio: number;
  porcentajeComision: number;
  /** Margen por cambio de precio en %, solo a mercado (0 en LIMIT). */
  margenPct: number;
  saldoDisponible: number;
  maximoCompra: number;
  montoMaximoCompra: number;
  maximoVenta: number;
}

/** Orden de ms04 con lo ejecutado. */
export interface Orden {
  id: string;
  ticker: string;
  mercadoCodigo: string;
  lado: Lado;
  tipo: TipoOrdenRegistrada;
  vigencia: string | null;
  cantidad: number;
  precioLimite: number | null;
  precioStop: number | null;
  estado: EstadoOrden;
  motivo: string | null;
  montoEstimado: number | null;
  comisionEstimada: number | null;
  cantidadEjecutada: number;
  precioPromedio: number | null;
  encolada: boolean;
  liberarEn: string | null;
  /** Solo en órdenes en cola: si a esta hora no salió de la cola, vence (2 días hábiles). */
  expiraEn: string | null;
  creadaEn: string;
  actualizadaEn: string;
}

export interface TransicionOrden {
  numero: number;
  estadoAnterior: EstadoOrden | null;
  estadoNuevo: EstadoOrden;
  actor: ActorOrden;
  actorId: string | null;
  motivo: string | null;
  ocurridaEn: string;
}

/** Filtros y paginación de GET /api/ordenes (ms04). */
export interface FiltrosOrdenes {
  estado?: EstadoOrden | null;
  ticker?: string | null;
  tipoOrden?: TipoOrdenRegistrada | null;
  lado?: Lado | null;
  /** Instantes ISO 8601 (se envían tal cual al backend). */
  desde?: string | null;
  hasta?: string | null;
  page?: number;
  size?: number;
}

/** Respuesta paginada del historial de órdenes de ms04. */
export interface PaginaOrdenes {
  content: Orden[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface Saldo {
  disponible: number;
  reservado: number;
  total: number;
  moneda: string;
  actualizadoEn: string;
}

/** Sesión de Stripe Checkout de un depósito. */
export interface CheckoutDeposito {
  depositoId: string;
  url: string;
}

/** pendiente → pagado (y acreditado); o fallido, vencido o rechazado (devuelto a la tarjeta). */
export type EstadoPagoDeposito = 'pendiente' | 'pagado' | 'fallido' | 'vencido' | 'rechazado';

export interface EstadoDeposito {
  depositoId: string;
  estado: EstadoPagoDeposito;
  monto: number;
  /** Motivo de Stripe (card_declined, insufficient_funds…) o de ms06 (LIMITE_OPERACIONES…). */
  motivoFallo: string | null;
  acreditado: boolean;
}

/**
 * Cuánto se puede retirar ya. Los retiros salen por transferencia del custodio (Alpaca), que
 * retiene los depósitos unos días: lo retenido queda enLiquidacion hasta liberaEn.
 */
export interface RetiroDisponible {
  disponible: number;
  retirable: number;
  enLiquidacion: number;
  /** Cuándo termina la retención más próxima (ISO); null si no se sabe. */
  liberaEn?: string | null;
}

/** Transferencia de un depósito o retiro en el custodio (ms05 → Alpaca). */
export type EstadoTransferencia = 'PENDIENTE' | 'ENVIADA' | 'COMPLETADA' | 'RECHAZADA';

/** Motivos de pago con texto propio en fondos.motivos.<motivo>. */
const MOTIVOS_CONOCIDOS = [
  'card_declined',
  'generic_decline',
  'insufficient_funds',
  'expired_card',
  'incorrect_cvc',
  'incorrect_number',
  'lost_card',
  'stolen_card',
  'processing_error',
  'authentication_required',
  'expired',
  'pago_fallido',
  'LIMITE_OPERACIONES',
  'LIMITE_DIARIO',
  'RETURNED',
  'RECHAZO_CUSTODIO',
];

/** Clave de traducción del motivo de un pago fallido o devuelto. */
export function motivoPago(motivo: string | null | undefined): string {
  return motivo && MOTIVOS_CONOCIDOS.includes(motivo)
    ? `fondos.motivos.${motivo}`
    : 'fondos.motivos.otro';
}

/** REVERSO_*: el custodio rechazó la transferencia o Stripe revirtió el pago o el reembolso. */
export type TipoMovimiento =
  'DEPOSITO' | 'RETIRO' | 'COMPRA' | 'VENTA' | 'REVERSO_DEPOSITO' | 'REVERSO_RETIRO';

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  monto: number;
  ordenId: string | null;
  ticker: string | null;
  cantidad: number | null;
  precio: number | null;
  ocurridoEn: string;
}

export interface DetalleMovimiento {
  movimiento: Movimiento;
  valor: number;
  comision: {
    base: number;
    porcentaje: number;
    total: number;
    parteAccionesUd: number;
    parteComisionista: number;
  } | null;
  pygRealizada: { costoBase: number; ingreso: number; resultado: number } | null;
  /** Depósitos y retiros: en qué va la transferencia (null si no aplica o no se sabe). */
  transferencia?: EstadoTransferencia | null;
}

export interface Posicion {
  ticker: string;
  mercadoCodigo: string;
  cantidad: number;
  cantidadReservada: number;
  costoPromedio: number;
  costo: number;
  precioActual: number | null;
  valorActual: number | null;
  pyg: number | null;
  pygPct: number | null;
  precioDesactualizado: boolean;
}

export interface Portafolio {
  posiciones: Posicion[];
  valorActual: number;
  costo: number;
  pygNoRealizada: number;
  pygPct: number;
  saldo: Saldo;
  patrimonio: number;
}

export type OperacionFondos = 'DEPOSITO' | 'RETIRO';

export interface DesafioOtp {
  canal: string;
  destino: string;
  expiraEn: number;
}

/**
 * Canal del desafío de un usuario de prueba al que el administrador le apagó la
 * verificación en dos pasos: ms01 no envía código y acepta cualquiera de 6 dígitos.
 */
export const CANAL_EXENTO = 'exento';
/** Código que se manda en su lugar (ms06 exige 6 dígitos; ms01 no lo mira). */
export const CODIGO_EXENTO = '000000';

/**
 * Clave para que un doble clic no cree dos órdenes o dos depósitos: UUID v4 con el
 * generador criptográfico del navegador. Se arma con getRandomValues porque
 * randomUUID solo existe en contextos seguros (HTTPS) y hoy la app se sirve por la IP.
 */
export function claveIdempotencia(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Texto del error RFC 9457 (`detail`), o null para que la pantalla muestre uno genérico. */
export function detalleError(error: unknown): string | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    const detalle =
      (error.error as { detail?: unknown; mensaje?: unknown }).detail ??
      (error.error as { mensaje?: unknown }).mensaje;
    return typeof detalle === 'string' && detalle ? detalle : null;
  }
  return null;
}

/** Código estable del error (`FONDOS_INSUFICIENTES`, `CONFIRMAR_ENCOLADO`…). */
export function codigoError(error: unknown): string | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    const codigo = (error.error as { codigo?: unknown }).codigo;
    return typeof codigo === 'string' ? codigo : null;
  }
  return null;
}

@Injectable({ providedIn: 'root' })
export class OrdenesApi {
  private readonly http = inject(HttpClient);

  previsualizar(solicitud: SolicitudOrden): Observable<Previsualizacion> {
    return this.http.post<Previsualizacion>('/api/ordenes/previsualizar', solicitud);
  }

  capacidad(
    ticker: string,
    tipo: TipoOrdenApi,
    precioLimite?: number | null,
  ): Observable<Capacidad> {
    let params = new HttpParams().set('ticker', ticker).set('tipo', tipo);
    if (tipo === 'LIMIT' || tipo === 'TAKE_PROFIT') {
      params = params.set('precioLimite', String(precioLimite));
    }
    return this.http.get<Capacidad>('/api/ordenes/capacidad', { params });
  }

  crear(solicitud: SolicitudOrden, clave: string): Observable<Orden> {
    return this.http.post<Orden>('/api/ordenes', solicitud, {
      headers: new HttpHeaders({ 'Idempotency-Key': clave }),
    });
  }

  /** GET /api/ordenes: historial paginado con filtros del backend. */
  historial(filtros: FiltrosOrdenes = {}): Observable<PaginaOrdenes> {
    let params = new HttpParams()
      .set('page', String(filtros.page ?? 0))
      .set('size', String(filtros.size ?? 20));
    if (filtros.estado) {
      params = params.set('estado', filtros.estado);
    }
    if (filtros.ticker?.trim()) {
      params = params.set('ticker', filtros.ticker.trim().toUpperCase());
    }
    if (filtros.tipoOrden) {
      params = params.set('tipoOrden', filtros.tipoOrden);
    }
    if (filtros.lado) {
      params = params.set('lado', filtros.lado);
    }
    if (filtros.desde) {
      params = params.set('desde', filtros.desde);
    }
    if (filtros.hasta) {
      params = params.set('hasta', filtros.hasta);
    }
    return this.http.get<PaginaOrdenes>('/api/ordenes', { params });
  }

  detalle(id: string): Observable<Orden> {
    return this.http.get<Orden>(`/api/ordenes/${encodeURIComponent(id)}`);
  }

  estados(id: string): Observable<{ ordenId: string; estados: TransicionOrden[] }> {
    return this.http.get<{ ordenId: string; estados: TransicionOrden[] }>(
      `/api/ordenes/${encodeURIComponent(id)}/estados`,
    );
  }

  cancelar(id: string): Observable<Orden> {
    return this.http.post<Orden>(`/api/ordenes/${encodeURIComponent(id)}/cancelar`, {});
  }

  /**
   * POST /api/ordenes/{id}/reconfirmar (AUD-171): una orden EN_REVISION por un cambio de
   * horario vuelve a la cola con la próxima apertura del horario nuevo.
   */
  reconfirmar(id: string): Observable<Orden> {
    return this.http.post<Orden>(`/api/ordenes/${encodeURIComponent(id)}/reconfirmar`, {});
  }
}

@Injectable({ providedIn: 'root' })
export class FondosApi {
  private readonly http = inject(HttpClient);

  saldo(): Observable<Saldo> {
    return this.http.get<Saldo>('/api/fondos/saldo');
  }

  movimientos(tipo?: TipoMovimiento): Observable<Movimiento[]> {
    const params: Record<string, string | number> = { tamano: 50 };
    if (tipo) {
      params['tipo'] = tipo;
    }
    return this.http.get<Movimiento[]>('/api/fondos/movimientos', { params });
  }

  /**
   * Compras de un ticker (desglose de la posición en el portafolio), de la más reciente a la
   * más antigua. ms06 filtra por `ticker`; si aún no conoce el filtro, se filtra aquí.
   */
  compras(ticker: string): Observable<Movimiento[]> {
    const t = ticker.toUpperCase();
    return this.http
      .get<Movimiento[]>('/api/fondos/movimientos', {
        params: { tipo: 'COMPRA', ticker: t, tamano: 100 },
      })
      .pipe(map((lista) => lista.filter((m) => m.tipo === 'COMPRA' && m.ticker === t)));
  }

  detalle(id: string): Observable<DetalleMovimiento> {
    return this.http.get<DetalleMovimiento>(`/api/fondos/movimientos/${encodeURIComponent(id)}`);
  }

  /** Solo para retiros: los depósitos se pagan con Stripe y no llevan código. */
  pedirCodigo(operacion: OperacionFondos, monto: number): Observable<DesafioOtp> {
    return this.http.post<DesafioOtp>('/api/fondos/otp', { operacion, monto });
  }

  /**
   * POST /api/fondos/depositos/checkout: ms06 valida la cuenta y los límites del custodio y
   * ms11 abre Stripe Checkout. El saldo se acredita cuando Stripe confirma el pago.
   */
  checkoutDeposito(monto: number): Observable<CheckoutDeposito> {
    return this.http.post<CheckoutDeposito>('/api/fondos/depositos/checkout', { monto });
  }

  /** Estado del depósito en Stripe y si ya se acreditó (pantalla de regreso). */
  estadoDeposito(id: string): Observable<EstadoDeposito> {
    return this.http.get<EstadoDeposito>(`/api/fondos/depositos/${encodeURIComponent(id)}`);
  }

  /** Cuánto se puede retirar ya y cuánto espera a que el bróker confirme los depósitos. */
  retiroDisponible(): Observable<RetiroDisponible> {
    return this.http.get<RetiroDisponible>('/api/fondos/retiros/disponible');
  }

  /** Retiro con código: sale completo por transferencia bancaria (custodio). */
  retirar(monto: number, codigo: string, clave: string): Observable<Movimiento> {
    return this.http.post<Movimiento>(
      '/api/fondos/retiros',
      { monto, codigo },
      { headers: new HttpHeaders({ 'Idempotency-Key': clave }) },
    );
  }
}

@Injectable({ providedIn: 'root' })
export class PortafolioApi {
  private readonly http = inject(HttpClient);

  portafolio(): Observable<Portafolio> {
    return this.http.get<Portafolio>('/api/portafolio');
  }
}

/** GET /api/pyg (ms06): realizada en el periodo y no realizada de las posiciones abiertas. */
export interface Pyg {
  desde: string;
  hasta: string;
  realizada: number;
  noRealizada: number;
}

@Injectable({ providedIn: 'root' })
export class PygApi {
  private readonly http = inject(HttpClient);

  periodo(desde: string, hasta: string): Observable<Pyg> {
    return this.http.get<Pyg>('/api/pyg', { params: { desde, hasta } });
  }
}

/** Parámetros de comisión vigentes (ms06, solo ADMINISTRADOR). */
export interface ParametrosComision {
  comisiones: { mercadoCodigo: string; porcentaje: number; vigenteDesde: string }[];
  pctAccionesUd: number;
  pctComisionista: number;
}

export interface CambioComision {
  mercadoCodigo?: string | null;
  porcentaje?: number | null;
  pctAccionesUd?: number | null;
}

@Injectable({ providedIn: 'root' })
export class ComisionesApi {
  private readonly http = inject(HttpClient);

  parametros(): Observable<ParametrosComision> {
    return this.http.get<ParametrosComision>('/api/admin/comisiones/parametros');
  }

  cambiar(cambio: CambioComision): Observable<ParametrosComision> {
    return this.http.put<ParametrosComision>('/api/admin/comisiones/parametros', cambio);
  }
}

/** GET /api/admin/broker/estado (ms05): salud de Alpaca sin exponer credenciales. */
export interface EstadoBroker {
  proveedor: string;
  entorno: string;
  backend: string;
  credencialesConfiguradas: boolean;
  conectado: boolean;
  latenciaMs: number | null;
  detalle: string;
  cuentas: Record<string, number>;
  ordenes: Record<string, number>;
  transferenciasPendientes: number;
  consultadoEn: string;
}

@Injectable({ providedIn: 'root' })
export class IntegracionesApi {
  private readonly http = inject(HttpClient);

  broker(): Observable<EstadoBroker> {
    return this.http.get<EstadoBroker>('/api/admin/broker/estado');
  }

  /** Datos de mercado (ms03): una cotización de referencia dice si Alpaca Market Data responde. */
  datosMercado(): Observable<{
    cotizaciones: { fuente: string; obtenidoEn: string; desactualizado: boolean }[];
  }> {
    return this.http.get<{
      cotizaciones: { fuente: string; obtenidoEn: string; desactualizado: boolean }[];
    }>('/api/cotizaciones', { params: { tickers: 'AAPL' } });
  }
}
