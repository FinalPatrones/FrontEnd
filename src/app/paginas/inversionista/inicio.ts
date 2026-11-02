import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CotizacionEnVivo } from '../../compartido/cotizacion-en-vivo';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Cotizaciones } from '../../core/cotizaciones';
import { Sesion } from '../../core/sesion';

// TODO(ms01): sectores de GET /api/usuarios/me/intereses; tickers de ms02.
const SECTORES = [
  { nombre: 'Tecnología', tickers: ['AAPL', 'MSFT', 'NVDA', 'GOOGL'] },
  { nombre: 'Finanzas', tickers: ['JPM', 'BAC', 'GS', 'V'] },
];

/** UI-INV-01 · Dashboard inicial según intereses (versión S3: cotizaciones por sector). */
@Component({
  selector: 'aud-inicio-inversionista',
  imports: [CotizacionEnVivo, FocoLuz, Revelar, RouterLink],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>Hola, {{ primerNombre() }}</h1>
        <p class="texto-suave">Tus sectores de interés: {{ nombresSectores }}</p>
      </div>
      <div class="acciones">
        <a class="boton" routerLink="/app/operar" [queryParams]="{ lado: 'venta' }">Vender</a>
        <a class="boton boton--primario" routerLink="/app/operar" [queryParams]="{ lado: 'compra' }"
          >Comprar</a
        >
      </div>
    </div>
    @if (cotizaciones.simuladas) {
      <div class="aviso">
        Precios simulados: se reemplazan por los de ms03 y /ws (ms13) al conectarlos.
      </div>
    }
    @for (s of sectores; track s.nombre) {
      <h2 audRevelar>{{ s.nombre }}</h2>
      <div class="cuadricula">
        @for (c of s.cotizaciones(); track c.ticker; let i = $index) {
          <a
            class="tarjeta"
            audFocoLuz
            audRevelar
            [style.--retraso]="i * 60 + 'ms'"
            [routerLink]="['/app/acciones', c.ticker]"
          >
            <aud-cotizacion-en-vivo [cotizacion]="c" />
          </a>
        }
      </div>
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
    .aviso {
      margin-top: 16px;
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

  protected readonly primerNombre = computed(
    () => this.sesion.usuario()?.nombre.split(' ')[0] ?? '',
  );
  protected readonly nombresSectores = SECTORES.map((s) => s.nombre).join(' y ');
  protected readonly sectores = SECTORES.map((s) => {
    const senales = s.tickers.map((t) => this.cotizaciones.de(t));
    return {
      nombre: s.nombre,
      cotizaciones: computed(() => senales.map((c) => c()).filter((c) => !!c)),
    };
  });
}
