import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, Subscription, catchError, map, of } from 'rxjs';
import { EstadoBroker, IntegracionesApi } from './trading';

/** Estado común de una integración externa en la administración (UI-ADM-01 y UI-ADM-08). */
export type EstadoProveedor =
  | 'OPERATIVO'
  | 'DEGRADADO'
  | 'CAIDO'
  | 'NO_CONFIGURADO'
  | 'SIMULADO'
  | 'APAGADO'
  | 'SIN_DATOS'
  | 'SIN_RESPUESTA'
  | 'CONSULTANDO';

export type ClaveIntegracion =
  | 'alpacaBroker'
  | 'alpacaDatos'
  | 'websocket'
  | 'stripe'
  | 'resend'
  | 'twilio'
  | 'telegram'
  | 'azureBlob';

/** Un dato extra de la tarjeta: etiqueta i18n y valor ya listo para mostrar. */
export interface DatoIntegracion {
  etiqueta: string;
  valor: string;
}

export interface Integracion {
  clave: ClaveIntegracion;
  /** Nombre comercial (no se traduce). */
  nombre: string;
  /** Componente que la consume (catálogo de arquitectura). */
  servicio: string;
  estado: EstadoProveedor;
  latenciaMs: number | null;
  /** Explicación del servicio (sin credenciales). */
  detalle: string | null;
  datos: DatoIntegracion[];
}

/** Respuestas de cada servicio (contratos de ms08, ms11, ms13 y ms14). */
export interface EstadoProveedoresMs08 {
  modo: string;
  proveedores: {
    proveedor: 'Resend' | 'Twilio' | 'Telegram';
    canales: string[];
    estado: EstadoProveedor;
    latenciaMs: number | null;
    detalle: string;
  }[];
  consultadoEn: string;
}

export interface EstadoStripeMs11 {
  pasarela: {
    proveedor: string;
    modo: string;
    estado: EstadoProveedor;
    latencia_ms: number | null;
    detalle: string;
    webhook_configurado: boolean;
  };
  suscripciones: Record<string, number>;
  vigentes: number;
  ultimo_evento_stripe: string | null;
  consultado_en: string;
}

export interface ConexionesMs13 {
  disponible: boolean;
  sockets: number;
  usuarios: number;
  dependencias: { estado: string; dependencias: Record<string, { estado: string }> };
  consultadoEn: string;
}

export interface RespaldoMs14 {
  disponible: boolean;
  mensaje?: string;
  fecha?: string;
  terminadoEn?: string;
  resultado?: 'ok' | 'error';
  etapa?: string;
  azure?: 'si' | 'no' | 'error';
  cifrado?: string;
  tamano?: string;
  detalle?: string;
  horasDesde?: number | null;
  atrasado?: boolean;
}

/** Más de este tiempo en responder la Broker API cuenta como degradado. */
export const LATENCIA_DEGRADADA_MS = 2000;

const BASE: Record<ClaveIntegracion, Pick<Integracion, 'nombre' | 'servicio'>> = {
  alpacaBroker: { nombre: 'Alpaca Broker API', servicio: 'ms05' },
  alpacaDatos: { nombre: 'Alpaca Market Data', servicio: 'ms03' },
  websocket: { nombre: 'WebSocket', servicio: 'ms13' },
  stripe: { nombre: 'Stripe', servicio: 'ms11' },
  resend: { nombre: 'Resend', servicio: 'ms08' },
  twilio: { nombre: 'Twilio', servicio: 'ms08' },
  telegram: { nombre: 'Telegram', servicio: 'ms08' },
  azureBlob: { nombre: 'Azure Blob Storage', servicio: 'inf05 · ms14' },
};

export const ORDEN_INTEGRACIONES = Object.keys(BASE) as ClaveIntegracion[];

function vacia(clave: ClaveIntegracion, estado: EstadoProveedor = 'CONSULTANDO'): Integracion {
  return { clave, ...BASE[clave], estado, latenciaMs: null, detalle: null, datos: [] };
}

export function desdeBroker(b: EstadoBroker): Integracion {
  let estado: EstadoProveedor = 'OPERATIVO';
  if (!b.credencialesConfiguradas) {
    estado = 'NO_CONFIGURADO';
  } else if (!b.conectado) {
    estado = 'CAIDO';
  } else if ((b.latenciaMs ?? 0) > LATENCIA_DEGRADADA_MS) {
    estado = 'DEGRADADO';
  }
  const cuentas = Object.values(b.cuentas).reduce((a, n) => a + n, 0);
  return {
    ...vacia('alpacaBroker', estado),
    latenciaMs: b.latenciaMs,
    detalle: b.detalle,
    datos: [
      { etiqueta: 'integraciones.datos.entorno', valor: `${b.entorno} · ${b.backend}` },
      { etiqueta: 'integraciones.datos.cuentas', valor: String(cuentas) },
      { etiqueta: 'integraciones.datos.transferencias', valor: String(b.transferenciasPendientes) },
    ],
  };
}

export function desdeCotizacion(r: {
  cotizaciones: { fuente: string; obtenidoEn: string; desactualizado: boolean }[];
}): Integracion {
  const c = r.cotizaciones[0];
  return {
    ...vacia('alpacaDatos', !c ? 'SIN_DATOS' : c.desactualizado ? 'DEGRADADO' : 'OPERATIVO'),
    datos: c
      ? [
          { etiqueta: 'integraciones.datos.fuente', valor: c.fuente },
          { etiqueta: 'integraciones.datos.ultimoDato', valor: c.obtenidoEn },
        ]
      : [],
  };
}

