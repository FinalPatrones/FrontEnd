import { CANAL_POR_DEFECTO, NOMBRE_CANAL, preposicionDestino } from './canales';

describe('canales', () => {
  it('nombra cada canal', () => {
    expect(NOMBRE_CANAL.correo).toBe('canal.correo');
    expect(NOMBRE_CANAL.whatsapp).toBe('canal.whatsapp');
    expect(NOMBRE_CANAL.sms).toBe('canal.sms');
  });

  it('usa "a" para el correo y "al" para el teléfono', () => {
    expect(preposicionDestino('correo')).toBe('canal.prep.correo');
    expect(preposicionDestino('whatsapp')).toBe('canal.prep.telefono');
    expect(preposicionDestino(undefined)).toBe('canal.prep.telefono');
  });

  it('el canal por defecto es el correo, como en ms01', () => {
    expect(CANAL_POR_DEFECTO).toBe('correo');
  });
});
