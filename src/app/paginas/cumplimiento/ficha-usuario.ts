import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Dinero } from '../../compartido/dinero';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { FORMULARIO } from '../../compartido/formulario';
import { InsigniaEstadoOrden } from '../../compartido/insignia-estado-orden';
import { CasosFraudeApi } from '../../core/casos-fraude';
import { CumplimientoApi, HORAS_RESTRICCION, errorDeCumplimiento } from '../../core/cumplimiento';
import { EstadoOrden } from '../../core/modelos';
import {
  ActividadUsuario,
  ClaveMetrica,
  METRICAS,
  ReportesAuditoriaApi,
} from '../../core/reportes-auditoria';

/** Ventanas que el oficial puede elegir (días). */
export const VENTANAS = [7, 30, 90] as const;
/** Desde cuántas veces el promedio una métrica se resalta. */
const UMBRAL_RESALTE = 2;
const MOTIVO_MINIMO = 5;

type Accion = 'restringir' | 'levantar' | 'investigar' | null;

/**
 * UI-OFC-03 · Ficha del usuario investigado (HU-51, HU-53, RF-20, RF-33, RF-48, CU-06,
 * CU-21). Estado (activo o restringido), actividad de los últimos N días frente al promedio
 * de los usuarios activos de la plataforma, órdenes con su último estado (las abiertas
 * resaltadas), anomalías y acciones: restringir manualmente, levantar la restricción y abrir
 * una investigación (caso de fraude). El único dato personal visible es la cédula (S7-06).
 */