export function desdeConexiones(c: ConexionesMs13): Integracion {
  const caidas = Object.entries(c.dependencias.dependencias)
    .filter(([, d]) => d.estado !== 'ok')
    .map(([n]) => n);
  let estado: EstadoProveedor = 'OPERATIVO';
  if (!c.disponible) {
    estado = 'CAIDO';
  } else if (caidas.length > 0) {
    estado = 'DEGRADADO';
  }
  return {
    ...vacia('websocket', estado),
    detalle: caidas.length > 0 ? caidas.join(', ') : null,
    datos: [
      { etiqueta: 'integraciones.datos.sockets', valor: String(c.sockets) },
      { etiqueta: 'integraciones.datos.usuarios', valor: String(c.usuarios) },
    ],
  };
}

export function desdeStripe(s: EstadoStripeMs11): Integracion {
  return {
    ...vacia('stripe', s.pasarela.estado),
    latenciaMs: s.pasarela.latencia_ms,
    detalle: s.pasarela.detalle,
    datos: [
      { etiqueta: 'integraciones.datos.modo', valor: s.pasarela.modo },
      {
        etiqueta: 'integraciones.datos.webhook',
        valor: s.pasarela.webhook_configurado ? '✓' : '✗',
      },
      { etiqueta: 'integraciones.datos.vigentes', valor: String(s.vigentes) },
    ],
  };
}

export function desdeMs08(r: EstadoProveedoresMs08): Integracion[] {
  return r.proveedores.map((p) => ({
    ...vacia(p.proveedor.toLowerCase() as ClaveIntegracion, p.estado),
    latenciaMs: p.latenciaMs,
    detalle: p.detalle,
    datos: [{ etiqueta: 'integraciones.datos.canales', valor: p.canales.join(', ') }],
  }));
}

export function desdeRespaldo(r: RespaldoMs14): Integracion {
  if (!r.disponible) {
    return { ...vacia('azureBlob', 'SIN_DATOS'), detalle: r.mensaje ?? null };
  }
  let estado: EstadoProveedor = 'OPERATIVO';
  if (r.resultado === 'error') {
    estado = 'CAIDO';
  } else if (r.azure !== 'si') {
    estado = 'NO_CONFIGURADO';
  } else if (r.atrasado) {
    estado = 'DEGRADADO';
  }
  return {
    ...vacia('azureBlob', estado),
    detalle: r.detalle ?? null,
    datos: [
      { etiqueta: 'integraciones.datos.ultimoRespaldo', valor: r.terminadoEn ?? r.fecha ?? '—' },
      { etiqueta: 'integraciones.datos.copiaAzure', valor: r.azure ?? '—' },
      { etiqueta: 'integraciones.datos.tamano', valor: r.tamano ?? '—' },
    ],
  };
}

/**
 * Consulta el estado de todas las integraciones externas en paralelo. Cada una se pinta
 * en cuanto responde su servicio; si el servicio no responde queda `SIN_RESPUESTA`.
 */
@Injectable({ providedIn: 'root' })
export class EstadoIntegraciones {
  private readonly http = inject(HttpClient);
  private readonly api = inject(IntegracionesApi);

  readonly integraciones = signal<Integracion[]>(ORDEN_INTEGRACIONES.map((c) => vacia(c)));
  /** Estado crudo del bróker (cuentas rechazadas, transferencias) para las alarmas. */
  readonly broker = signal<EstadoBroker | null>(null);

  private consulta?: Subscription;

  consultar(): void {
    this.consulta?.unsubscribe();
    this.integraciones.set(ORDEN_INTEGRACIONES.map((c) => vacia(c)));
    this.broker.set(null);
    const fuentes: [ClaveIntegracion[], Observable<Integracion[]>][] = [
      [
        ['alpacaBroker'],
        this.api.broker().pipe(
          map((b) => {
            this.broker.set(b);
            return [desdeBroker(b)];
          }),
        ),
      ],
      [['alpacaDatos'], this.api.datosMercado().pipe(map((r) => [desdeCotizacion(r)]))],
      [
        ['websocket'],
        this.http
          .get<ConexionesMs13>('/api/admin/conexiones')
          .pipe(map((c) => [desdeConexiones(c)])),
      ],
      [
        ['stripe'],
        this.http
          .get<EstadoStripeMs11>('/api/suscripciones/admin/estado')
          .pipe(map((s) => [desdeStripe(s)])),
      ],
      [
        ['resend', 'twilio', 'telegram'],
        this.http.get<EstadoProveedoresMs08>('/api/admin/envios/proveedores').pipe(map(desdeMs08)),
      ],
      [
        ['azureBlob'],
        this.http
          .get<RespaldoMs14>('/api/admin/tuberia/respaldos')
          .pipe(map((r) => [desdeRespaldo(r)])),
      ],
    ];
    const todas = new Subscription();
    for (const [claves, fuente] of fuentes) {
      todas.add(
        fuente
          .pipe(catchError(() => of(claves.map((c) => vacia(c, 'SIN_RESPUESTA')))))
          .subscribe((lista) => this.reemplazar(lista)),
      );
    }
    this.consulta = todas;
  }

  detener(): void {
    this.consulta?.unsubscribe();
  }

  private reemplazar(nuevas: Integracion[]): void {
    this.integraciones.update((actuales) =>
      actuales.map((a) => nuevas.find((n) => n.clave === a.clave) ?? a),
    );
  }
}
