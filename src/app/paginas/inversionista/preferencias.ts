import { OpcionesPipe, Selector } from '../../compartido/formulario';
import { TranslocoPipe } from '@jsverse/transloco';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { Revelar } from '../../compartido/efectos';
import { PestanasPerfil } from '../../compartido/pestanas-perfil';
import { errorDeAutenticacion } from '../../core/autenticacion';
import { ConfiguracionPublica } from '../../core/configuracion-publica';
import { ReportesApi } from '../../core/reportes';
import {
  CANALES_NOTIFICACION,
  CanalNotificacion,
  Cuenta,
  EnlaceTelegram,
  EVENTOS_NOTIFICACION,
  EventoNotificable,
  ORDENES_PORTAFOLIO,
  OrdenPortafolio,
  TIPOS_ORDEN,
  TIPOS_VISTA,
  TipoOrden,
  TipoVista,
} from '../../core/cuenta';

export type Pestana = 'notificaciones' | 'operaciones' | 'visualizacion';

const PESTANAS: { clave: Pestana; nombre: string }[] = [
  { clave: 'notificaciones', nombre: 'preferencias.pestanas.notificaciones' },
  { clave: 'operaciones', nombre: 'preferencias.pestanas.operaciones' },
  { clave: 'visualizacion', nombre: 'preferencias.pestanas.visualizacion' },
];

type Matriz = Record<EventoNotificable, CanalNotificacion[]>;

/** Montos de ms01: 1 a 1.000.000 USD con 2 decimales. */
export function montoValido(valor: number | null): boolean {
  return (
    valor !== null &&
    Number.isFinite(valor) &&
    valor >= 1 &&
    valor <= 1_000_000 &&
    dosDecimales(valor)
  );
}

/** Hasta 2 decimales, tolerando el redondeo binario (2.55 * 100 = 254.999…). */
export function dosDecimales(valor: number): boolean {
  return Math.abs(Math.round(valor * 100) - valor * 100) < 1e-6;
}

/** "" o null del input numérico → null. */
function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') {
    return null;
  }
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/**
 * UI-INV-23 · Perfil: preferencias (HU-12, HU-14, HU-15, RF-18, RF-26, RF-56, CU-14)
 * contra GET · PUT /api/usuarios/me/preferencias/{notificaciones|operaciones|visualizacion}.
 * Las notificaciones son una matriz evento × canal; al guardarla ms01 publica
 * `PreferenciasActualizadas` para ms08. Las de operación las consulta ms04 al crear
 * órdenes. La pestaña "Reportes automáticos" del inventario no tiene endpoint en ms01:
 * el resumen diario es un evento más de la matriz.
 */
