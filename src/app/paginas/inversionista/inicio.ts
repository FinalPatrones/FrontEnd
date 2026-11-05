import { TranslocoPipe } from '@jsverse/transloco';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { CotizacionEnVivo } from '../../compartido/cotizacion-en-vivo';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Lista } from '../../compartido/formato';
import { CatalogoAcciones, sectorMs02 } from '../../core/catalogo-acciones';
import { SECTORES as SECTORES_REGISTRO } from '../../core/catalogos-registro';
import { Cotizaciones } from '../../core/cotizaciones';
import { Cuenta } from '../../core/cuenta';
import { Accion } from '../../core/modelos';
import { Sesion } from '../../core/sesion';

/** Acciones por sector en el dashboard. */
const POR_SECTOR = 6;
/** Sin intereses guardados en ms01 se muestran estos (códigos de ms02). */
const SECTORES_POR_DEFECTO = ['TECNOLOGIA', 'FINANCIERO'];
/** Si ms02 no responde: la lista fija de antes, para que el dashboard siga teniendo precios. */
const RESPALDO: readonly Accion[] = [
  ['AAPL', 'TECNOLOGIA'],
  ['MSFT', 'TECNOLOGIA'],
  ['NVDA', 'TECNOLOGIA'],
  ['GOOGL', 'TECNOLOGIA'],
  ['JPM', 'FINANCIERO'],
  ['BAC', 'FINANCIERO'],
  ['GS', 'FINANCIERO'],
  ['V', 'FINANCIERO'],
].map(([ticker, sector]) => ({ ticker, empresa: '', sector, codigoMercado: '', habilitada: true }));

/** Nombre de un sector de ms02 a partir del catálogo del registro (FINANCIERO → Finanzas). */
const NOMBRE_SECTOR: Readonly<Record<string, string>> = Object.fromEntries(
  SECTORES_REGISTRO.map((s) => [sectorMs02(s.codigo), s.nombre]),
);

interface SectorTablero {
  codigo: string;
  nombre: string;
  acciones: Accion[];
}

/**
 * UI-INV-01 · Dashboard según intereses: sectores de interés (ms01), acciones del
 * catálogo (ms02) y cotizaciones (ms03, cada 15 s).
 */
