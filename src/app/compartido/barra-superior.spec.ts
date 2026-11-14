import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Sesion } from '../core/sesion';
import { BarraSuperior } from './barra-superior';

const ID = '6f1c2b7e-0d4a-4c1e-9a3b-2f5e8d7c6b5a';

describe('BarraSuperior · avatar (AUD-232)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  async function crear(id?: string) {
    TestBed.inject(Sesion).iniciar({
      id,
      nombre: 'Ana Pérez',
      rol: 'comisionista',
      premium: false,
    });
    const fixture = TestBed.createComponent(BarraSuperior);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const circulo = (el: HTMLElement) =>
    el.querySelector('aud-avatar svg circle')?.getAttribute('fill');

  it('muestra el ícono con el color del UUID al lado del nombre aunque ms01 no envíe avatar', async () => {
    const { fixture, el } = await crear(ID);
    backend.expectOne('/api/usuarios/me').flush({ id: ID, nombre: 'Ana' });
    await fixture.whenStable();
    expect(circulo(el)).toBe('#6E6E00');
    expect(el.querySelector('.perfil .nombre')?.textContent).toContain('Ana Pérez');
  });

  it('si ms01 trae foto, la pide y la muestra en la esquina', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:foto');
    const { fixture, el } = await crear(ID);
    const url = `/api/usuarios/${ID}/avatar?v=f1`;
    backend
      .expectOne('/api/usuarios/me')
      .flush({ id: ID, avatar: { tipo: 'FOTO', color: '#196EA9', url } });
    await fixture.whenStable();
    backend.expectOne(url).flush(new Blob(['png'], { type: 'image/png' }));
    await fixture.whenStable();
    expect(el.querySelector('aud-avatar img')?.getAttribute('src')).toBe('blob:foto');
  });

  it('si /usuarios/me falla se queda el ícono de color', async () => {
    const { fixture, el } = await crear(ID);
    backend.expectOne('/api/usuarios/me').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(circulo(el)).toBe('#6E6E00');
  });

  it('sin id (acceso de demostración) no consulta ms01', async () => {
    const { el } = await crear(undefined);
    backend.expectNone('/api/usuarios/me');
    expect(circulo(el)).toBe('#A3484B');
  });
});