@Component({
  selector: 'aud-preferencias',
  imports: [
    FormsModule,
    OpcionesPipe,
    PestanasPerfil,
    Revelar,
    RouterLink,
    Selector,
    TranslocoPipe,
  ],
  template: `
    <span class="etiqueta">UI-INV-23</span>
    <h1>{{ 'preferencias.titulo' | transloco }}</h1>
    <aud-pestanas-perfil />

    <div class="subpestanas" role="tablist">
      @for (p of pestanas; track p.clave) {
        <a
          role="tab"
          routerLink="."
          [queryParams]="{ pestana: p.clave }"
          [class.activa]="actual() === p.clave"
          [attr.aria-selected]="actual() === p.clave"
          >{{ p.nombre | transloco }}</a
        >
      }
    </div>

    @if (aviso()) {
      <div class="aviso aviso--exito" role="status">{{ aviso()! | transloco }}</div>
    }
    @if (error()) {
      <div class="aviso aviso--error" role="alert">{{ error()! | transloco }}</div>
    }

    @switch (actual()) {
      @case ('notificaciones') {
        <section class="tarjeta" audRevelar>
          <h2>{{ 'preferencias.queAvisamos' | transloco }}</h2>
          @if (matriz(); as m) {
            @if (!personalizadas()) {
              <p class="texto-suave">{{ 'preferencias.predeterminadas' | transloco }}</p>
            }
            @if (telegramActivo()) {
              <div class="telegram">
                <h3>{{ 'preferencias.telegram.titulo' | transloco }}</h3>
                @if (telegramVinculado()) {
                  <p>{{ 'preferencias.telegram.vinculado' | transloco }}</p>
                  <button
                    class="boton"
                    type="button"
                    [disabled]="procesandoTelegram()"
                    (click)="desvincularTelegram()"
                  >
                    {{ 'preferencias.telegram.desvincular' | transloco }}
                  </button>
                } @else if (enlaceTelegram(); as e) {
                  <p>
                    {{
                      'preferencias.telegram.instrucciones'
                        | transloco: { minutos: minutosEnlace(e) }
                    }}
                  </p>
                  <div class="telegram__acciones">
                    <a
                      class="boton boton--primario"
                      target="_blank"
                      rel="noopener noreferrer"
                      [href]="e.enlace"
                      >{{ 'preferencias.telegram.abrir' | transloco }}</a
                    >
                    <button
                      class="boton"
                      type="button"
                      [disabled]="procesandoTelegram()"
                      (click)="comprobarTelegram()"
                    >
                      {{ 'preferencias.telegram.comprobar' | transloco }}
                    </button>
                  </div>
                } @else {
                  <p class="texto-suave">{{ 'preferencias.telegram.sinVincular' | transloco }}</p>
                  <button
                    class="boton"
                    type="button"
                    [disabled]="procesandoTelegram()"
                    (click)="vincularTelegram()"
                  >
                    {{
                      (procesandoTelegram()
                        ? 'preferencias.telegram.generando'
                        : 'preferencias.telegram.vincular'
                      ) | transloco
                    }}
                  </button>
                }
              </div>
            }
            <form class="campos" (ngSubmit)="guardarNotificaciones()">
              <div class="tabla-contenedor">
                <table class="tabla">
                  <thead>
                    <tr>
                      <th>{{ 'preferencias.evento' | transloco }}</th>
                      @for (c of canales(); track c.codigo) {
                        <th>{{ c.nombre | transloco }}</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (e of eventos; track e.codigo) {
                      <tr>
                        <td>{{ e.nombre | transloco }}</td>
                        @for (c of canales(); track c.codigo) {
                          <td>
                            <input
                              type="checkbox"
                              [name]="e.codigo + '-' + c.codigo"
                              [attr.aria-label]="
                                'preferencias.eventoPorCanal'
                                  | transloco
                                    : { evento: e.nombre | transloco, canal: c.nombre | transloco }
                              "
                              [checked]="m[e.codigo].includes(c.codigo)"
                              [disabled]="c.codigo === 'TELEGRAM' && !telegramVinculado()"
                              (change)="alternarCanal(e.codigo, c.codigo)"
                            />
                          </td>
                        }
                      </tr>
                    }
                    <!-- Reporte mensual automático (HU-57): lo gestiona ms10, no ms01, y
                         solo se envía por correo. Por eso es una fila aparte de la matriz. -->
                    @if (reporteMensual() !== null) {
                      <tr>
                        <td>{{ 'cat.evento.REPORTE_MENSUAL' | transloco }}</td>
                        @for (c of canales(); track c.codigo) {
                          <td>
                            @if (c.codigo === 'EMAIL') {
                              <input
                                type="checkbox"
                                name="REPORTE_MENSUAL-EMAIL"
                                [attr.aria-label]="
                                  'preferencias.eventoPorCanal'
                                    | transloco
                                      : {
                                          evento: 'cat.evento.REPORTE_MENSUAL' | transloco,
                                          canal: c.nombre | transloco,
                                        }
                                "
                                [checked]="reporteMensual()"
                                (change)="alternarReporteMensual()"
                              />
                            } @else {
                              <input
                                type="checkbox"
                                disabled
                                [attr.aria-label]="
                                  'preferencias.soloCorreo'
                                    | transloco: { canal: c.nombre | transloco }
                                "
                              />
                            }
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="texto-suave">
                {{ 'preferencias.sinCanales' | transloco }}
              </p>
              @if (reporteMensual() !== null) {
                <p class="texto-suave">{{ 'preferencias.reporteMensualAyuda' | transloco }}</p>
              }
              <button class="boton boton--primario" type="submit" [disabled]="guardando()">
                {{
                  (guardando() ? 'preferencias.guardando' : 'preferencias.guardarNotificaciones')
                    | transloco
                }}
              </button>
            </form>
          } @else {
            <p class="texto-suave" role="status">{{ 'preferencias.cargando' | transloco }}</p>
          }
        </section>
      }
      @case ('operaciones') {
        <section class="tarjeta" audRevelar>
          <h2>{{ 'preferencias.comoOperas' | transloco }}</h2>
          @if (cargadoOperaciones()) {
            <form class="campos" (ngSubmit)="guardarOperaciones()">
              <label>
                <span class="etiqueta">{{ 'preferencias.tipoDefecto' | transloco }}</span>
                <aud-selector
                  name="tipoOrdenDefecto"
                  [opciones]="tiposOrden | opciones"
                  [valor]="tipoOrden()"
                  (valorChange)="tipoOrden.set($event ?? tipoOrden())"
                />
              </label>
              <label class="casilla">
                <input type="checkbox" name="conLimite" [(ngModel)]="conLimite" />
                {{ 'preferencias.limitar' | transloco }}
              </label>
              @if (conLimite()) {
                <label>
                  <span class="etiqueta">{{ 'preferencias.limiteDiario' | transloco }}</span>
                  <input
                    name="limiteDiarioUsd"
                    type="number"
                    min="1"
                    max="1000000"
                    step="0.01"
                    [(ngModel)]="limite"
                    [class.invalido]="!limiteValido()"
                  />
                  @if (!limiteValido()) {
                    <span class="error-campo">{{ 'preferencias.errMonto' | transloco }}</span>
                  }
                </label>
              }
              <label class="casilla">
                <input type="checkbox" name="dobleAutorizacion" [(ngModel)]="dobleAutorizacion" />
                {{ 'preferencias.segunda' | transloco }}
              </label>
              @if (dobleAutorizacion()) {
                <label>
                  <span class="etiqueta">{{ 'preferencias.desde' | transloco }}</span>
                  <input
                    name="umbralDobleAutUsd"
                    type="number"
                    min="1"
                    max="1000000"
                    step="0.01"
                    [(ngModel)]="umbral"
                    [class.invalido]="!!errorUmbral()"
                  />
                  @if (errorUmbral(); as m) {
                    <span class="error-campo">{{ m | transloco }}</span>
                  }
                </label>
              }
              <button
                class="boton boton--primario"
                type="submit"
                [disabled]="guardando() || !operacionesValidas()"
              >
                {{ (guardando() ? 'preferencias.guardando' : 'preferencias.guardar') | transloco }}
              </button>
            </form>
          } @else {
            <p class="texto-suave" role="status">{{ 'preferencias.cargando' | transloco }}</p>
          }
        </section>
      }
      @case ('visualizacion') {
        <section class="tarjeta" audRevelar>
          <h2>{{ 'preferencias.comoVer' | transloco }}</h2>
          @if (cargadoVisualizacion()) {
            <form class="campos" (ngSubmit)="guardarVisualizacion()">
              <fieldset>
                <legend>{{ 'preferencias.vista' | transloco }}</legend>
                <div class="opciones">
                  @for (v of tiposVista; track v.codigo) {
                    <label class="casilla">
                      <input
                        type="radio"
                        name="tipoVista"
                        [value]="v.codigo"
                        [(ngModel)]="tipoVista"
                      />
                      {{ v.nombre | transloco }}
                    </label>
                  }
                </div>
              </fieldset>
              <label>
                <span class="etiqueta">{{ 'preferencias.ordenarPor' | transloco }}</span>
                <aud-selector
                  name="orden"
                  [opciones]="ordenes | opciones"
                  [valor]="orden()"
                  (valorChange)="orden.set($event ?? orden())"
                />
              </label>
              <label class="casilla">
                <input type="checkbox" name="ocultarMenorPeso" [(ngModel)]="ocultarMenorPeso" />
                {{ 'preferencias.ocultar' | transloco }}
              </label>
              @if (ocultarMenorPeso()) {
                <label>
                  <span class="etiqueta">{{ 'preferencias.ocultarMenos' | transloco }}</span>
                  <input
                    name="umbralPesoPct"
                    type="number"
                    min="0.1"
                    max="50"
                    step="0.01"
                    [(ngModel)]="umbralPeso"
                    [class.invalido]="!umbralPesoValido()"
                  />
                  @if (!umbralPesoValido()) {
                    <span class="error-campo">{{ 'preferencias.errPeso' | transloco }}</span>
                  }
                </label>
              }
              <button
                class="boton boton--primario"
                type="submit"
                [disabled]="guardando() || !umbralPesoValido()"
              >
                {{ (guardando() ? 'preferencias.guardando' : 'preferencias.guardar') | transloco }}
              </button>
            </form>
          } @else {
            <p class="texto-suave" role="status">{{ 'preferencias.cargando' | transloco }}</p>
          }
        </section>
      }
    }
  `,
  styles: `
    .subpestanas {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin-bottom: 16px;
      border-bottom: 1px solid var(--border-default);
    }
    .subpestanas a {
      padding: 8px 2px;
      color: var(--texto-suave);
      text-decoration: none;
      border-bottom: 2px solid transparent;
    }
    .subpestanas a.activa {
      color: var(--texto);
      border-bottom-color: var(--primario);
    }
    h2 {
      margin-bottom: 12px;
    }
    .telegram {
      display: grid;
      gap: 8px;
      justify-items: start;
      max-width: 640px;
      margin-bottom: 16px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border-default);
    }
    .telegram__acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    form {
      display: grid;
      gap: 14px;
      max-width: 640px;
    }
    label:not(.casilla) {
      display: grid;
      gap: 6px;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla td:not(:first-child),
    .tabla th:not(:first-child) {
      text-align: center;
    }
  `,
})
export class Preferencias implements OnInit {
  /** `?pestana=` (por defecto, notificaciones). */
  readonly pestana = input<string>();

