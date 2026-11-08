import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export type VentanaEstadisticas = '1M' | '3M' | '6M' | '1A';
export const VENTANAS: readonly VentanaEstadisticas[] = ['1M', '3M', '6M', '1A'];

/** Estadísticas de la serie diaria de ms03 (S5-09); texto decimal → number, null si no hay. */
export interface EstadisticasActivo {
  ventana: VentanaEstadisticas;
  sesiones: number;
  desde: Date;
  hasta: Date;
  media: number | null;
  varianza: number | null;
  desviacion: number | null;
  volatilidadDiariaPct: number | null;
  volatilidadAnualPct: number | null;
  sma20: number | null;
  sma50: number | null;
  sma200: number | null;
  entropia: number | null;
  entropiaNormalizada: number | null;
  rendimientoMedioPct: number | null;
  cambioAbsolutoMedioPct: number | null;
  rangoMedioPct: number | null;
  volumenMedio: number | null;
  desactualizado: boolean;
}

type Texto = string | null;

/** Respuesta de GET /api/acciones/{ticker}/indicadores?ventana= (contratos.md de ms03). */
export interface IndicadoresApi {
  ticker: string;
  estadisticas: {
    ventana: VentanaEstadisticas;
    sesiones: number;
    desde: string;
    hasta: string;
    media: Texto;
    varianza: Texto;
    desviacion: Texto;
    volatilidadDiariaPct: Texto;
    volatilidadAnualPct: Texto;
    mediasMoviles: { sma20: Texto; sma50: Texto; sma200: Texto };
    entropia: Texto;
    entropiaNormalizada: Texto;
    comportamiento: {
      rendimientoMedioPct: Texto;
      cambioAbsolutoMedioPct: Texto;
      rangoMedioPct: Texto;
      volumenMedio: Texto;
    };
    desactualizado: boolean;
  } | null;
}

const num = (t: Texto | undefined): number | null => (t == null ? null : Number(t));

export function aEstadisticas(r: IndicadoresApi): EstadisticasActivo | null {
  const e = r.estadisticas;
  if (!e) {
    return null;
  }
  return {
    ventana: e.ventana,
    sesiones: e.sesiones,
    desde: new Date(e.desde),
    hasta: new Date(e.hasta),
    media: num(e.media),
    varianza: num(e.varianza),
    desviacion: num(e.desviacion),
    volatilidadDiariaPct: num(e.volatilidadDiariaPct),
    volatilidadAnualPct: num(e.volatilidadAnualPct),
    sma20: num(e.mediasMoviles.sma20),
    sma50: num(e.mediasMoviles.sma50),
    sma200: num(e.mediasMoviles.sma200),
    entropia: num(e.entropia),
    entropiaNormalizada: num(e.entropiaNormalizada),
    rendimientoMedioPct: num(e.comportamiento.rendimientoMedioPct),
    cambioAbsolutoMedioPct: num(e.comportamiento.cambioAbsolutoMedioPct),
    rangoMedioPct: num(e.comportamiento.rangoMedioPct),
    volumenMedio: num(e.comportamiento.volumenMedio),
    desactualizado: e.desactualizado,
  };
}

/** Estadísticas del activo calculadas por ms03 sobre la serie diaria de db03. */
@Injectable({ providedIn: 'root' })
export class IndicadoresActivo {
  private readonly http = inject(HttpClient);

  estadisticas(
    ticker: string,
    ventana: VentanaEstadisticas,
  ): Observable<EstadisticasActivo | null> {
    return this.http
      .get<IndicadoresApi>(`/api/acciones/${encodeURIComponent(ticker)}/indicadores`, {
        params: { ventana },
      })
      .pipe(map(aEstadisticas));
  }
}
