import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { aHistorico } from '../core/historico';
import { historicoApi } from '../pruebas/mercado';
import { Historico } from '../core/modelos';
import {
  CLAVE_TIPO_GRAFICO,
  GraficoHistorico,
  geometria,
  indiceMasCercano,
  marcasLimpias,
  separar,
} from './grafico-historico';

registerLocaleData(localeEsCo);

describe('geometría del gráfico', () => {
  const h: Historico = aHistorico(historicoApi());

  it('ubica la serie, el promedio, el mínimo y el máximo dentro del lienzo', () => {
    const g = geometria(h);
    expect(g.puntos).toHaveLength(3);
    expect(g.linea.startsWith('M60.0,')).toBe(true);
    expect(g.area.endsWith('Z')).toBe(true);
    // Más alto en pantalla = menor y: el máximo queda arriba del promedio y este arriba del mínimo.
    expect(g.maximo.y).toBeLessThan(g.yPromedio);
    expect(g.yPromedio).toBeLessThan(g.minimo.y);
    expect(g.maximo.x).toBe(g.puntos[2].x);
    expect(g.minimo.x).toBe(g.puntos[0].x);
    expect(g.anclaMin).toBe('start');
    expect(g.anclaMax).toBe('end');
    expect(g.marcasX.map((m) => m.i)).toEqual([0, 1, 2]);
    expect(g.final).toEqual(g.puntos[2]);
    expect(g.ultimo).toBe(349.56);
    expect(g.sube).toBe(true);
    // El volumen va en su franja: la barra de más volumen es la más alta.
    expect(g.volumen[2].alto).toBeGreaterThan(g.volumen[0].alto);
  });

  it('velas: cuerpo de apertura a cierre, mecha de mínimo a máximo y color por dirección', () => {
    const g = geometria(h, 'es-CO', 'velas');
    expect(g.velas).toHaveLength(3);
    const [primera] = g.velas;
    // 320 → 325,60 sube: el cuerpo empieza en el cierre (más arriba en pantalla).
    expect(primera.sube).toBe(true);
    expect(primera.yMaximo).toBeLessThan(primera.yCuerpo);
    expect(primera.yCuerpo + primera.altoCuerpo).toBeLessThan(primera.yMinimo);
    expect(primera.x).toBe(g.puntos[0].x);
    expect(primera.ancho).toBe(14);
    // Las mechas quedan dentro del área de precios.
    for (const v of g.velas) {
      expect(v.yMaximo).toBeGreaterThanOrEqual(28);
      expect(v.yMinimo).toBeLessThanOrEqual(248);
    }

    const baja = aHistorico(
      historicoApi({
        barras: [
          {
            t: '2026-11-02T05:00:00Z',
            apertura: '330.00',
            maximo: '400.00',
            minimo: '300.00',
            cierre: '310.00',
            volumen: 5,
          },
          {
            t: '2026-11-03T05:00:00Z',
            apertura: '310.00',
            maximo: '310.00',
            minimo: '310.00',
            cierre: '310.00',
            volumen: 5,
          },
        ],
      }),
    );
    const gb = geometria(baja, 'es-CO', 'velas');
    expect(gb.velas[0].sube).toBe(false);
    // Sin variación el cuerpo no desaparece: mide 1.
    expect(gb.velas[1].altoCuerpo).toBe(1);
    // En velas la escala incluye el máximo de 400 de la mecha; en línea basta con los cierres.
    expect(gb.marcasY.at(-1)!.valor).toBeGreaterThanOrEqual(400);
  });

  it('pinta en rojo un periodo que baja', () => {
    expect(geometria({ ...h, variacion: -3 }).sube).toBe(false);
  });

  it('separa los rótulos del último precio y del promedio si se montan', () => {
    expect(separar(100, 200)).toEqual([100, 200]);
    const [final, promedio] = separar(100, 104);
    expect(promedio - final).toBeGreaterThanOrEqual(28);
    const [final2, promedio2] = separar(104, 100);
    expect(final2 - promedio2).toBeGreaterThanOrEqual(28);
  });

  it('una sola barra queda centrada', () => {
    const una = { ...h, barras: h.barras.slice(0, 1) };
    const g = geometria(una);
    expect(g.puntos[0].x).toBe(60 + (900 - 60 - 104) / 2);
  });

  it('marcas del eje en números redondos que cubren el rango', () => {
    expect(marcasLimpias(318.5, 354.47, 4)).toEqual([310, 320, 330, 340, 350, 360]);
    expect(marcasLimpias(0.41, 0.48, 4)).toEqual([0.4, 0.42, 0.44, 0.46, 0.48]);
    expect(marcasLimpias(5, 5, 4)).toEqual([4, 5, 6]);
  });

  it('elige la barra más cercana al cursor', () => {
    const puntos = [
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
    ];
    expect(indiceMasCercano(puntos, 24)).toBe(1);
    expect(indiceMasCercano(puntos, 90)).toBe(2);
  });
});

