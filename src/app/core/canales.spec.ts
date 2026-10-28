import { CANAL_POR_DEFECTO, NOMBRE_CANAL, preposicionDestino } from './canales';

describe('canales', () => {
  it('nombra cada canal', () => {
    expect(NOMBRE_CANAL.correo).toBe('correo');
    expect(NOMBRE_CANAL.whatsapp).toBe('WhatsApp');
    expect(NOMBRE_CANAL.sms).toBe('SMS');
  });

  it('usa "a" para el correo y "al" para el teléfono', () => {
    expect(preposicionDestino('correo')).toBe('a');
    expect(preposicionDestino('whatsapp')).toBe('al');
    expect(preposicionDestino(undefined)).toBe('al');
  });

  it('el canal por defecto es el correo, como en ms01', () => {
    expect(CANAL_POR_DEFECTO).toBe('correo');
  });
});