  private readonly cuenta = inject(Cuenta);
  private readonly configuracion = inject(ConfiguracionPublica);
  private readonly reportes = inject(ReportesApi);

  protected readonly pestanas = PESTANAS;
  protected readonly eventos = EVENTOS_NOTIFICACION;
  protected readonly tiposOrden = TIPOS_ORDEN;
  protected readonly tiposVista = TIPOS_VISTA;
  protected readonly ordenes = ORDENES_PORTAFOLIO;

  protected readonly actual = computed<Pestana>(() =>
    PESTANAS.some((p) => p.clave === this.pestana())
      ? (this.pestana() as Pestana)
      : 'notificaciones',
  );

  protected readonly guardando = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  // Notificaciones
  protected readonly matriz = signal<Matriz | null>(null);
  protected readonly personalizadas = signal(false);
  // Reporte mensual automático (HU-57, ms10). null mientras ms10 no responde: la fila no se
  // muestra hasta conocer el estado, así un fallo de ms10 no bloquea el resto de preferencias.
  protected readonly reporteMensual = signal<boolean | null>(null);
  private reporteMensualOriginal: boolean | null = null;

  // Telegram: `TELEGRAM_ACTIVO` del contenedor lo muestra u oculta (y ms01 confirma).
  protected readonly telegramActivo = computed(
    () => this.configuracion.telegramActivo() && this.telegramDisponible(),
  );
  protected readonly canales = computed(() =>
    CANALES_NOTIFICACION.filter((c) => c.codigo !== 'TELEGRAM' || this.telegramActivo()),
  );
  private readonly telegramDisponible = signal(true);
  protected readonly telegramVinculado = signal(false);
  protected readonly enlaceTelegram = signal<EnlaceTelegram | null>(null);
  protected readonly procesandoTelegram = signal(false);

