import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { recortarEnCirculo } from './avatar';
import { AvatarActual, RECORTAR_FOTO } from './avatar-actual';

describe('AvatarActual', () => {
  let backend: HttpTestingController;
  let actual: AvatarActual;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
    actual = TestBed.inject(AvatarActual);
  });

  afterEach(() => backend.verify());

  it('lee /usuarios/me una sola vez por usuario', () => {
    const avatar = { tipo: 'PREDETERMINADO' as const, color: '#196EA9', url: '/x?v=p1' };
    actual.cargar('u1');
    actual.cargar('u1');
    backend.expectOne('/api/usuarios/me').flush({ id: 'u1', avatar });
    expect(actual.avatar()).toEqual(avatar);

    actual.cargar(undefined);
    expect(actual.avatar()).toBeNull();
    actual.cargar('u2');
    backend.expectOne('/api/usuarios/me').flush(null, { status: 500, statusText: 'x' });
    expect(actual.avatar()).toBeNull();
  });

  it('fijar ignora null y por defecto recorta con canvas', () => {
    actual.fijar(null);
    expect(actual.avatar()).toBeNull();
    expect(TestBed.inject(RECORTAR_FOTO)).toBe(recortarEnCirculo);
  });
});
