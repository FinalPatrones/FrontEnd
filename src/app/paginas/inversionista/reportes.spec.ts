import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ResumenUsuario, nombreArchivo, numero } from '../../core/reportes';
import { Reportes } from './reportes';

const URL = '/api/reportes/usuario/resumen';

const RESUMEN: ResumenUsuario = {
  usuarioId: 'u1',
  desde: '2026-08-01',
  hasta: '2026-11-12',
  datosHasta: '2026-11-12T02:00:00Z',
  saldo: { disponible: '6565.80', reservado: '0', moneda: 'USD' },
  posiciones: [
    {
      ticker: 'AAPL',
      mercadoCodigo: 'NASDAQ',
      sector: 'TECNOLOGIA',
      cantidad: '10',
      costoPromedio: '346.49',
      costoTotal: '3464.90',
    },
  ],
  transacciones: [
    {
      ordenId: 'o1',
      ejecutadaEn: '2026-11-09T14:31:00Z',
      ticker: 'AAPL',
      mercadoCodigo: 'NASDAQ',
      lado: 'COMPRA',
      cantidad: '10',
      precio: '346.49',
      monto: '3464.90',
    },
  ],
  comisiones: [],
  movimientos: [],
  pygRealizada: [],
  totales: {
    compras: '3464.90',
    ventas: '0',
    comisiones: '69.30',
    pygRealizada: '0',
    depositos: '10100.00',
    retiros: '0',
    numeroTransacciones: 1,
  },
};

describe('Reportes del inversionista (UI-INV-21 · AUD-210)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('muestra el resumen y hasta cuándo están actualizados los datos', async () => {
    const fixture = TestBed.createComponent(Reportes);
    const req = backend.expectOne((r) => r.url === URL);
    expect(req.request.params.get('formato')).toBeNull();
    req.flush(RESUMEN);
    await fixture.whenStable();
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Datos actualizados hasta');
    expect(texto).toContain('3.464,90');
    expect(texto).toContain('AAPL');
  });

  it('descarga el CSV con el nombre que manda ms10', async () => {
    const crear = vi.fn(() => 'blob:x');
    const revocar = vi.fn();
    Object.assign(URL_GLOBAL, { createObjectURL: crear, revokeObjectURL: revocar });
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(Reportes);
    backend.expectOne((r) => r.url === URL && !r.params.has('formato')).flush(RESUMEN);
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('[data-prueba=descargar]') as HTMLButtonElement).click();
    const csv = backend.expectOne((r) => r.url === URL && r.params.get('formato') === 'csv');
    expect(csv.request.responseType).toBe('blob');
    csv.flush(new Blob(['﻿fecha;monto\n'], { type: 'text/csv' }), {
      headers: {
        'Content-Disposition':
          'attachment; filename="reporte-acciones-ud-2026-08-01-2026-11-12.csv"',
      },
    });
    expect(crear).toHaveBeenCalled();
    expect(clic).toHaveBeenCalled();
    expect(revocar).toHaveBeenCalledWith('blob:x');
    clic.mockRestore();
  });

  it('sin sesión pide iniciar sesión de nuevo', async () => {
    const fixture = TestBed.createComponent(Reportes);
    backend.expectOne((r) => r.url === URL).flush(null, { status: 401, statusText: 'x' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Su sesión venció');
  });

  it('extrae el nombre del archivo y convierte decimales', () => {
    expect(nombreArchivo('attachment; filename="a.csv"', 'b.csv')).toBe('a.csv');
    expect(nombreArchivo("attachment; filename*=UTF-8''r%C3%A9.csv", 'b.csv')).toBe('ré.csv');
    expect(nombreArchivo(null, 'b.csv')).toBe('b.csv');
    expect(numero('12.5')).toBe(12.5);
    expect(numero(undefined)).toBe(0);
    expect(numero('x')).toBe(0);
  });
});

const URL_GLOBAL = globalThis.URL as unknown as Record<string, unknown>;
