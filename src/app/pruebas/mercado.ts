// Respuestas de ejemplo de ms03 para las pruebas (valores reales de AAPL del 04-nov-2026).
import { CotizacionMs03 } from '../core/cotizaciones';
import { HistoricoApi } from '../core/historico';

export function cotizacionApi(ticker: string, extra: Partial<CotizacionMs03> = {}): CotizacionMs03 {
  return {
    ticker,
    ultimoPrecio: '349.50',
    precioEn: '2026-11-04T21:02:01Z',
    bid: '349.45',
    ask: null,
    spread: null,
    volumen: 2407575,
    cierreAnterior: '331.70',
    variacion: '17.80',
    variacionPct: '5.37',
    capitalizacion: null,
    fuente: 'alpaca-iex',
    obtenidoEn: '2026-11-05T04:04:18Z',
    desactualizado: false,
    ...extra,
  };
}

export function historicoApi(extra: Partial<HistoricoApi> = {}): HistoricoApi {
  return {
    ticker: 'AAPL',
    rango: '1M',
    intervalo: '1Day',
    barras: [
      {
        t: '2026-11-02T05:00:00Z',
        apertura: '320.00',
        maximo: '330.00',
        minimo: '318.50',
        cierre: '325.60',
        volumen: 100,
      },
      {
        t: '2026-11-03T05:00:00Z',
        apertura: '326.00',
        maximo: '332.00',
        minimo: '324.19',
        cierre: '331.70',
        volumen: 200,
      },
      {
        t: '2026-11-04T05:00:00Z',
        apertura: '341.88',
        maximo: '354.47',
        minimo: '341.01',
        cierre: '349.56',
        volumen: 300,
      },
    ],
    estadisticas: {
      promedio: '335.62',
      minimo: '318.50',
      minimoEn: '2026-11-02T05:00:00Z',
      maximo: '354.47',
      maximoEn: '2026-11-04T05:00:00Z',
      variacion: '23.96',
      variacionPct: '7.36',
    },
    fuente: 'alpaca-iex',
    obtenidoEn: '2026-11-05T04:04:19Z',
    desactualizado: false,
    ...extra,
  };
}