  // Operaciones
  protected readonly cargadoOperaciones = signal(false);
  protected readonly tipoOrden = signal<TipoOrden>('MERCADO');
  protected readonly conLimite = signal(false);
  protected readonly limite = signal<number | null>(null);
  protected readonly dobleAutorizacion = signal(false);
  protected readonly umbral = signal<number | null>(null);

  protected readonly limiteValido = computed(
    () => !this.conLimite() || montoValido(numero(this.limite())),
  );
  protected readonly errorUmbral = computed(() => {
    if (!this.dobleAutorizacion()) {
      return null;
    }
    const umbral = numero(this.umbral());
    if (!montoValido(umbral)) {
      return 'preferencias.errMonto';
    }
    const limite = numero(this.limite());
    if (this.conLimite() && limite !== null && umbral! > limite) {
      return 'preferencias.errUmbral';
    }
    return null;
  });
  protected readonly operacionesValidas = computed(
    () => this.limiteValido() && this.errorUmbral() === null,
  );

  // Visualización
  protected readonly cargadoVisualizacion = signal(false);
  protected readonly tipoVista = signal<TipoVista>('GRAFICO');
  protected readonly orden = signal<OrdenPortafolio>('PESO');
  protected readonly ocultarMenorPeso = signal(false);
  protected readonly umbralPeso = signal<number | null>(null);

