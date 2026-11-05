import { historicoApi } from '../pruebas/mercado';
import { aHistorico, fechaEje, fechaLarga } from './historico';

describe('Histórico de ms03', () => {
  it('convierte montos de texto a número y horas a Date', () => {
    const h = aHistorico(historicoApi());
    expect(h.barras).toHaveLength(3);
    expect(h.barras[2].cierre).toBe(349.56);
    expect(h.promedio).toBe(335.62);
    expect(h.minimoEn.toISOString()).toBe('2026-11-02T05:00:00.000Z');
    expect(h.variacionPct).toBe(7.36);
    expect(h.desactualizado).toBe(false);
  });

  it('formatea las fechas en hora de Nueva York según el rango', () => {
    const f = new Date('2026-11-04T14:30:00Z');
    expect(fechaEje(f, '1D')).toBe('09:30');
    expect(fechaEje(f, '1M')).toMatch(/4.*nov/);
    expect(fechaEje(f, '1A')).toMatch(/nov/);
    expect(fechaLarga(f, '1S')).toContain('ET');
    expect(fechaLarga(f, '3M')).toContain('2026');
  });
});
