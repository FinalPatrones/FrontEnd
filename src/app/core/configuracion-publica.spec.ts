import { TestBed } from '@angular/core/testing';
import { ConfiguracionPublica } from './configuracion-publica';

describe('ConfiguracionPublica', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function cargarCon(respuesta: Response | Error): Promise<boolean> {
    const pedir = vi.fn(() =>
      respuesta instanceof Error ? Promise.reject(respuesta) : Promise.resolve(respuesta),
    );
    vi.stubGlobal('fetch', pedir);
    const configuracion = TestBed.inject(ConfiguracionPublica);
    await configuracion.cargar();
    expect(pedir).toHaveBeenCalledWith('/config.json', { cache: 'no-store' });
    return configuracion.telegramActivo();
  }

  function json(valor: unknown): Response {
    return new Response(JSON.stringify({ telegramActivo: valor }));
  }

  it('empieza apagado', () => {
    expect(TestBed.inject(ConfiguracionPublica).telegramActivo()).toBe(false);
  });

  it.each(['true', 'TRUE', ' true ', true])('enciende con %j', async (valor) => {
    expect(await cargarCon(json(valor))).toBe(true);
  });

  // `${TELEGRAM_ACTIVO}` es lo que llegaría si la plantilla no se hubiera procesado.
  it.each(['false', '', '1', '${TELEGRAM_ACTIVO}', null])('apaga con %j', async (valor) => {
    expect(await cargarCon(json(valor))).toBe(false);
  });

  it('queda apagado si el archivo no existe, no es JSON o la red falla', async () => {
    expect(await cargarCon(new Response('', { status: 404 }))).toBe(false);
    expect(await cargarCon(new Response('<html>'))).toBe(false);
    expect(await cargarCon(new Error('sin red'))).toBe(false);
  });
});
