import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Idioma } from '../core/idioma';
import { Cotizacion } from '../core/modelos';
import { CotizacionEnVivo } from './cotizacion-en-vivo';
import { Dinero } from './dinero';
import { InsigniaEstadoOrden } from './insignia-estado-orden';

registerLocaleData(localeEsCo);

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'es-CO' }] });
});

describe('Dinero (RNF-11)', () => {
  it('usa 2 decimales, separadores de es-CO y la moneda', () => {
    const pipe = TestBed.runInInjectionContext(() => new Dinero());
    expect(pipe.transform(12480.5)).toBe('USD 12.480,50');
    expect(pipe.transform(35)).toBe('USD 35,00');
    expect(pipe.transform(null)).toBe('—');
  });

  it('en inglés usa coma de miles y punto decimal', () => {
    const pipe = TestBed.runInInjectionContext(() => new Dinero());
    TestBed.inject(Idioma).cambiar('en');
    expect(pipe.transform(12480.5)).toBe('USD 12,480.50');
  });
});

describe('InsigniaEstadoOrden (CMP-05)', () => {
  it('muestra el estado con su tono y la marca de encolada', async () => {
    const fixture = TestBed.createComponent(InsigniaEstadoOrden);
    fixture.componentRef.setInput('estado', 'PENDIENTE');
    fixture.componentRef.setInput('encolada', true);
    await fixture.whenStable();
    const pastilla = fixture.nativeElement.querySelector('.pastilla') as HTMLElement;
    expect(pastilla.textContent).toContain('Pendiente');
    expect(pastilla.textContent).toContain('encolada');
    expect(pastilla.classList).toContain('pastilla--neutro');
  });

  it('cambia de idioma sin recargar: texto y ayuda en inglés', async () => {
    const fixture = TestBed.createComponent(InsigniaEstadoOrden);
    fixture.componentRef.setInput('estado', 'EJECUTADA');
    await fixture.whenStable();
    const pastilla = fixture.nativeElement.querySelector('.pastilla') as HTMLElement;
    expect(pastilla.textContent).toContain('Ejecutada');

    TestBed.inject(Idioma).cambiar('en');
    await fixture.whenStable();
    expect(pastilla.textContent).toContain('Filled');
    expect(pastilla.title).toBe('Completed; the commission was settled.');
  });

  it('marca como negativo un rechazo', async () => {
    const fixture = TestBed.createComponent(InsigniaEstadoOrden);
    fixture.componentRef.setInput('estado', 'RECHAZADA');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.pastilla').classList).toContain(
      'pastilla--negativo',
    );
  });
});

describe('CotizacionEnVivo (CMP-07)', () => {
  const base: Cotizacion = {
    ticker: 'AAPL',
    empresa: 'Apple Inc.',
    precio: 175.42,
    cierreAnterior: 173.25,
    variacionPct: 1.25,
    bid: 175.4,
    ask: 175.44,
    spread: 0.04,
    volumen: 52_300_000,
    actualizado: new Date('2026-10-20T14:42:00Z'),
    obtenido: new Date('2026-10-20T14:42:05Z'),
    fuente: 'alpaca-iex',
    desactualizada: false,
  };

  it('muestra precio, variación y spread', async () => {
    const fixture = TestBed.createComponent(CotizacionEnVivo);
    fixture.componentRef.setInput('cotizacion', base);
    await fixture.whenStable();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('USD 175,42');
    expect(texto).toContain('+1,25 %');
    expect(texto).toContain('Spread 0,04');
    expect(texto).toContain('Último trade 10:42 ET');
    expect(texto).not.toContain('el proveedor no responde');
  });

  it('marca en negativo una baja', async () => {
    const fixture = TestBed.createComponent(CotizacionEnVivo);
    fixture.componentRef.setInput('cotizacion', { ...base, variacionPct: -0.61 });
    await fixture.whenStable();
    const pastilla = fixture.nativeElement.querySelector('.pastilla') as HTMLElement;
    expect(pastilla.textContent).toContain('-0,61 %');
    expect(pastilla.classList).toContain('pastilla--negativo');
  });

  it('sin ofertas ni cierre anterior muestra guiones y oculta la variación', async () => {
    const fixture = TestBed.createComponent(CotizacionEnVivo);
    fixture.componentRef.setInput('cotizacion', {
      ...base,
      bid: null,
      ask: null,
      spread: null,
      cierreAnterior: null,
      variacionPct: null,
    });
    await fixture.whenStable();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Bid — · Ask — ·');
    expect(texto).toContain('Spread —');
    expect(fixture.nativeElement.querySelector('.pastilla')).toBeNull();
  });

  it('avisa la hora en que se obtuvo el dato cuando el proveedor no responde', async () => {
    const fixture = TestBed.createComponent(CotizacionEnVivo);
    fixture.componentRef.setInput('cotizacion', {
      ...base,
      obtenido: new Date('2026-10-20T14:50:00Z'),
      desactualizada: true,
    });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Dato de las 10:50 ET');
  });

  it('destella al subir el precio', async () => {
    const fixture = TestBed.createComponent(CotizacionEnVivo);
    fixture.componentRef.setInput('cotizacion', base);
    await fixture.whenStable();
    fixture.componentRef.setInput('cotizacion', { ...base, precio: 176 });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.precio').classList).toContain('destello-sube');
  });
});
