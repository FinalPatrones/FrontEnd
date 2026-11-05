import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

// Precios reales desde ms03 (S3-11, HU-20) para enriquecer la pantalla de
// mercados (HU-16 CA2: precio, volumen y capitalización junto a cada acción).
// ms03 es quien consume Alpaca Market Data (ext02); ms02 no usa ninguna API
// externa. Los montos llegan como texto decimal (RNF-11) y se convierten a
// número solo para mostrarlos. La capitalización es null en este sprint
// (Alpaca no la entrega todavía).

/** Precio de una acción listo para la interfaz (variación ya derivada). */
export interface PrecioMercado {
  ticker: string;
  precio: number | null;
  variacion: number | null;
  variacionPct: number | null;
  volumen: number | null;
  capitalizacion: number | null;
  /** El proveedor no respondió: se muestra el último dato con aviso de antigüedad. */
  desactualizado: boolean;
}

/** Cotización tal como la entrega ms03 (montos como texto decimal). */
interface CotizacionApi {
  ticker: string;
  ultimoPrecio: string | null;
  bid: string | null;
  ask: string | null;
  volumen: number | null;
  cierreAnterior: string | null;
  variacion: string | null;
  variacionPct: string | null;
  capitalizacion: string | null;
  fuente: string;
  obtenidoEn: string;
  desactualizado: boolean;
}

interface RespuestaCotizaciones {
  cotizaciones: CotizacionApi[];
  noEncontrados: string[];
  noDisponibles: string[];
}

@Injectable({ providedIn: 'root' })
export class CotizacionesApi {
  private readonly http = inject(HttpClient);

  /**
   * GET /api/cotizaciones?tickers=A,B,C: precios de varias acciones (máx. 50 por
   * lote en ms03). Devuelve un mapa por ticker para combinar con el catálogo. Un
   * ticker que ms03 no conoce o no pudo traer simplemente no aparece en el mapa;
   * la pantalla muestra la acción sin precio.
   */
  precios(tickers: string[]): Observable<Map<string, PrecioMercado>> {
    const lote = tickers.map((t) => t.trim().toUpperCase()).filter(Boolean);
    if (lote.length === 0) {
      return new Observable((sub) => {
        sub.next(new Map());
        sub.complete();
      });
    }
    const params = encodeURIComponent(lote.join(','));
    return this.http.get<RespuestaCotizaciones>(`/api/cotizaciones?tickers=${params}`).pipe(
      map((respuesta) => {
        const mapa = new Map<string, PrecioMercado>();
        for (const c of respuesta.cotizaciones) {
          mapa.set(c.ticker, aPrecio(c));
        }
        return mapa;
      }),
    );
  }
}

function aPrecio(api: CotizacionApi): PrecioMercado {
  return {
    ticker: api.ticker,
    precio: aNumero(api.ultimoPrecio),
    variacion: aNumero(api.variacion),
    variacionPct: aNumero(api.variacionPct),
    volumen: api.volumen ?? null,
    capitalizacion: aNumero(api.capitalizacion),
    desactualizado: api.desactualizado,
  };
}

/** Texto decimal de ms03 ("227.48") a número, o null si no hay dato. */
function aNumero(valor: string | null): number | null {
  if (valor == null) {
    return null;
  }
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}
