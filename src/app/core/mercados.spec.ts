import { estadoMercado } from './mercados';

describe('estadoMercado', () => {
  const nyse = (iso: string) => estadoMercado(new Date(iso), 'America/New_York', '09:30', '16:00');

  it('abierto un martes a las 10:00 ET', () => {
    expect(nyse('2026-10-20T14:00:00Z')).toBe('abierto');
  });

  it('cerrado antes de la apertura y en el cierre exacto', () => {
    expect(nyse('2026-10-20T13:29:00Z')).toBe('cerrado');
    expect(nyse('2026-10-20T20:00:00Z')).toBe('cerrado');
  });

  it('cerrado el fin de semana', () => {
    expect(nyse('2026-10-24T15:00:00Z')).toBe('cerrado');
  });
});
