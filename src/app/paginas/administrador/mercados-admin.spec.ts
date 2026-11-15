import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MercadoAdmin, detalleErrorMs02 } from '../../core/mercados-admin';
import { HttpErrorResponse } from '@angular/common/http';
import { MercadosAdmin, isoALocal, localAIso } from './mercados-admin';

const LV = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES'] as const;

function mercado(extra: Partial<MercadoAdmin> = {}): MercadoAdmin {
  return {
    codigo: 'NYSE',
    nombre: 'New York Stock Exchange',
    zonaHoraria: 'America/New_York',
    horarios: LV.map((dia) => ({ dia, apertura: '09:30', cierre: '16:00' })),
    feriados: [
      {
        id: 1,
        fecha: '2026-11-26',
        nombre: 'Acción de Gracias',
        tipo: 'feriado',
        cerrado: true,
        apertura: null,
        cierre: null,
      },
      {
        id: 2,
        fecha: '2026-11-27',
        nombre: 'Cierre temprano',
        tipo: 'horario_especial',
        cerrado: false,
        apertura: '09:30',
        cierre: '13:00',
      },
    ],
    restricciones: [],
    estado: {
      abierto: true,
      motivo: 'horario_regular',
      proximaApertura: null,
      proximoCierre: '2026-11-13T21:00:00Z',
    },
    ...extra,
  };
}

const API = [
  {
    codigo: 'NYSE',
    nombre: 'NYSE',
    pais: 'US',
    zonaHoraria: 'America/New_York',
    moneda: 'USD',
    estado: 'abierto',
    apertura: '09:30:00',
    cierre: '16:00:00',
    proximaApertura: null,
    proximoCierre: null,
  },
  {
    codigo: 'NASDAQ',
    nombre: 'NASDAQ',
    pais: 'US',
    zonaHoraria: 'America/New_York',
    moneda: 'USD',
    estado: 'abierto',
    apertura: '09:30:00',
    cierre: '16:00:00',
    proximaApertura: null,
    proximoCierre: null,
  },
];

