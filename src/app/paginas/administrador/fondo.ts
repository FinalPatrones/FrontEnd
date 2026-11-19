import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { Dinero } from '../../compartido/dinero';
import { Fecha } from '../../compartido/formato';
import { FORMULARIO } from '../../compartido/formulario';
import { FiltroFondo, FondoApi, PaginaFondo, ResumenFondo } from '../../core/fondo';
import { Sesion } from '../../core/sesion';
import { rolesDe } from '../../core/modelos';

const TAMANO = 25;

/**
 * Fondo de Acciones UD (ms06): la cuenta a la que entra la parte de la plataforma de cada
 * comisión (toda si la orden no tiene comisionista; el porcentaje configurado si lo tiene).
 * Para el administrador y la junta directiva: saldo, totales del periodo, entradas por mes,
 * libro de movimientos con su origen y el saldo que dejó, verificación del libro y CSV.
 */
@Component({
  selector: 'aud-fondo-acciones-ud',
  imports: [Dinero, Fecha, Revelar, RouterLink, TranslocoPipe, ...FORMULARIO],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'fondo.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'fondo.subtitulo' | transloco }}</p>
      </div>
      @if (esAdmin()) {
        <a class="boton" routerLink="/admin/comisiones">{{ 'fondo.configurar' | transloco }}</a>
      }
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    }

    <form
      novalidate
      class="filtros tarjeta"
      (submit)="$event.preventDefault(); consultar()"
      audRevelar
    >
      <aud-campo para="fondo-desde" [etiqueta]="'fondo.desde' | transloco">
        <aud-fecha id="fondo-desde" [(valor)]="desde" [max]="hasta() || null" />
      </aud-campo>
      <aud-campo para="fondo-hasta" [etiqueta]="'fondo.hasta' | transloco">
        <aud-fecha id="fondo-hasta" [(valor)]="hasta" [min]="desde() || null" />
      </aud-campo>
      <aud-campo
        para="fondo-comisionista"
        [etiqueta]="'fondo.comisionista' | transloco"
        [ayuda]="'fondo.comisionistaAyuda' | transloco"
      >
        <aud-texto id="fondo-comisionista" [(valor)]="comisionista" placeholder="UUID" />
      </aud-campo>
      <div class="botones">
        <button class="boton boton--primario" type="submit">
          {{ 'fondo.consultar' | transloco }}
        </button>
        <button class="boton" type="button" (click)="descargar()">
          {{ 'fondo.csv' | transloco }}
        </button>
      </div>
    </form>

    @if (resumen(); as r) {
      <section class="kpis" audRevelar>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'fondo.saldo' | transloco }}</span>
          <strong class="grande">{{ r.saldo | dinero }}</strong>
          <span class="texto-suave">{{
            'fondo.movimientosTotales' | transloco: { n: r.movimientosTotales }
          }}</span>
        </div>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'fondo.entroPeriodo' | transloco }}</span>
          <strong>{{ r.periodo.accionesUd | dinero }}</strong>
          <span class="texto-suave">{{
            'fondo.deComisiones' | transloco: { total: (r.periodo.comisiones | dinero) }
          }}</span>
        </div>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'fondo.aComisionistas' | transloco }}</span>
          <strong>{{ r.periodo.comisionistas | dinero }}</strong>
          <span class="texto-suave">{{
            'fondo.conComisionista'
              | transloco: { n: r.periodo.conComisionista, total: r.periodo.movimientos }
          }}</span>
        </div>
        <div class="tarjeta kpi">
          <span class="texto-suave">{{ 'fondo.volumen' | transloco }}</span>
          <strong>{{ r.periodo.volumen | dinero }}</strong>
          <span
            class="pastilla"
            [class.pastilla--positivo]="r.consistente"
            [class.pastilla--negativo]="!r.consistente"
          >
            {{ (r.consistente ? 'fondo.consistente' : 'fondo.inconsistente') | transloco }}
          </span>
        </div>
      </section>
      @if (!r.consistente) {
        <ul class="aviso aviso--error">
          @for (p of r.problemas; track p) {
            <li>{{ p }}</li>
          }
        </ul>
      }
      @if (r.porMes.length > 0) {
        <section class="tarjeta" audRevelar>
          <h2>{{ 'fondo.porMes' | transloco }}</h2>
          <div class="barras" role="list">
            @for (m of r.porMes; track m.mes) {
              <div class="barra" role="listitem" [attr.aria-label]="m.mes + ': ' + m.accionesUd">
                <span class="valor">{{ m.accionesUd | dinero }}</span>
                <span class="columna" [style.height.%]="altura(m.accionesUd)"></span>
                <span class="mes texto-suave">{{ m.mes }}</span>
              </div>
            }
          </div>
        </section>
      }
    }

    <section class="tarjeta" audRevelar>
      <h2>{{ 'fondo.libro' | transloco }}</h2>
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th>#</th>
              <th>{{ 'fondo.fecha' | transloco }}</th>
              <th>{{ 'fondo.origen' | transloco }}</th>
              <th class="num">{{ 'fondo.base' | transloco }}</th>
              <th class="num">{{ 'fondo.comision' | transloco }}</th>
              <th class="num">{{ 'fondo.parteComisionista' | transloco }}</th>
              <th class="num">{{ 'fondo.entro' | transloco }}</th>
              <th class="num">{{ 'fondo.saldo' | transloco }}</th>
            </tr>
          </thead>
          <tbody>
            @for (m of pagina()?.contenido ?? []; track m.id) {
              <tr [attr.data-secuencia]="m.secuencia">
                <td class="texto-suave">{{ m.secuencia }}</td>
                <td>{{ m.ocurridoEn | fecha: 'short' }}</td>
                <td>
                  {{ m.tipoMovimiento }} {{ m.ticker ?? '' }}
                  <div class="ids texto-suave" [title]="'fondo.orden' | transloco">
                    {{ m.ordenId ?? '—' }}
                  </div>
                  @if (m.comisionistaId) {
                    <div class="ids texto-suave" [title]="'fondo.comisionista' | transloco">
                      ↳ {{ m.comisionistaId }}
                    </div>
                  }
                </td>
                <td class="num">{{ m.base | dinero }}</td>
                <td class="num">
                  {{ m.comisionTotal | dinero }}
                  <span class="texto-suave">({{ m.porcentaje }} %)</span>
                </td>
                <td class="num">{{ m.parteComisionista | dinero }}</td>
                <td class="num positivo">+{{ m.monto | dinero }}</td>
                <td class="num">
                  <strong>{{ m.saldo | dinero }}</strong>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="8" class="texto-suave">{{ 'fondo.sinMovimientos' | transloco }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (pagina(); as p) {
        <div class="paginacion">
          <span class="texto-suave">{{ 'fondo.total' | transloco: { n: p.total } }}</span>
          <div>
            <button
              class="boton boton--texto"
              type="button"
              [disabled]="p.pagina === 0"
              (click)="ir(p.pagina - 1)"
            >
              {{ 'fondo.anterior' | transloco }}
            </button>
            <button
              class="boton boton--texto"
              type="button"
              [disabled]="(p.pagina + 1) * p.tamano >= p.total"
              (click)="ir(p.pagina + 1)"
            >
              {{ 'fondo.siguiente' | transloco }}
            </button>
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    .encabezado {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 0;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .aviso,
    .filtros,
    .kpis,
    section {
      margin-bottom: 16px;
    }
    .filtros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
      align-items: end;
    }
    .botones {
      display: flex;
      gap: 8px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 12px;
    }
    .kpi {
      display: grid;
      gap: 4px;
      align-content: start;
    }
    .kpi span {
      font-size: 0.8rem;
    }
    .kpi strong {
      font-size: 1.2rem;
    }
    .grande {
      font-size: 1.6rem !important;
      color: var(--positivo);
    }
    h2 {
      margin: 0 0 12px;
      font-size: 1.05rem;
    }
    .barras {
      display: flex;
      gap: 10px;
      align-items: flex-end;
      height: 180px;
      overflow-x: auto;
    }
    .barra {
      display: grid;
      grid-template-rows: auto 1fr auto;
      align-items: end;
      justify-items: center;
      min-width: 64px;
      height: 100%;
      gap: 4px;
    }
    .columna {
      width: 32px;
      min-height: 2px;
      border-radius: 6px 6px 0 0;
      background: linear-gradient(180deg, var(--secundario), var(--primario));
    }
    .valor,
    .mes {
      font-size: 0.72rem;
      white-space: nowrap;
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
      padding: 8px 6px;
      border-bottom: 1px solid var(--borde);
      text-align: left;
      vertical-align: top;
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
    .ids {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.7rem;
      overflow-wrap: anywhere;
    }
    .paginacion {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 10px;
    }
  `,
})
export class FondoAccionesUd {
  private readonly api = inject(FondoApi);
  private readonly sesion = inject(Sesion);
  protected readonly esAdmin = computed(() =>
    rolesDe(this.sesion.usuario() ?? { rol: 'junta' }).includes('administrador'),
  );

  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly comisionista = signal('');
  protected readonly resumen = signal<ResumenFondo | null>(null);
  protected readonly pagina = signal<PaginaFondo | null>(null);
  protected readonly error = signal<string | null>(null);

  private readonly maximo = computed(() =>
    Math.max(1, ...(this.resumen()?.porMes ?? []).map((m) => m.accionesUd)),
  );

  constructor() {
    this.consultar();
  }

  private filtro(): FiltroFondo {
    const comisionista = this.comisionista().trim();
    return {
      desde: this.desde(),
      hasta: this.hasta(),
      ...(/^[0-9a-f-]{36}$/i.test(comisionista) ? { comisionista } : {}),
    };
  }

  protected consultar(): void {
    this.error.set(null);
    const periodo = { desde: this.desde(), hasta: this.hasta() };
    this.api.resumen(periodo).subscribe({
      next: (r) => this.resumen.set(r),
      error: () => this.error.set('fondo.noDisponible'),
    });
    this.ir(0);
  }

  protected ir(numero: number): void {
    this.api.movimientos(this.filtro(), numero, TAMANO).subscribe({
      next: (p) => this.pagina.set(p),
      error: () => this.error.set('fondo.noDisponible'),
    });
  }

  protected altura(valor: number): number {
    return Math.round((valor / this.maximo()) * 100);
  }

  protected descargar(): void {
    const periodo = { desde: this.desde(), hasta: this.hasta() };
    this.api.csv(periodo).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'fondo-acciones-ud.csv';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.error.set('fondo.noDisponible'),
    });
  }
}
