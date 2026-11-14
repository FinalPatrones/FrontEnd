import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  CampoTelefono,
  PAISES_TELEFONO,
  formatearNacional,
  formatearTelefono,
  separar,
  telefonoValido,
} from './campo-telefono';

const pais = (iso3: string) => PAISES_TELEFONO.find((p) => p.iso3 === iso3)!;

describe('formato del celular', () => {
  it('agrupa el número nacional como +57 319 207 5462', () => {
    expect(formatearNacional('3192075462')).toBe('319 207 5462');
    expect(formatearTelefono('+573192075462')).toBe('+57 319 207 5462');
    expect(formatearTelefono('+51912345678')).toBe('+51 912 345 678');
    expect(formatearTelefono('+50761234567')).toBe('+507 6123 4567');
    expect(formatearTelefono('+5491123456789')).toBe('+54 911 2345 6789');
    expect(formatearTelefono('+999123')).toBe('+999123');
  });

  it('mientras se escribe sigue el patrón del número completo', () => {
    expect(formatearNacional('3')).toBe('3');
    expect(formatearNacional('3192')).toBe('319 2');
    expect(formatearNacional('3192075')).toBe('319 207 5');
  });

  it('separa el indicativo y prefiere el país elegido cuando lo comparten (+1)', () => {
    expect(separar('+57 319 207 5462')).toEqual({ pais: pais('COL'), nacional: '3192075462' });
    expect(separar('+593991234567')?.pais.iso3).toBe('ECU');
    expect(separar('+14165550123', pais('CAN'))?.pais.iso3).toBe('CAN');
    expect(separar('+12015550123', pais('COL'))?.pais.iso3).toBe('USA');
    expect(separar('+999')).toBeNull();
  });

  it('valida la longitud del país', () => {
    expect(telefonoValido('+573192075462')).toBe(true);
    expect(telefonoValido('+57319207546')).toBe(false);
    expect(telefonoValido('+57 319 207 5462')).toBe(false);
    expect(telefonoValido('')).toBe(false);
    expect(telefonoValido('+99912345678')).toBe(false);
  });
});

@Component({
  imports: [CampoTelefono],
  template: `<aud-campo-telefono [(valor)]="telefono" />`,
})
class Anfitrion {
  readonly telefono = signal('');
}

describe('CampoTelefono', () => {
  let fixture: ComponentFixture<Anfitrion>;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [Anfitrion] });
    fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  const entrada = () =>
    fixture.nativeElement.querySelector('input[name="telefono"]') as HTMLInputElement;
  const disparador = () => fixture.nativeElement.querySelector('button.pais') as HTMLButtonElement;

  async function escribir(texto: string): Promise<void> {
    entrada().value = texto;
    entrada().setSelectionRange(texto.length, texto.length);
    entrada().dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('arranca en Colombia (+57) y formatea con espacios', async () => {
    expect(disparador().textContent).toContain('+57');
    expect(disparador().querySelector('img')!.getAttribute('src')).toBe('banderas/co.svg');
    await escribir('3192075462');
    expect(entrada().value).toBe('319 207 5462');
    expect(fixture.componentInstance.telefono()).toBe('+573192075462');
  });

  it('no deja pasar de la longitud del país ni letras', async () => {
    await escribir('31a92075462999');
    expect(entrada().value).toBe('319 207 5462');
  });

  it('al pegar +51… cambia a Perú', async () => {
    await escribir('+51 912 345 678');
    expect(disparador().textContent).toContain('+51');
    expect(entrada().value).toBe('912 345 678');
    expect(fixture.componentInstance.telefono()).toBe('+51912345678');
  });

  it('quita el indicativo repetido sin "+" (573192075462)', async () => {
    await escribir('573192075462');
    expect(fixture.componentInstance.telefono()).toBe('+573192075462');
  });

  it('cambia de país desde la lista con su bandera', async () => {
    await escribir('3192075462');
    disparador().click();
    fixture.detectChanges();
    const opciones = Array.from(
      fixture.nativeElement.querySelectorAll('[role="option"]'),
    ) as HTMLButtonElement[];
    expect(opciones.length).toBe(PAISES_TELEFONO.length);
    const mexico = opciones.find((o) => o.textContent!.includes('+52'))!;
    expect(mexico.querySelector('img')!.getAttribute('src')).toBe('banderas/mx.svg');
    mexico.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).toBeNull();
    expect(fixture.componentInstance.telefono()).toBe('+523192075462');
  });

  it('muestra separado un valor que llega de afuera y vacía si se borra', async () => {
    fixture.componentInstance.telefono.set('+593991234567');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(disparador().textContent).toContain('+593');
    expect(entrada().value).toBe('991 234 567');
    await escribir('');
    expect(fixture.componentInstance.telefono()).toBe('');
  });

  it('cierra la lista con Escape y con un clic afuera', async () => {
    disparador().click();
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('aud-campo-telefono')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).toBeNull();
    disparador().click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).toBeNull();
  });
});
