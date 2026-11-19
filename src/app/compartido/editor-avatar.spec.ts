import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AvatarUsuario, FotoNoValida } from '../core/avatar';
import { AvatarActual, RECORTAR_FOTO } from '../core/avatar-actual';
import { EditorAvatar } from './editor-avatar';

const ID = '6f1c2b7e-0d4a-4c1e-9a3b-2f5e8d7c6b5a';
const FOTO: AvatarUsuario = {
  tipo: 'FOTO',
  color: '#6E6E00',
  url: `/api/usuarios/${ID}/avatar?v=f1`,
};
const PREDETERMINADO: AvatarUsuario = {
  tipo: 'PREDETERMINADO',
  color: '#6E6E00',
  url: `/api/usuarios/${ID}/avatar?v=p1`,
};

describe('EditorAvatar (AUD-232)', () => {
  let backend: HttpTestingController;
  let recortar: ReturnType<typeof vi.fn>;
  const png = new Blob(['png'], { type: 'image/png' });

  beforeEach(() => {
    recortar = vi.fn().mockResolvedValue(png);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RECORTAR_FOTO, useValue: recortar },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:previa');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => backend.verify());

  async function crear(avatar: AvatarUsuario | null = PREDETERMINADO) {
    TestBed.inject(AvatarActual).fijar(avatar);
    const fixture = TestBed.createComponent(EditorAvatar);
    fixture.componentRef.setInput('usuarioId', ID);
    fixture.componentRef.setInput('nombre', 'Ana Pérez');
    fixture.componentRef.setInput('correo', 'ana@x.co');
    await fixture.whenStable();
    backend.match((r) => r.url.includes('/avatar?v=')).forEach((r) => r.flush(new Blob(['x'])));
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  async function elegirArchivo(fixture: { whenStable(): Promise<unknown> }, el: HTMLElement) {
    const campo = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    const archivo = new File(['jpg'], 'yo.jpg', { type: 'image/jpeg' });
    Object.defineProperty(campo, 'files', { value: [archivo], configurable: true });
    campo.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await Promise.resolve();
    await fixture.whenStable();
    return archivo;
  }

  const botones = (el: HTMLElement) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].map((b) => b.textContent?.trim());

  it('muestra el ícono de color, el nombre y el botón para cambiar la foto', async () => {
    const { el } = await crear();
    expect(el.querySelector('aud-avatar svg circle')?.getAttribute('fill')).toBe('#6E6E00');
    expect(el.textContent).toContain('Ana Pérez');
    expect(el.textContent).toContain('ana@x.co');
    expect(el.querySelector('label.boton')?.textContent).toContain('Cambiar foto');
    expect(el.querySelector('input[type="file"]')?.getAttribute('accept')).toBe(
      'image/png,image/jpeg,image/webp',
    );
    expect(botones(el)).not.toContain('Quitar foto');
  });

  it('recorta la imagen elegida, muestra la vista previa y la sube al guardar', async () => {
    const { fixture, el } = await crear();
    const archivo = await elegirArchivo(fixture, el);

    expect(recortar).toHaveBeenCalledWith(archivo);
    expect(el.querySelector('img.previa')?.getAttribute('src')).toBe('blob:previa');
    expect(botones(el)).toEqual(['Guardar foto', 'Cancelar']);

    el.querySelector<HTMLButtonElement>('button.boton--primario')!.click();
    const subida = backend.expectOne({ method: 'PUT', url: '/api/usuarios/me/avatar' });
    const cuerpo = subida.request.body as FormData;
    expect(cuerpo.get('archivo')).toBeInstanceOf(Blob);
    subida.flush(FOTO);
    await fixture.whenStable();
    backend.match((r) => r.url === FOTO.url).forEach((r) => r.flush(new Blob(['png'])));
    await fixture.whenStable();

    expect(TestBed.inject(AvatarActual).avatar()).toEqual(FOTO);
    expect(el.querySelector('img.previa')).toBeNull();
    expect(el.textContent).toContain('Foto actualizada.');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:previa');
  });

  it('cancelar descarta la vista previa sin subir nada', async () => {
    const { fixture, el } = await crear();
    await elegirArchivo(fixture, el);
    el.querySelectorAll<HTMLButtonElement>('button')[1].click();
    await fixture.whenStable();
    expect(el.querySelector('img.previa')).toBeNull();
    backend.expectNone('/api/usuarios/me/avatar');
  });

  it('informa si la imagen no sirve', async () => {
    recortar.mockRejectedValue(new FotoNoValida('formato'));
    const { fixture, el } = await crear();
    await elegirArchivo(fixture, el);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('PNG, JPG o WebP');

    recortar.mockRejectedValue(new Error('otra cosa'));
    await elegirArchivo(fixture, el);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No se pudo leer');
  });

  it('traduce los errores de ms01', async () => {
    const { fixture, el } = await crear();
    const casos: [number, string][] = [
      [429, 'demasiadas veces'],
      [503, 'No fue posible guardar'],
      [413, 'demasiado grande'],
      [422, 'PNG, JPG o WebP'],
    ];
    for (const [estado, texto] of casos) {
      await elegirArchivo(fixture, el);
      el.querySelector<HTMLButtonElement>('button.boton--primario')!.click();
      backend
        .expectOne('/api/usuarios/me/avatar')
        .flush({ detail: 'x' }, { status: estado, statusText: 'x' });
      await fixture.whenStable();
      expect(el.querySelector('[role="alert"]')?.textContent).toContain(texto);
      el.querySelectorAll<HTMLButtonElement>('button')[1].click();
      await fixture.whenStable();
    }
  });

  it('con foto ofrece quitarla y vuelve al ícono de color', async () => {
    const { fixture, el } = await crear(FOTO);
    const quitar = [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === 'Quitar foto',
    )!;
    quitar.click();
    backend.expectOne({ method: 'DELETE', url: '/api/usuarios/me/avatar' }).flush(PREDETERMINADO);
    await fixture.whenStable();
    expect(TestBed.inject(AvatarActual).avatar()).toEqual(PREDETERMINADO);
    expect(el.textContent).toContain('ícono de color');
    expect(el.querySelector('aud-avatar svg')).not.toBeNull();
  });

  it('si quitar falla lo dice', async () => {
    const { fixture, el } = await crear(FOTO);
    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.trim() === 'Quitar foto')!
      .click();
    backend.expectOne('/api/usuarios/me/avatar').flush(null, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No fue posible guardar');
  });
});
