import { TestBed } from '@angular/core/testing';
import { Tema, temaInicial } from './tema';

describe('Tema', () => {
  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-tema');
  });

  it('empieza en oscuro si no hay una preferencia guardada', () => {
    expect(temaInicial()).toBe('oscuro');
  });

  it('lee la preferencia guardada', () => {
    localStorage.setItem('ud_tema', 'claro');
    expect(temaInicial()).toBe('claro');
  });

  it('alterna, aplica el atributo del documento y guarda la preferencia', () => {
    const tema = TestBed.inject(Tema);
    TestBed.tick();

    expect(tema.esClaro()).toBe(false);
    expect(document.documentElement.dataset['tema']).toBe('oscuro');

    tema.alternar();
    TestBed.tick();

    expect(tema.esClaro()).toBe(true);
    expect(document.documentElement.dataset['tema']).toBe('claro');
    expect(localStorage.getItem('ud_tema')).toBe('claro');

    tema.alternar();
    TestBed.tick();

    expect(tema.esClaro()).toBe(false);
    expect(document.documentElement.dataset['tema']).toBe('oscuro');
    expect(localStorage.getItem('ud_tema')).toBe('oscuro');
  });
});
