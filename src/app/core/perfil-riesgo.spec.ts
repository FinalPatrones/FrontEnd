import {
  dependientesValidos,
  evaluarRiesgo,
  ingresoValido,
  nivelDependientes,
  nivelIngresos,
} from './perfil-riesgo';

describe('Perfil de riesgo ponderado (igual que ms12)', () => {
  it('umbrales de ingresos en salarios mínimos', () => {
    expect(nivelIngresos(3.999)).toBe('BAJO');
    expect(nivelIngresos(4)).toBe('MEDIO');
    expect(nivelIngresos(10)).toBe('MEDIO');
    expect(nivelIngresos(10.01)).toBe('ALTO');
  });

  it('umbrales de dependientes', () => {
    expect([0, 1, 2, 3, 7].map(nivelDependientes)).toEqual([
      'ALTO',
      'MEDIO',
      'MEDIO',
      'BAJO',
      'BAJO',
    ]);
  });

  it('las nueve combinaciones con 60 % ingresos y 40 % dependientes', () => {
    const ingresos = { BAJO: 1000, MEDIO: 3000, ALTO: 9000 };
    const deps = { BAJO: 4, MEDIO: 1, ALTO: 0 };
    const esperado: [keyof typeof ingresos, keyof typeof deps, number, string][] = [
      ['BAJO', 'BAJO', 1.0, 'BAJO'],
      ['BAJO', 'MEDIO', 1.4, 'BAJO'],
      ['BAJO', 'ALTO', 1.8, 'MEDIO'],
      ['MEDIO', 'BAJO', 1.6, 'MEDIO'],
      ['MEDIO', 'MEDIO', 2.0, 'MEDIO'],
      ['MEDIO', 'ALTO', 2.4, 'MEDIO'],
      ['ALTO', 'BAJO', 2.2, 'MEDIO'],
      ['ALTO', 'MEDIO', 2.6, 'ALTO'],
      ['ALTO', 'ALTO', 3.0, 'ALTO'],
    ];
    for (const [i, d, puntaje, nivel] of esperado) {
      const e = evaluarRiesgo(ingresos[i], deps[d], 500);
      expect([e.ingresos, e.dependientes, e.puntaje, e.nivel]).toEqual([i, d, puntaje, nivel]);
    }
  });

  it('valida como ms12', () => {
    expect(['0', '3000', '3000.5', '100000000'].every(ingresoValido)).toBe(true);
    expect(['', '-1', '1.234', 'abc', '100000000.01'].some(ingresoValido)).toBe(false);
    expect(['0', '30'].every(dependientesValidos)).toBe(true);
    expect(['', '31', '1.5', '-1'].some(dependientesValidos)).toBe(false);
  });
});