describe('GraficoHistorico (CMP-08)', () => {
  beforeEach(() => {
    localStorage.removeItem(CLAVE_TIPO_GRAFICO);
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'es-CO' }] });
  });

  afterEach(() => localStorage.removeItem(CLAVE_TIPO_GRAFICO));

  async function crear() {
    const fixture = TestBed.createComponent(GraficoHistorico);
    fixture.componentRef.setInput('historico', aHistorico(historicoApi()));
    await fixture.whenStable();
    return fixture;
  }

  it('rotula promedio, mínimo y máximo y describe el gráfico', async () => {
    const fixture = await crear();
    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector('svg')!;
    expect(svg.getAttribute('aria-label')).toContain('Promedio 335,62');
    expect(el.textContent).toContain('Promedio');
    expect(el.textContent).toContain('335,62');
    expect(el.textContent).toContain('Mín 318,50');
    expect(el.textContent).toContain('Máx 354,47');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(3);
  });

  it('muestra el tooltip con el teclado y lo oculta con Escape', async () => {
    const fixture = await crear();
    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector('svg')!;
    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')?.textContent).toContain('USD 349,56');
    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')?.textContent).toContain('USD 331,70');
    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')?.textContent).toContain('USD 331,70');
    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')).toBeNull();
  });

  it('sigue al cursor sobre el área del gráfico', async () => {
    const fixture = await crear();
    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, width: 900 }) as DOMRect;
    const captura = el.querySelector('.captura')!;
    captura.dispatchEvent(new PointerEvent('pointermove', { clientX: 70 }));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')?.textContent).toContain('USD 325,60');
    captura.dispatchEvent(new PointerEvent('pointerleave'));
    await fixture.whenStable();
    expect(el.querySelector('.tooltip')).toBeNull();
  });

  it('cambia entre línea con promedio y velas, y recuerda la elección', async () => {
    const fixture = await crear();
    const el = fixture.nativeElement as HTMLElement;
    const boton = (t: string) => el.querySelector(`[data-tipo="${t}"]`) as HTMLButtonElement;
    expect(boton('linea').getAttribute('aria-checked')).toBe('true');
    expect(el.textContent).toContain('Línea y promedio');
    expect(el.querySelector('.linea')).not.toBeNull();
    expect(el.querySelector('.vela')).toBeNull();

    boton('velas').click();
    await fixture.whenStable();
    expect(boton('velas').getAttribute('aria-checked')).toBe('true');
    expect(el.querySelectorAll('.vela')).toHaveLength(3);
    expect(el.querySelectorAll('.vela--sube')).toHaveLength(3);
    expect(el.querySelector('.linea')).toBeNull();
    // El promedio sigue como referencia.
    expect(el.querySelector('.promedio')).not.toBeNull();
    expect(localStorage.getItem(CLAVE_TIPO_GRAFICO)).toBe('velas');

    // El tooltip de la vela dice cuánto subió frente a la apertura.
    el.querySelector('svg')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    await fixture.whenStable();
    expect(el.querySelector('.vela--activa')).not.toBeNull();
    expect(el.querySelector('.tooltip .cambio')?.textContent).toContain('+2,25 %');

    // Otra pantalla con el gráfico abre en velas.
    const otra = await crear();
    expect((otra.nativeElement as HTMLElement).querySelectorAll('.vela')).toHaveLength(3);

    boton('linea').click();
    await fixture.whenStable();
    expect(el.querySelector('.linea')).not.toBeNull();
    expect(localStorage.getItem(CLAVE_TIPO_GRAFICO)).toBe('linea');
  });

  it('sin almacenamiento del navegador funciona igual y arranca en línea', async () => {
    const leer = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    const escribir = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    const fixture = await crear();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.linea')).not.toBeNull();
    (el.querySelector('[data-tipo="velas"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelectorAll('.vela')).toHaveLength(3);
    leer.mockRestore();
    escribir.mockRestore();
  });
});
