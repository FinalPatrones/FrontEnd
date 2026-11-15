import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Sesion } from '../../core/sesion';
import {
  ID_CLIENTE,
  ID_COMISIONISTA,
  asentar,
  asociacion,
  comisionista,
  orden,
  plan,
  teclear,
} from '../../pruebas/asesoria';
import { boton, marcar, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { MiComisionista, leerMonto } from './mi-comisionista';

describe('leerMonto', () => {
  it('acepta punto o coma decimal y separadores de miles', () => {
    expect(leerMonto('1000')).toBe('1000.00');
    expect(leerMonto(' 1.500,5 ')).toBe('1500.50');
    expect(leerMonto('2,000.25')).toBe('2000.25');
    expect(leerMonto('abc')).toBeNull();
    expect(leerMonto('-5')).toBeNull();
    expect(leerMonto('2000000')).toBeNull();
  });
});

describe('UI-INV-26 · Mi comisionista (escenario 6, AUD-213)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Sesion).iniciarConToken(
      tokenDePrueba({ sub: ID_CLIENTE, roles: ['INVERSIONISTA'] }),
    );
  });

  afterEach(() => backend.verify());

  const ruta = (url: string) => (r: { url: string }) => r.url === url;

  async function sinAsociacion(): Promise<ComponentFixture<MiComisionista>> {
    const f = TestBed.createComponent(MiComisionista);
    f.detectChanges();
    backend
      .expectOne('/api/asesoria/asociacion')
      .flush({ error: 'SIN_ASOCIACION', mensaje: 'No tiene' }, { status: 404, statusText: 'NF' });
    backend.expectOne('/api/comisionistas').flush({
      comisionistas: [
        comisionista(),
        comisionista({
          id: '33333333-3333-4333-8333-333333333333',
          nombre: 'Pedro',
          perfil: { ...comisionista().perfil, aceptaClientes: false },
        }),
      ],
    });
    await asentar(f);
    return f;
  }

  function detalle(planes = [plan()]) {
    backend.expectOne(ruta('/api/asesoria/planes')).flush({ planes });
    backend.expectOne(ruta('/api/asesoria/ordenes')).flush({ ordenes: [orden()] });
    backend.expectOne(ruta('/api/asesoria/bitacora')).flush({
      bitacora: [
        {
          id: 1,
          asociacionId: 'a1',
          actorId: ID_CLIENTE,
          accion: 'ASOCIACION_CREADA',
          detalle: { montoAutorizado: '1000.00' },
          ocurridoEn: '2026-11-10T15:00:00Z',
        },
      ],
    });
  }

  async function asociado(planes = [plan()]): Promise<ComponentFixture<MiComisionista>> {
    const f = TestBed.createComponent(MiComisionista);
    f.detectChanges();
    backend.expectOne('/api/asesoria/asociacion').flush(asociacion());
    detalle(planes);
    await asentar(f);
    return f;
  }

  it('lista los comisionistas con su perfil y deshabilita al que no recibe clientes', async () => {
    const f = await sinAsociacion();
    const t = texto(f);
    expect(t).toContain('Lucía Prueba');
    expect(t).toContain('Tecnología de EE. UU.');
    expect(t).toContain('No recibe clientes');
    const elegir = [...(f.nativeElement as HTMLElement).querySelectorAll('button')].filter(
      (b) => b.textContent?.trim() === 'Elegir',
    );
    expect(elegir.map((b) => b.disabled)).toEqual([false, true]);
  });

  it('el catálogo pide la foto del comisionista y no la del que no tiene (AUD-232)', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:lopez'), revokeObjectURL: vi.fn() });
    const f = TestBed.createComponent(MiComisionista);
    f.detectChanges();
    backend
      .expectOne('/api/asesoria/asociacion')
      .flush({ error: 'SIN_ASOCIACION', mensaje: '' }, { status: 404, statusText: 'NF' });
    const url = `/api/usuarios/${ID_COMISIONISTA}/avatar?v=f2`;
    backend.expectOne('/api/comisionistas').flush({
      comisionistas: [comisionista({ avatar: { tipo: 'FOTO', color: '#BF3989', url } })],
    });
    await asentar(f);
    backend.expectOne(url).flush(new Blob(['png']));
    await asentar(f);
    const img = (f.nativeElement as HTMLElement).querySelector(
      'aud-avatar img',
    ) as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('blob:lopez');
  });

  it('muestra el perfil completo y elige con monto y aceptación', async () => {
    const f = await sinAsociacion();
    await boton(f, 'Ver perfil');
    f.detectChanges();
    expect(texto(f)).toContain('AMV-123');
    expect(texto(f)).toContain('Diez años en renta variable.');
    expect(texto(f)).toContain('3 clientes vigentes');

    await boton(f, 'Elegir');
    f.detectChanges();
    expect(texto(f)).toContain('Elegir a Lucía Prueba');
    await boton(f, 'Confirmar');
    f.detectChanges();
    expect(texto(f)).toContain('Escriba un monto válido');
    expect(texto(f)).toContain('Debe aceptar las reglas');

    await teclear(f, 'monto-libre', '1.000,00');
    await marcar(f, 'acepta-terminos');
    await boton(f, 'Confirmar');
    const req = backend.expectOne('/api/asesoria/asociaciones');
    expect(req.request.body).toEqual({
      comisionistaId: ID_COMISIONISTA,
      montoAutorizado: '1000.00',
      aceptaTerminos: true,
    });
    req.flush(asociacion());
    backend.expectOne('/api/asesoria/asociacion').flush(asociacion());
    detalle();
    await asentar(f);
    expect(texto(f)).toContain('✓ Lucía Prueba');
    expect(texto(f)).toContain('USD 750.00');
  });

  it('muestra el monto usado, el plan pendiente y lo aprueba', async () => {
    const f = await asociado();
    const t = texto(f);
    expect(t).toContain('USD 1000.00');
    expect(t).toContain('Rebalanceo tecnológico');
    expect(t).toContain('Pendiente');
    const barra = (f.nativeElement as HTMLElement).querySelector('[role="progressbar"]')!;
    expect(barra.getAttribute('aria-valuenow')).toBe('25');

    await boton(f, 'Aprobar');
    backend.expectOne('/api/asesoria/planes/p1/aprobar').flush(plan({ estado: 'APROBADO' }));
    backend.expectOne('/api/asesoria/asociacion').flush(asociacion());
    detalle([plan({ estado: 'APROBADO' })]);
    await asentar(f);
    expect(texto(f)).toContain('MSFT');
    expect(texto(f)).toContain('Libre manejo');
  });

  it('rechaza un plan con motivo y muestra la bitácora', async () => {
    const f = await asociado();
    await boton(f, 'Rechazar');
    f.detectChanges();
    await teclear(f, 'motivo-rechazo', 'Muy arriesgado');
    const botones = [...(f.nativeElement as HTMLElement).querySelectorAll('button')].filter(
      (b) => b.textContent?.trim() === 'Rechazar',
    );
    botones.at(-1)!.click();
    const req = backend.expectOne('/api/asesoria/planes/p1/rechazar');
    expect(req.request.body).toEqual({ motivo: 'Muy arriesgado' });
    req.flush(plan({ estado: 'RECHAZADO', motivoRechazo: 'Muy arriesgado' }));
    backend.expectOne('/api/asesoria/asociacion').flush(asociacion());
    detalle([plan({ estado: 'RECHAZADO', motivoRechazo: 'Muy arriesgado' })]);
    await asentar(f);
    expect(texto(f)).toContain('Motivo: Muy arriesgado');

    await boton(f, 'Bitácora');
    f.detectChanges();
    expect(texto(f)).toContain('Asociación creada');
    expect(texto(f)).toContain('USD 1000.00');
  });

  it('cambia el monto y muestra el error de ms12', async () => {
    const f = await asociado();
    await boton(f, 'Cambiar monto');
    f.detectChanges();
    await teclear(f, 'monto-nuevo', '100');
    await boton(f, 'Guardar');
    const req = backend.expectOne('/api/asesoria/asociacion');
    expect(req.request.method).toBe('PATCH');
    req.flush(
      { error: 'MONTO_MENOR_AL_USADO', mensaje: 'No puede ser menor a lo usado' },
      { status: 409, statusText: 'Conflict' },
    );
    await asentar(f);
    expect(texto(f)).toContain('No puede ser menor a lo usado');
  });

  it('termina la relación', async () => {
    const f = await asociado();
    const terminar = () =>
      [...(f.nativeElement as HTMLElement).querySelectorAll('button')].filter(
        (b) => b.textContent?.trim() === 'Terminar relación',
      );
    terminar()[0].click();
    f.detectChanges();
    await teclear(f, 'motivo-fin', 'Cambio de estrategia');
    terminar().at(-1)!.click();
    const req = backend.expectOne(
      (r) => r.url === '/api/asesoria/asociacion' && r.method === 'DELETE',
    );
    expect(req.request.body).toEqual({ motivo: 'Cambio de estrategia' });
    req.flush(asociacion({ estado: 'TERMINADA' }));
    backend
      .expectOne('/api/asesoria/asociacion')
      .flush({ error: 'SIN_ASOCIACION', mensaje: '' }, { status: 404, statusText: 'NF' });
    backend.expectOne('/api/comisionistas').flush({ comisionistas: [] });
    await asentar(f);
    expect(texto(f)).toContain('No hay comisionistas disponibles');
  });

  it('muestra el error si ms12 falla', async () => {
    const f = TestBed.createComponent(MiComisionista);
    f.detectChanges();
    backend
      .expectOne('/api/asesoria/asociacion')
      .flush({ error: 'X', mensaje: 'ms12 caído' }, { status: 503, statusText: 'NA' });
    backend
      .expectOne('/api/comisionistas')
      .flush({ error: 'X', mensaje: 'sin catálogo' }, { status: 503, statusText: 'NA' });
    await asentar(f);
    expect(texto(f)).toContain('sin catálogo');
  });
});
