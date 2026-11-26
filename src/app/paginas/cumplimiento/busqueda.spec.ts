import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RegistroAuditoria, VerificacionCadena, datosDelEvento } from '../../core/auditoria';
import { BusquedaAuditoria } from './busqueda';

const HASH = 'a'.repeat(64);

function registro(secuencia: number, extra: Partial<RegistroAuditoria> = {}): RegistroAuditoria {
  return {
    secuencia,
    eventId: `00000000-0000-4000-8000-00000000000${secuencia}`,
    tipo: 'OrdenCreada',
    productor: 'ms04',
    ocurridoEn: '2026-11-10T15:00:00Z',
    registradoEn: '2026-11-10T15:00:01Z',
    usuarioId: 'usuario-1234567890',
    ordenId: 'orden-1',
    evento: {
      eventId: 'x',
      tipo: 'OrdenCreada',
      version: 1,
      productor: 'ms04',
      ocurridoEn: '2026-11-10T15:00:00Z',
      cantidad: 3,
    },
    hashAnterior: '0'.repeat(64),
    hash: `${secuencia}${HASH}`.slice(0, 64),
    ...extra,
  };
}

describe('UI-OFC-02 · registro de auditoría (S5-03)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend?.verify());

  async function crear(eventos: RegistroAuditoria[], siguiente: number | null = null) {
    const fixture = TestBed.createComponent(BusquedaAuditoria);
    backend
      .expectOne((r) => r.url === '/api/auditoria/eventos' && r.params.get('limite') === '50')
      .flush({ eventos, siguiente });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function texto(fixture: { nativeElement: unknown }): string {
    return (fixture.nativeElement as HTMLElement).textContent!;
  }

  function boton(fixture: { nativeElement: unknown }, etiqueta: string): HTMLButtonElement {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent!.trim() === etiqueta,
    )!;
  }

  it('lista los registros con su secuencia, tipo, origen y hash corto', async () => {
    const fixture = await crear([
      registro(2, { tipo: 'OrdenEjecutada', productor: 'ms05' }),
      registro(1),
    ]);
    const t = texto(fixture);
    expect(t).toContain('Registro de auditoría');
    expect(t).toContain('OrdenEjecutada');
    expect(t).toContain('ms05');
    expect(t).toContain('usuario-12…');
    const filas = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(filas.length).toBe(2);
    expect(filas[0].textContent).toContain('2');
  });

  it('muestra el detalle con los datos del evento y los hashes completos', async () => {
    const fixture = await crear([registro(1)]);
    boton(fixture, 'Ver').click();
    fixture.detectChanges();
    const t = texto(fixture);
    expect(t).toContain('"cantidad": 3');
    expect(t).not.toContain('"productor"');
    expect(t).toContain('0'.repeat(64));
  });

  it('muestra la cédula del usuario cuando ms09 la resolvió (S7-06)', async () => {
    const fixture = await crear([
      registro(2, { cedula: { numeroDocumento: '1012345678', tipoDocumento: 'CC' } }),
      registro(1),
    ]);
    const filas = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    // La primera fila trae la cédula; la segunda, sin cédula, muestra una raya.
    expect(filas[0].textContent).toContain('1012345678');
    expect(filas[0].textContent).toContain('CC');
    // El detalle también la muestra.
    boton(fixture, 'Ver').click();
    fixture.detectChanges();
    expect(texto(fixture)).toContain('1012345678');
  });

  it('verifica la cadena íntegra', async () => {
    const fixture = await crear([registro(1)]);
    boton(fixture, 'Verificar cadena').click();
    const v: VerificacionCadena = {
      integra: true,
      revisados: 1,
      ultimaSecuencia: 1,
      ultimoHash: HASH,
      ruptura: null,
      verificadoEn: '2026-11-10T16:00:00Z',
    };
    backend.expectOne('/api/auditoria/cadena/verificacion').flush(v);
    fixture.detectChanges();
    expect(texto(fixture)).toContain('Cadena íntegra: 1 registros verificados.');
  });

  it('señala el registro donde se rompió la cadena', async () => {
    const fixture = await crear([registro(2), registro(1)]);
    boton(fixture, 'Verificar cadena').click();
    backend.expectOne('/api/auditoria/cadena/verificacion').flush({
      integra: false,
      revisados: 2,
      ultimaSecuencia: 1,
      ultimoHash: HASH,
      ruptura: { secuencia: 2, eventId: 'e-2', motivo: 'HASH_ALTERADO' },
      verificadoEn: '2026-11-10T16:00:00Z',
    });
    fixture.detectChanges();
    const t = texto(fixture);
    expect(t).toContain('Cadena alterada en el registro #2.');
    expect(t).toContain('el registro fue editado');
    const rotas = (fixture.nativeElement as HTMLElement).querySelectorAll('tr.rota');
    expect(rotas.length).toBe(1);
  });

  it('carga registros más antiguos con el cursor de ms09', async () => {
    const fixture = await crear([registro(3)], 3);
    boton(fixture, 'Cargar más antiguos').click();
    backend
      .expectOne((r) => r.url === '/api/auditoria/eventos' && r.params.get('antes') === '3')
      .flush({ eventos: [registro(2), registro(1)], siguiente: null });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(3);
    expect(boton(fixture, 'Cargar más antiguos')).toBeUndefined();
  });

  it('sin eventos muestra el estado vacío', async () => {
    const fixture = await crear([]);
    expect(texto(fixture)).toContain('Aún no hay eventos registrados.');
  });

  it('explica el 403 y el 503 de ms09', async () => {
    const fixture = TestBed.createComponent(BusquedaAuditoria);
    backend
      .expectOne((r) => r.url === '/api/auditoria/eventos')
      .flush(null, { status: 403, statusText: 'x' });
    fixture.detectChanges();
    expect(texto(fixture)).toContain('Solo el oficial de cumplimiento');

    boton(fixture, 'Verificar cadena').click();
    backend
      .expectOne('/api/auditoria/cadena/verificacion')
      .flush(null, { status: 503, statusText: 'x' });
    fixture.detectChanges();
    expect(texto(fixture)).toContain('no está disponible');
  });
});

describe('datosDelEvento', () => {
  it('quita el sobre o usa datos anidados', () => {
    expect(datosDelEvento({ eventId: 'x', tipo: 't', monto: '1' })).toEqual({ monto: '1' });
    expect(datosDelEvento({ eventId: 'x', datos: { a: 1 } })).toEqual({ a: 1 });
  });
});