describe('Configuración de mercados (UI-ADM-03, AUD-170)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const raiz = (f: ComponentFixture<MercadosAdmin>) => f.nativeElement as HTMLElement;
  const texto = (f: ComponentFixture<MercadosAdmin>) => raiz(f).textContent ?? '';
  const boton = (f: ComponentFixture<MercadosAdmin>, contenido: string) =>
    [...raiz(f).querySelectorAll('button')].find((b) =>
      b.textContent?.trim().startsWith(contenido),
    ) as HTMLButtonElement;

  async function crear(m: MercadoAdmin = mercado(), codigo?: string) {
    const f = TestBed.createComponent(MercadosAdmin);
    if (codigo) {
      f.componentRef.setInput('codigo', codigo);
    }
    f.detectChanges();
    backend.expectOne('/api/mercados').flush(API);
    backend.expectOne(`/api/admin/mercados/${m.codigo}`).flush(m);
    await f.whenStable();
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  /** Tras un cambio, la página recarga el mercado. */
  async function recargar(f: ComponentFixture<MercadosAdmin>, m: MercadoAdmin) {
    backend.expectOne(`/api/admin/mercados/${m.codigo}`).flush(m);
    await f.whenStable();
    f.detectChanges();
  }

  function escribir(f: ComponentFixture<MercadosAdmin>, selector: string, valor: string) {
    const el = raiz(f).querySelector(selector) as HTMLInputElement;
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('change'));
    f.detectChanges();
  }

  /** Abre el calendario de `#id` y avanza de mes hasta poder elegir el día. */
  async function elegirFecha(f: ComponentFixture<MercadosAdmin>, id: string, iso: string) {
    (raiz(f).querySelector(`#${id}`) as HTMLButtonElement).click();
    f.detectChanges();
    for (let i = 0; i < 24 && !raiz(f).querySelector(`[data-dia="${iso}"]`); i++) {
      boton(f, '›').click();
      f.detectChanges();
    }
    (raiz(f).querySelector(`[data-dia="${iso}"]`) as HTMLButtonElement).click();
    f.detectChanges();
    await f.whenStable();
  }

  /** Escribe una hora en el control `aud-hora` y sale del campo (se normaliza). */
  function hora(f: ComponentFixture<MercadosAdmin>, id: string, valor: string) {
    const el = raiz(f).querySelector(`#${id}`) as HTMLInputElement;
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('blur'));
    f.detectChanges();
  }

  it('muestra el estado, el horario semanal y los feriados próximos', async () => {
    const f = await crear();
    const t = texto(f);
    expect(t).toContain('New York Stock Exchange');
    expect(t).toContain('Abierto');
    expect(t).toContain('horario regular');
    expect(t).toContain('Acción de Gracias');
    expect(t).toContain('09:30–13:00');
    expect(raiz(f).querySelectorAll('[data-dia]').length).toBe(7);
    expect(t).toContain('No hay restricciones vigentes');
  });

  it('guarda el horario: el viernes cierra a las 13:00 y el sábado no opera', async () => {
    const f = await crear();
    hora(f, 'cierra-VIERNES', '1300');
    boton(f, 'Guardar horario').click();
    const r = backend.expectOne({ method: 'PUT', url: '/api/admin/mercados/NYSE/horario' });
    expect(r.request.body.horarios.length).toBe(5);
    expect(r.request.body.horarios[4]).toEqual({
      dia: 'VIERNES',
      apertura: '09:30',
      cierre: '13:00',
    });
    r.flush(mercado());
    await f.whenStable();
    await recargar(f, mercado());
    expect(texto(f)).toContain('Horario guardado');
  });

  it('no guarda un horario sin días ni con el cierre antes de la apertura', async () => {
    const f = await crear();
    hora(f, 'abre-LUNES', '17:00');
    boton(f, 'Guardar horario').click();
    f.detectChanges();
    expect(texto(f)).toContain('La hora de cierre debe ser posterior');
    for (const dia of LV) {
      (raiz(f).querySelector(`#opera-${dia}`) as HTMLInputElement).click();
    }
    f.detectChanges();
    boton(f, 'Guardar horario').click();
    f.detectChanges();
    expect(texto(f)).toContain('Marque al menos un día de operación.');
  });

  it('registra un feriado de cierre total y quita otro', async () => {
    const f = await crear();
    // Sin fecha ni descripción no envía y dice qué falta.
    boton(f, 'Registrar').click();
    f.detectChanges();
    expect(texto(f)).toContain('Elija la fecha.');
    expect(texto(f)).toContain('Escriba una descripción');
    await elegirFecha(f, 'feriado-fecha', '2026-12-24');
    escribir(f, '#feriado-descripcion', 'Nochebuena');
    boton(f, 'Registrar').click();
    const alta = backend.expectOne({ method: 'POST', url: '/api/admin/mercados/NYSE/feriados' });
    expect(alta.request.body).toEqual({
      fecha: '2026-12-24',
      descripcion: 'Nochebuena',
      cerrado: true,
    });
    alta.flush({});
    await f.whenStable();
    await recargar(f, mercado());
    expect(texto(f)).toContain('Feriado registrado');

    boton(f, 'Quitar').click();
    backend
      .expectOne({ method: 'DELETE', url: '/api/admin/mercados/NYSE/feriados/2026-11-26' })
      .flush(null);
    await f.whenStable();
    await recargar(f, mercado({ feriados: [] }));
    expect(texto(f)).toContain('No hay feriados ni horarios especiales próximos');
  });

  it('un horario especial envía apertura y cierre', async () => {
    const f = await crear();
    await elegirFecha(f, 'feriado-fecha', '2026-12-31');
    escribir(f, '#feriado-descripcion', 'Fin de año');
    (raiz(f).querySelector('#feriado-cerrado') as HTMLButtonElement).click();
    f.detectChanges();
    // Cierre antes de la apertura: avisa y no envía.
    hora(f, 'feriado-cierra', '08:00');
    boton(f, 'Registrar').click();
    f.detectChanges();
    expect(texto(f)).toContain('La hora de cierre debe ser posterior');
    hora(f, 'feriado-cierra', '13:00');
    boton(f, 'Registrar').click();
    const alta = backend.expectOne('/api/admin/mercados/NYSE/feriados');
    expect(alta.request.body).toEqual({
      fecha: '2026-12-31',
      descripcion: 'Fin de año',
      cerrado: false,
      apertura: '09:30',
      cierre: '13:00',
    });
    alta.flush({ error: 'x' }, { status: 400, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No se pudo completar la operación');
  });

  it('suspende el mercado (contingencia) y luego levanta la suspensión', async () => {
    const f = await crear();
    escribir(f, '#r-descripcion', 'Falla del proveedor');
    boton(f, 'Crear restricción').click();
    const alta = backend.expectOne({
      method: 'POST',
      url: '/api/admin/mercados/NYSE/restricciones',
    });
    expect(alta.request.body.alcance).toBe('mercado');
    expect(alta.request.body.tipo).toBe('suspension');
    expect(alta.request.body.desde).toMatch(/Z$/);
    alta.flush({});
    await f.whenStable();
    const suspendido = mercado({
      estado: {
        abierto: false,
        motivo: 'suspension',
        proximaApertura: '2026-11-13T17:00:00Z',
        proximoCierre: null,
      },
      restricciones: [
        {
          id: 'r-1',
          alcance: 'mercado',
          ticker: null,
          tipo: 'suspension',
          descripcion: 'Falla del proveedor',
          desde: '2026-11-13T15:00:00Z',
          hasta: '2026-11-13T17:00:00Z',
          activa: true,
        },
      ],
    });
    await recargar(f, suspendido);
    expect(texto(f)).toContain('suspendido por contingencia');
    expect(texto(f)).toContain('Restricción creada');

    boton(f, 'Retirar').click();
    backend
      .expectOne({ method: 'DELETE', url: '/api/admin/mercados/NYSE/restricciones/r-1' })
      .flush(null);
    await f.whenStable();
    await recargar(f, mercado());
    expect(texto(f)).toContain('Restricción retirada');
  });

  it('una restricción con ticker aplica solo a esa acción y muestra el error de ms02', async () => {
    const f = await crear();
    escribir(f, '#r-ticker', 'ibm');
    escribir(f, '#r-descripcion', 'Volatilidad');
    boton(f, 'Crear restricción').click();
    const alta = backend.expectOne('/api/admin/mercados/NYSE/restricciones');
    expect(alta.request.body.alcance).toBe('accion');
    expect(alta.request.body.ticker).toBe('IBM');
    alta.flush({ detail: 'IBM no es una acción de NYSE.' }, { status: 400, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('IBM no es una acción de NYSE.');
  });

  it('cambia de mercado con las pestañas y abre el de la ruta', async () => {
    const f = await crear(mercado({ codigo: 'NASDAQ', nombre: 'Nasdaq' }), 'nasdaq');
    expect(texto(f)).toContain('Nasdaq');
    boton(f, 'NYSE').click();
    await recargar(f, mercado());
    expect(texto(f)).toContain('New York Stock Exchange');
  });

  it('si ms02 no responde, lo dice', async () => {
    const f = TestBed.createComponent(MercadosAdmin);
    f.detectChanges();
    backend.expectOne('/api/mercados').flush(API);
    backend.expectOne('/api/admin/mercados/NYSE').flush(null, { status: 503, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No se pudo completar la operación');
  });

  it('sin mercados en el catálogo muestra el error', async () => {
    const f = TestBed.createComponent(MercadosAdmin);
    f.detectChanges();
    backend.expectOne('/api/mercados').flush(null, { status: 503, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No se pudo completar la operación');
  });

  it('convierte fechas locales y lee los errores de ms02', () => {
    const iso = localAIso(isoALocal(new Date('2026-11-13T15:30:00Z')));
    expect(iso).toBe('2026-11-13T15:30:00.000Z');
    const err = (cuerpo: unknown) => new HttpErrorResponse({ error: cuerpo, status: 400 });
    expect(detalleErrorMs02(err({ detail: 'x', errores: { fecha: ['Formato inválido.'] } }))).toBe(
      'fecha: Formato inválido.',
    );
    expect(detalleErrorMs02(err({ errores: { horarios: [{ dia: ['malo'] }] } }))).toContain(
      'horarios:',
    );
    expect(detalleErrorMs02(err({ detail: 'Solo detalle' }))).toBe('Solo detalle');
    expect(detalleErrorMs02(err('texto'))).toBeNull();
    expect(detalleErrorMs02(new Error('x'))).toBeNull();
  });
});
