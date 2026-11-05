import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  EMPTY,
  catchError,
  expand,
  forkJoin,
  map,
  of,
  reduce,
  shareReplay,
  switchMap,
  throwError,
} from 'rxjs';
import { Accion } from './modelos';

interface MercadoMs02 {
  codigo: string;
}

interface PaginaMs02 {
  count: number;
  next: string | null;
  results: Accion[];
}

/**
 * Los intereses de ms01 usan los códigos de sector del registro (catalogos-registro.ts)
 * y ms02 los suyos. Mientras no se unifiquen, se traduce aquí. Pendiente en el backlog
 * global: FINANZAS (ms01) frente a FINANCIERO (ms02).
 */
const SECTOR_MS02: Readonly<Record<string, string>> = { FINANZAS: 'FINANCIERO' };

/** Código de sector de ms02 para un interés guardado en ms01. */
export function sectorMs02(interes: string): string {
  const codigo = interes.toUpperCase();
  return SECTOR_MS02[codigo] ?? codigo;
}

/**
 * Catálogo de acciones habilitadas de ms02: GET /api/mercados y, por mercado,
 * GET /api/mercados/{codigo}/acciones (paginado). Cambia poco, así que se pide una vez
 * por sesión; si falla, el siguiente intento vuelve a pedirlo.
 */
@Injectable({ providedIn: 'root' })
export class CatalogoAcciones {
  private readonly http = inject(HttpClient);
  private cache?: Observable<readonly Accion[]>;

  todas(): Observable<readonly Accion[]> {
    this.cache ??= this.http.get<MercadoMs02[]>('/api/mercados').pipe(
      switchMap((mercados) =>
        mercados.length === 0 ? of([]) : forkJoin(mercados.map((m) => this.delMercado(m.codigo))),
      ),
      map((listas) => listas.flat().filter((a) => a.habilitada)),
      catchError((error: unknown) => {
        this.cache = undefined;
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.cache;
  }

  /**
   * Todas las páginas de un mercado. Se pide ?page=N en vez de seguir `next`, porque
   * DRF arma `next` con la ruta interna del servicio (sin /api).
   */
  private delMercado(codigo: string): Observable<Accion[]> {
    const pagina = (n: number) =>
      this.http
        .get<PaginaMs02>(`/api/mercados/${encodeURIComponent(codigo)}/acciones`, {
          params: { page: n },
        })
        .pipe(map((p) => ({ n, p })));
    return pagina(1).pipe(
      expand(({ n, p }) => (p.next ? pagina(n + 1) : EMPTY)),
      reduce<{ p: PaginaMs02 }, Accion[]>((todas, { p }) => todas.concat(p.results), []),
    );
  }
}
