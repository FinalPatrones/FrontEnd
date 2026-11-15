import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, of } from 'rxjs';
import { Revelar } from '../../compartido/efectos';
import { FORMULARIO, OpcionSelector } from '../../compartido/formulario';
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
  imports: [Fecha, Revelar, RouterLink, TranslocoPipe, ...FORMULARIO],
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
          <div class="horario" role="table">
            <div class="fila-horario cabecera-horario" role="row">
              <span role="columnheader">{{ 'mercadosAdmin.dia' | transloco }}</span>
              <span role="columnheader">{{ 'mercadosAdmin.apertura' | transloco }}</span>
              <span role="columnheader">{{ 'mercadosAdmin.cierre' | transloco }}</span>
            </div>
            @for (f of filas(); track f.dia; let i = $index) {
              <div class="fila-horario" role="row" [attr.data-dia]="f.dia">
                <span role="cell">
                  <aud-casilla
                    [id]="'opera-' + f.dia"
                    [marcado]="f.opera"
                    (cambio)="editarFila(i, { opera: $event })"
                  >
                    {{ 'mercadosAdmin.dias.' + f.dia | transloco }}
                  </aud-casilla>
                </span>
                <span role="cell">
                  <aud-hora
                    [id]="'abre-' + f.dia"
                    [valor]="f.apertura"
                    (valorChange)="editarFila(i, { apertura: $event })"
                    [deshabilitado]="!f.opera"
                    [invalido]="intentoHorario() && f.opera && f.apertura >= f.cierre"
                    [etiquetaAccesible]="
                      ('mercadosAdmin.apertura' | transloco) +
                      ' ' +
                      ('mercadosAdmin.dias.' + f.dia | transloco)
                    "
                  />
                </span>
                <span role="cell">
                  <aud-hora
                    [id]="'cierra-' + f.dia"
                    [valor]="f.cierre"
                    (valorChange)="editarFila(i, { cierre: $event })"
                    [deshabilitado]="!f.opera"
                    [invalido]="intentoHorario() && f.opera && f.apertura >= f.cierre"
                    [etiquetaAccesible]="
                      ('mercadosAdmin.cierre' | transloco) +
                      ' ' +
                      ('mercadosAdmin.dias.' + f.dia | transloco)
                    "
                  />
                </span>
              </div>
            }
          </div>
          @if (intentoHorario() && errorHorario(); as e) {
            <p class="error" role="alert">{{ e | transloco }}</p>
          }
          <aud-campo
            para="motivo-horario"
            [etiqueta]="'mercadosAdmin.motivo' | transloco"
            [ayuda]="'mercadosAdmin.motivoAyuda' | transloco"
          >
            <aud-texto id="motivo-horario" [(valor)]="motivoHorario" [maximo]="200" />
          </aud-campo>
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
                  <div class="item-fecha">
                    <strong>{{ f.fecha | fecha: 'd MMM' }}</strong>
                    <small class="texto-suave">{{ f.fecha | fecha: 'y' }}</small>
                  </div>
                  <div class="item-cuerpo">
                    <span>{{ f.nombre }}</span>
                    <span class="texto-suave">
                      @if (f.cerrado) {
                        {{ 'mercadosAdmin.cerradoTodoElDia' | transloco }}
                      } @else {
                        {{ f.apertura }}–{{ f.cierre }}
                      }
                    </span>
                  </div>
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
          <form class="formulario" (submit)="$event.preventDefault(); registrarFeriado()">
            <h3>{{ 'mercadosAdmin.nuevoFeriado' | transloco }}</h3>
            <div class="dos">
              <aud-campo
                para="feriado-fecha"
                [etiqueta]="'mercadosAdmin.fecha' | transloco"
                [error]="
                  intentoFeriado() && erroresFeriado().fecha
                    ? (erroresFeriado().fecha! | transloco)
                    : null
                "
                [requerido]="true"
              >
                <aud-fecha
                  id="feriado-fecha"
                  [(valor)]="feriadoFecha"
                  [min]="hoy"
                  [invalido]="intentoFeriado() && !!erroresFeriado().fecha"
                />
              </aud-campo>
              <aud-campo
                para="feriado-descripcion"
                [etiqueta]="'mercadosAdmin.descripcion' | transloco"
                [error]="
                  intentoFeriado() && erroresFeriado().descripcion
                    ? (erroresFeriado().descripcion! | transloco)
                    : null
                "
                [requerido]="true"
              >
                <aud-texto
                  id="feriado-descripcion"
                  [(valor)]="feriadoDescripcion"
                  [maximo]="160"
                  [placeholder]="'mercadosAdmin.descripcionEjemplo' | transloco"
                  [invalido]="intentoFeriado() && !!erroresFeriado().descripcion"
                />
              </aud-campo>
            </div>
            <aud-interruptor id="feriado-cerrado" [(encendido)]="feriadoCerrado">
              {{ 'mercadosAdmin.cerradoTodoElDia' | transloco }}
            </aud-interruptor>
            @if (!feriadoCerrado()) {
              <div class="dos">
                <aud-campo para="feriado-abre" [etiqueta]="'mercadosAdmin.apertura' | transloco">
                  <aud-hora
                    id="feriado-abre"
                    [(valor)]="feriadoApertura"
                    [invalido]="intentoFeriado() && !!erroresFeriado().horas"
                  />
                </aud-campo>
                <aud-campo
                  para="feriado-cierra"
                  [etiqueta]="'mercadosAdmin.cierre' | transloco"
                  [error]="
                    intentoFeriado() && erroresFeriado().horas
                      ? (erroresFeriado().horas! | transloco)
                      : null
                  "
                >
                  <aud-hora
                    id="feriado-cierra"
                    [(valor)]="feriadoCierre"
                    [invalido]="intentoFeriado() && !!erroresFeriado().horas"
                  />
                </aud-campo>
              </div>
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
                  <div class="item-cuerpo">
                    <span
                      ><strong>{{ r.ticker ?? m.codigo }}</strong> · {{ r.descripcion }}</span
                    >
                    <span class="texto-suave">
                      {{ r.desde | fecha: 'short' }} → {{ r.hasta | fecha: 'short' }}
                    </span>
                  </div>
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
          <form class="formulario" (submit)="$event.preventDefault(); crearRestriccion()">
            <h3>{{ 'mercadosAdmin.nuevaRestriccion' | transloco }}</h3>
            <div class="dos">
              <aud-campo para="r-tipo" [etiqueta]="'mercadosAdmin.tipo' | transloco">
                <aud-selector id="r-tipo" [opciones]="opcionesTipo()" [(valor)]="restriccionTipo" />
              </aud-campo>
              <aud-campo
                para="r-ticker"
                [etiqueta]="'mercadosAdmin.ticker' | transloco"
                [ayuda]="'mercadosAdmin.tickerAyuda' | transloco"
              >
                <aud-texto
                  id="r-ticker"
                  [(valor)]="restriccionTicker"
                  [maximo]="10"
                  [mayusculas]="true"
                  placeholder="AAPL"
                />
              </aud-campo>
            </div>
            <aud-campo
              para="r-descripcion"
              [etiqueta]="'mercadosAdmin.descripcion' | transloco"
              [error]="
                intentoRestriccion() && erroresRestriccion().descripcion
                  ? (erroresRestriccion().descripcion! | transloco)
                  : null
              "
              [requerido]="true"
            >
              <aud-texto
                id="r-descripcion"
                [(valor)]="restriccionDescripcion"
                [maximo]="200"
                [invalido]="intentoRestriccion() && !!erroresRestriccion().descripcion"
              />
            </aud-campo>
            <div class="dos">
              <aud-campo para="r-desde" [etiqueta]="'mercadosAdmin.desde' | transloco">
                <aud-fecha-hora
                  id="r-desde"
                  [(valor)]="restriccionDesde"
                  [minFecha]="hoy"
                  [etiquetaFecha]="'mercadosAdmin.desde' | transloco"
                  [etiquetaHora]="'formulario.hora' | transloco"
                />
              </aud-campo>
              <aud-campo
                para="r-hasta"
                [etiqueta]="'mercadosAdmin.hasta' | transloco"
                [error]="
                  intentoRestriccion() && erroresRestriccion().rango
                    ? (erroresRestriccion().rango! | transloco)
                    : null
                "
              >
                <aud-fecha-hora
                  id="r-hasta"
                  [(valor)]="restriccionHasta"
                  [minFecha]="hoy"
                  [invalido]="intentoRestriccion() && !!erroresRestriccion().rango"
                  [etiquetaFecha]="'mercadosAdmin.hasta' | transloco"
                  [etiquetaHora]="'formulario.hora' | transloco"
                />
              </aud-campo>
            </div>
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
    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
    }
    h3 {
      margin: 0;
      font-size: 0.95rem;
    }
    .nota {
      margin: 0;
    }
    .rejilla {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 16px;
      align-items: start;
    }
    .rejilla > section {
      display: grid;
      gap: 14px;
      align-content: start;
    }
    .rejilla > section > p {
      margin: 0;
    }
    .horario {
      display: grid;
      gap: 6px;
    }
    .fila-horario {
      display: grid;
      grid-template-columns: minmax(110px, 1fr) minmax(0, 1fr) minmax(0, 1fr);
      gap: 8px;
      align-items: center;
    }
    .cabecera-horario {
      color: var(--texto-suave);
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .lista {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 8px;
    }
    .lista li {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border: 1px solid var(--borde);
      border-radius: 12px;
      background: var(--superficie-suave);
    }
    .item-fecha {
      display: grid;
      min-width: 58px;
      text-align: center;
      text-transform: capitalize;
    }
    .item-cuerpo {
      display: grid;
      flex: 1;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .formulario {
      display: grid;
      gap: 12px;
      padding-top: 14px;
      border-top: 1px dashed var(--borde);
    }
    .dos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 520px) {
      .dos {
        grid-template-columns: 1fr;
      }
    }
    .error {
      margin: 0;
      color: var(--negativo);
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .formulario .boton,
    section > .boton {
      justify-self: start;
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

  protected readonly motivoHorario = signal('');
  protected readonly feriadoFecha = signal('');
  protected readonly feriadoDescripcion = signal('');
  protected readonly feriadoCerrado = signal(true);
  protected readonly feriadoApertura = signal('09:30');
  protected readonly feriadoCierre = signal('13:00');
  protected readonly restriccionTipo = signal<TipoRestriccion | null>('suspension');
  protected readonly restriccionTicker = signal('');
  protected readonly restriccionDescripcion = signal('');
  protected readonly restriccionDesde = signal(isoALocal(new Date()));
  protected readonly restriccionHasta = signal(isoALocal(new Date(Date.now() + 60 * 60_000)));

  /** Se intentó guardar cada formulario: desde ahí se muestran sus errores. */
  protected readonly intentoHorario = signal(false);
  protected readonly intentoFeriado = signal(false);
  protected readonly intentoRestriccion = signal(false);

  private readonly transloco = inject(TranslocoService);
  private readonly traducciones = toSignal(this.transloco.selectTranslation());
  protected readonly opcionesTipo = computed<OpcionSelector<TipoRestriccion>[]>(() => {
    this.traducciones();
    return this.tipos.map((t) => ({
      valor: t,
      etiqueta: this.transloco.translate(`mercadosAdmin.tipos.${t}`),
    }));
  });

  protected readonly errorHorario = computed(() => {
    const operan = this.filas().filter((f) => f.opera);
    if (operan.length === 0) {
      return 'mercadosAdmin.errores.sinDias';
    }
    return operan.some((f) => !f.apertura || !f.cierre || f.apertura >= f.cierre)
      ? 'mercadosAdmin.errores.horasInvertidas'
      : null;
  });
  protected readonly erroresFeriado = computed(() => ({
    fecha: this.feriadoFecha() ? null : 'mercadosAdmin.errores.sinFecha',
    descripcion:
      this.feriadoDescripcion().trim().length >= 3 ? null : 'mercadosAdmin.errores.sinDescripcion',
    horas:
      !this.feriadoCerrado() && !(this.feriadoApertura() < this.feriadoCierre())
        ? 'mercadosAdmin.errores.horasInvertidas'
        : null,
  }));
  protected readonly erroresRestriccion = computed(() => ({
    descripcion:
      this.restriccionDescripcion().trim().length >= 3
        ? null
        : 'mercadosAdmin.errores.sinDescripcion',
    rango:
      this.restriccionDesde().length === 16 &&
      this.restriccionHasta().length === 16 &&
      this.restriccionDesde() < this.restriccionHasta()
        ? null
        : 'mercadosAdmin.errores.rangoInvertido',
  }));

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

  protected editarFila(i: number, cambio: Partial<FilaHorario>): void {
    this.filas.update((filas) => filas.map((f, n) => (n === i ? { ...f, ...cambio } : f)));
  }

  protected guardarHorario(): void {
    this.intentoHorario.set(true);
    if (this.errorHorario()) {
      return;
    }
    const horarios: FranjaDia[] = this.filas()
      .filter((f) => f.opera)
      .map((f) => ({ dia: f.dia, apertura: f.apertura, cierre: f.cierre }));
    this.ejecutar(
      this.api.cambiarHorario(this.codigoActual(), horarios, this.motivoHorario().trim()),
      'mercadosAdmin.okHorario',
      () => {
        this.motivoHorario.set('');
        this.intentoHorario.set(false);
      },
    );
  }

  protected registrarFeriado(): void {
    this.intentoFeriado.set(true);
    if (Object.values(this.erroresFeriado()).some((e) => e !== null)) {
      return;
    }
    this.ejecutar(
      this.api.registrarFeriado(this.codigoActual(), {
        fecha: this.feriadoFecha(),
        descripcion: this.feriadoDescripcion().trim(),
        cerrado: this.feriadoCerrado(),
        ...(this.feriadoCerrado()
          ? {}
          : { apertura: this.feriadoApertura(), cierre: this.feriadoCierre() }),
      }),
      'mercadosAdmin.okFeriado',
      () => {
        this.feriadoFecha.set('');
        this.feriadoDescripcion.set('');
        this.intentoFeriado.set(false);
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
    this.intentoRestriccion.set(true);
    if (Object.values(this.erroresRestriccion()).some((e) => e !== null)) {
      return;
    }
    const ticker = this.restriccionTicker().trim().toUpperCase();
    this.ejecutar(
      this.api.crearRestriccion(this.codigoActual(), {
        alcance: ticker ? 'accion' : 'mercado',
        ...(ticker ? { ticker } : {}),
        tipo: this.restriccionTipo() ?? 'suspension',
        descripcion: this.restriccionDescripcion().trim(),
        desde: localAIso(this.restriccionDesde()),
        hasta: localAIso(this.restriccionHasta()),
      }),
      'mercadosAdmin.okRestriccion',
      () => {
        this.restriccionDescripcion.set('');
        this.restriccionTicker.set('');
        this.intentoRestriccion.set(false);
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
