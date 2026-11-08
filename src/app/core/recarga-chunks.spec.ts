import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withNavigationErrorHandler } from '@angular/router';
import {
  VENTANA_RECARGA,
  VentanaRecarga,
  debeRecargar,
  esErrorDeChunk,
  recargarSiFaltaChunk,
} from './recarga-chunks';

@Component({ template: '' })
class Pantalla {}

function almacen(): VentanaRecarga['sessionStorage'] & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
  };
}

describe('recarga cuando falta un chunk tras un despliegue', () => {
  it.each([
    [
      new TypeError('Failed to fetch dynamically imported module: https://x/chunk-BZWnCbtk.js'),
      true,
    ],
    [new TypeError('error loading dynamically imported module: https://x/chunk-A.js'), true],
    [new TypeError('Importing a module script failed.'), true],
    [Object.assign(new Error('Loading chunk 12 failed.'), { name: 'ChunkLoadError' }), true],
    ['Failed to fetch dynamically imported module', true],
    [new Error('NG04002: Cannot match any routes'), false],
    [{ status: 500 }, false],
  ])('reconoce el error %#', (error, esperado) => {
    expect(esErrorDeChunk(error)).toBe(esperado);
  });

  it('no recarga la misma URL dos veces seguidas (sin bucle)', () => {
    const a = almacen();
    expect(debeRecargar('/app/inicio', a, 1000)).toBe(true);
    expect(debeRecargar('/app/inicio', a, 5000)).toBe(false);
    expect(debeRecargar('/app/fondos', a, 5000)).toBe(true);
    expect(debeRecargar('/app/fondos', a, 20_000)).toBe(true);
    expect(debeRecargar('/x', null)).toBe(true);
    const roto = { getItem: () => '{no json', setItem: () => undefined };
    expect(debeRecargar('/x', roto)).toBe(true);
  });

  describe('en el router', () => {
    let asignar: ReturnType<typeof vi.fn<(url: string) => void>>;

    function configurar(ventana: VentanaRecarga | null, error: unknown) {
      TestBed.configureTestingModule({
        providers: [
          provideRouter(
            [
              { path: 'app/inicio', loadComponent: () => Promise.reject(error) },
              { path: 'ok', component: Pantalla },
            ],
            withNavigationErrorHandler(recargarSiFaltaChunk),
          ),
          { provide: VENTANA_RECARGA, useValue: ventana },
        ],
      });
    }

    beforeEach(() => {
      asignar = vi.fn<(url: string) => void>();
    });

    it('un chunk que no carga hace una carga completa de la URL de destino', async () => {
      configurar(
        { location: { assign: asignar }, sessionStorage: almacen() },
        new TypeError('Failed to fetch dynamically imported module: /chunk-BZWnCbtk.js'),
      );
      await TestBed.inject(Router)
        .navigateByUrl('/app/inicio')
        .catch(() => undefined);
      expect(asignar).toHaveBeenCalledWith('/app/inicio');
    });

    it('otros errores de navegación no recargan', async () => {
      configurar({ location: { assign: asignar }, sessionStorage: almacen() }, new Error('otro'));
      await TestBed.inject(Router)
        .navigateByUrl('/app/inicio')
        .catch(() => undefined);
      expect(asignar).not.toHaveBeenCalled();
    });

    it('sin ventana (servidor) no hace nada', async () => {
      configurar(null, new TypeError('Failed to fetch dynamically imported module'));
      await TestBed.inject(Router)
        .navigateByUrl('/app/inicio')
        .catch(() => undefined);
      expect(asignar).not.toHaveBeenCalled();
    });

    it('si sessionStorage no se puede leer, recarga igual', async () => {
      const ventana = {
        location: { assign: asignar },
        get sessionStorage(): VentanaRecarga['sessionStorage'] {
          throw new Error('SecurityError');
        },
      };
      configurar(ventana, new TypeError('Importing a module script failed.'));
      await TestBed.inject(Router)
        .navigateByUrl('/app/inicio')
        .catch(() => undefined);
      expect(asignar).toHaveBeenCalledWith('/app/inicio');
    });
  });
});
