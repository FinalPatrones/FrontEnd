import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { FocoLuz, Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { SECTORES } from '../../core/catalogos-registro';
import { nombreDe } from '../../core/cuenta';
import { DescargarPdfJunta } from './descargar-pdf';
import {
  DashboardJunta,
  GrupoJunta,
  InteresJunta,
  NIVELES_JUNTA,
  ReportesApi,
  Trimestre,
  guardarArchivo,
  nombreArchivo,
  numero,
} from '../../core/reportes';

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

/** Fuentes de ingreso en el gráfico apilado, con su clase de color. */
const FUENTES = [
  { clave: 'usuarios', clase: '' },
  { clave: 'conComisionista', clase: 'info' },
  { clave: 'suscripciones', clase: 'aviso' },
] as const;

/** Grupos de usuario de la tabla de transacciones por mercado, en orden de lectura. */
const GRUPOS: readonly GrupoJunta[] = [...NIVELES_JUNTA, 'CON_COMISIONISTA', 'SIN_COMISIONISTA'];

/**
 * UI-JUN-01 · Dashboard ejecutivo de la junta (HU-55 · RF-21 · CU-09 · AUD-210 · escenario
 * 9). Solo el rol junta llega aquí (guarda de la división `junta`) y ms10 responde 403 a los
 * demás. Muestra el último trimestre en tarjetas con su variación y, para los tres
 * trimestres, gráficos de barras simples (CSS, sin librerías) pensados para lectores no
 * técnicos: registrados frente a activos, volumen, ingresos por fuente, mercados y sectores
 * (usuarios, transacciones, volumen y comisiones), tipos de usuario con sus transacciones
 * por mercado e intereses de todos y de los nuevos. "Exportar CSV" descarga lo mismo.
 */
@Component({
  selector: 'aud-dashboard-junta',
  imports: [Dinero, Fecha, FocoLuz, Revelar, RouterLink, TranslocoPipe, DescargarPdfJunta],
  template: `
    <span class="etiqueta">UI-JUN-01</span>
    <div class="cabecera">
      <h1>{{ 'junta.titulo' | transloco }}</h1>
      @if (datos()) {
        <div class="acciones">
          <a class="boton" routerLink="/junta/reportes">{{ 'junta.exportaciones' | transloco }}</a>
          <button
            class="boton boton--primario"
            type="button"
            [disabled]="exportando()"
            (click)="exportar()"
          >
            {{ (exportando() ? 'junta.exportando' : 'junta.exportarCsv') | transloco }}
          </button>
          <aud-descargar-pdf-junta [datos]="datos()" />
        </div>
      }
    </div>
    @if (errorExportar()) {
      <div class="aviso aviso--error" role="alert">{{ 'junta.errorExportar' | transloco }}</div>
    }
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
            @if (t.ingresos.porFuente; as f) {
              <span class="texto-suave"
                >{{ 'junta.fuente.usuarios' | transloco }} {{ n(f.usuarios) | dinero }} ·
                {{ 'junta.fuente.conComisionista' | transloco }}
                {{ n(f.conComisionista) | dinero }} · {{ 'junta.fuente.suscripciones' | transloco }}
                {{ n(f.suscripciones) | dinero }}</span
              >
            } @else {
              <span class="texto-suave"
                >{{ 'junta.comisiones' | transloco }} {{ n(t.ingresos.comisiones) | dinero }} ·
                {{ 'junta.suscripciones' | transloco }}
                {{ n(t.ingresos.suscripciones) | dinero }}</span
              >
            }
          </article>
          <article class="tarjeta metrica" audFocoLuz>
            <span class="etiqueta">{{ 'junta.tiposUsuario' | transloco }}</span>
            <strong>{{ t.tiposUsuario.premium }} / {{ t.tiposUsuario.basico }}</strong>
            <span class="texto-suave">{{ 'junta.premiumBasico' | transloco }}</span>
          </article>
          @if (t.tiposUsuario.conComisionista !== undefined) {
            <article class="tarjeta metrica" audFocoLuz>
              <span class="etiqueta">{{ 'junta.conComisionista' | transloco }}</span>
              <strong>{{ t.tiposUsuario.conComisionista }}</strong>
              <span class="texto-suave">{{ 'junta.conComisionistaAyuda' | transloco }}</span>
            </article>
          }
        </div>
      }
      <div class="graficos">
        <section class="tarjeta" audRevelar>
          <h3>{{ 'junta.registradosActivos' | transloco }}</h3>
          <ul class="leyenda" aria-hidden="true">
            <li><span class="muestra"></span>{{ 'junta.usuariosRegistrados' | transloco }}</li>
            <li>
              <span class="muestra muestra--info"></span>{{ 'junta.usuariosActivos' | transloco }}
            </li>
          </ul>
          <ul class="barras" [attr.aria-label]="'junta.registradosActivos' | transloco">
            @for (b of registradosActivos(); track b.etiqueta) {
              <li>
                <span class="nombre">{{ b.etiqueta }}</span>
                <span class="doble">
                  <span class="pista"
                    ><span class="barra" [style.width.%]="b.pctRegistrados"></span
                  ></span>
                  <span class="pista"
                    ><span class="barra barra--info" [style.width.%]="b.pctActivos"></span
                  ></span>
                </span>
                <span class="valor">{{ b.registrados }} / {{ b.activos }}</span>
              </li>
            }
          </ul>
        </section>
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
          <h3>{{ 'junta.ingresosPorFuente' | transloco }}</h3>
          @if (conFuentes()) {
            <ul class="leyenda" aria-hidden="true">
              @for (f of fuentes; track f.clave) {
                <li>
                  <span
                    class="muestra"
                    [class]="f.clase ? 'muestra muestra--' + f.clase : 'muestra'"
                  ></span
                  >{{ 'junta.fuente.' + f.clave | transloco }}
                </li>
              }
            </ul>
          }
          <ul class="barras" [attr.aria-label]="'junta.ingresosPorFuente' | transloco">
            @for (b of ingresosTrimestres(); track b.etiqueta) {
              <li>
                <span class="nombre">{{ b.etiqueta }}</span>
                <span class="apilada" [style.width.%]="b.pct">
                  @for (tr of b.tramos; track tr.clave) {
                    <span
                      class="tramo"
                      [class]="tr.clase ? 'tramo tramo--' + tr.clase : 'tramo'"
                      [style.width.%]="tr.pct"
                      [title]="
                        ('junta.fuente.' + tr.clave | transloco) + ': ' + (tr.valor | dinero)
                      "
                    ></span>
                  }
                </span>
                <span class="valor">{{ b.valor | dinero }}</span>
              </li>
            }
          </ul>
          @if (ultimo()?.ingresos?.porFuente; as f) {
            <p class="texto-suave nota">
              {{
                'junta.pagadoComisionistas'
                  | transloco: { monto: (n(f.pagadoComisionistas) | dinero) }
              }}
            </p>
          }
        </section>
        <section class="tarjeta" audRevelar>
          <h3>{{ 'junta.comisionesPorMercado' | transloco }}</h3>
          @if (comisionesMercado().length === 0) {
            <p class="texto-suave">{{ 'junta.sinDatos' | transloco }}</p>
          }
          <ul class="barras" [attr.aria-label]="'junta.comisionesPorMercado' | transloco">
            @for (b of comisionesMercado(); track b.etiqueta) {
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

        @if (ultimo(); as t) {
          <section class="tarjeta ancho" audRevelar>
            <h3>{{ 'junta.tendencias' | transloco: { trimestre: t.trimestre } }}</h3>
            <div class="tabla-contenedor">
              <table class="tabla-junta">
                <thead>
                  <tr>
                    <th scope="col">{{ 'junta.mercado' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.usuarios' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.transacciones' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.volumen' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.comisiones' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (m of t.porMercado; track m.mercado) {
                    <tr>
                      <td>{{ m.mercado }}</td>
                      <td class="num">{{ m.usuarios ?? '—' }}</td>
                      <td class="num">{{ m.transacciones }}</td>
                      <td class="num">{{ n(m.volumen) | dinero }}</td>
                      <td class="num">{{ n(m.comisiones) | dinero }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="5" class="texto-suave">{{ 'junta.sinDatos' | transloco }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <table class="tabla-junta">
                <thead>
                  <tr>
                    <th scope="col">{{ 'junta.sector' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.usuarios' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.transacciones' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.volumen' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of t.porSector; track s.sector) {
                    <tr>
                      <td>{{ sector(s.sector) | transloco }}</td>
                      <td class="num">{{ s.usuarios ?? '—' }}</td>
                      <td class="num">{{ s.transacciones }}</td>
                      <td class="num">{{ n(s.volumen) | dinero }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="4" class="texto-suave">{{ 'junta.sinDatos' | transloco }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>

          @if (t.tiposUsuario.porNivel; as niveles) {
            <section class="tarjeta" audRevelar>
              <h3>{{ 'junta.porNivel' | transloco }}</h3>
              <ul class="barras" [attr.aria-label]="'junta.porNivel' | transloco">
                @for (b of porNivel(); track b.etiqueta) {
                  <li>
                    <span class="nombre">{{ 'junta.grupo.' + b.etiqueta | transloco }}</span>
                    <span class="pista"
                      ><span class="barra barra--info" [style.width.%]="b.pct"></span
                    ></span>
                    <span class="valor">{{ b.valor }}</span>
                  </li>
                }
              </ul>
              @if (niveles.SIN_DATO > 0) {
                <p class="texto-suave nota">{{ 'junta.sinNivelAyuda' | transloco }}</p>
              }
            </section>
          }

          @if (grupos().filas.length > 0) {
            <section class="tarjeta ancho" audRevelar>
              <h3>{{ 'junta.transaccionesPorGrupo' | transloco }}</h3>
              <div class="tabla-contenedor">
                <table class="tabla-junta">
                  <thead>
                    <tr>
                      <th scope="col">{{ 'junta.grupoUsuarios' | transloco }}</th>
                      @for (m of grupos().mercados; track m) {
                        <th scope="col" class="num">{{ m }}</th>
                      }
                      <th scope="col" class="num">{{ 'junta.total' | transloco }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (f of grupos().filas; track f.grupo) {
                      <tr>
                        <th scope="row">{{ 'junta.grupo.' + f.grupo | transloco }}</th>
                        @for (v of f.valores; track $index) {
                          <td class="num">{{ v }}</td>
                        }
                        <td class="num">
                          <strong>{{ f.total }}</strong>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          }

          <section class="tarjeta ancho" audRevelar>
            <h3>{{ 'junta.interesesTitulo' | transloco }}</h3>
            <div class="tabla-contenedor">
              <table class="tabla-junta">
                <thead>
                  <tr>
                    <th scope="col">{{ 'junta.interes' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.usuariosInteresados' | transloco }}</th>
                    <th scope="col" class="num">{{ 'junta.nuevosDelTrimestre' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (i of interesesTabla(); track i.clave) {
                    <tr>
                      <td>
                        <span class="texto-suave">{{ i.tipo | transloco }} ·</span>
                        {{ i.nombre | transloco }}
                      </td>
                      <td class="num">{{ i.usuarios }}</td>
                      <td class="num">{{ i.nuevos ?? '—' }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="3" class="texto-suave">{{ 'junta.sinDatos' | transloco }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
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
    .cabecera {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    .acciones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .ancho {
      grid-column: 1 / -1;
    }
    .leyenda {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      margin: 0 0 10px;
      padding: 0;
      list-style: none;
      font-size: 0.8rem;
    }
    .leyenda li {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .muestra {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 3px;
      background: var(--primario);
    }
    .muestra--info,
    .tramo--info {
      background: var(--info);
    }
    .muestra--aviso,
    .tramo--aviso {
      background: var(--aviso);
    }
    .apilada {
      display: flex;
      height: 14px;
      background: var(--superficie-suave);
      border-radius: 7px;
      overflow: hidden;
    }
    .tramo {
      display: block;
      height: 100%;
      background: var(--primario);
    }
    .doble {
      display: grid;
      gap: 3px;
    }
    .doble .pista {
      height: 8px;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla-junta {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }
    .tabla-junta th,
    .tabla-junta td {
      padding: 8px 10px;
      border-bottom: 1px solid var(--border-default);
      text-align: left;
      white-space: nowrap;
    }
    .tabla-junta th {
      color: var(--texto-suave);
      font-size: 0.75rem;
      text-transform: uppercase;
    }
    .tabla-junta .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .nota {
      margin: 8px 0 0;
      font-size: 0.78rem;
    }
  `,
})
export class DashboardJuntaPagina {
  private readonly api = inject(ReportesApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly datos = signal<DashboardJunta | null>(null);
  protected readonly error = signal(false);
  protected readonly denegado = signal(false);
  protected readonly exportando = signal(false);
  protected readonly errorExportar = signal(false);
  protected readonly n = numero;
  protected readonly fuentes = FUENTES;

  protected readonly ultimo = computed<Trimestre | null>(() => {
    const t = this.datos()?.trimestres ?? [];
    return t.length > 0 ? t[t.length - 1] : null;
  });
  protected readonly volumenTrimestres = computed(() =>
    barras(this.trimestres().map((t) => ({ etiqueta: t.trimestre, valor: numero(t.volumen) }))),
  );
  /** Registrados frente a activos, con la misma escala para comparar. */
  protected readonly registradosActivos = computed(() => {
    const filas = this.trimestres();
    const max = Math.max(
      0,
      ...filas.map((t) => Math.max(t.usuariosRegistrados, t.usuariosActivos)),
    );
    const pct = (v: number) => (max > 0 ? Math.max(v > 0 ? 2 : 0, Math.round((v / max) * 100)) : 0);
    return filas.map((t) => ({
      etiqueta: t.trimestre,
      registrados: t.usuariosRegistrados,
      activos: t.usuariosActivos,
      pctRegistrados: pct(t.usuariosRegistrados),
      pctActivos: pct(t.usuariosActivos),
    }));
  });
  protected readonly conFuentes = computed(() =>
    this.trimestres().some((t) => !!t.ingresos.porFuente),
  );
  /** Ingresos por trimestre, apilados por fuente si ms10 la informa. */
  protected readonly ingresosTrimestres = computed(() =>
    barras(
      this.trimestres().map((t) => ({ etiqueta: t.trimestre, valor: numero(t.ingresos.total) })),
    ).map((b, i) => {
      const t = this.trimestres()[i];
      const f = t.ingresos.porFuente;
      const tramos = f
        ? FUENTES.map((x) => ({ ...x, valor: numero(f[x.clave]) }))
        : [{ clave: 'total', clase: '', valor: b.valor }];
      return {
        ...b,
        tramos: tramos.map((tr) => ({
          ...tr,
          pct: b.valor > 0 ? (tr.valor / b.valor) * 100 : 0,
        })),
      };
    }),
  );
  protected readonly comisionesMercado = computed(() =>
    barras(
      (this.ultimo()?.porMercado ?? []).map((m) => ({
        etiqueta: m.mercado,
        valor: numero(m.comisiones),
      })),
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
  protected readonly porNivel = computed(() => {
    const niveles = this.ultimo()?.tiposUsuario.porNivel;
    return niveles
      ? barras(NIVELES_JUNTA.map((n) => ({ etiqueta: n, valor: niveles[n] ?? 0 })))
      : [];
  });
  /** Tabla grupo × mercado con las transacciones del último trimestre. */
  protected readonly grupos = computed(() => {
    const lista = this.ultimo()?.tiposUsuario.transaccionesPorGrupo ?? [];
    const mercados = [...new Set(lista.map((g) => g.mercado))].sort((a, b) => a.localeCompare(b));
    const filas = GRUPOS.filter((g) => lista.some((x) => x.grupo === g)).map((grupo) => {
      const valores = mercados.map(
        (m) => lista.find((x) => x.grupo === grupo && x.mercado === m)?.transacciones ?? 0,
      );
      return { grupo, valores, total: valores.reduce((a, b) => a + b, 0) };
    });
    return { mercados, filas };
  });
  /** Intereses de mercado y sector con cuántos usuarios nuevos del trimestre los eligieron. */
  protected readonly interesesTabla = computed(() => {
    const t = this.ultimo();
    if (!t) {
      return [];
    }
    const nuevos = t.nuevosPorInteres;
    const fila = (tipo: 'mercados' | 'sectores', i: InteresJunta) => ({
      clave: `${tipo}:${i.codigo}`,
      tipo: tipo === 'mercados' ? 'junta.mercado' : 'junta.sector',
      nombre: tipo === 'mercados' ? i.codigo : nombreDe(SECTORES, i.codigo),
      usuarios: i.usuarios,
      nuevos: nuevos ? (nuevos[tipo].find((x) => x.codigo === i.codigo)?.usuarios ?? 0) : null,
    });
    return [
      ...t.intereses.mercados.map((i) => fila('mercados', i)),
      ...t.intereses.sectores.map((i) => fila('sectores', i)),
    ];
  });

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

  protected sector(codigo: string): string {
    return nombreDe(SECTORES, codigo);
  }

  protected exportar(): void {
    this.exportando.set(true);
    this.errorExportar.set(false);
    this.api
      .dashboardCsv(3)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.exportando.set(false);
          guardarArchivo(
            r.body ?? new Blob(),
            nombreArchivo(r.headers.get('Content-Disposition'), 'dashboard-junta.csv'),
          );
        },
        error: () => {
          this.exportando.set(false);
          this.errorExportar.set(true);
        },
      });
  }

  protected variacion(pct: number): string {
    const signo = pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : '';
    return `${signo}${pct.toFixed(1)} %`;
  }

  protected clase(pct: number): string {
    return pct > 0 ? 'sube' : pct < 0 ? 'baja' : 'texto-suave';
  }
}
