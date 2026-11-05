import { TestBed } from '@angular/core/testing';
import { Idioma } from '../core/idioma';
import { SelectorIdioma } from './selector-idioma';

describe('SelectorIdioma', () => {
  afterEach(() => localStorage.clear());

  async function crear() {
    const fixture = TestBed.createComponent(SelectorIdioma);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const disparador = el.querySelector<HTMLButtonElement>('button[aria-haspopup]')!;
    return { fixture, el, disparador };
  }

  it('muestra el idioma activo y abre el menú con ambos idiomas', async () => {
    const { fixture, el, disparador } = await crear();
    expect(disparador.textContent).toContain('ES');
    expect(el.querySelector('[role="menu"]')).toBeNull();

    disparador.click();
    await fixture.whenStable();
    const opciones = [...el.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
    expect(opciones.map((o) => o.textContent?.trim())).toEqual(['Español', 'English']);
    expect(opciones[0].getAttribute('aria-checked')).toBe('true');
    expect(disparador.getAttribute('aria-expanded')).toBe('true');
  });

  it('al elegir English cambia el idioma y cierra el menú', async () => {
    const { fixture, el, disparador } = await crear();
    disparador.click();
    await fixture.whenStable();
    el.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')[1].click();
    await fixture.whenStable();

    expect(TestBed.inject(Idioma).actual()).toBe('en');
    expect(disparador.textContent).toContain('EN');
    expect(disparador.getAttribute('aria-label')).toBe('Language: English');
    expect(el.querySelector('[role="menu"]')).toBeNull();
  });

  it('se cierra con un clic fuera', async () => {
    const { fixture, el, disparador } = await crear();
    disparador.click();
    await fixture.whenStable();
    document.body.click();
    await fixture.whenStable();
    expect(el.querySelector('[role="menu"]')).toBeNull();
  });
});