  protected readonly umbralPesoValido = computed(() => {
    if (!this.ocultarMenorPeso()) {
      return true;
    }
    const v = numero(this.umbralPeso());
    return v !== null && v >= 0.1 && v <= 50 && dosDecimales(v);
  });

  ngOnInit(): void {
    const fallo = (e: unknown) => this.error.set(errorDeAutenticacion(e).mensaje);
    this.cuenta.notificaciones().subscribe({
      next: (p) => {
        this.personalizadas.set(!!p.personalizadas);
        this.matriz.set(this.aMatriz(p.notificaciones));
      },
      error: fallo,
    });
    this.reportes.suscripcionMensual().subscribe({
      next: (s) => {
        this.reporteMensual.set(s.activo);
        this.reporteMensualOriginal = s.activo;
      },
      // ms10 es otro servicio: si no responde, el resto de preferencias sigue funcionando.
      error: () => this.reporteMensual.set(null),
    });
    if (this.configuracion.telegramActivo()) {
      this.cuenta.telegram().subscribe({
        next: (t) => {
          this.telegramDisponible.set(t.activo);
          this.telegramVinculado.set(t.vinculado);
        },
        error: fallo,
      });
    }
    this.cuenta.operaciones().subscribe({
      next: (p) => {
        this.tipoOrden.set(p.tipoOrdenDefecto);
        this.conLimite.set(p.limiteDiarioUsd !== null && p.limiteDiarioUsd !== undefined);
        this.limite.set(p.limiteDiarioUsd ?? null);
        this.dobleAutorizacion.set(p.dobleAutorizacion);
        this.umbral.set(p.umbralDobleAutUsd ?? null);
        this.cargadoOperaciones.set(true);
      },
      error: fallo,
    });
    this.cuenta.visualizacion().subscribe({
      next: (p) => {
        this.tipoVista.set(p.tipoVista);
        this.orden.set(p.orden);
        this.ocultarMenorPeso.set(p.ocultarMenorPeso);
        this.umbralPeso.set(p.umbralPesoPct ?? null);
        this.cargadoVisualizacion.set(true);
      },
      error: fallo,
    });
  }

  protected alternarCanal(evento: EventoNotificable, canal: CanalNotificacion): void {
    this.matriz.update((m) => {
      if (!m) {
        return m;
      }
      const actuales = m[evento];
      return {
        ...m,
        [evento]: actuales.includes(canal)
          ? actuales.filter((c) => c !== canal)
          : [...actuales, canal],
      };
    });
  }

  protected alternarReporteMensual(): void {
    this.reporteMensual.update((v) => (v === null ? v : !v));
  }

  protected guardarNotificaciones(): void {
    const m = this.matriz();
    if (!m) {
      return;
    }
    this.guardar(
      this.cuenta.guardarNotificaciones(
        EVENTOS_NOTIFICACION.map((e) => ({ evento: e.codigo, canales: m[e.codigo] })),
      ),
      (p) => {
        this.personalizadas.set(!!p.personalizadas);
        this.matriz.set(this.aMatriz(p.notificaciones));
        this.guardarReporteMensual();
      },
      'preferencias.okNotificaciones',
    );
  }