@Component({
  selector: 'aud-ficha-usuario',
  imports: [Dinero, Fecha, InsigniaEstadoOrden, Revelar, RouterLink, TranslocoPipe, ...FORMULARIO],
  template: `
    <a class="volver" routerLink="/cumplimiento/busqueda">← {{ 'ficha.volver' | transloco }}</a>
    <div class="encabezado" audRevelar>
      <div>
        <span class="etiqueta">UI-OFC-03</span>
        <h1>{{ 'ficha.titulo' | transloco }}</h1>
        <p class="hash texto-suave">{{ id() }}</p>
        @if (datos()?.numeroDocumento; as cedula) {
          <p>
            {{ 'ficha.cedula' | transloco }}: <strong>{{ cedula }}</strong>
          </p>
        }
      </div>
      @if (datos(); as d) {
        <div class="estado">
          @if (d.restriccion?.vigente) {
            <span class="pastilla pastilla--negativo">{{ 'ficha.restringido' | transloco }}</span>
          } @else {
            <span class="pastilla pastilla--positivo">{{ 'ficha.activo' | transloco }}</span>
          }
          @if (d.casoFraude; as caso) {
            <a
              [routerLink]="['/cumplimiento/casos-fraude', caso.id]"
              class="pastilla pastilla--aviso"
            >
              {{ 'ficha.caso' | transloco: { numero: caso.numero, estado: caso.estado } }}
            </a>
          }
        </div>
      }
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    }
    @if (exito(); as x) {
      <div class="aviso aviso--exito" role="status">{{ x | transloco }}</div>
    }

    <div class="ventanas" role="group" [attr.aria-label]="'ficha.ventana' | transloco">
      @for (v of ventanas; track v) {
        <button
          type="button"
          class="boton"
          [class.boton--primario]="dias() === v"
          [attr.aria-pressed]="dias() === v"
          (click)="cambiarDias(v)"
        >
          {{ 'ficha.dias' | transloco: { n: v } }}
        </button>
      }
      <a
        class="boton boton--texto"
        routerLink="/cumplimiento/busqueda"
        [queryParams]="{ usuario: id() }"
      >
        {{ 'anomalias.verEventos' | transloco }} →
      </a>
    </div>

    @if (datos(); as d) {
      @if (d.restriccion?.vigente) {
        <div class="aviso aviso--info">
          {{ 'ficha.restriccionDesde' | transloco: { motivo: d.restriccion!.motivo } }}
          {{ d.restriccion!.restringidaEn | fecha: 'medium' }}
          @if (d.restriccion!.venceEn) {
            · {{ 'ficha.vence' | transloco }} {{ d.restriccion!.venceEn | fecha: 'medium' }}
            @if (d.restriccion!.vencida) {
              ({{ 'ficha.vencida' | transloco }})
            }
          }
        </div>
      }

      <section class="tarjeta" audRevelar>
        <h2>{{ 'ficha.comparacion' | transloco: { n: d.periodo.dias } }}</h2>
        <p class="texto-suave pequeno">
          {{ 'ficha.promedioDe' | transloco: { n: d.usuariosActivos } }}
        </p>
        <div class="tabla-contenedor">
          <table class="tabla">
            <thead>
              <tr>
                <th>{{ 'ficha.metrica' | transloco }}</th>
                <th class="num">{{ 'ficha.usuario' | transloco }}</th>
                <th class="num">{{ 'ficha.promedio' | transloco }}</th>
                <th class="num">{{ 'ficha.veces' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (m of metricas; track m) {
                <tr [class.resaltada]="resaltar(d.factores[m])" [attr.data-metrica]="m">
                  <td>{{ 'metricas.' + m | transloco }}</td>
                  @if (esMonto(m)) {
                    <td class="num">{{ numero(d.usuario[m]) | dinero }}</td>
                    <td class="num">{{ numero(d.promedioPlataforma[m]) | dinero }}</td>
                  } @else {
                    <td class="num">{{ d.usuario[m] }}</td>
                    <td class="num">{{ d.promedioPlataforma[m] }}</td>
                  }
                  <td class="num">
                    {{ d.factores[m] === null ? '—' : d.factores[m] + '×' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'ficha.porDia' | transloco }}</h2>
        <div class="barras" role="list">
          @for (s of d.serie; track s.dia) {
            <div
              class="barra"
              role="listitem"
              [attr.aria-label]="s.dia + ': ' + s.ordenes"
              [title]="
                'ficha.barra'
                  | transloco: { dia: s.dia, n: s.ordenes, prom: s.promedioOrdenesPlataforma }
              "
            >
              <span class="columna" [style.height.%]="altura(s.ordenes)"></span>
              <span
                class="promedio"
                [style.bottom.%]="altura(numero(s.promedioOrdenesPlataforma))"
              ></span>
            </div>
          }
        </div>
        <p class="texto-suave pequeno leyenda">
          <span class="muestra columna-muestra"></span> {{ 'ficha.leyendaUsuario' | transloco }}
          <span class="muestra promedio-muestra"></span> {{ 'ficha.leyendaPromedio' | transloco }}
        </p>
        @if (d.tickers.length > 0) {
          <p class="tickers">
            {{ 'ficha.tickers' | transloco }}:
            @for (t of d.tickers; track t.ticker) {
              <span class="pastilla pastilla--neutro">{{ t.ticker }} · {{ t.operaciones }}</span>
            }
          </p>
        }
      </section>

      <section class="tarjeta" audRevelar>
        <h2>
          {{ 'ficha.ordenes' | transloco }}
          @if (d.ordenesAbiertas) {
            <span class="pastilla pastilla--aviso">
              {{ 'ficha.abiertas' | transloco: { n: d.ordenesAbiertas } }}
            </span>
          }
        </h2>
        @if (d.trazaParcial) {
          <div class="aviso aviso--info">{{ 'ficha.trazaParcial' | transloco }}</div>
        } @else {
          <div class="tabla-contenedor">
            <table class="tabla">
              <thead>
                <tr>
                  <th>{{ 'ficha.orden' | transloco }}</th>
                  <th>{{ 'ficha.activoTicker' | transloco }}</th>
                  <th>{{ 'ficha.estado' | transloco }}</th>
                  <th>{{ 'ficha.actualizada' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (o of d.ordenes ?? []; track o.ordenId) {
                  <tr [class.resaltada]="o.abierta">
                    <td>
                      <a class="hash" [routerLink]="['/cumplimiento/ordenes', o.ordenId]">{{
                        o.ordenId.slice(0, 8)
                      }}</a>
                    </td>
                    <td>{{ o.ticker ?? '—' }}</td>
                    <td>
                      @if (o.estado) {
                        <aud-insignia-estado-orden [estado]="estadoOrden(o.estado)" />
                      } @else {
                        {{ o.ultimoEvento }}
                      }
                    </td>
                    <td>{{ o.actualizadaEn | fecha: 'short' }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="4" class="texto-suave">{{ 'ficha.sinOrdenes' | transloco }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <section class="tarjeta" audRevelar>
        <h2>{{ 'ficha.anomalias' | transloco: { n: d.anomalias.total } }}</h2>
        @for (a of d.anomalias.recientes; track a.id) {
          <div class="anomalia">
            <span class="pastilla" [class.pastilla--negativo]="a.estado === 'CONFIRMADA'">{{
              a.estado
            }}</span>
            <strong>{{ a.nombreRegla }}</strong>
            <span class="texto-suave">{{ a.detectadaEn | fecha: 'short' }}</span>
            <p class="pequeno">{{ a.explicacion }}</p>
          </div>
        } @empty {
          <p class="texto-suave">{{ 'ficha.sinAnomalias' | transloco }}</p>
        }
        @if (d.anomalias.total > 0) {
          <a routerLink="/cumplimiento/alertas"> {{ 'ficha.verAlertas' | transloco }} → </a>
        }
      </section>

      <section class="tarjeta acciones" audRevelar>
        <h2>{{ 'ficha.acciones' | transloco }}</h2>
        <div class="botones">
          @if (d.restriccion?.vigente) {
            <button class="boton" type="button" (click)="elegir('levantar')">
              {{ 'ficha.levantar' | transloco }}
            </button>
          } @else {
            <button class="boton boton--alerta" type="button" (click)="elegir('restringir')">
              {{ 'ficha.restringir' | transloco }}
            </button>
          }
          @if (!d.casoFraude?.activo) {
            <button class="boton" type="button" (click)="elegir('investigar')">
              {{ 'ficha.investigar' | transloco }}
            </button>
          }
        </div>
        @if (accion(); as a) {
          <form novalidate class="formulario" (submit)="$event.preventDefault(); confirmar()">
            <aud-campo
              para="ficha-motivo"
              [etiqueta]="'ficha.motivo.' + a | transloco"
              [ayuda]="'ficha.motivoAyuda' | transloco"
              [requerido]="a !== 'levantar'"
            >
              <aud-area-texto id="ficha-motivo" [(valor)]="motivo" [maximo]="300" />
            </aud-campo>
            @if (a === 'restringir') {
              <aud-campo para="ficha-horas" [etiqueta]="'ficha.horas' | transloco: horasLimite">
                <aud-texto
                  id="ficha-horas"
                  tipo="number"
                  [(valor)]="horas"
                  [min]="horasLimite.minimo"
                  [max]="horasLimite.maximo"
                />
              </aud-campo>
            }
            @if (a === 'levantar') {
              <p class="texto-suave pequeno">{{ 'ficha.levantarNota' | transloco }}</p>
            }
            <div class="botones">
              <button class="boton" type="button" (click)="accion.set(null)">
                {{ 'ficha.cancelar' | transloco }}
              </button>
              <button
                class="boton boton--primario"
                type="submit"
                [disabled]="enviando() || !valido()"
              >
                {{ 'ficha.confirmar.' + a | transloco }}
              </button>
            </div>
          </form>
        }
      </section>
    } @else if (!error()) {
      <p class="texto-suave">{{ 'ficha.cargando' | transloco }}</p>
    }
  `,
  styles: `
    .volver {
      display: inline-block;
      margin-bottom: 8px;
    }
    .encabezado {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 12px;
    }
    .encabezado h1 {
      margin: 4px 0;
    }
    .encabezado p {
      margin: 2px 0;
    }
    .estado {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.78rem;
      overflow-wrap: anywhere;
    }
    .aviso,
    section,
    .ventanas {
      margin-bottom: 16px;
    }
    .ventanas,
    .botones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .pequeno {
      font-size: 0.8rem;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
    }
    .tabla th,
    .tabla td {
      padding: 7px 6px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
    }
    .tabla th {
      color: var(--texto-suave);
      font-size: 0.75rem;
    }
    .num {
      text-align: right !important;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    tr.resaltada td {
      background: color-mix(in srgb, var(--alerta, #e0a100) 14%, transparent);
    }
    .barras {
      display: flex;
      gap: 2px;
      align-items: flex-end;
      height: 140px;
      overflow-x: auto;
    }
    .barra {
      position: relative;
      flex: 1 0 8px;
      height: 100%;
      display: flex;
      align-items: flex-end;
    }
    .columna {
      width: 100%;
      min-height: 2px;
      border-radius: 3px 3px 0 0;
      background: linear-gradient(180deg, var(--secundario), var(--primario));
    }
    .promedio {
      position: absolute;
      left: 0;
      right: 0;
      height: 2px;
      background: var(--texto-suave);
    }
    .leyenda {
      display: flex;
      gap: 6px;
      align-items: center;
      flex-wrap: wrap;
    }
    .muestra {
      display: inline-block;
      width: 14px;
      height: 8px;
      border-radius: 2px;
    }
    .columna-muestra {
      background: var(--primario);
    }
    .promedio-muestra {
      height: 2px;
      background: var(--texto-suave);
    }
    .tickers {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      align-items: center;
    }
    .anomalia {
      border-top: 1px solid var(--borde);
      padding: 8px 0;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: baseline;
    }
    .anomalia p {
      flex-basis: 100%;
      margin: 0;
    }
    .formulario {
      display: grid;
      gap: 12px;
      margin-top: 12px;
      max-width: 560px;
    }
  `,
})
export class FichaUsuario implements OnInit {
  private readonly api = inject(ReportesAuditoriaApi);
  private readonly cumplimiento = inject(CumplimientoApi);
  private readonly casos = inject(CasosFraudeApi);

