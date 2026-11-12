import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { SECTORES } from '../../core/catalogos-registro';
import { nombreDe } from '../../core/cuenta';
import { DashboardJunta, ReportesApi, Trimestre, numero } from '../../core/reportes';

/** Una barra de un gráfico: etiqueta, valor y ancho relativo al mayor (0–100). */
export interface Barra {
  etiqueta: string;
  valor: number;
  pct: number;
}

/** Barras con el ancho proporcional al valor más alto (mínimo visible de 2 %). */
export function barras(items: { etiqueta: string; valor: number }[]): Barra[] {
  const max = Math.max(0, ...items.map((i) => i.valor));
  return items.map((i) => ({
    ...i,
    pct: max > 0 ? Math.max(2, Math.round((i.valor / max) * 100)) : 0,
  }));
}

/**
 * UI-JUN-01 · Dashboard ejecutivo de la junta (HU-55 · RF-21 · CU-09 · AUD-210). Solo el
 * rol junta llega aquí (guarda de la división `junta`) y ms10 responde 403 a los demás.
 * Muestra el último trimestre en tarjetas con su variación y, para los tres trimestres,
 * gráficos de barras simples (CSS, sin librerías) pensados para lectores no técnicos.
 */
@Component({
  selector: 'aud-dashboard-junta',
  imports: [Dinero, Fecha, FocoLuz, Revelar, TranslocoPipe],
  template: `
    <span class="etiqueta">UI-JUN-01</span>
    <h1>{{ 'junta.titulo' | transloco }}</h1>

    @if (denegado()) {
      <div class="aviso aviso--error" role="alert">{{ 'junta.denegado' | transloco }}</div>
    } @else if (error()) {
      <div class="aviso aviso--error" role="alert">{{ 'junta.error' | transloco }}</div>
    } @else if (datos(); as d) {
      <p class="texto-suave">
        @if (d.datosHasta) {
          {{ 'junta.datosHasta' | transloco }} {{ d.datosHasta | fecha: 'medium' }}.
        }
        @if (d.incluyeSembrados) {
          <span class="insignia">{{ 'junta.sembrados' | transloco }}</span>
        }
      </p>

      @if (ultimo(); as t) {
        <h2>{{ 'junta.ultimoTrimestre' | transloco }} · {{ t.trimestre }}</h2>
        <div class="metricas" audRevelar>
          <article class="tarjeta metrica" audFocoLuz>
            <span class="etiqueta">{{ 'junta.usuariosRegistrados' | transloco }}</span>
            <strong>{{ t.usuariosRegistrados }}</strong>
            <span class="texto-suave"
              >+{{ t.usuariosNuevos }} {{ 'junta.nuevos' | transloco }}</span
            >
          </article>
          <article class="tarjeta metrica" audFocoLuz>
            <span class="etiqueta">{{ 'junta.usuariosActivos' | transloco }}</span>
            <strong>{{ t.usuariosActivos }}</strong>
            @if (t.variacionActivosPct !== null) {
              <span [class]="clase(t.variacionActivosPct)">{{
                variacion(t.variacionActivosPct)
              }}</span>
            }
          </article>
          <article class="tarjeta metrica" audFocoLuz>
            <span class="etiqueta">{{ 'junta.volumen' | transloco }}</span>
            <strong>{{ n(t.volumen) | dinero }}</strong>
            @if (t.variacionVolumenPct !== null) {
              <span [class]="clase(t.variacionVolumenPct)">{{
                variacion(t.variacionVolumenPct)
              }}</span>
            }
          </article>
          <article class="tarjeta metrica" audFocoLuz>
            <span class="etiqueta">{{ 'junta.transacciones' | transloco }}</span>
            <strong>{{ t.transacciones }}</strong>
          </article>
          <article class="tarjeta metrica" audFocoLuz>
            <span class="etiqueta">{{ 'junta.ingresos' | transloco }}</span>
            <strong>{{ n(t.ingresos.total) | dinero }}</strong>
            <span class="texto-suave"
              >{{ 'junta.comisiones' | transloco }} {{ n(t.ingresos.comisiones) | dinero }} ·
              {{ 'junta.suscripciones' | transloco }}
              {{ n(t.ingresos.suscripciones) | dinero }}</span
            >
          </article>
          <article class="tarjeta metrica" audFocoLuz>
            <span class="etiqueta">{{ 'junta.tiposUsuario' | transloco }}</span>
            <strong>{{ t.tiposUsuario.premium }} / {{ t.tiposUsuario.basico }}</strong>
            <span class="texto-suave">{{ 'junta.premiumBasico' | transloco }}</span>
          </article>
        </div>
      }

      <div class="graficos">
        <section class="tarjeta" audRevelar>
          <h3>{{ 'junta.volumenPorTrimestre' | transloco }}</h3>
          <ul class="barras" [attr.aria-label]="'junta.volumenPorTrimestre' | transloco">
            @for (b of volumenTrimestres(); track b.etiqueta) {
              <li>
                <span class="nombre">{{ b.etiqueta }}</span>
                <span class="pista"><span class="barra" [style.width.%]="b.pct"></span></span>
                <span class="valor">{{ b.valor | dinero }}</span>
              </li>
            }
          </ul>
        </section>
        <section class="tarjeta" audRevelar>
          <h3>{{ 'junta.activosPorTrimestre' | transloco }}</h3>
          <ul class="barras" [attr.aria-label]="'junta.activosPorTrimestre' | transloco">
            @for (b of activosTrimestres(); track b.etiqueta) {
              <li>
                <span class="nombre">{{ b.etiqueta }}</span>
                <span class="pista"
                  ><span class="barra barra--info" [style.width.%]="b.pct"></span
                ></span>
                <span class="valor">{{ b.valor }}</span>
              </li>
            }
          </ul>
        </section>
        <section class="tarjeta" audRevelar>
          <h3>{{ 'junta.ingresosPorTrimestre' | transloco }}</h3>
          <ul class="barras" [attr.aria-label]="'junta.ingresosPorTrimestre' | transloco">
            @for (b of ingresosTrimestres(); track b.etiqueta) {
              <li>
                <span class="nombre">{{ b.etiqueta }}</span>
                <span class="pista"
                  ><span class="barra barra--aviso" [style.width.%]="b.pct"></span
                ></span>
                <span class="valor">{{ b.valor | dinero }}</span>
              </li>
            }
          </ul>
        </section>
        <section class="tarjeta" audRevelar>
          <h3>{{ 'junta.volumenPorMercado' | transloco }}</h3>
          @if (porMercado().length === 0) {
            <p class="texto-suave">{{ 'junta.sinDatos' | transloco }}</p>
          }
          <ul class="barras" [attr.aria-label]="'junta.volumenPorMercado' | transloco">
            @for (b of porMercado(); track b.etiqueta) {
              <li>
                <span class="nombre">{{ b.etiqueta }}</span>
                <span class="pista"><span class="barra" [style.width.%]="b.pct"></span></span>
                <span class="valor">{{ b.valor | dinero }}</span>
              </li>
            }
          </ul>
        </section>
        <section class="tarjeta" audRevelar>
          <h3>{{ 'junta.volumenPorSector' | transloco }}</h3>
          @if (porSector().length === 0) {
            <p class="texto-suave">{{ 'junta.sinDatos' | transloco }}</p>
          }
          <ul class="barras" [attr.aria-label]="'junta.volumenPorSector' | transloco">
            @for (b of porSector(); track b.etiqueta) {
              <li>
                <span class="nombre">{{ b.etiqueta | transloco }}</span>
                <span class="pista"
                  ><span class="barra barra--info" [style.width.%]="b.pct"></span
                ></span>
                <span class="valor">{{ b.valor | dinero }}</span>
              </li>
            }
          </ul>
        </section>
        <section class="tarjeta" audRevelar>
          <h3>{{ 'junta.interesesSector' | transloco }}</h3>
          @if (intereses().length === 0) {
            <p class="texto-suave">{{ 'junta.sinDatos' | transloco }}</p>
          }
          <ul class="barras" [attr.aria-label]="'junta.interesesSector' | transloco">
            @for (b of intereses(); track b.etiqueta) {
              <li>
                <span class="nombre">{{ b.etiqueta | transloco }}</span>
                <span class="pista"
                  ><span class="barra barra--aviso" [style.width.%]="b.pct"></span
                ></span>
                <span class="valor">{{ b.valor }}</span>
              </li>
            }
          </ul>
        </section>
      </div>
    } @else {
      <p class="texto-suave" role="status">{{ 'junta.cargando' | transloco }}</p>
    }
  `,
  styles: `
    h2 {
      margin: 16px 0 12px;
    }
    h3 {
      margin-bottom: 12px;
    }
    .insignia {
      display: inline-block;
      margin-left: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--aviso-fondo);
      color: var(--aviso);
      font-size: 0.85em;
    }
    .metricas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }
    .metrica {
      display: grid;
      gap: 6px;
    }
    .metrica strong {
      font-size: 1.4rem;
    }
    .sube {
      color: var(--positivo);
    }
    .baja {
      color: var(--negativo);
    }
    .graficos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 16px;
      margin-top: 20px;
    }
    .barras {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }
    .barras li {
      display: grid;
      grid-template-columns: minmax(80px, 30%) 1fr auto;
      gap: 10px;
      align-items: center;
    }
    .nombre {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .pista {
      height: 14px;
      background: var(--superficie-suave);
      border-radius: 7px;
      overflow: hidden;
    }
    .barra {
      display: block;
      height: 100%;
      background: var(--primario);
      border-radius: 7px;
    }
    .barra--info {
      background: var(--info);
    }
    .barra--aviso {
      background: var(--aviso);
    }
    .valor {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    @media (max-width: 480px) {
      .graficos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class DashboardJuntaPagina {
  private readonly api = inject(ReportesApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly datos = signal<DashboardJunta | null>(null);
  protected readonly error = signal(false);
  protected readonly denegado = signal(false);
  protected readonly n = numero;

  protected readonly ultimo = computed<Trimestre | null>(() => {
    const t = this.datos()?.trimestres ?? [];
    return t.length > 0 ? t[t.length - 1] : null;
  });
  protected readonly volumenTrimestres = computed(() =>
    barras(this.trimestres().map((t) => ({ etiqueta: t.trimestre, valor: numero(t.volumen) }))),
  );
  protected readonly activosTrimestres = computed(() =>
    barras(this.trimestres().map((t) => ({ etiqueta: t.trimestre, valor: t.usuariosActivos }))),
  );
  protected readonly ingresosTrimestres = computed(() =>
    barras(
      this.trimestres().map((t) => ({ etiqueta: t.trimestre, valor: numero(t.ingresos.total) })),
    ),
  );
  protected readonly porMercado = computed(() =>
    barras(
      (this.ultimo()?.porMercado ?? []).map((m) => ({
        etiqueta: m.mercado,
        valor: numero(m.volumen),
      })),
    ),
  );
  protected readonly porSector = computed(() =>
    barras(
      (this.ultimo()?.porSector ?? []).map((s) => ({
        etiqueta: nombreDe(SECTORES, s.sector),
        valor: numero(s.volumen),
      })),
    ),
  );
  protected readonly intereses = computed(() =>
    barras(
      (this.ultimo()?.intereses.sectores ?? []).map((s) => ({
        etiqueta: nombreDe(SECTORES, s.codigo),
        valor: s.usuarios,
      })),
    ),
  );

  constructor() {
    this.api
      .dashboard(3)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.datos.set(d),
        error: (e: unknown) => {
          if (e instanceof HttpErrorResponse && e.status === 403) {
            this.denegado.set(true);
          } else {
            this.error.set(true);
          }
        },
      });
  }

  private trimestres(): Trimestre[] {
    return this.datos()?.trimestres ?? [];
  }

  protected variacion(pct: number): string {
    const signo = pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : '';
    return `${signo}${pct.toFixed(1)} %`;
  }

  protected clase(pct: number): string {
    return pct > 0 ? 'sube' : pct < 0 ? 'baja' : 'texto-suave';
  }
}
