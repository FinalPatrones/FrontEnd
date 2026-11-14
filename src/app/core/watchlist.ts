import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Watchlist premium de ms07 (/api/watchlist, AUD-168). ms07 solo guarda qué tickers
 * sigue el usuario; el nombre de la empresa sale del catálogo de ms02 y el precio de
 * ms03. Con la política SoloPremium, un usuario no premium recibe 403
 * `premium_requerido` y la pantalla muestra el muro Premium. Los errores tienen el
 * mismo formato que las alertas (`errorAlertas`).
 */

export interface ItemWatchlist {
  ticker: string;
  agregadaEn: string;
}

export interface Watchlist {
  acciones: ItemWatchlist[];
  maximo: number;
}

@Injectable({ providedIn: 'root' })
export class WatchlistApi {
  private readonly http = inject(HttpClient);

  listar(): Observable<Watchlist> {
    return this.http.get<Watchlist>('/api/watchlist');
  }

  /** 201 si la agrega, 200 si ya estaba. */
  agregar(ticker: string): Observable<ItemWatchlist> {
    return this.http.post<ItemWatchlist>(`/api/watchlist/${encodeURIComponent(ticker)}`, null);
  }

  /** Idempotente: 204 aunque no estuviera. */
  quitar(ticker: string): Observable<void> {
    return this.http.delete<void>(`/api/watchlist/${encodeURIComponent(ticker)}`);
  }
}
