import { JsonPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { OpcionesPipe, Selector, SelectorFecha } from '../../compartido/formulario';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import {
  AuditoriaApi,
  FiltrosAuditoria,
  PaginaAuditoria,
  RegistroAuditoria,
  VerificacionCadena,
  datosDelEvento,
} from '../../core/auditoria';

const LIMITE = 50;

type ErrorCarga = 'sinPermiso' | 'noDisponible' | 'filtros' | 'general';

/** Tipos de evento frecuentes para el filtro (se puede escribir cualquier otro). */
export const TIPOS_FRECUENTES = [
  'OrdenCreada',
  'OrdenEstadoCambiado',
  'OrdenEjecutada',
  'OrdenRechazada',
  'OrdenCancelada',
  'UsuarioRestringido',
  'AnomaliaDetectada',
  'FondosDepositados',
] as const;

/** Estados de la orden (ms04) para el filtro. */
export const ESTADOS_ORDEN = [
  'PENDIENTE',
  'ENVIADA',
  'EN_EJECUCION',
  'EJECUTADA',
  'EN_REVISION',
  'RECHAZADA',
  'CANCELADA',
  'EXPIRADA',
] as const;

function tipoDeError(error: unknown): ErrorCarga {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 400) return 'filtros';
    if (error.status === 403) return 'sinPermiso';
    if (error.status === 503) return 'noDisponible';
  }
  return 'general';
}

const VACIOS: FiltrosAuditoria = {
  usuario: '',
  orden: '',
  ticker: '',
  tipo: '',
  estado: '',
  desde: '',
  hasta: '',
};

/**
 * UI-OFC-02 · Registro de auditoría (S5-03): los eventos de negocio que ms09 guardó en
 * db06, del más reciente al más antiguo, con el hash que los encadena. "Verificar
 * cadena" recorre todo el registro en ms09 y muestra si está íntegro o en qué registro
 * se rompió. Filtros por usuario, orden, activo, tipo, estado y periodo, y enlace a la
 * trazabilidad completa de cada orden (S6-06, AUD-172). Desde S7-06 el único dato personal
 * del usuario es la cédula; el resto de PII llega oculto ("***") desde ms09, para todos los
 * roles (oficial de cumplimiento y administrador).
 */
