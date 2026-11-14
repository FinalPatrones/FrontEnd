import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable, catchError, of } from 'rxjs';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import { CatalogoMercados } from '../../core/catalogo-mercados';
import {
  DIAS_SEMANA,
  DiaSemana,
  FranjaDia,
  MercadoAdmin,
  MercadosAdminApi,
  TipoRestriccion,
  detalleErrorMs02,
} from '../../core/mercados-admin';
import { Mercado } from '../../core/modelos';

/** Clave del error cuando ms02 no explica qué pasó (sin `detail`). */
const ERROR_GENERICO = 'mercadosAdmin.errorGenerico';

/** Fila editable del horario semanal: un día que no opera tiene `opera` en false. */
interface FilaHorario {
  dia: DiaSemana;
  opera: boolean;
  apertura: string;
  cierre: string;
}

/** Valor de un <input type="datetime-local"> (hora del navegador) a ISO 8601 UTC. */
export function localAIso(valor: string): string {
  return new Date(valor).toISOString();
}

/** Fecha y hora del navegador en el formato de <input type="datetime-local">. */
export function isoALocal(fecha: Date): string {
  const d = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

/**
 * UI-ADM-03 · Configuración de mercados (ms02, AUD-170, escenario 7). El administrador
 * cambia el horario semanal, registra feriados u horarios especiales y suspende el
 * mercado ante una contingencia, sin desplegar. Cada cambio rige de inmediato y ms02
 * avisa: ms04 pasa a En Revisión las órdenes en cola y ms08 notifica a los suscritos.
 */
@Component({
  selector: 'aud-mercados-admin',
  imports: [Fecha, FormsModule, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <h1>{{ 'mercadosAdmin.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'mercadosAdmin.subtitulo' | transloco }}</p>
      </div>
      <a class="boton" routerLink="/admin/mercados/consulta">{{
        'mercadosAdmin.verConsulta' | transloco
      }}</a>
    </div>

    <div class="pestanas" role="tablist">
      @for (m of mercados(); track m.codigo) {
        <button
          type="button"
          role="tab"
          class="boton"
          [class.boton--activo]="m.codigo === seleccionado()"
          [attr.aria-selected]="m.codigo === seleccionado()"
          (click)="elegir(m.codigo)"
        >
          {{ m.codigo }}
        </button>
      }
    </div>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">{{ e | transloco }}</div>
    }
    @if (exito(); as clave) {
      <div class="aviso aviso--exito" role="status">{{ clave | transloco }}</div>
    }

    @if (cargando()) {
      <p class="texto-suave">{{ 'mercadosAdmin.cargando' | transloco }}</p>
    } @else if (mercado(); as m) {
      <section class="tarjeta estado" audRevelar>
        <h2>{{ m.nombre }} · {{ m.zonaHoraria }}</h2>
        <p>
          <span
            class="pastilla"
            [class.pastilla--positivo]="m.estado.abierto"
            [class.pastilla--aviso]="!m.estado.abierto"
          >
            {{ (m.estado.abierto ? 'mercadosAdmin.abierto' : 'mercadosAdmin.cerrado') | transloco }}
          </span>
          <span class="texto-suave">
            · {{ 'mercadosAdmin.motivos.' + m.estado.motivo | transloco }}</span
          >
          @if (m.estado.proximaApertura) {
            <span class="texto-suave">
              · {{ 'mercadosAdmin.proximaApertura' | transloco }}
              {{ m.estado.proximaApertura | fecha: 'short' }}</span
            >
          }
          @if (m.estado.proximoCierre) {
            <span class="texto-suave">
              · {{ 'mercadosAdmin.proximoCierre' | transloco }}
              {{ m.estado.proximoCierre | fecha: 'short' }}</span
            >
          }
        </p>
        <p class="texto-suave nota">{{ 'mercadosAdmin.avisoEfecto' | transloco }}</p>
      </section>

      <div class="rejilla">
        <!-- 1. Horario semanal -->
        <section class="tarjeta" audRevelar>
          <h2>{{ 'mercadosAdmin.horarioTitulo' | transloco }}</h2>
          <p class="texto-suave">
            {{ 'mercadosAdmin.horarioAyuda' | transloco: { zona: m.zonaHoraria } }}
          </p>
          <table class="tabla horario">
            <tbody>
              @for (f of filas(); track f.dia) {
                <tr [attr.data-dia]="f.dia">
                  <td>
                    <label>
                      <input type="checkbox" [(ngModel)]="f.opera" [name]="'opera-' + f.dia" />
                      {{ 'mercadosAdmin.dias.' + f.dia | transloco }}
                    </label>
                  </td>
                  <td>
                    <input
                      type="time"
                      [(ngModel)]="f.apertura"
                      [name]="'abre-' + f.dia"
                      [disabled]="!f.opera"
                      [attr.aria-label]="('mercadosAdmin.apertura' | transloco) + ' ' + f.dia"
                    />
                  </td>
                  <td>
                    <input
                      type="time"
                      [(ngModel)]="f.cierre"
                      [name]="'cierra-' + f.dia"
                      [disabled]="!f.opera"
                      [attr.aria-label]="('mercadosAdmin.cierre' | transloco) + ' ' + f.dia"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <label class="campo">
            {{ 'mercadosAdmin.motivo' | transloco }}
            <input type="text" maxlength="200" [(ngModel)]="motivoHorario" name="motivo-horario" />
          </label>
          <button
            class="boton boton--primario"
            type="button"
            [disabled]="ocupado()"
            (click)="guardarHorario()"
          >
            {{ 'mercadosAdmin.guardarHorario' | transloco }}
          </button>
        </section>

        <!-- 2. Feriados y horarios especiales -->
        <section class="tarjeta" audRevelar>
          <h2>{{ 'mercadosAdmin.feriadosTitulo' | transloco }}</h2>
          @if (m.feriados.length === 0) {
            <p class="texto-suave">{{ 'mercadosAdmin.sinFeriados' | transloco }}</p>
          } @else {
            <ul class="lista">
              @for (f of m.feriados; track f.fecha) {
                <li [attr.data-feriado]="f.fecha">
                  <strong>{{ f.fecha }}</strong> · {{ f.nombre }} ·
                  @if (f.cerrado) {
                    {{ 'mercadosAdmin.cerradoTodoElDia' | transloco }}
                  } @else {
                    {{ f.apertura }}–{{ f.cierre }}
                  }
                  <button
                    class="boton boton--texto"
                    type="button"
                    [disabled]="ocupado()"
                    (click)="quitarFeriado(f.fecha)"
                  >
                    {{ 'mercadosAdmin.quitar' | transloco }}
                  </button>
                </li>
              }
            </ul>
          }
          <form class="formulario-linea" (ngSubmit)="registrarFeriado()">
            <input
              type="date"
              name="feriado-fecha"
              [(ngModel)]="feriadoFecha"
              [min]="hoy"
              required
            />
            <input
              type="text"
              name="feriado-descripcion"
              maxlength="160"
              [(ngModel)]="feriadoDescripcion"
              [placeholder]="'mercadosAdmin.descripcion' | transloco"
              required
            />
            <label>
              <input type="checkbox" name="feriado-cerrado" [(ngModel)]="feriadoCerrado" />
              {{ 'mercadosAdmin.cerradoTodoElDia' | transloco }}
            </label>
            @if (!feriadoCerrado) {
              <input type="time" name="feriado-abre" [(ngModel)]="feriadoApertura" />
              <input type="time" name="feriado-cierra" [(ngModel)]="feriadoCierre" />
            }
            <button class="boton boton--primario" type="submit" [disabled]="ocupado()">
              {{ 'mercadosAdmin.registrarFeriado' | transloco }}
            </button>
          </form>
        </section>

        <!-- 3. Contingencias y restricciones -->
        <section class="tarjeta" audRevelar>
          <h2>{{ 'mercadosAdmin.contingenciasTitulo' | transloco }}</h2>
          <p class="texto-suave">{{ 'mercadosAdmin.contingenciasAyuda' | transloco }}</p>
          @if (m.restricciones.length === 0) {
            <p class="texto-suave">{{ 'mercadosAdmin.sinRestricciones' | transloco }}</p>
          } @else {
            <ul class="lista">
              @for (r of m.restricciones; track r.id) {
                <li [attr.data-restriccion]="r.id">
                  <span class="pastilla" [class.pastilla--aviso]="r.activa">{{
                    'mercadosAdmin.tipos.' + r.tipo | transloco
                  }}</span>
                  {{ r.ticker ?? m.codigo }} · {{ r.descripcion }} ·
                  {{ r.desde | fecha: 'short' }} →
                  {{ r.hasta | fecha: 'short' }}
                  <button
                    class="boton boton--texto"
                    type="button"
                    [disabled]="ocupado()"
                    (click)="retirar(r.id)"
                  >
                    {{ 'mercadosAdmin.retirar' | transloco }}
                  </button>
                </li>
              }
            </ul>
          }
          <form class="formulario-linea" (ngSubmit)="crearRestriccion()">
            <select name="r-tipo" [(ngModel)]="restriccionTipo">
              @for (t of tipos; track t) {
                <option [value]="t">{{ 'mercadosAdmin.tipos.' + t | transloco }}</option>
              }
            </select>
            <input
              type="text"
              name="r-ticker"
              maxlength="10"
              [(ngModel)]="restriccionTicker"
              [placeholder]="'mercadosAdmin.tickerOpcional' | transloco"
            />
            <input
              type="text"
              name="r-descripcion"
              maxlength="200"
              [(ngModel)]="restriccionDescripcion"
              [placeholder]="'mercadosAdmin.descripcion' | transloco"
              required
            />
            <label
              >{{ 'mercadosAdmin.desde' | transloco }}
              <input type="datetime-local" name="r-desde" [(ngModel)]="restriccionDesde" required />
            </label>
            <label
              >{{ 'mercadosAdmin.hasta' | transloco }}
              <input type="datetime-local" name="r-hasta" [(ngModel)]="restriccionHasta" required />
            </label>
            <button class="boton boton--vender" type="submit" [disabled]="ocupado()">
              {{ 'mercadosAdmin.crearRestriccion' | transloco }}
            </button>
          </form>
        </section>
      </div>
    }
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 12px;
    }
    .encabezado p {
      margin: 4px 0 0;
    }
    .pestanas {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .aviso {
      margin-bottom: 12px;
    }
    .estado {
      margin-bottom: 16px;
    }
    .estado h2,
    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
    }
    .nota {
      margin: 0;
    }
    .rejilla {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 16px;
      align-items: start;
    }
    .horario td {
      padding: 4px 6px;
    }
    .campo {
      display: grid;
      gap: 4px;
      margin: 10px 0;
    }
    .lista {
      margin: 0 0 12px;
      padding-left: 18px;
      display: grid;
      gap: 6px;
    }
    .formulario-linea {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
  `,
})
export class MercadosAdmin implements OnInit {
  /** :codigo de /admin/mercados/:codigo; sin él, el primer mercado. */
  readonly codigo = input<string>();

  private readonly api = inject(MercadosAdminApi);
  private readonly catalogo = inject(CatalogoMercados);

  protected readonly tipos: readonly TipoRestriccion[] = [
    'suspension',
    'horario_restringido',
    'limite_operacion',
    'otro',
  ];
  protected readonly hoy = new Date().toISOString().slice(0, 10);

  protected readonly mercados = signal<Mercado[]>([]);
  protected readonly seleccionado = signal<string | null>(null);
  protected readonly mercado = signal<MercadoAdmin | null>(null);
  protected readonly filas = signal<FilaHorario[]>([]);
  protected readonly cargando = signal(true);
  protected readonly ocupado = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly exito = signal<string | null>(null);

  protected motivoHorario = '';
  protected feriadoFecha = '';
  protected feriadoDescripcion = '';
  protected feriadoCerrado = true;
  protected feriadoApertura = '09:30';
  protected feriadoCierre = '13:00';
  protected restriccionTipo: TipoRestriccion = 'suspension';
  protected restriccionTicker = '';
  protected restriccionDescripcion = '';
  protected restriccionDesde = isoALocal(new Date());
  protected restriccionHasta = isoALocal(new Date(Date.now() + 60 * 60_000));

  protected readonly codigoActual = computed(() => this.seleccionado() ?? '');

  ngOnInit(): void {
    this.catalogo
      .mercados()
      .pipe(catchError(() => of<Mercado[]>([])))
      .subscribe((lista) => {
        this.mercados.set(lista);
        const inicial = this.codigo()?.toUpperCase() ?? lista[0]?.codigo;
        if (inicial) {
          this.cargar(inicial);
        } else {
          this.cargando.set(false);
          this.error.set(ERROR_GENERICO);
        }
      });
  }

  protected elegir(codigo: string): void {
    this.exito.set(null);
    this.cargar(codigo);
  }

  cargar(codigo: string): void {
    this.seleccionado.set(codigo);
    this.cargando.set(true);
    this.error.set(null);
    this.api.ver(codigo).subscribe({
      next: (m) => this.mostrar(m),
      error: (e: unknown) => {
        this.cargando.set(false);
        this.error.set(detalleErrorMs02(e) ?? ERROR_GENERICO);
      },
    });
  }

  private mostrar(m: MercadoAdmin): void {
    this.mercado.set(m);
    const porDia = new Map(m.horarios.map((h) => [h.dia, h]));
    this.filas.set(
      DIAS_SEMANA.map((dia) => {
        const h = porDia.get(dia);
        return { dia, opera: !!h, apertura: h?.apertura ?? '09:30', cierre: h?.cierre ?? '16:00' };
      }),
    );
    this.cargando.set(false);
  }

  protected guardarHorario(): void {
    const horarios: FranjaDia[] = this.filas()
      .filter((f) => f.opera)
      .map((f) => ({ dia: f.dia, apertura: f.apertura, cierre: f.cierre }));
    this.ejecutar(
      this.api.cambiarHorario(this.codigoActual(), horarios, this.motivoHorario.trim()),
      'mercadosAdmin.okHorario',
      () => {
        this.motivoHorario = '';
      },
    );
  }

  protected registrarFeriado(): void {
    this.ejecutar(
      this.api.registrarFeriado(this.codigoActual(), {
        fecha: this.feriadoFecha,
        descripcion: this.feriadoDescripcion.trim(),
        cerrado: this.feriadoCerrado,
        ...(this.feriadoCerrado
          ? {}
          : { apertura: this.feriadoApertura, cierre: this.feriadoCierre }),
      }),
      'mercadosAdmin.okFeriado',
      () => {
        this.feriadoFecha = '';
        this.feriadoDescripcion = '';
      },
    );
  }

  protected quitarFeriado(fecha: string): void {
    this.ejecutar(
      this.api.quitarFeriado(this.codigoActual(), fecha),
      'mercadosAdmin.okQuitarFeriado',
    );
  }

  protected crearRestriccion(): void {
    const ticker = this.restriccionTicker.trim().toUpperCase();
    this.ejecutar(
      this.api.crearRestriccion(this.codigoActual(), {
        alcance: ticker ? 'accion' : 'mercado',
        ...(ticker ? { ticker } : {}),
        tipo: this.restriccionTipo,
        descripcion: this.restriccionDescripcion.trim(),
        desde: localAIso(this.restriccionDesde),
        hasta: localAIso(this.restriccionHasta),
      }),
      'mercadosAdmin.okRestriccion',
      () => {
        this.restriccionDescripcion = '';
        this.restriccionTicker = '';
      },
    );
  }

  protected retirar(id: string): void {
    this.ejecutar(this.api.retirarRestriccion(this.codigoActual(), id), 'mercadosAdmin.okRetirar');
  }

  /** Corre el cambio y recarga el mercado: el estado y las listas los recalcula ms02. */
  private ejecutar(peticion: Observable<unknown>, claveExito: string, limpiar?: () => void): void {
    this.ocupado.set(true);
    this.error.set(null);
    this.exito.set(null);
    peticion.subscribe({
      next: () => {
        this.ocupado.set(false);
        this.exito.set(claveExito);
        limpiar?.();
        this.cargar(this.codigoActual());
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.error.set(detalleErrorMs02(e) ?? ERROR_GENERICO);
      },
    });
  }
}