  /** `:id` de la ruta (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly ventanas = VENTANAS;
  protected readonly metricas = METRICAS;
  protected readonly horasLimite = HORAS_RESTRICCION;
  protected readonly dias = signal<number>(30);
  protected readonly datos = signal<ActividadUsuario | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly exito = signal<string | null>(null);
  protected readonly accion = signal<Accion>(null);
  protected readonly motivo = signal('');
  protected readonly horas = signal('4');
  protected readonly enviando = signal(false);

  private readonly maximo = computed(() => {
    const d = this.datos();
    const valores = (d?.serie ?? []).flatMap((s) => [
      s.ordenes,
      Number(s.promedioOrdenesPlataforma),
    ]);
    return Math.max(1, ...valores);
  });

  protected readonly valido = computed(() => {
    const motivo = this.motivo().trim();
    switch (this.accion()) {
      case 'levantar':
        return motivo.length === 0 || motivo.length >= MOTIVO_MINIMO;
      case 'restringir': {
        const h = Number(this.horas());
        return (
          motivo.length >= MOTIVO_MINIMO &&
          Number.isInteger(h) &&
          h >= HORAS_RESTRICCION.minimo &&
          h <= HORAS_RESTRICCION.maximo
        );
      }
      default:
        return motivo.length >= MOTIVO_MINIMO;
    }
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected cambiarDias(dias: number): void {
    this.dias.set(dias);
    this.cargar();
  }

  protected cargar(): void {
    this.error.set(null);
    this.api.actividad(this.id(), this.dias()).subscribe({
      next: (d) => this.datos.set(d),
      error: () => this.error.set('ficha.noDisponible'),
    });
  }

  protected elegir(accion: Accion): void {
    this.accion.set(accion);
    this.motivo.set('');
    this.horas.set('4');
    this.exito.set(null);
  }

  protected confirmar(): void {
    const accion = this.accion();
    if (!accion || !this.valido() || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    const motivo = this.motivo().trim();
    const fin = {
      next: () => {
        this.enviando.set(false);
        this.accion.set(null);
        this.exito.set(`ficha.hecho.${accion}`);
        this.cargar();
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.error.set(errorDeCumplimiento(e) ?? 'ficha.errAccion');
      },
    };
    if (accion === 'restringir') {
      this.cumplimiento.restringir(this.id(), motivo, Number(this.horas())).subscribe(fin);
    } else if (accion === 'levantar') {
      this.cumplimiento.levantar(this.id(), motivo).subscribe(fin);
    } else {
      this.casos.abrir(this.id(), motivo).subscribe(fin);
    }
  }

  protected esMonto(m: ClaveMetrica): boolean {
    return m.startsWith('monto');
  }

  protected numero(valor: number | string | null | undefined): number {
    return Number(valor ?? 0);
  }

  protected resaltar(factor: number | null): boolean {
    return factor !== null && factor >= UMBRAL_RESALTE;
  }

  protected altura(valor: number): number {
    return Math.round((valor / this.maximo()) * 100);
  }

  protected estadoOrden(estado: string): EstadoOrden {
    return estado as EstadoOrden;
  }
}
