import { ComponentFixture } from '@angular/core/testing';
import { Asociacion, Comisionista, OrdenFirmada, Plan } from '../core/asesoria';

// Datos ficticios del escenario 6 para las pruebas.

export const ID_COMISIONISTA = '11111111-1111-4111-8111-111111111111';
export const ID_CLIENTE = '22222222-2222-4222-8222-222222222222';

export function comisionista(extra: Partial<Comisionista> = {}): Comisionista {
  return {
    id: ID_COMISIONISTA,
    nombre: 'Lucía',
    apellido: 'Prueba',
    certificacion: { numero: 'AMV-123', entidad: 'AMV', vigenteHasta: '2027-12-31' },
    desde: '2026-10-01T00:00:00Z',
    perfil: {
      titular: 'Tecnología de EE. UU.',
      biografia: 'Diez años en renta variable.',
      experienciaAnios: 10,
      estilo: 'MODERADO',
      especialidades: ['Tecnología', 'Energía'],
      mercados: ['NASDAQ'],
      idiomas: ['Español'],
      aceptaClientes: true,
    },
    estadisticas: {
      clientesVigentes: 3,
      ordenesFirmadas: 7,
      planesAprobados: 2,
      planesRespondidos: 3,
    },
    ...extra,
  };
}

export function asociacion(extra: Partial<Asociacion> = {}): Asociacion {
  return {
    id: 'a1',
    inversionistaId: ID_CLIENTE,
    comisionistaId: ID_COMISIONISTA,
    estado: 'VIGENTE',
    montoAutorizado: '1000.00',
    montoUsado: '250.00',
    montoDisponible: '750.00',
    creadaEn: '2026-11-10T15:00:00Z',
    terminadaEn: null,
    comisionista: comisionista(),
    clienteNombre: 'Carlos Cliente',
    mensajesNoLeidos: 1,
    planesPendientes: 1,
    ordenesFirmadas: 2,
    ...extra,
  };
}

export function plan(extra: Partial<Plan> = {}): Plan {
  return {
    id: 'p1',
    asociacionId: 'a1',
    inversionistaId: ID_CLIENTE,
    comisionistaId: ID_COMISIONISTA,
    titulo: 'Rebalanceo tecnológico',
    justificacion: 'Resultados trimestrales.',
    estado: 'PENDIENTE',
    totalEstimado: '2000.00',
    creadoEn: '2026-11-15T13:00:00Z',
    venceEn: '2026-11-17T13:00:00Z',
    respondidoEn: null,
    motivoRechazo: null,
    items: [
      {
        ticker: 'AAPL',
        mercadoCodigo: 'NASDAQ',
        lado: 'COMPRA',
        tipo: 'LIMIT',
        cantidad: 10,
        precioLimite: '200.00',
        totalEstimado: '2000.00',
        ordenId: null,
      },
    ],
    ...extra,
  };
}

export function orden(extra: Partial<OrdenFirmada> = {}): OrdenFirmada {
  return {
    ordenId: 'o1',
    inversionistaId: ID_CLIENTE,
    comisionistaId: ID_COMISIONISTA,
    origen: 'MANDATO',
    planId: null,
    ticker: 'MSFT',
    lado: 'COMPRA',
    tipo: 'MARKET',
    cantidad: 1,
    totalEstimado: '250.00',
    firmadaEn: '2026-11-15T14:00:00Z',
    estado: 'EJECUTADA',
    motivo: null,
    cantidadEjecutada: 1,
    precioPromedio: 250,
    ...extra,
  };
}

/** Escribe en el `<input>`/`<textarea>` con ese id (controles de compartido/formulario). */
export async function teclear<T>(f: ComponentFixture<T>, id: string, valor: string): Promise<void> {
  const campo = (f.nativeElement as HTMLElement).querySelector(`#${id}`) as HTMLInputElement;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
  f.detectChanges();
  await f.whenStable();
}

/**
 * Elige una acción en el selector con búsqueda (CMP-28): escribe el ticker y confirma con
 * Enter la primera coincidencia del catálogo.
 */
export async function elegirAccion<T>(
  f: ComponentFixture<T>,
  id: string,
  ticker: string,
): Promise<void> {
  await teclear(f, id, ticker);
  const campo = (f.nativeElement as HTMLElement).querySelector(`#${id}`) as HTMLInputElement;
  campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  f.detectChanges();
  await f.whenStable();
}

/** Deja que las peticiones y señales se asienten. */
export async function asentar<T>(f: ComponentFixture<T>): Promise<void> {
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
}
