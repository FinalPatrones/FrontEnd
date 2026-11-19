import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SelectorFecha } from '../../compartido/formulario';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Pyg as PygDatos, PygApi } from '../../core/trading';

const DIA_MS = 86_400_000;

/** AAAA-MM-DD del día local. */
function dia(fecha: Date): string {
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * UI-INV-15 · Ganancias y pérdidas (HU-34 · RF-28): realizada por las ventas del periodo
 * y no realizada de las posiciones abiertas (ms06, GET /api/pyg).
 */
@Component({
  selector: 'aud-pyg',
  imports: [Dinero, FocoLuz, FormsModule, Revelar, RouterLink, SelectorFecha, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'pyg.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'pyg.subtitulo' | transloco }}</p>
      </div>
      <a class="boton" routerLink="/app/portafolio">{{ 'pyg.verPortafolio' | transloco }}</a>
    </div>

    <section class="tarjeta filtros" audRevelar>
      <div class="campo">
        <span class="etiqueta" id="pyg-desde">{{ 'pyg.desde' | transloco }}</span>
        <aud-fecha
          [valor]="desde()"
          (valorChange)="desde.set($event)"
          [max]="hasta() || null"
          [borrable]="false"
          descritoPor="pyg-desde"
        />
      </div>
      <div class="campo">
        <span class="etiqueta" id="pyg-hasta">{{ 'pyg.hasta' | transloco }}</span>
        <aud-fecha
          [valor]="hasta()"
          (valorChange)="hasta.set($event)"
          [min]="desde() || null"
          [borrable]="false"
          descritoPor="pyg-hasta"
        />
      </div>
      <button class="boton boton--primario" type="button" (click)="consultar()">
        {{ 'pyg.consultar' | transloco }}
      </button>
    </section>

    @if (error()) {
      <div class="aviso" role="alert">{{ 'pyg.error' | transloco }}</div>
    }
    @if (datos(); as d) {
      <div class="metricas" audRevelar>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'pyg.realizada' | transloco }}</span>
          <strong [class.positivo]="d.realizada > 0" [class.negativo]="d.realizada < 0">{{
            d.realizada | dinero
          }}</strong>
          <span class="texto-suave">{{ 'pyg.realizadaAyuda' | transloco }}</span>
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'pyg.noRealizada' | transloco }}</span>
          <strong [class.positivo]="d.noRealizada > 0" [class.negativo]="d.noRealizada < 0">{{
            d.noRealizada | dinero
          }}</strong>
          <span class="texto-suave">{{ 'pyg.noRealizadaAyuda' | transloco }}</span>
        </article>
        <article class="tarjeta metrica" audFocoLuz>
          <span class="etiqueta">{{ 'pyg.total' | transloco }}</span>
          <strong>{{ d.realizada + d.noRealizada | dinero }}</strong>
        </article>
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
      margin-bottom: 16px;
    }
    .filtros {
      display: flex;
      gap: 12px;
      align-items: flex-end;
      flex-wrap: wrap;
      margin-bottom: 20px;
    }
    .campo {
      min-width: 190px;
      display: grid;
      gap: 6px;
    }
    .metricas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .metrica {
      display: grid;
      gap: 6px;
    }
    .metrica strong {
      font-size: 1.4rem;
    }
    .positivo {
      color: var(--positivo);
    }
    .negativo {
      color: var(--negativo);
    }
  `,
})
export class Pyg {
  private readonly api = inject(PygApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly hasta = signal(dia(new Date()));
  protected readonly desde = signal(dia(new Date(Date.now() - 30 * DIA_MS)));
  protected readonly datos = signal<PygDatos | null>(null);
  protected readonly error = signal(false);

  constructor() {
    this.consultar();
  }

  /** [desde 00:00, hasta + 1 día) en la hora local del usuario. */
  protected consultar(): void {
    this.error.set(false);
    const desde = new Date(`${this.desde()}T00:00:00`).toISOString();
    const hasta = new Date(new Date(`${this.hasta()}T00:00:00`).getTime() + DIA_MS).toISOString();
    this.api
      .periodo(desde, hasta)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.datos.set(d),
        error: () => {
          this.datos.set(null);
          this.error.set(true);
        },
      });
  }
}
