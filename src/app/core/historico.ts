import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Historico, RangoHistorico } from './modelos';

/** Rangos que ofrece ms03, en el orden del selector, con su nombre para mostrar. */
export const RANGOS_HISTORICO: readonly RangoHistorico[] = ['1D', '1S', '1M', '3M', '1A'];

/** Clave de traducción del nombre de cada rango (i18n → rango.r<rango>). */
export const NOMBRES_RANGO: Record<RangoHistorico, string> = {
  '1D': 'rango.r1D',
  '1S': 'rango.r1S',
  '1M': 'rango.r1M',
  '3M': 'rango.r3M',
  '1A': 'rango.r1A',
};

const ZONA_MERCADO = 'America/New_York';

/** Respuesta de ms03 (montos como texto con 2 decimales). */
export interface HistoricoApi {
  ticker: string;
  rango: RangoHistorico;
  intervalo: string;
  barras: {
    t: string;
    apertura: string;
    maximo: string;
    minimo: string;
    cierre: string;
    volumen: number;
  }[];
  estadisticas: {
    promedio: string;
    minimo: string;
    minimoEn: string;
    maximo: string;
    maximoEn: string;
    variacion: string;
    variacionPct: string;
    desviacion?: string | null;
    volatilidadPct?: string | null;
    entropia?: string | null;
  };
  fuente: string;
  obtenidoEn: string;
  desactualizado: boolean;
}

/** Histórico de precios de ms03 (GET /api/historico/{ticker}?rango=). */
@Injectable({ providedIn: 'root' })
export class HistoricoPrecios {
  private readonly http = inject(HttpClient);

  de(ticker: string, rango: RangoHistorico): Observable<Historico> {
    return this.http
      .get<HistoricoApi>(`/api/historico/${encodeURIComponent(ticker)}`, { params: { rango } })
      .pipe(map(aHistorico));
  }
}

export function aHistorico(h: HistoricoApi): Historico {
  const e = h.estadisticas;
  return {
    ticker: h.ticker,
    rango: h.rango,
    intervalo: h.intervalo,
    barras: h.barras.map((b) => ({
      hora: new Date(b.t),
      apertura: Number(b.apertura),
      maximo: Number(b.maximo),
      minimo: Number(b.minimo),
      cierre: Number(b.cierre),
      volumen: b.volumen,
    })),
    promedio: Number(e.promedio),
    minimo: Number(e.minimo),
    minimoEn: new Date(e.minimoEn),
    maximo: Number(e.maximo),
    maximoEn: new Date(e.maximoEn),
    variacion: Number(e.variacion),
    variacionPct: Number(e.variacionPct),
    desviacion: opcional(e.desviacion),
    volatilidadPct: opcional(e.volatilidadPct),
    entropia: opcional(e.entropia),
    fuente: h.fuente,
    actualizado: new Date(h.obtenidoEn),
    desactualizado: h.desactualizado,
  };
}

function opcional(t: string | null | undefined): number | null {
  return t == null ? null : Number(t);
}

/** Fecha corta para el eje del gráfico, en hora de Nueva York. */
export function fechaEje(fecha: Date, rango: RangoHistorico, locale = 'es-CO'): string {
  const opciones: Intl.DateTimeFormatOptions =
    rango === '1D'
      ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : rango === '1A'
        ? { month: 'short', year: '2-digit' }
        : { day: 'numeric', month: 'short' };
  return new Intl.DateTimeFormat(locale, { timeZone: ZONA_MERCADO, ...opciones }).format(fecha);
}

/** Fecha completa (con hora ET en los rangos intradía). */
export function fechaLarga(fecha: Date, rango: RangoHistorico, locale = 'es-CO'): string {
  const intradia = rango === '1D' || rango === '1S';
  const opciones: Intl.DateTimeFormatOptions = intradia
    ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
    : { day: 'numeric', month: 'short', year: 'numeric' };
  const texto = new Intl.DateTimeFormat(locale, { timeZone: ZONA_MERCADO, ...opciones }).format(
    fecha,
  );
  return intradia ? `${texto} ET` : texto;
}
