import { esCorreo } from './validacion';

describe('esCorreo', () => {
  it('acepta correos con dominio y extensión', () => {
    expect(esCorreo('ana@x.co')).toBe(true);
    expect(esCorreo('e2e.inv+1@sub.ejemplo.com')).toBe(true);
    expect(esCorreo('a@b.c.')).toBe(true);
  });

  it('rechaza lo que la expresión anterior rechazaba', () => {
    for (const malo of [
      '',
      'ana',
      'ana@',
      '@x.co',
      'ana@x',
      'ana@.co',
      'ana@x.',
      'a@b@c.co',
      'an a@x.co',
      'ana@x.co ',
    ]) {
      expect(esCorreo(malo)).toBe(false);
    }
  });

  it('responde rápido con entradas largas que antes causaban backtracking', () => {
    const largo = 'a@' + 'a'.repeat(50_000) + '@';
    const inicio = performance.now();
    expect(esCorreo(largo)).toBe(false);
    expect(performance.now() - inicio).toBeLessThan(50);
  });
});