@Component({
  selector: 'aud-inicio-inversionista',
  imports: [TranslocoPipe, CotizacionEnVivo, FocoLuz, Lista, Revelar, RouterLink],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'inicio.hola' | transloco: { nombre: primerNombre() } }}</h1>
        @if (sectores().length > 0) {
          <p class="texto-suave">
            {{ (conIntereses() ? 'inicio.tusSectores' : 'inicio.destacados') | transloco }}:
            {{ nombresSectores() | lista }}
            @if (!conIntereses()) {
              · <a routerLink="/app/perfil">{{ 'inicio.eligeTuyos' | transloco }}</a>
            }
          </p>
        }
      </div>
      <div class="acciones">
        <a class="boton" routerLink="/app/operar" [queryParams]="{ lado: 'venta' }">{{
          'inicio.vender' | transloco
        }}</a>
        <a
          class="boton boton--primario"
          routerLink="/app/operar"
          [queryParams]="{ lado: 'compra' }"
          >{{ 'inicio.comprar' | transloco }}</a
        >
      </div>
    </div>

    @switch (cotizaciones.estado()) {
      @case ('proveedor-caido') {
        <div class="aviso" role="status">
          {{ 'inicio.proveedorCaido' | transloco }}
        </div>
      }
      @case ('error') {
        <div class="aviso" role="status">
          {{ 'inicio.errorCotizaciones' | transloco }}
        </div>
      }
    }
    @if (catalogoCaido()) {
      <div class="aviso" role="status">
        {{ 'inicio.catalogoCaido' | transloco }}
      </div>
    }

    @if (cargando()) {
      <p class="texto-suave cargando" role="status">{{ 'inicio.cargando' | transloco }}</p>
    }
    @for (s of sectores(); track s.codigo) {
      <h2 audRevelar>{{ s.nombre | transloco }}</h2>
      <div class="cuadricula">
        @for (a of s.acciones; track a.ticker; let i = $index) {
          @let c = cotizacion(a.ticker)();
          <a
            class="tarjeta"
            audFocoLuz
            audRevelar
            [style.--retraso]="i * 60 + 'ms'"
            [routerLink]="['/app/acciones', a.ticker]"
          >
            @if (c) {
              <aud-cotizacion-en-vivo [cotizacion]="c" />
            } @else {
              <strong>{{ a.ticker }}</strong>
              <div class="texto-suave">{{ a.empresa }}</div>
              <p class="texto-suave sin-dato">
                {{
                  (noEncontrado(a.ticker) ? 'inicio.sinCotizacion' : 'inicio.cargandoPrecio')
                    | transloco
                }}
              </p>
            }
          </a>
        }
      </div>
    }

    @if (fuenteIex()) {
      <p class="texto-suave nota">
        {{ 'inicio.iex' | transloco }}
      </p>
    }
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }
    .acciones {
      display: flex;
      gap: 8px;
    }
    h2 {
      margin: 24px 0 12px;
    }
    .aviso,
    .cargando {
      margin-top: 16px;
    }
    .sin-dato {
      margin: 10px 0 0;
      font-size: 0.85rem;
    }
    .nota {
      margin-top: 24px;
      font-size: 0.8rem;
    }
    a.tarjeta {
      text-decoration: none;
      transition:
        border-color 180ms ease,
        box-shadow 180ms ease,
        transform 180ms ease;
    }
    a.tarjeta:hover {
      border-color: var(--border-active);
      box-shadow: 0 22px 45px rgb(0 0 0 / 30%);
      transform: translateY(-3px);
    }
  `,
})
export class InicioInversionista {
  protected readonly cotizaciones = inject(Cotizaciones);
  private readonly sesion = inject(Sesion);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly cargando = signal(true);
  protected readonly catalogoCaido = signal(false);
  protected readonly conIntereses = signal(false);
  protected readonly sectores = signal<SectorTablero[]>([]);

  protected readonly primerNombre = computed(
    () => this.sesion.usuario()?.nombre.split(' ')[0] ?? '',
  );
  /** Claves de los nombres de los sectores (se muestran con `| lista`). */
  protected readonly nombresSectores = computed(() => this.sectores().map((s) => s.nombre));
  protected readonly fuenteIex = computed(() =>
    this.sectores().some((s) =>
      s.acciones.some((a) => this.cotizacion(a.ticker)()?.fuente.includes('iex')),
    ),
  );

  private readonly senales = new Map<string, ReturnType<Cotizaciones['de']>>();

  constructor() {
    const intereses = inject(Cuenta)
      .intereses()
      .pipe(
        map((i) => i.interesesSector.map(sectorMs02)),
        catchError(() => of([] as string[])),
      );
    const catalogo = inject(CatalogoAcciones)
      .todas()
      .pipe(
        map((acciones) => ({ acciones, caido: false })),
        catchError(() => of({ acciones: RESPALDO, caido: true })),
      );
    forkJoin({ intereses, catalogo })
      .pipe(takeUntilDestroyed())
      .subscribe(({ intereses: elegidos, catalogo: { acciones, caido } }) =>
        this.armar(elegidos, acciones, caido),
      );
  }

  protected cotizacion(ticker: string) {
    let s = this.senales.get(ticker);
    if (!s) {
      s = this.cotizaciones.de(ticker);
      this.senales.set(ticker, s);
    }
    return s;
  }

  protected noEncontrado(ticker: string): boolean {
    return this.cotizaciones.noEncontrados().includes(ticker);
  }

  private armar(elegidos: string[], acciones: readonly Accion[], caido: boolean): void {
    const conDatos = elegidos.filter((codigo) => acciones.some((a) => a.sector === codigo));
    const codigos = conDatos.length > 0 ? conDatos : SECTORES_POR_DEFECTO;
    const sectores = [...new Set(codigos)]
      .map((codigo) => ({
        codigo,
        nombre: NOMBRE_SECTOR[codigo] ?? codigo,
        acciones: acciones.filter((a) => a.sector === codigo).slice(0, POR_SECTOR),
      }))
      .filter((s) => s.acciones.length > 0);

    this.conIntereses.set(conDatos.length > 0);
    this.catalogoCaido.set(caido);
    this.sectores.set(sectores);
    this.cargando.set(false);

    const visibles = sectores.flatMap((s) => s.acciones);
    this.cotizaciones.nombrar(
      Object.fromEntries(visibles.filter((a) => a.empresa).map((a) => [a.ticker, a.empresa])),
    );
    this.cotizaciones.seguir(
      visibles.map((a) => a.ticker),
      this.destroyRef,
    );
  }
}