  /**
   * Persiste el reporte mensual en ms10 solo si cambió. Va después de guardar la matriz de
   * ms01, en su propia petición: un fallo aquí no revierte lo ya guardado en ms01.
   */
  private guardarReporteMensual(): void {
    const activo = this.reporteMensual();
    if (activo === null || activo === this.reporteMensualOriginal) {
      return;
    }
    this.reportes.guardarSuscripcionMensual(activo).subscribe({
      next: (s) => {
        this.reporteMensual.set(s.activo);
        this.reporteMensualOriginal = s.activo;
      },
      error: (e: unknown) => this.error.set(errorDeAutenticacion(e).mensaje),
    });
  }

  protected minutosEnlace(enlace: EnlaceTelegram): number {
    return Math.ceil(enlace.expiraEnSegundos / 60);
  }

  protected vincularTelegram(): void {
    this.conTelegram(this.cuenta.enlaceTelegram(), (enlace) => this.enlaceTelegram.set(enlace));
  }

  /** Telegram no avisa a la página: el usuario vuelve y pide comprobar. */
  protected comprobarTelegram(): void {
    this.conTelegram(this.cuenta.telegram(), (estado) => {
      this.telegramVinculado.set(estado.vinculado);
      if (estado.vinculado) {
        this.enlaceTelegram.set(null);
        this.aviso.set('preferencias.telegram.okVinculado');
      } else {
        this.error.set('preferencias.telegram.sigueSinVincular');
      }
    });
  }

  protected desvincularTelegram(): void {
    this.conTelegram(this.cuenta.desvincularTelegram(), () => {
      this.telegramVinculado.set(false);
      // ms01 ya quitó el canal; se refleja para que un guardado posterior no lo envíe.
      this.matriz.update(
        (m) =>
          m &&
          (Object.fromEntries(
            Object.entries(m).map(([evento, canales]) => [
              evento,
              canales.filter((c) => c !== 'TELEGRAM'),
            ]),
          ) as Matriz),
      );
      this.aviso.set('preferencias.telegram.okDesvinculado');
    });
  }

  private conTelegram<T>(peticion: Observable<T>, alTerminar: (respuesta: T) => void): void {
    this.procesandoTelegram.set(true);
    this.aviso.set(null);
    this.error.set(null);
    peticion.subscribe({
      next: (respuesta) => {
        this.procesandoTelegram.set(false);
        alTerminar(respuesta);
      },
      error: (e: unknown) => {
        this.procesandoTelegram.set(false);
        this.error.set(errorDeAutenticacion(e).mensaje);
      },
    });
  }

  protected guardarOperaciones(): void {
    this.guardar(
      this.cuenta.guardarOperaciones({
        tipoOrdenDefecto: this.tipoOrden(),
        limiteDiarioUsd: this.conLimite() ? numero(this.limite()) : null,
        dobleAutorizacion: this.dobleAutorizacion(),
        umbralDobleAutUsd: this.dobleAutorizacion() ? numero(this.umbral()) : null,
      }),
      () => undefined,
      'preferencias.okOperaciones',
    );
  }

  protected guardarVisualizacion(): void {
    this.guardar(
      this.cuenta.guardarVisualizacion({
        tipoVista: this.tipoVista(),
        orden: this.orden(),
        ocultarMenorPeso: this.ocultarMenorPeso(),
        umbralPesoPct: this.ocultarMenorPeso() ? numero(this.umbralPeso()) : null,
      }),
      () => undefined,
      'preferencias.okVisualizacion',
    );
  }

  private guardar<T>(
    peticion: Observable<T>,
    alGuardar: (respuesta: T) => void,
    mensaje: string,
  ): void {
    this.guardando.set(true);
    this.aviso.set(null);
    this.error.set(null);
    peticion.subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        alGuardar(respuesta);
        this.aviso.set(mensaje);
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const problema = errorDeAutenticacion(e);
        const campos = Object.values(problema.campos);
        this.error.set(campos.length > 0 ? campos.join(' · ') : problema.mensaje);
      },
    });
  }

  private aMatriz(lista: { evento: EventoNotificable; canales: CanalNotificacion[] }[]): Matriz {
    const m = Object.fromEntries(
      EVENTOS_NOTIFICACION.map((e) => [e.codigo, []]),
    ) as unknown as Matriz;
    for (const item of lista) {
      if (item.evento in m) {
        m[item.evento] = [...item.canales];
      }
    }
    return m;
  }
}
