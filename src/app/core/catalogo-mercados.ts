import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, expand, map, reduce } from 'rxjs';
import { AccionMercado, Mercado } from './modelos';

// Catálogo estático del mercado desde ms02 (S3-10, HU-16): bolsas con su estado
// y las acciones habilitadas por mercado. Los precios NO están aquí: los trae
// ms03 (separación por tasa de cambio). El JWT lo adjunta el interceptor de
// autorización; inf01 lo valida antes de llegar al servicio.

/** Respuesta de ms02 para GET /api/mercados (un ítem). */
interface MercadoApi {
  codigo: string;
  nombre: string;
  zonaHoraria: string;
  moneda: string;
  estado: 'abierto' | 'cerrado';
  apertura: string | null;
  cierre: string | null;
  proximaApertura: string | null;
  proximoCierre: string | null;
}

/** Respuesta de ms02 para GET /api/mercados/{codigo}/acciones (paginada por DRF). */
interface PaginaAcciones {
  count: number;
  next: string | null;
  previous: string | null;
  results: AccionApi[];
}

interface AccionApi {
  ticker: string;
  empresa: string;
  sector: string;
  codigoMercado: string;
  moneda: string;
  estado: 'habilitada' | 'deshabilitada';
  habilitada: boolean;
  actualizado: string;
}

/** Respuesta de ms02 para GET /api/mercados/{codigo}/calendario. */
interface CalendarioApi {
  codigo: string;
  zonaHoraria: string;
  feriados: EventoApi[];
  horariosEspeciales: EventoApi[];
  actualizado: string;
}

interface EventoApi {
  id: string;
  codigoMercado: string;
  fecha: string;
  nombre: string;
  tipo: 'feriado' | 'horario_especial';
  cerrado: boolean;
  apertura: string | null;
  cierre: string | null;
  actualizado: string;
}

/** Feriado u horario especial, listo para la tabla del calendario. */
export interface EventoCalendario {
  fecha: string;
  evento: string;
  /** 'comun.cerrado' (clave) o el horario especial, p. ej. "09:30 – 13:00 ET". */
  horario: string;
}

/** Códigos de sector de ms02 (S3-04) con nombre en i18n → sectorMs02. */
const SECTORES_CONOCIDOS = ['TECNOLOGIA', 'SALUD', 'FINANCIERO', 'ENERGIA', 'CONSUMO'];

/** Clave de traducción del sector, o el código si no se conoce. */
export function nombreSector(codigo: string): string {
  return SECTORES_CONOCIDOS.includes(codigo) ? `sectorMs02.${codigo}` : codigo;
}

@Injectable({ providedIn: 'root' })
export class CatalogoMercados {
  private readonly http = inject(HttpClient);

  /** GET /api/mercados: bolsas con su estado y horario. */
  mercados(): Observable<Mercado[]> {
    return this.http.get<MercadoApi[]>('/api/mercados').pipe(map((lista) => lista.map(aMercado)));
  }

  /** GET /api/mercados/{codigo}/calendario: feriados y horarios especiales. */
  calendario(codigo: string): Observable<EventoCalendario[]> {
    return this.http.get<CalendarioApi>(`/api/mercados/${codigo}/calendario`).pipe(
      map((api) => {
        const feriados = api.feriados.map((e) => aEvento(e, true));
        const especiales = api.horariosEspeciales.map((e) => aEvento(e, false));
        return [...feriados, ...especiales].sort((a, b) => a.fecha.localeCompare(b.fecha));
      }),
    );
  }

  /**
   * GET /api/mercados/{codigo}/acciones: acciones habilitadas del mercado. ms02
   * pagina la respuesta; aquí se recorren todas las páginas y se concatenan.
   */
  acciones(codigo: string): Observable<AccionMercado[]> {
    return this.http.get<PaginaAcciones>(`/api/mercados/${codigo}/acciones`).pipe(
      expand((pagina) => {
        const siguiente = rutaRelativa(pagina.next);
        return siguiente ? this.http.get<PaginaAcciones>(siguiente) : [];
      }),
      reduce((todas, pagina) => todas.concat(pagina.results), [] as AccionApi[]),
      map((resultados) => resultados.map(aAccion)),
    );
  }
}

function aEvento(api: EventoApi, cerrado: boolean): EventoCalendario {
  let horario = 'comun.cerrado';
  if (!cerrado && api.apertura && api.cierre) {
    horario = `${api.apertura.slice(0, 5)} – ${api.cierre.slice(0, 5)} ET`;
  }
  return { fecha: api.fecha, evento: api.nombre, horario };
}

function aMercado(api: MercadoApi): Mercado {
  return {
    codigo: api.codigo,
    nombre: api.nombre,
    zonaHoraria: api.zonaHoraria,
    // ms02 entrega HH:MM:SS; el modelo interno usa HH:MM.
    apertura: (api.apertura ?? '').slice(0, 5),
    cierre: (api.cierre ?? '').slice(0, 5),
    estado: api.estado,
  };
}

function aAccion(api: AccionApi): AccionMercado {
  return {
    ticker: api.ticker,
    empresa: api.empresa,
    sector: api.sector,
    sectorNombre: nombreSector(api.sector),
  };
}

/**
 * El `next` de DRF puede venir como URL absoluta (http://host/api/...) o
 * relativa. Se queda solo con la parte /api/... para que el proxy y el
 * interceptor la traten igual que las demás llamadas.
 */
function rutaRelativa(url: string | null): string | null {
  if (!url) {
    return null;
  }
  const indice = url.indexOf('/api/');
  return indice >= 0 ? url.slice(indice) : url;
}
