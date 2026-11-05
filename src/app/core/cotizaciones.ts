import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import { Subscription, forkJoin } from 'rxjs';
import { Cotizacion } from './modelos';

/** Cada cuánto se vuelven a pedir los precios (HU-22 CA2: respaldo de /ws cada 15 s). */
export const INTERVALO_COTIZACIONES_MS = 15_000;
/** Máximo de tickers por petición en ms03 (contratos.md). */
export const MAX_TICKERS_POR_LOTE = 50;

/**
 * Cotización tal como la responde ms03 (contratos.md): los montos llegan como texto
 * con 2 decimales y las horas en RFC 3339 (UTC).
 */
export interface CotizacionMs03 {
  ticker: string;
  ultimoPrecio: string;
  precioEn: string;
  bid: string | null;
  ask: string | null;
  spread: string | null;
  volumen: number;
  cierreAnterior: string | null;
  variacion: string | null;
  variacionPct: string | null;
  capitalizacion: string | null;
  fuente: string;
  obtenidoEn: string;
  desactualizado: boolean;
}

interface LoteMs03 {
  cotizaciones: CotizacionMs03[];
  noEncontrados: string[];
  noDisponibles: string[];
}

/**
 * - `inactivo`: nadie sigue tickers.
 * - `cargando`: primera consulta en curso.
 * - `listo`: la última consulta respondió.
 * - `proveedor-caido`: ms03 no tiene datos del proveedor (503); se muestran los últimos guardados.
 * - `error`: ms03 o inf01 no respondieron.
 */
export type EstadoCotizaciones = 'inactivo' | 'cargando' | 'listo' | 'proveedor-caido' | 'error';

/**
 * Cotizaciones de ms03 (GET /api/cotizaciones?tickers=A,B,C). Cada pantalla sigue los
 * tickers que muestra mientras vive; el servicio los pide todos juntos, en lotes de 50,
 * cada 15 s y solo con la pestaña visible. ms03 los sirve de su caché (db04), así que
 * varias pestañas o usuarios no gastan la cuota del proveedor.
 *
 * Cuando ms13 (/ws, ticks.{ticker}) exista, este servicio se suscribe al socket y deja
 * la consulta periódica como respaldo; las pantallas no cambian.
 */
@Injectable({ providedIn: 'root' })
export class Cotizaciones {
  private readonly http = inject(HttpClient);

  private readonly precios = signal<Readonly<Record<string, Cotizacion>>>({});
  private readonly estadoActual = signal<EstadoCotizaciones>('inactivo');
  private readonly noEncontradosActual = signal<readonly string[]>([]);
  /** Ticker → nombre de la empresa (catálogo de ms02), ver nombrar(). */
  private empresas: Readonly<Record<string, string>> = {};
  /** Ticker → cuántas pantallas lo siguen. */
  private readonly seguidos = new Map<string, number>();
  private temporizador?: ReturnType<typeof setInterval>;
  private enCurso?: Subscription;