@Component({
  selector: 'aud-busqueda-auditoria',
  imports: [
    Fecha,
    FormsModule,
    JsonPipe,
    OpcionesPipe,
    Revelar,
    RouterLink,
    Selector,
    SelectorFecha,
    TranslocoPipe,
  ],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <span class="etiqueta">UI-OFC-02</span>
        <h1>{{ 'auditoria.titulo' | transloco }}</h1>
        <p class="texto-suave">{{ 'auditoria.subtitulo' | transloco }}</p>
      </div>
      <button
        class="boton boton--primario"
        type="button"
        [disabled]="verificando()"
        (click)="verificar()"
      >
        {{ (verificando() ? 'auditoria.verificando' : 'auditoria.verificar') | transloco }}
      </button>
    </div>

    @if (verificacion(); as v) {
      @if (v.integra) {
        <div class="aviso aviso--exito verificacion" role="status">
          <strong>{{ 'auditoria.integra' | transloco: { n: v.revisados } }}</strong>
          @if (v.ultimoHash) {
            <span class="hash" [attr.title]="v.ultimoHash">
              {{ 'auditoria.ultimoHash' | transloco }} {{ corto(v.ultimoHash) }}
            </span>
          }
          <span class="texto-suave">{{ v.verificadoEn | fecha: 'medium' }}</span>
        </div>
      } @else {
        <div class="aviso aviso--error verificacion" role="alert">
          <strong>{{
            'auditoria.rota' | transloco: { secuencia: v.ruptura?.secuencia ?? '?' }
          }}</strong>
          <span>{{ 'auditoria.motivo.' + v.ruptura?.motivo | transloco }}</span>
          @if (v.ruptura?.eventId) {
            <span class="hash">{{ 'auditoria.evento' | transloco }} {{ v.ruptura?.eventId }}</span>
          }
          <span class="texto-suave">{{
            'auditoria.revisadosHasta' | transloco: { n: v.revisados }
          }}</span>
        </div>
      }
    } @else if (errorVerificacion(); as e) {
      <div class="aviso aviso--error verificacion" role="alert">
        {{ 'auditoria.error.' + e | transloco }}
      </div>
    }

    <form class="tarjeta filtros" (ngSubmit)="aplicar()" audRevelar>
      <label>
        <span>{{ 'auditoria.filtros.usuario' | transloco }}</span>
        <span class="control">
          <input type="text" name="usuario" [(ngModel)]="filtros.usuario" placeholder="UUID" />
        </span>
      </label>
      <label>
        <span>{{ 'auditoria.filtros.cedula' | transloco }}</span>
        <span class="control">
          <input
            type="text"
            name="cedula"
            inputmode="numeric"
            [ngModel]="cedula()"
            (ngModelChange)="cedula.set($event)"
            [attr.placeholder]="'auditoria.filtros.cedulaPlaceholder' | transloco"
          />
        </span>
      </label>
      <label>
        <span>{{ 'auditoria.filtros.orden' | transloco }}</span>
        <span class="control">
          <input type="text" name="orden" [(ngModel)]="filtros.orden" placeholder="UUID" />
        </span>
      </label>
      <label>
        <span>{{ 'auditoria.filtros.ticker' | transloco }}</span>
        <span class="control">
          <input
            type="text"
            name="ticker"
            maxlength="15"
            [(ngModel)]="filtros.ticker"
            placeholder="AAPL"
          />
        </span>
      </label>
      <label>
        <span>{{ 'auditoria.filtros.tipo' | transloco }}</span>
        <span class="control">
          <input type="text" name="tipo" list="tipos-evento" [(ngModel)]="filtros.tipo" />
        </span>
        <datalist id="tipos-evento">
          @for (t of tipos; track t) {
            <option [value]="t"></option>
          }
        </datalist>
      </label>
      <label>
        <span>{{ 'auditoria.filtros.estado' | transloco }}</span>
        <aud-selector
          name="estado"
          [opciones]="estados | opciones: null : 'auditoria.filtros.todos'"
          [valor]="filtros.estado ?? ''"
          (valorChange)="filtros.estado = $event ?? ''"
        />
      </label>
      <div class="campo-fecha">
        <span id="aud-f-desde">{{ 'auditoria.filtros.desde' | transloco }}</span>
        <aud-fecha
          [valor]="filtros.desde ?? ''"
          (valorChange)="filtros.desde = $event"
          descritoPor="aud-f-desde"
        />
      </div>
      <div class="campo-fecha">
        <span id="aud-f-hasta">{{ 'auditoria.filtros.hasta' | transloco }}</span>
        <aud-fecha
          [valor]="filtros.hasta ?? ''"
          (valorChange)="filtros.hasta = $event"
          descritoPor="aud-f-hasta"
        />
      </div>
      <div class="acciones-filtro">
        <button class="boton boton--primario" type="submit">
          {{ 'auditoria.filtros.buscar' | transloco }}
        </button>
        <button class="boton boton--texto" type="button" (click)="limpiar()">
          {{ 'auditoria.filtros.limpiar' | transloco }}
        </button>
      </div>
    </form>

    @if (error(); as e) {
      <div class="aviso aviso--error" role="alert">
        {{ 'auditoria.error.' + e | transloco }}
        @for (c of camposInvalidos(); track c) {
          <span class="pastilla">{{ 'auditoria.filtros.' + c | transloco }}</span>
        }
      </div>
    } @else if (!cargado()) {
      <p class="texto-suave" role="status">{{ 'auditoria.cargando' | transloco }}</p>
    } @else if (registros().length === 0) {
      <section class="tarjeta vacio" audRevelar>
        <p>{{ 'auditoria.vacio' | transloco }}</p>
      </section>
    } @else if (registrosFiltrados().length === 0) {
      <section class="tarjeta vacio" audRevelar>
        <p>{{ 'auditoria.sinCoincidenciasCedula' | transloco: { cedula: cedula() } }}</p>
      </section>
    } @else {
      <p class="texto-suave nota">{{ 'auditoria.nota' | transloco }}</p>
      <div class="tabla-contenedor tarjeta">
        <table class="tabla">
          <thead>
            <tr>
              <th>#</th>
              <th>{{ 'auditoria.columnas.fecha' | transloco }}</th>
              <th>{{ 'auditoria.columnas.tipo' | transloco }}</th>
              <th>{{ 'auditoria.columnas.productor' | transloco }}</th>
              <th>{{ 'auditoria.columnas.cedula' | transloco }}</th>
              <th>{{ 'auditoria.columnas.usuario' | transloco }}</th>
              <th>{{ 'auditoria.columnas.orden' | transloco }}</th>
              <th>{{ 'auditoria.columnas.hash' | transloco }}</th>
              <th>
                <span class="oculto">{{ 'auditoria.columnas.detalle' | transloco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (r of registrosFiltrados(); track r.secuencia) {
              <tr [class.rota]="esRuptura(r)">
                <td class="numero">{{ r.secuencia }}</td>
                <td>
                  <time [attr.datetime]="r.ocurridoEn">{{ r.ocurridoEn | fecha: 'medium' }}</time>
                </td>
                <td>
                  <span class="pastilla">{{ r.tipo }}</span>
                </td>
                <td>{{ r.productor ?? '—' }}</td>
                <td>
                  @if (r.cedula?.numeroDocumento) {
                    <span class="cedula">{{ r.cedula?.numeroDocumento }}</span>
                    @if (r.cedula?.tipoDocumento) {
                      <span class="texto-suave tipo-doc">{{ r.cedula?.tipoDocumento }}</span>
                    }
                  } @else {
                    —
                  }
                </td>
                <td class="hash" [attr.title]="r.usuarioId ?? null">{{ corto(r.usuarioId) }}</td>
                <td class="hash" [attr.title]="r.ordenId ?? null">
                  @if (r.ordenId) {
                    <a [routerLink]="['/cumplimiento/ordenes', r.ordenId]">{{
                      corto(r.ordenId)
                    }}</a>
                  } @else {
                    —
                  }
                </td>
                <td class="hash" [attr.title]="r.hash">{{ corto(r.hash) }}</td>
                <td>
                  <button
                    class="boton boton--texto"
                    type="button"
                    [attr.aria-expanded]="abierto() === r.secuencia"
                    (click)="alternar(r.secuencia)"
                  >
                    {{
                      (abierto() === r.secuencia ? 'auditoria.ocultar' : 'auditoria.ver')
                        | transloco
                    }}
                  </button>
                </td>
              </tr>
              @if (abierto() === r.secuencia) {
                <tr class="detalle">
                  <td colspan="9">
                    <dl>
                      @if (r.cedula?.numeroDocumento) {
                        <dt>{{ 'auditoria.detalle.cedula' | transloco }}</dt>
                        <dd>
                          {{ r.cedula?.numeroDocumento }}
                          @if (r.cedula?.tipoDocumento) {
                            <span class="texto-suave"> ({{ r.cedula?.tipoDocumento }})</span>
                          }
                        </dd>
                      }
                      <dt>{{ 'auditoria.detalle.eventId' | transloco }}</dt>
                      <dd class="hash">{{ r.eventId }}</dd>
                      <dt>{{ 'auditoria.detalle.registradoEn' | transloco }}</dt>
                      <dd>{{ r.registradoEn | fecha: 'medium' }}</dd>
                      <dt>{{ 'auditoria.detalle.hashAnterior' | transloco }}</dt>
                      <dd class="hash">{{ r.hashAnterior }}</dd>
                      <dt>{{ 'auditoria.detalle.hash' | transloco }}</dt>
                      <dd class="hash">{{ r.hash }}</dd>
                    </dl>
                    <p class="texto-suave">{{ 'auditoria.detalle.datos' | transloco }}</p>
                    <pre>{{ datos(r) | json }}</pre>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
      @if (siguiente() !== null) {
        <div class="mas">
          <button class="boton" type="button" [disabled]="cargandoMas()" (click)="cargarMas()">
            {{ 'auditoria.cargarMas' | transloco }}
          </button>
        </div>
      }
    }
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 4px 0;
    }
    .encabezado p {
      margin: 0;
      max-width: 640px;
    }
    .verificacion {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 16px;
      align-items: baseline;
      margin-bottom: 16px;
    }
    .nota {
      margin: 0 0 10px;
      font-size: 0.85rem;
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .hash {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.8rem;
      overflow-wrap: anywhere;
    }
    .numero {
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }
    tr.rota td {
      background: var(--negativo-fondo);
    }
    tr.rota .numero {
      color: var(--negativo);
    }
    .cedula {
      font-variant-numeric: tabular-nums;
    }
    .tipo-doc {
      margin-left: 6px;
      font-size: 0.75rem;
    }
    .detalle dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 12px;
      margin: 0 0 8px;
    }
    .detalle dt {
      color: var(--texto-suave);
    }
    .detalle dd {
      margin: 0;
    }
    .detalle p {
      margin: 8px 0 4px;
    }
    .detalle pre {
      margin: 0;
      padding: 10px;
      max-height: 260px;
      overflow: auto;
      border-radius: 8px;
      background: rgb(0 0 0 / 18%);
      font-size: 0.8rem;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .mas {
      display: flex;
      justify-content: center;
      margin-top: 16px;
    }
    .vacio p {
      margin: 0;
    }
    .filtros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 10px 14px;
      align-items: end;
      margin-bottom: 16px;
    }
    .filtros label,
    .filtros .campo-fecha {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.85rem;
    }
    /* Mismos tokens que aud-selector (formulario/estilos.ts) para que los campos de
       texto luzcan igual que "Estado de la orden": fondo oscuro del tema, borde y foco. */
    .filtros .control {
      display: flex;
      align-items: center;
      width: 100%;
      min-height: 40px;
      padding: 0 12px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: var(--control-fondo, rgb(8 21 18 / 55%));
      color: var(--texto);
      transition:
        border-color 160ms ease,
        box-shadow 160ms ease;
    }
    .filtros .control:hover {
      border-color: var(--border-active);
    }
    .filtros .control:focus-within {
      outline: none;
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
    .filtros .control input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      padding: 8px 0;
    }
    .filtros .control input::placeholder {
      color: rgb(169 201 190 / 65%);
    }
    .acciones-filtro {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class BusquedaAuditoria {
  private readonly api = inject(AuditoriaApi);

  protected readonly registros = signal<RegistroAuditoria[]>([]);
  protected readonly cargado = signal(false);
  protected readonly cargandoMas = signal(false);
  protected readonly siguiente = signal<number | null>(null);
  protected readonly error = signal<ErrorCarga | null>(null);
  protected readonly abierto = signal<number | null>(null);
  protected readonly verificacion = signal<VerificacionCadena | null>(null);
  protected readonly verificando = signal(false);
  protected readonly errorVerificacion = signal<ErrorCarga | null>(null);
  protected readonly datosCompletos = signal<boolean | null>(null);
  protected readonly camposInvalidos = signal<string[]>([]);

  /**
   * Filtro por cédula del lado del cliente sobre los registros ya cargados. ms09 no filtra
   * por cédula (no hay índice cédula→usuarioId; la cédula se resuelve a ms01 por usuarioId),
   * así que aquí solo se refina lo que ya se ve. Coincide por subcadena del número.
   */
  protected readonly cedula = signal('');
  protected readonly registrosFiltrados = computed(() => {
    const filtro = this.cedula().trim();
    if (!filtro) return this.registros();
    return this.registros().filter((r) => r.cedula?.numeroDocumento?.includes(filtro));
  });

  protected readonly tipos = TIPOS_FRECUENTES;
  protected readonly estados = ESTADOS_ORDEN;
  protected filtros: FiltrosAuditoria = { ...VACIOS };
  /** Los filtros de la última búsqueda (los usa "Cargar más"). */
  private aplicados: FiltrosAuditoria = {};

  constructor() {
    // Desde una anomalía o un enlace: /cumplimiento/busqueda?usuario=…&orden=…
    const consulta = inject(ActivatedRoute).snapshot.queryParamMap;
    for (const clave of ['usuario', 'orden', 'ticker', 'tipo'] as const) {
      const valor = consulta.get(clave);
      if (valor) {
        this.filtros[clave] = valor;
      }
    }
    this.aplicados = { ...this.filtros };
    this.buscar();
  }

  protected aplicar(): void {
    this.aplicados = { ...this.filtros };
    this.buscar();
  }

  protected limpiar(): void {
    this.filtros = { ...VACIOS };
    this.cedula.set('');
    this.aplicar();
  }

  private buscar(): void {
    this.cargado.set(false);
    this.error.set(null);
    this.camposInvalidos.set([]);
    this.abierto.set(null);
    this.api.eventos(LIMITE, null, this.aplicados).subscribe({
      next: (p) => {
        this.registros.set(p.eventos);
        this.recibir(p);
        this.cargado.set(true);
      },
      error: (e: unknown) => this.fallo(e),
    });
  }

  private recibir(p: PaginaAuditoria): void {
    this.siguiente.set(p.siguiente);
    this.datosCompletos.set(p.datosCompletos ?? null);
  }

  private fallo(e: unknown): void {
    this.error.set(tipoDeError(e));
    const campos =
      e instanceof HttpErrorResponse
        ? (e.error as { campos?: Record<string, string> } | null)?.campos
        : null;
    this.camposInvalidos.set(campos ? Object.keys(campos) : []);
  }

  protected cargarMas(): void {
    this.cargandoMas.set(true);
    this.api.eventos(LIMITE, this.siguiente(), this.aplicados).subscribe({
      next: (p) => {
        this.registros.update((actuales) => [...actuales, ...p.eventos]);
        this.recibir(p);
        this.cargandoMas.set(false);
      },
      error: (e: unknown) => {
        this.fallo(e);
        this.cargandoMas.set(false);
      },
    });
  }

  protected verificar(): void {
    this.verificando.set(true);
    this.errorVerificacion.set(null);
    this.verificacion.set(null);
    this.api.verificar().subscribe({
      next: (v) => {
        this.verificacion.set(v);
        this.verificando.set(false);
      },
      error: (e: unknown) => {
        this.errorVerificacion.set(tipoDeError(e));
        this.verificando.set(false);
      },
    });
  }

  protected alternar(secuencia: number): void {
    this.abierto.update((actual) => (actual === secuencia ? null : secuencia));
  }

  protected esRuptura(r: RegistroAuditoria): boolean {
    const v = this.verificacion();
    return !!v && !v.integra && v.ruptura?.secuencia === r.secuencia;
  }

  protected datos(r: RegistroAuditoria): Record<string, unknown> {
    return datosDelEvento(r.evento);
  }

  /** Primeros 10 caracteres de un id o hash; el completo va en el title. */
  protected corto(valor: string | null | undefined): string {
    if (!valor) return '—';
    return valor.length > 12 ? `${valor.slice(0, 10)}…` : valor;
  }
}
