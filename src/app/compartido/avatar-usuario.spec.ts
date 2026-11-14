import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AvatarUsuario } from '../core/avatar';
import { AvatarUsuarioComponent } from './avatar-usuario';

describe('AvatarUsuarioComponent', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function crear(usuarioId?: string, avatar?: AvatarUsuario | null) {
    const fixture = TestBed.createComponent(AvatarUsuarioComponent);
    fixture.componentRef.setInput('usuarioId', usuarioId);
    fixture.componentRef.setInput('avatar', avatar);
    fixture.componentRef.setInput('nombre', 'Ana');
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('sin avatar de ms01 pinta el ícono con el color derivado del id, sin pedir nada', async () => {
    const { el } = await crear('6f1c2b7e-0d4a-4c1e-9a3b-2f5e8d7c6b5a');
    expect(el.querySelector('svg circle')?.getAttribute('fill')).toBe('#6E6E00');
    expect(el.querySelector('svg')?.getAttribute('aria-label')).toBe('Ana');
    expect(el.querySelector('img')).toBeNull();
  });

  it('usa el color que envía ms01 con el avatar predeterminado', async () => {
    const { el } = await crear('x', {
      tipo: 'PREDETERMINADO',
      color: '#196EA9',
      url: '/api/usuarios/x/avatar?v=p1',
    });
    expect(el.querySelector('svg circle')?.getAttribute('fill')).toBe('#196EA9');
  });

  it('con foto la pide con HttpClient y la muestra; si falla se queda el ícono', async () => {
    const crearUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:foto');
    const revocar = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const foto: AvatarUsuario = {
      tipo: 'FOTO',
      color: '#196EA9',
      url: '/api/usuarios/x/avatar?v=f1',
    };
    const { fixture, el } = await crear('x', foto);

    backend.expectOne(foto.url).flush(new Blob(['png'], { type: 'image/png' }));
    await fixture.whenStable();
    expect(el.querySelector('img')?.getAttribute('src')).toBe('blob:foto');
    expect(crearUrl).toHaveBeenCalled();

    fixture.destroy();
    expect(revocar).toHaveBeenCalledWith('blob:foto');
  });

  it('si la foto no carga deja el ícono de color', async () => {
    const foto: AvatarUsuario = {
      tipo: 'FOTO',
      color: '#196EA9',
      url: '/api/usuarios/x/avatar?v=f2',
    };
    const { fixture, el } = await crear('x', foto);
    backend.expectOne(foto.url).flush(null, { status: 404, statusText: 'No' });
    await fixture.whenStable();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('svg circle')?.getAttribute('fill')).toBe('#196EA9');
  });
});