  readonly estado = this.estadoActual.asReadonly();
  /** Tickers que el proveedor no conoce. */
  readonly noEncontrados = this.noEncontradosActual.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.detener());
  }

  /**
   * Sigue estos tickers hasta que se destruya `destroyRef` (por defecto, el del
   * componente o servicio que llama, así que debe llamarse en su contexto de inyección).
   */
  seguir(tickers: readonly string[], destroyRef: DestroyRef = inject(DestroyRef)): void {
    const propios = [...new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))];
    if (propios.length === 0) {
      return;
    }
    const nuevos = propios.filter((t) => !this.seguidos.has(t));
    for (const t of propios) {
      this.seguidos.set(t, (this.seguidos.get(t) ?? 0) + 1);
    }
    destroyRef.onDestroy(() => this.dejar(propios));
    if (nuevos.length > 0) {
      this.consultar();
    }
    this.temporizador ??= setInterval(() => this.consultar(), INTERVALO_COTIZACIONES_MS);
  }

  /** La última cotización conocida de un ticker. */
  de(ticker: string): Signal<Cotizacion | undefined> {
    const clave = ticker.toUpperCase();
    return computed(() => this.precios()[clave]);
  }

  /** Pide ya los precios, sin esperar al próximo ciclo. */
  actualizar(): void {
    this.consultar();
  }

  private dejar(tickers: readonly string[]): void {
    for (const t of tickers) {
      const n = (this.seguidos.get(t) ?? 1) - 1;
      if (n > 0) {
        this.seguidos.set(t, n);
      } else {
        this.seguidos.delete(t);
      }
    }
    if (this.seguidos.size === 0) {
      this.detener();
      this.estadoActual.set('inactivo');
    }
  }

  private detener(): void {
    clearInterval(this.temporizador);
    this.temporizador = undefined;
    this.enCurso?.unsubscribe();
  }

  private consultar(): void {
    const tickers = [...this.seguidos.keys()].sort((a, b) => a.localeCompare(b));
    if (tickers.length === 0 || (typeof document !== 'undefined' && document.hidden)) {
      return;
    }
    if (Object.keys(this.precios()).length === 0) {
      this.estadoActual.set('cargando');
    }
    const lotes: string[][] = [];
    for (let i = 0; i < tickers.length; i += MAX_TICKERS_POR_LOTE) {
      lotes.push(tickers.slice(i, i + MAX_TICKERS_POR_LOTE));
    }
    this.enCurso?.unsubscribe();
    this.enCurso = forkJoin(
      lotes.map((lote) =>
        this.http.get<LoteMs03>('/api/cotizaciones', { params: { tickers: lote.join(',') } }),
      ),
    ).subscribe({
      next: (respuestas) => this.aplicar(respuestas),
      error: (error: unknown) => this.fallo(error),
    });
  }

  private aplicar(respuestas: LoteMs03[]): void {
    const nuevos: Record<string, Cotizacion> = {};
    for (const r of respuestas) {
      for (const c of r.cotizaciones) {
        nuevos[c.ticker] = aCotizacion(c, this.empresas[c.ticker] ?? '');
      }
    }
    this.precios.update((actuales) => ({ ...actuales, ...nuevos }));
    this.noEncontradosActual.set(respuestas.flatMap((r) => r.noEncontrados));
    this.estadoActual.set('listo');
  }

  /** 503: el proveedor no responde y ms03 no tiene datos guardados de lo pedido. */
  private fallo(error: unknown): void {
    const sinProveedor = error instanceof HttpErrorResponse && error.status === 503;
    this.precios.update((actuales) =>
      Object.fromEntries(
        Object.entries(actuales).map(([t, c]) => [t, { ...c, desactualizada: true }]),
      ),
    );
    this.estadoActual.set(sinProveedor ? 'proveedor-caido' : 'error');
  }

  /** Completa el nombre de la empresa (catálogo de ms02) en lo ya recibido y en lo que llegue. */
  nombrar(empresas: Readonly<Record<string, string>>): void {
    this.empresas = { ...this.empresas, ...empresas };
    this.precios.update((actuales) =>
      Object.fromEntries(
        Object.entries(actuales).map(([t, c]) => [
          t,
          { ...c, empresa: this.empresas[t] ?? c.empresa },
        ]),
      ),
    );
  }
}

/** Traduce el formato de ms03 al modelo de la interfaz (números y fechas). */
export function aCotizacion(c: CotizacionMs03, empresa = ''): Cotizacion {
  return {
    ticker: c.ticker,
    empresa,
    precio: Number(c.ultimoPrecio),
    cierreAnterior: numero(c.cierreAnterior),
    variacionPct: numero(c.variacionPct),
    bid: numero(c.bid),
    ask: numero(c.ask),
    spread: numero(c.spread),
    volumen: c.volumen,
    actualizado: new Date(c.precioEn),
    obtenido: new Date(c.obtenidoEn),
    fuente: c.fuente,
    desactualizada: c.desactualizado,
  };
}

function numero(texto: string | null): number | null {
  return texto === null ? null : Number(texto);
}
