import { TestBed } from '@angular/core/testing';
import { Idioma, idiomaInicial } from './idioma';

describe('Idioma', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('empieza con el idioma guardado', () => {
    localStorage.setItem('ud_idioma', 'en');
    expect(idiomaInicial()).toBe('en');
  });

  it('sin idioma guardado usa el del navegador y si no, español', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB');
    expect(idiomaInicial()).toBe('en');
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('pt-BR');
    expect(idiomaInicial()).toBe('es');
  });

  it('ignora un valor guardado que no es un idioma de la app', () => {
    localStorage.setItem('ud_idioma', 'fr');
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-CO');
    expect(idiomaInicial()).toBe('es');
  });

  it('al cambiar guarda la elección, cambia el locale y el lang del documento', () => {
    const idioma = TestBed.inject(Idioma);
    expect(idioma.locale()).toBe('es-CO');
    idioma.cambiar('en');
    TestBed.tick();
    expect(idioma.actual()).toBe('en');
    expect(idioma.locale()).toBe('en-US');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('ud_idioma')).toBe('en');
  });
});
