import { DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import { Cotizacion } from './modelos';

// Provisional: precios simulados con un paseo aleatorio cada 3 s, para construir
// las pantallas antes de que existan ms03 y ms13. Al conectarlos, este servicio
// se suscribe a /ws (ticks.{ticker}) y cae a GET /api/cotizaciones cada 15 s si
// el socket no está disponible (HU-22 CA2). La API pública no cambia.
const BASE: Record<string, { empresa: string; precio: number; volumen: number }> = {
  AAPL: { empresa: 'Apple Inc.', precio: 175.42, volumen: 52_300_000 },
  MSFT: { empresa: 'Microsoft Corp.', precio: 412.08, volumen: 18_900_000 },
  NVDA: { empresa: 'NVIDIA Corp.', precio: 118.77, volumen: 310_400_000 },
  GOOGL: { empresa: 'Alphabet Inc.', precio: 164.31, volumen: 21_700_000 },
  JPM: { empresa: 'JPMorgan Chase', precio: 208.55, volumen: 8_100_000 },
  BAC: { empresa: 'Bank of America', precio: 40.12, volumen: 35_600_000 },
  GS: { empresa: 'Goldman Sachs', precio: 498.3, volumen: 2_000_000 },
  V: { empresa: 'Visa Inc.', precio: 279.64, volumen: 5_400_000 },
};

@Injectable({ providedIn: 'root' })
export class Cotizaciones {
  private readonly precios = signal<Record<string, Cotizacion>>(inicial());

  /** Indica a la interfaz que los precios no son reales todavía. */
  readonly simuladas = true;

  constructor() {
    const id = setInterval(() => this.precios.update(mover), 3_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  de(ticker: string): Signal<Cotizacion | undefined> {
    return computed(() => this.precios()[ticker]);
  }
}

function inicial(): Record<string, Cotizacion> {
  const ahora = new Date();
  return Object.fromEntries(
    Object.entries(BASE).map(([ticker, b]) => {
      const cierreAnterior = redondear(b.precio / (1 + (Math.random() - 0.5) / 25));
      return [
        ticker,
        {
          ticker,
          empresa: b.empresa,
          ...puntas(b.precio),
          cierreAnterior,
          volumen: b.volumen,
          actualizado: ahora,
          desactualizada: false,
        },
      ];
    }),
  );
}

function mover(actuales: Record<string, Cotizacion>): Record<string, Cotizacion> {
  const ahora = new Date();
  return Object.fromEntries(
    Object.entries(actuales).map(([ticker, c]) => {
      if (Math.random() < 0.5) {
        return [ticker, c];
      }
      const precio = redondear(c.precio * (1 + (Math.random() - 0.5) / 200));
      return [ticker, { ...c, ...puntas(precio), actualizado: ahora }];
    }),
  );
}

function puntas(precio: number) {
  return { precio, bid: redondear(precio - 0.02), ask: redondear(precio + 0.02) };
}

function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}
